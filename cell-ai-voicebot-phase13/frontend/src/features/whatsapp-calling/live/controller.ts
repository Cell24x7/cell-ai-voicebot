import {
  createAudioEngine,
  MIC_ERROR_TEXT,
  MicError,
  requestMicrophone,
  type AudioEngine,
} from '@/features/calls/audio/engine';
import {
  buildMediaUrl,
  CLOSE_TEXT,
  MediaSocket,
  type MediaWebSocketFactory,
} from '@/features/calls/audio/media-socket';
import { callsApi, type StartCallInput } from '@/services/api/calls';
import type { TeamNext } from '@/services/api/campaigns';
import { getErrorMessage, toApiError } from '@/services/api/errors';
import type { WhatsAppCallMediaTicket, WhatsAppCallProgram } from '@/services/api/types';
import { whatsappCallingApi } from '@/services/api/whatsapp-calling';

import { CALL_ERROR_TEXT } from '../labels';
import { metaErrorText } from '../meta-error';

import { newActiveCall, useLiveCallStore, type ActiveWaCall } from './store';

/**
 * The browser's side of a WhatsApp call (one at a time): the agent's microphone →
 * the Phase 7 audio engine → `/ws/media` (the server bridges it to the customer's
 * WhatsApp leg). AI calls have no media here — the bar follows their status.
 */
export interface LiveCallDeps {
  phoneApi?: Pick<typeof callsApi, 'start' | 'mediaTicket' | 'hold'> &
    Partial<Pick<typeof callsApi, 'answer' | 'decline'>>;
  requestMic: () => Promise<MediaStream>;
  createEngine: (stream: MediaStream) => Promise<AudioEngine>;
  socketFactory?: MediaWebSocketFactory;
  mediaUrl: (ticket: string, wsPath: string) => string;
  now: () => number;
  api: Pick<
    typeof whatsappCallingApi,
    'start' | 'answer' | 'hold' | 'transfer' | 'decline' | 'mediaTicket'
  > & {
    hangup: (callId: string) => Promise<unknown>;
    /** The call's current status (an answered transfer is already in progress). */
    status: (callId: string) => Promise<string>;
  };
}

export const browserLiveCallDeps: LiveCallDeps = {
  phoneApi: callsApi,
  requestMic: () => requestMicrophone(),
  createEngine: (stream) => createAudioEngine(stream),
  mediaUrl: (ticket, wsPath) => buildMediaUrl(ticket, wsPath),
  now: () => Date.now(),
  api: {
    start: (body, key) => whatsappCallingApi.start(body, key),
    answer: (id) => whatsappCallingApi.answer(id),
    hold: (id, on) => whatsappCallingApi.hold(id, on),
    transfer: (id, userId) => whatsappCallingApi.transfer(id, userId),
    decline: (id) => whatsappCallingApi.decline(id),
    mediaTicket: (id) => whatsappCallingApi.mediaTicket(id),
    hangup: (id) => callsApi.hangup(id),
    status: async (id) => (await callsApi.get(id)).status,
  },
};

let deps: LiveCallDeps = browserLiveCallDeps;
/** Tests: fake mic / engine / socket / API. */
export const setLiveCallDeps = (next: LiveCallDeps | null): void => {
  deps = next ?? browserLiveCallDeps;
};

let socket: MediaSocket | null = null;
let engine: AudioEngine | null = null;
let endedByServer = false;
/** Invalidates asynchronous microphone / API work when the call is canceled or replaced. */
let attempt = 0;

const store = () => useLiveCallStore.getState();
const patch = (p: Partial<ActiveWaCall>) => store().patchActive(p);

export const callErrorText = (err: unknown): string => {
  const e = toApiError(err);
  const meta = metaErrorText(e);
  if (
    meta &&
    (e.code === 'META_API_ERROR' ||
      e.code === 'WHATSAPP_CALL_FAILED' ||
      e.details.some((d) => d.metaCode !== undefined))
  )
    return meta;
  return (
    (e.kind === 'http' && e.code ? CALL_ERROR_TEXT[e.code] : undefined) ?? getErrorMessage(err)
  );
};

