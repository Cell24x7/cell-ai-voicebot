import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { agentsApi } from '@/services/api/agents';
import { ApiError } from '@/services/api/errors';
import { flowsApi } from '@/services/api/flows';
import { teamApi } from '@/services/api/team';
import { whatsappCallingApi } from '@/services/api/whatsapp-calling';
import { signInAs } from '@/test/auth';
import { fakeCallingSettings } from '@/test/calls-wa';
import { renderWithProviders } from '@/test/render';

import { metaErrorText } from './meta-error';
import { CallingSection } from './settings/CallingSection';

/** WPC: a managed number's calls over Pinnacle — panel texts, errors and checks. */

vi.mock('@/services/api/whatsapp-calling', () => ({
  whatsappCallingApi: {
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    syncSettings: vi.fn(),
    readiness: vi.fn(),
    diagnose: vi.fn(),
  },
}));
vi.mock('@/services/api/flows', () => ({ flowsApi: { list: vi.fn() } }));
vi.mock('@/services/api/agents', () => ({ agentsApi: { list: vi.fn() } }));
vi.mock('@/services/api/team', () => ({ teamApi: { list: vi.fn() } }));
const api = vi.mocked(whatsappCallingApi);
const empty = {
  success: true as const,
  data: [],
  meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
};

const pinnacleReadiness = (partnerOk: boolean) => ({
  ready: partnerOk,
  items: [
    { key: 'cloud_api' as const, ok: true, detail: 'Cloud API number', fix: null },
    {
      key: 'partner_calling' as const,
      ok: partnerOk,
      detail: partnerOk
        ? 'Calls via Pinnacle (partner API)'
        : 'Pinnacle refused calling: Voice off',
      fix: partnerOk
        ? null
        : 'Ask Pinnacle to enable WhatsApp Voice for this number, then Read again.',
    },
    {
      key: 'meta_direct' as const,
      ok: null,
      detail: 'Optional: calls via Meta direct (not needed)',
      fix: null,
    },
  ],
});

const show = () =>
  renderWithProviders({ routes: [{ path: '/', element: <CallingSection channelId="wa1" /> }] });
const section = async () => {
  const s = screen.getByRole('region', { name: 'Calling' });
  await within(s).findByText(/Calling (on|off|unavailable)/);
  return s;
};

beforeEach(() => {
  signInAs('owner');
  api.getSettings.mockResolvedValue(
    fakeCallingSettings({ status: 'disabled', settingsSource: 'partner_write' }),
  );
  api.readiness.mockResolvedValue(pinnacleReadiness(true));
  vi.mocked(flowsApi.list).mockResolvedValue(empty);
  vi.mocked(agentsApi.list).mockResolvedValue(empty);
  vi.mocked(teamApi.list).mockResolvedValue(empty);
});
afterEach(() => vi.clearAllMocks());