const release = () => {
  socket?.close();
  socket = null;
  const e = engine;
  engine = null;
  void e?.close();
};

const micStream = async (generation: number): Promise<MediaStream | null> => {
  try {
    const stream = await deps.requestMic();
    if (generation !== attempt) {
      for (const track of stream.getTracks()) track.stop();
      return null;
    }
    return stream;
  } catch (err) {
    const code = err instanceof MicError ? err.code : 'mic_failed';
    if (generation === attempt) patch({ phase: 'failed', failure: MIC_ERROR_TEXT[code] });
    return null;
  }
};

/** Opens the agent's media socket for the call (after the API gave the ticket). */
const connectLeg = async (
  stream: MediaStream,
  ticket: WhatsAppCallMediaTicket,
  generation: number,
) => {
  let audio: AudioEngine;
  try {
    audio = await deps.createEngine(stream);
  } catch {
    for (const track of stream.getTracks()) track.stop();
    if (generation === attempt) patch({ phase: 'failed', failure: MIC_ERROR_TEXT.mic_failed });
    return;
  }
  if (generation !== attempt) {
    await audio.close();
    return;
  }
  engine = audio;
  endedByServer = false;
  patch({ callId: ticket.callId, phase: 'connecting' });
  const media = new MediaSocket(
    deps.mediaUrl(ticket.mediaTicket, ticket.wsPath),
    {
      onMessage: (m) => {
        if (generation !== attempt) return;
        if (m.type === 'audio.clear') audio.clear();
        if (m.type === 'wallet.empty_warning') patch({ walletEndsInSec: m.endsInSec });
        if (m.type === 'call.hold') patch({ held: m.on });
        if (m.type === 'call.event' && m.event.type === 'status') {
          const status = m.event.data.status;
          if (status === 'ringing') patch({ phase: 'ringing' });
          if (status === 'in_progress') patch({ phase: 'in_call', answeredAt: deps.now() });
        }
        if (m.type === 'call.ended') {
          endedByServer = true;
          patch({
            phase: 'ending',
            ended: { reason: m.reason, durationSec: m.durationSec, error: m.error },
          });
          if (m.error)
            patch({
              failure:
                metaErrorText({
                  metaCode: m.error.metaCode ?? undefined,
                  message: m.error.message,
                  op: m.error.op,
                  type: m.error.type ?? undefined,
                }) ?? m.error.message,
            });
        }
      },
      onAudio: (frame) => {
        if (generation === attempt) audio.play(frame);
      },
      onClose: (reason) => {
        if (generation !== attempt) return;
        socket = null;
        engine = null;
        void audio.close();
        const normal = endedByServer || reason === 'normal' || reason === 'call_ended';
        patch(
          normal
            ? { phase: 'ended', level: 0 }
            : { phase: 'failed', level: 0, network: 'lost', failure: CLOSE_TEXT[reason] },
        );
      },
    },
    deps.socketFactory,
  );
  socket = media;
  audio.onFrame((frame) => media.sendFrame(frame));
  audio.onLevel((level) => {
    if (generation === attempt)
      patch({ level: Math.round(level * 20) / 20, network: audio.underruns > 0 ? 'poor' : 'good' });
  });
  try {
    await media.opened();
  } catch {
    return; // onClose reported why
  }
  media.ready();
};

export interface PlaceCallInput {
  channelId: string;
  contactId: string;
  mode: 'human' | 'ai';
  program?: WhatsAppCallProgram | null;
  label: string;
  conversationId: string | null;
  /** One Idempotency-Key per attempt (a retry of the same click reuses it). */
  idempotencyKey: string;
  recording: boolean;
}

/** "Call yourself" (microphone first) or "Call with AI" (no media in the browser). */
export const placeCall = async (input: PlaceCallInput): Promise<void> => {
  if (isBusy()) return;
  const generation = ++attempt;
  release();
  store().setActive({
    ...newActiveCall({
      mode: input.mode,
      direction: 'outbound',
      label: input.label,
      conversationId: input.conversationId,
    }),
    recording: input.recording,
  });
  const stream = input.mode === 'human' ? await micStream(generation) : null;
  if (input.mode === 'human' && !stream) return;
  let startedId: string | null = null;
  try {
    const started = await deps.api.start(
      {
        channelId: input.channelId,
        contactId: input.contactId,
        mode: input.mode,
        ...(input.mode === 'ai' ? { program: input.program ?? null } : {}),
      },
      input.idempotencyKey,
    );
    startedId = started.callId;
    if (generation !== attempt) {
      for (const track of stream?.getTracks() ?? []) track.stop();
      await deps.api.hangup(started.callId).catch(() => undefined);
      return;
    }
    patch({ callId: started.callId });
    if (stream && (!started.mediaTicket || !started.wsPath || !started.expiresAt))
      throw new Error('Call audio unavailable');
    if (!stream || !started.mediaTicket || !started.wsPath || !started.expiresAt) {
      patch({ callId: started.callId, phase: 'ringing' });
      return;
    }
    await connectLeg(
      stream,
      {
        callId: started.callId,
        mediaTicket: started.mediaTicket,
        expiresAt: started.expiresAt,
        wsPath: started.wsPath,
      },
      generation,
    );
    if (generation === attempt && store().active?.phase === 'failed')
      await deps.api.hangup(started.callId).catch(() => undefined);
  } catch (err) {
    if (startedId) await deps.api.hangup(startedId).catch(() => undefined);
    for (const track of stream?.getTracks() ?? []) track.stop();
    if (generation === attempt) patch({ phase: 'failed', failure: callErrorText(err) });
  }
};

/**
 * CM — team calling: the microphone first, then the campaign's next contact for this agent
 * (a human call the server started for them), then its browser leg. Answers why to wait
 * when there is no contact to call now.
 */
export const placeTeamCall = async (input: {
  next: () => Promise<TeamNext>;
  hangup: (callId: string) => Promise<unknown>;
  recording: boolean;
}): Promise<TeamNext | null> => {
  if (isBusy()) return null;
  const generation = ++attempt;
  release();
  store().setActive({
    ...newActiveCall({
      mode: 'human',
      direction: 'outbound',
      label: 'Next customer',
      conversationId: null,
    }),
    recording: input.recording,
  });
  const stream = await micStream(generation);
  if (!stream) return null;
  let callId: string | null = null;
  try {
    const next = await input.next();
    if (next.kind === 'wait') {
      for (const track of stream.getTracks()) track.stop();
      if (generation === attempt) store().setActive(null);
      return next;
    }
    callId = next.callId;
    if (generation !== attempt) {
      for (const track of stream.getTracks()) track.stop();
      await input.hangup(callId).catch(() => undefined);
      return next;
    }
    patch({
      callId,
      transport: next.transport,
      label: next.contact.name ?? 'Customer',
    });
    await connectLeg(
      stream,
      {
        callId,
        mediaTicket: next.mediaTicket,
        expiresAt: next.expiresAt,
        wsPath: next.wsPath,
      },
      generation,
    );
    if (generation === attempt && store().active?.phase === 'failed')
      await input.hangup(callId).catch(() => undefined);
    return next;
  } catch (err) {
    for (const track of stream.getTracks()) track.stop();
    if (callId) await input.hangup(callId).catch(() => undefined);
    if (generation === attempt) patch({ phase: 'failed', failure: callErrorText(err) });
    throw err;
  }
};