describe('calls via Pinnacle (WPC)', () => {
  it('says the settings were set here (Pinnacle cannot report them); readiness names Pinnacle', async () => {
    show();
    const s = await section();
    expect(within(s).getByText(/Set from here/)).toBeInTheDocument();
    expect(within(s).getByText(/Pinnacle can't report call settings/)).toBeInTheDocument();
    const list = await within(s).findByRole('region', { name: 'Calling readiness' });
    expect(
      within(list).getByText(/Calls via Pinnacle: Calls via Pinnacle \(partner API\)/),
    ).toBeInTheDocument();
    expect(within(list).getByText(/Calls via Meta direct \(optional\)/)).toBeInTheDocument();
    expect(within(s).getByRole('switch', { name: 'WhatsApp calling' })).toBeEnabled();
  });

  it("turning calling on: Pinnacle's refusal shows its own words", async () => {
    api.updateSettings.mockRejectedValue(
      new ApiError({
        status: 502,
        code: 'WA_PARTNER_CALLING_FAILED',
        message: 'Pinnacle refused the calling change.',
        kind: 'http',
        details: [{ path: 'calling', message: 'Voice not enabled for …3210' }],
      }),
    );
    show();
    const s = await section();
    await userEvent.click(within(s).getByRole('switch', { name: 'WhatsApp calling' }));
    const dialog = await screen.findByRole('dialog', { name: 'Turn on WhatsApp calling?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    expect(
      await within(s).findByText(
        'Pinnacle refused the calling change. Pinnacle: Voice not enabled for …3210',
      ),
    ).toBeInTheDocument();
  });

  it("turning calling on: Meta's own code and words (relayed by Pinnacle), not just a generic line", async () => {
    api.updateSettings.mockRejectedValue(
      new ApiError({
        status: 502,
        code: 'META_API_ERROR',
        message: 'Meta returned an error.',
        kind: 'http',
        details: [
          {
            path: 'meta',
            message: 'Invalid parameter call_hours',
            metaCode: 100,
            op: 'settings.update',
          },
        ],
      }),
    );
    show();
    const s = await section();
    await userEvent.click(within(s).getByRole('switch', { name: 'WhatsApp calling' }));
    const dialog = await screen.findByRole('dialog', { name: 'Turn on WhatsApp calling?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    expect(
      await within(s).findByText(/Meta 100 \(settings.update\): Invalid parameter call_hours/),
    ).toBeInTheDocument();
  });

  it('Read again refreshes the readiness checklist too', async () => {
    api.syncSettings.mockResolvedValue(
      fakeCallingSettings({ status: 'disabled', settingsSource: 'partner_write' }),
    );
    show();
    const s = await section();
    await waitFor(() => expect(api.readiness).toHaveBeenCalledTimes(1));
    await userEvent.click(within(s).getByRole('button', { name: 'Read again' }));
    await waitFor(() => expect(api.readiness).toHaveBeenCalledTimes(2));
  });

  it('Pinnacle refused calling: what to do, its words, and the blocking readiness item', async () => {
    api.getSettings.mockResolvedValue(
      fakeCallingSettings({
        status: 'unavailable',
        unavailableReason: 'provider_unsupported',
        settingsSource: 'partner_write',
        lastError: 'Pinnacle refused calling on this number: Voice off',
      }),
    );
    api.readiness.mockResolvedValue(pinnacleReadiness(false));
    show();
    const s = await section();
    expect(within(s).getByText(/Ask Pinnacle to enable WhatsApp Voice for it/)).toBeInTheDocument();
    expect(
      within(s).getByText(/Pinnacle refused calling on this number: Voice off/),
    ).toBeInTheDocument();
    expect(within(s).queryByText(/Meta direct\)" in Number details/)).not.toBeInTheDocument();
    const list = await within(s).findByRole('region', { name: 'Calling readiness' });
    expect(within(list).getByText(/Whatsapp Voice|WhatsApp Voice/)).toBeInTheDocument();
  });

  it('Test calling API on Pinnacle: real steps, information-only steps, HTTP status', async () => {
    api.diagnose.mockResolvedValue({
      channelId: 'wa1',
      checkedAt: '2026-12-03T10:00:00.000Z',
      steps: [
        {
          key: 'token',
          ok: true,
          detail: 'Pinnacle API key valid.',
          metaCode: null,
          httpStatus: null,
        },
        {
          key: 'phone',
          ok: null,
          detail: 'Number facts come from the partner sync (Sync now).',
          metaCode: null,
          httpStatus: null,
        },
        {
          key: 'webhook',
          ok: true,
          detail: 'Pinnacle sends this number’s events (incl. calls) to us.',
          metaCode: null,
          httpStatus: null,
        },
        {
          key: 'send',
          ok: false,
          detail: 'Pinnacle has no calls API for this number: Not Found',
          metaCode: null,
          httpStatus: 404,
        },
      ],
    });
    show();
    const s = await section();
    await userEvent.click(within(s).getByRole('button', { name: 'Test calling API' }));
    const dialog = await screen.findByRole('dialog', { name: 'Test calling API' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Run checks' }));
    expect(
      await within(dialog).findByText(/Pinnacle API key: Pinnacle API key valid/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Number facts: Number facts come from the partner sync/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Pinnacle calls API: Pinnacle has no calls API for this number: Not Found \(HTTP 404\)/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/Meta access \(token\)/)).not.toBeInTheDocument();
    await waitFor(() => expect(api.diagnose).toHaveBeenCalledWith('wa1', {}));
  });
});

describe('call errors from Pinnacle (WPC)', () => {
  it('are labelled Pinnacle and never get the Meta App Review hint', () => {
    expect(
      metaErrorText({
        type: 'provider_error',
        op: 'calls.accept',
        message: 'Call not allowed by partner',
      }),
    ).toBe('Pinnacle (calls.accept): Call not allowed by partner');
    expect(
      metaErrorText({ type: 'provider_error', metaCode: 10, message: 'No permission' }),
    ).not.toContain('App Review');
  });
});