/** Direct SIP call: microphone first, then a guarded call and its browser bridge. */
export const placePhoneCall = async (input: {
  contactId: string;
  callerNumberId: string;
  label: string;
  idempotencyKey: string;
  recording: boolean;
}): Promise<void> => {
  if (isBusy()) return;
  const generation = ++attempt;
  release();
  store().setActive({
    ...newActiveCall({
      mode: 'human',
      transport: 'sip',
      direction: 'outbound',
      label: input.label,
      conversationId: null,
    }),
    recording: input.recording,
  });
  const stream = await micStream(generation);
  if (!stream) return;
  let callId: string | null = null;
  try {
    const api = deps.phoneApi ?? callsApi;
    const body: StartCallInput = {
      contactId: input.contactId,
      callerNumberId: input.callerNumberId,
      mode: 'human',
    };
    const started = await api.start(body, input.idempotencyKey);
    callId = started.id;
    if (generation !== attempt) {
      for (const track of stream.getTracks()) track.stop();
      await deps.api.hangup(callId).catch(() => undefined);
      return;
    }
    patch({ callId });
    const ticket = await api.mediaTicket(callId);
    await connectLeg(stream, ticket, generation);
    if (generation === attempt && store().active?.phase === 'failed')
      await deps.api.hangup(callId).catch(() => undefined);
  } catch (err) {
    for (const track of stream.getTracks()) track.stop();
    if (callId) await deps.api.hangup(callId).catch(() => undefined);
    if (generation === attempt) patch({ phase: 'failed', failure: callErrorText(err) });
  }
};

/** Accept a ringing call: microphone → first-wins answer → media socket → Meta accept. */
export const answerCall = async (input: {
  callId: string;
  label: string;
  conversationId: string | null;
  recording: boolean;
  /** Phase 20: a phone call to one of the account's numbers (default WhatsApp). */
  transport?: 'whatsapp' | 'sip';
}): Promise<boolean> => {
  if (isBusy()) return false;
  const generation = ++attempt;
  release();
  const sip = input.transport === 'sip';
  store().setActive({
    ...newActiveCall({
      mode: 'human',
      direction: 'inbound',
      transport: sip ? 'sip' : 'whatsapp',
      label: input.label,
      conversationId: input.conversationId,
      callId: input.callId,
    }),
    recording: input.recording,
  });
  const stream = await micStream(generation);
  if (!stream) return false;
  try {
    const phone = deps.phoneApi ?? callsApi;
    const ticket =
      sip && phone.answer ? await phone.answer(input.callId) : await deps.api.answer(input.callId);
    if (generation !== attempt) {
      for (const track of stream.getTracks()) track.stop();
      await deps.api.hangup(input.callId).catch(() => undefined);
      return false;
    }
    await connectLeg(stream, ticket, generation);
    // taking over an AI call joins a call that is already talking (no new status event)
    const now = await deps.api.status(input.callId).catch(() => null);
    if (now && generation === attempt) onCallStatus(input.callId, now);
    return true;
  } catch (err) {
    for (const track of stream.getTracks()) track.stop();
    if (generation === attempt) patch({ phase: 'failed', failure: callErrorText(err) });
    return false;
  }
};

/** The media socket dropped while the call goes on: a new ticket, the same call. */
export const reconnectCall = async (): Promise<void> => {
  const call = store().active;
  if (!call?.callId || call.mode !== 'human' || call.network !== 'lost') return;
  const generation = ++attempt;
  patch({ phase: 'connecting', failure: null, network: 'good' });
  const stream = await micStream(generation);
  if (!stream) return;
  try {
    const ticket = await (
      call.transport === 'sip' ? (deps.phoneApi ?? callsApi) : deps.api
    ).mediaTicket(call.callId);
    await connectLeg(stream, ticket, generation);
    if (call.answeredAt && generation === attempt)
      patch({ phase: 'in_call', answeredAt: call.answeredAt });
  } catch (err) {
    for (const track of stream.getTracks()) track.stop();
    if (generation === attempt) patch({ phase: 'failed', failure: callErrorText(err) });
  }
};

export const declineCall = async (
  callId: string,
  transport: 'whatsapp' | 'sip' = 'whatsapp',
): Promise<void> => {
  const phone = deps.phoneApi ?? callsApi;
  await (
    transport === 'sip' && phone.decline ? phone.decline(callId) : deps.api.decline(callId)
  ).catch(() => undefined);
};

/** Supervisors: take an AI call over (ring yourself on the same call, then answer). */
export const takeOver = async (userId: string): Promise<void> => {
  const call = store().active;
  if (!call?.callId || call.mode !== 'ai') return;
  try {
    await deps.api.transfer(call.callId, userId);
  } catch (err) {
    patch({ failure: callErrorText(err) });
    return;
  }
  const label = call.label;
  const callId = call.callId;
  store().setActive(null);
  await answerCall({
    callId,
    label,
    conversationId: call.conversationId,
    recording: call.recording,
  });
};

export const hangupCall = async (): Promise<void> => {
  const call = store().active;
  if (!call) return;
  if (!call.callId) {
    clearCall();
    return;
  }
  patch({ phase: 'ending' });
  if (socket) {
    socket.hangup();
    return;
  }
  attempt += 1;
  release();
  if (call.callId) await deps.api.hangup(call.callId).catch(() => undefined);
};

export const setMuted = (muted: boolean): void => {
  engine?.setMuted(muted);
  socket?.mute(muted);
  patch({ muted });
};

export const setHeld = async (held: boolean): Promise<void> => {
  const call = store().active;
  if (!call?.callId) return;
  patch({ held });
  try {
    await (call.transport === 'sip' ? (deps.phoneApi ?? callsApi) : deps.api).hold(
      call.callId,
      held,
    );
  } catch (err) {
    patch({ held: !held, failure: callErrorText(err) });
  }
};

export const pressKey = (digit: string): void => socket?.dtmf(digit);

export const changeMicrophone = async (deviceId: string): Promise<void> => {
  await engine?.setInputDevice(deviceId);
};

/**
 * The account's WS events for the active call: AI calls have no media socket, and the
 * agent's socket of a WhatsApp call is the bridge leg (the session reports the
 * customer's call status on the account events, not on that socket).
 */
export const onCallStatus = (callId: string, status: string): void => {
  const call = store().active;
  if (call?.callId !== callId || call.phase === 'ended' || call.phase === 'failed') return;
  if (status === 'ringing' && call.phase !== 'in_call' && call.phase !== 'ending')
    patch({ phase: 'ringing' });
  if (status === 'in_progress' && call.phase !== 'in_call')
    patch({ phase: 'in_call', answeredAt: deps.now() });
};

export const onCallEnded = (
  callId: string,
  ended: {
    endReason: string | null;
    durationSec: number;
    error?: {
      code: string;
      metaCode: number | null;
      message: string;
      op?: string;
      /** WPC: `provider_*` = Pinnacle's answer, not Meta's. */
      type?: string | null;
    };
  },
): void => {
  const call = store().active;
  if (call?.callId !== callId) return;
  const summary = {
    reason: ended.endReason ?? 'ended',
    durationSec: ended.durationSec,
    error: ended.error,
  };
  attempt += 1;
  endedByServer = true;
  release();
  patch({ phase: 'ended', ended: summary });
  if (ended.error)
    patch({
      failure:
        metaErrorText({
          metaCode: ended.error.metaCode ?? undefined,
          message: ended.error.message,
          op: ended.error.op,
          type: ended.error.type ?? undefined,
        }) ?? ended.error.message,
    });
};

/** Closes the bar after the call ended. */
export const clearCall = (): void => {
  attempt += 1;
  release();
  store().setActive(null);
};

export const isBusy = (): boolean => {
  const call = store().active;
  return Boolean(call && call.phase !== 'ended' && call.phase !== 'failed');
};
