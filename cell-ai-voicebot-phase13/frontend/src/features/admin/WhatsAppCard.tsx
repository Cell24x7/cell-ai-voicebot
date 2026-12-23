import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enqueueSnackbar } from 'notistack';
import { useState } from 'react';

import { useConfirm } from '@/components/confirm-context';
import { DataTable } from '@/components/DataTable';
import { RelativeTime } from '@/components/RelativeTime';
import { whatsappKeys } from '@/features/whatsapp/keys';
import {
  CHANNEL_STATUS_LABELS,
  channelStatusColor,
  QUALITY_LABELS,
  whatsappErrorMessage,
} from '@/features/whatsapp/labels';
import { BusinessProfileSection } from '@/features/whatsapp/numbers/BusinessProfileSection';
import { WebhookChip, WebhookFixButton } from '@/features/whatsapp/numbers/WebhookCheck';
import {
  adminWhatsappApi,
  type ManagedCreditLine,
  type ManualConnectInput,
} from '@/services/api/admin-whatsapp';
import { toApiError } from '@/services/api/errors';
import type {
  AdminAccountDetail,
  AdminWhatsAppChannelRow,
  WhatsAppMetaPayer,
  WhatsAppQuality,
} from '@/services/api/types';

import { JOINT_ROW_TEXTS, jointChipColor, jointChipLabel } from './joint-texts';
import { adminKeys } from './keys';
import { ManagedNumberDialog } from './ManagedNumberDialog';
import { PartnerApiPanel } from './partner-api/PartnerApiPanel';
import { MANAGED_TEXTS } from './whatsapp-texts';

const DAY_MS = 86_400_000;

/** PN: replace the partner API key of a managed number. */
function ReplaceKeyDialog({
  row,
  onClose,
  onDone,
}: {
  row: AdminWhatsAppChannelRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [apiKey, setApiKey] = useState('');
  const replace = useMutation({
    mutationFn: () => adminWhatsappApi.replaceManagedKey(row.id, apiKey),
    meta: { silent: true },
    onSuccess: () => {
      setApiKey('');
      enqueueSnackbar('API key replaced', { variant: 'success' });
      onDone();
    },
  });
  const ready = apiKey.length >= 8 && !/\s/.test(apiKey);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="wa-key-title">
      <DialogTitle id="wa-key-title">Replace API key — {row.label}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {replace.error && (
            <Alert severity="error">{whatsappErrorMessage(toApiError(replace.error))}</Alert>
          )}
          <TextField
            label="New API key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value.trim())}
            helperText="From the partner panel: Admin → Manage API Keys."
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!ready || replace.isPending}
          onClick={() => replace.mutate()}
        >
          Replace key
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** PN: partner details and actions of a managed number (superadmin). */
function ManagedDetails({
  row,
  accountId,
  onReplaceKey,
  onChanged,
}: {
  row: AdminWhatsAppChannelRow;
  accountId: string;
  onReplaceKey: () => void;
  onChanged: () => void;
}) {
  const confirm = useConfirm();
  const [partnerOpen, setPartnerOpen] = useState(false);
  const fail = (err: unknown) =>
    enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' });
  const reset = useMutation({
    mutationFn: () => adminWhatsappApi.resetManagedWebhook(row.id),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Webhook set again at the partner', { variant: 'success' });
      onChanged();
    },
    onError: fail,
  });
  const credit = useMutation({
    mutationFn: (status: ManagedCreditLine) =>
      adminWhatsappApi.setManagedCreditLine(row.id, status),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Credit line updated', { variant: 'success' });
      onChanged();
    },
    onError: fail,
  });
  const p = row.pinnacle;
  const lowAt = p?.lastBalanceErrorAt ? new Date(p.lastBalanceErrorAt).getTime() : 0;
  // eslint-disable-next-line react-hooks/purity -- a display-only "recent" check
  const lowRecently = lowAt > 0 && Date.now() - lowAt < DAY_MS;
  const active = row.creditLineStatus === 'partner_active';
  const onCredit = async (next: ManagedCreditLine) => {
    if (next === 'partner_active') {
      const ok = await confirm({
        title: 'Credit line active?',
        message: MANAGED_TEXTS.activeConfirm,
        confirmText: 'It is active',
      });
      if (!ok) return;
    }
    credit.mutate(next);
  };
  return (
    <Stack spacing={0.5} sx={{ py: 0.5 }}>
      <Typography variant="caption" color="text.secondary">
        Key ••••{p?.keyLast4 ?? '????'} · Webhook set <RelativeTime value={p?.webhookSetAt} /> ·
        Last checked <RelativeTime value={p?.keyCheckedAt} />
      </Typography>
      {lowRecently && (
        <Typography variant="caption" color="error">
          {MANAGED_TEXTS.balanceLow} — <RelativeTime value={p?.lastBalanceErrorAt} />
        </Typography>
      )}
      {row.status !== 'disconnected' && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
          <Button size="small" onClick={onReplaceKey}>
            Replace API key
          </Button>
          {/* PIN: the partner API reference with this number's key (superadmins) */}
          <Button size="small" onClick={() => setPartnerOpen(true)}>
            Partner API
          </Button>
          <Button size="small" disabled={reset.isPending} onClick={() => reset.mutate()}>
            Reset webhook
          </Button>
          <Button
            size="small"
            disabled={credit.isPending}
            onClick={() => void onCredit(active ? 'partner_pending' : 'partner_active')}
          >
            {active ? 'Credit line: set to Requested' : 'Credit line: set to Active'}
          </Button>
        </Stack>
      )}
      <Dialog
        open={partnerOpen}
        onClose={() => setPartnerOpen(false)}
        fullWidth
        maxWidth="md"
        aria-label="Partner API (Pinnacle)"
      >
        <DialogTitle>Partner API (Pinnacle) — {row.label}</DialogTitle>
        <DialogContent>
          {partnerOpen && (
            <PartnerApiPanel scope={{ kind: 'admin', accountId }} channelId={row.id} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPartnerOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

/** Superadmin: the name in this app and the WhatsApp business profile of any number. */
function EditNumberDialog({
  row,
  onClose,
  onDone,
}: {
  row: AdminWhatsAppChannelRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [label, setLabel] = useState(row.label);
  const rename = useMutation({
    mutationFn: () => adminWhatsappApi.renameChannel(row.id, label.trim()),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Number renamed', { variant: 'success' });
      onDone();
    },
  });
  const trimmed = label.trim();
  const live = row.status === 'connected' || row.status === 'restricted';
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="wa-edit-title">
      <DialogTitle id="wa-edit-title">
        Edit number — {row.displayPhoneNumber ?? row.label}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Stack spacing={1} component="section" aria-label="Number name">
            {rename.error && (
              <Alert severity="error">{whatsappErrorMessage(toApiError(rename.error))}</Alert>
            )}
            <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
              <TextField
                size="small"
                fullWidth
                label="Name in this app"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                error={trimmed.length === 0 || trimmed.length > 60}
                helperText={
                  trimmed.length === 0
                    ? 'Enter a name'
                    : trimmed.length > 60
                      ? 'At most 60 characters'
                      : 'Shown on the number card, inbox and reports'
                }
              />
              <Button
                variant="contained"
                disabled={
                  trimmed.length === 0 ||
                  trimmed.length > 60 ||
                  trimmed === row.label ||
                  rename.isPending
                }
                onClick={() => rename.mutate()}
              >
                Save name
              </Button>
            </Stack>
            {row.verifiedName && (
              <Typography variant="caption" color="text.secondary">
                Display name on WhatsApp: {row.verifiedName} — Meta reviews it; it can't be changed
                here.
              </Typography>
            )}
          </Stack>
          {live ? (
            <BusinessProfileSection channelId={row.id} admin />
          ) : (
            <Alert severity="info">
              The business profile can be edited while the number is connected.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Superadmin: delete any number — an active one is disconnected first; history stays. */
function DeleteNumberAction({ row, onDone }: { row: AdminWhatsAppChannelRow; onDone: () => void }) {
  const confirm = useConfirm();
  const remove = useMutation({
    mutationFn: () => adminWhatsappApi.deleteChannel(row.id),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Number deleted', { variant: 'success' });
      onDone();
    },
    onError: (err) => enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' }),
  });
  const onClick = async () => {
    const active = row.status !== 'disconnected';
    const ok = await confirm({
      title: `Delete ${row.label}?`,
      message: `${
        active
          ? 'It is disconnected first: the number keeps working on WhatsApp, but this app stops sending and receiving on it. '
          : ''
      }It leaves the account's list and this one. Its chats, calls and reports stay. Connecting the same number again brings it back.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) remove.mutate();
  };
  return (
    <Button size="small" color="error" disabled={remove.isPending} onClick={() => void onClick()}>
      Delete
    </Button>
  );
}

/** JS: a Meta-direct number on the Pinnacle Joint Solution credit line. */
const isJoint = (row: AdminWhatsAppChannelRow): boolean => row.creditLineVia === 'pinnacle_joint';

/** JS: chip, relayed / shared times and the partner's words of a joint credit line row. */
function JointCreditLineInfo({ row }: { row: AdminWhatsAppChannelRow }) {
  return (
    <Stack spacing={0.5} aria-label="Joint credit line">
      <Chip
        size="small"
        color={jointChipColor(row.creditLineStatus)}
        label={`Joint credit line: ${jointChipLabel(row.creditLineStatus)}`}
        sx={{ alignSelf: 'flex-start' }}
      />
      <Typography variant="caption" color="text.secondary">
        Relayed <RelativeTime value={row.creditLineRelayedAt} /> · Shared{' '}
        <RelativeTime value={row.creditLineSharedAt} />
      </Typography>
      {row.creditLineStatus === 'suspended' && (
        <Typography variant="caption" color="warning.main">
          Paused <RelativeTime value={row.creditLineSuspendedAt} />
          {row.creditLineSuspendReason ? ` — ${row.creditLineSuspendReason}` : ''}
        </Typography>
      )}
      {row.creditLineError && (
        <Typography variant="caption" color="error">
          {row.creditLineError}
        </Typography>
      )}
    </Stack>
  );
}

/** JS: superadmin pauses billing (sends refused); the line stays at Meta. */
function PauseBillingDialog({
  row,
  onClose,
  onDone,
}: {
  row: AdminWhatsAppChannelRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const pause = useMutation({
    mutationFn: () => adminWhatsappApi.disableJointCreditLine(row.id, reason.trim()),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Billing paused', { variant: 'success' });
      onDone();
    },
  });
  const trimmed = reason.trim();
  const tooLong = trimmed.length > 200;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="wa-pause-title">
      <DialogTitle id="wa-pause-title">Pause billing — {row.label}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Alert severity="warning">{JOINT_ROW_TEXTS.pauseNote}</Alert>
          {pause.error && (
            <Alert severity="error">{whatsappErrorMessage(toApiError(pause.error))}</Alert>
          )}
          <TextField
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={2}
            error={tooLong}
            helperText={tooLong ? 'At most 200 characters' : '3–200 characters'}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          color="warning"
          variant="contained"
          disabled={trimmed.length < 3 || tooLong || pause.isPending}
          onClick={() => pause.mutate()}
        >
          Pause billing
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** JS: Share now / Pause billing / Resume billing of a joint credit line row. */
function JointCreditLineActions({
  row,
  onPause,
  onDone,
}: {
  row: AdminWhatsAppChannelRow;
  onPause: () => void;
  onDone: () => void;
}) {
  const confirm = useConfirm();
  const fail = (err: unknown) =>
    enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' });
  const share = useMutation({
    mutationFn: () => adminWhatsappApi.shareJointCreditLine(row.id),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Credit line shared', { variant: 'success' });
      onDone();
    },
    onError: fail,
  });
  const resume = useMutation({
    mutationFn: () => adminWhatsappApi.enableJointCreditLine(row.id),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Billing resumed', { variant: 'success' });
      onDone();
    },
    onError: fail,
  });
  const busy = share.isPending || resume.isPending;
  const status = row.creditLineStatus;
  const onShare = async () => {
    const ok = await confirm({
      title: 'Share the credit line now?',
      message: JOINT_ROW_TEXTS.shareConfirm,
      confirmText: 'Share now',
    });
    if (ok) share.mutate();
  };
  const onResume = async () => {
    const ok = await confirm({
      title: `Resume billing of ${row.label}?`,
      message: JOINT_ROW_TEXTS.resumeConfirm,
      confirmText: 'Resume billing',
    });
    if (ok) resume.mutate();
  };
  return (
    <>
      {(status === 'pending_share' || status === 'failed') && (
        <Button size="small" disabled={busy} onClick={() => void onShare()}>
          Share now
        </Button>
      )}
      {status === 'suspended' ? (
        <Button size="small" disabled={busy} onClick={() => void onResume()}>
          Resume billing
        </Button>
      ) : (
        <Button size="small" color="warning" disabled={busy} onClick={onPause}>
          Pause billing
        </Button>
      )}
    </>
  );
}

const PAYER_LABELS: Record<WhatsAppMetaPayer, string> = {
  platform: 'Platform credit line',
  customer: 'Customer pays Meta',
};

function DisconnectDialog({
  row,
  onClose,
  onDone,
}: {
  row: AdminWhatsAppChannelRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const disconnect = useMutation({
    mutationFn: () => adminWhatsappApi.disconnect(row.id, reason.trim()),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Number disconnected — the account owners were told why', {
        variant: 'success',
      });
      onDone();
    },
  });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="wa-force-title">
      <DialogTitle id="wa-force-title">Force disconnect {row.label}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {disconnect.error && (
            <Alert severity="error">{whatsappErrorMessage(toApiError(disconnect.error))}</Alert>
          )}
          <TextField
            label="Reason (sent to the account owners)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={2}
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          color="error"
          variant="contained"
          disabled={reason.trim().length < 3 || disconnect.isPending}
          onClick={() => disconnect.mutate()}
        >
          Disconnect
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ConfirmCreditLineAction({
  row,
  onDone,
}: {
  row: AdminWhatsAppChannelRow;
  onDone: () => void;
}) {
  const confirm = useConfirm();
  const mutation = useMutation({
    mutationFn: () => adminWhatsappApi.confirmCreditLine(row.id),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Platform credit line marked active by admin', { variant: 'success' });
      onDone();
    },
    onError: (err) => enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' }),
  });
  const run = async () => {
    const ok = await confirm({
      title: 'Confirm platform credit line',
      message: `Confirm that the platform credit line is attached in Meta Business Settings to this exact WhatsApp number (${row.displayPhoneNumber ?? row.label}) and its WABA. Cell24x7 will trust this confirmation and mark billing active; it will not make another Meta attachment call.`,
      confirmText: 'Yes, it is attached',
    });
    if (ok) mutation.mutate();
  };
  return (
    <Button size="small" disabled={mutation.isPending} onClick={() => void run()}>
      Confirm credit line active
    </Button>
  );
}

function ManualConnectDialog({
  accountId,
  onClose,
  onDone,
}: {
  accountId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [form, setForm] = useState<ManualConnectInput>({
    wabaId: '',
    phoneNumberId: '',
    accessToken: '',
  });
  const connect = useMutation({
    mutationFn: () => adminWhatsappApi.manualConnect(accountId, form),
    meta: { silent: true },
    onSuccess: (r) => {
      setForm((f) => ({ ...f, accessToken: '' }));
      enqueueSnackbar(
        r.outcome === 'connected'
          ? 'Number connected'
          : `Saved — ${r.channel.statusReason?.message ?? 'needs attention'}`,
        { variant: r.outcome === 'connected' ? 'success' : 'warning' },
      );
      onDone();
    },
  });
  const ready =
    /^\S+$/.test(form.wabaId) && /^\S+$/.test(form.phoneNumberId) && form.accessToken.length >= 20;
  const set = (k: keyof ManualConnectInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value.trim() }));
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="wa-manual-title">
      <DialogTitle id="wa-manual-title">Manual connect</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Alert severity="info">
            For the platform&apos;s own test number: a System User token with access to the WhatsApp
            account. The token is stored encrypted and never shown again.
          </Alert>
          {connect.error && (
            <Alert severity="error">{whatsappErrorMessage(toApiError(connect.error))}</Alert>
          )}
          <TextField
            label="WhatsApp account id (WABA id)"
            value={form.wabaId}
            onChange={set('wabaId')}
          />
          <TextField
            label="Phone number id"
            value={form.phoneNumberId}
            onChange={set('phoneNumberId')}
          />
          <TextField
            label="Access token"
            type="password"
            autoComplete="off"
            value={form.accessToken}
            onChange={set('accessToken')}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!ready || connect.isPending}
          onClick={() => connect.mutate()}
        >
          Connect
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Superadmin account detail: WhatsApp numbers, force disconnect, manual connect, managed numbers (PN). */
export function WhatsAppCard({ detail }: { detail: AdminAccountDetail }) {
  const id = detail.account.id;
  const queryClient = useQueryClient();
  const [force, setForce] = useState<AdminWhatsAppChannelRow | null>(null);
  const [edit, setEdit] = useState<AdminWhatsAppChannelRow | null>(null);
  const [manual, setManual] = useState(false);
  const [managed, setManaged] = useState(false);
  const [keyFor, setKeyFor] = useState<AdminWhatsAppChannelRow | null>(null);
  const [pauseFor, setPauseFor] = useState<AdminWhatsAppChannelRow | null>(null);
  // PN: managed numbers only when the server has the partner API on
  const status = useQuery({
    queryKey: whatsappKeys.adminStatus,
    queryFn: adminWhatsappApi.status,
    meta: { silent: true },
  });
  const pinnacleOn = status.data?.pinnacle.enabled === true;
  const refresh = () => void queryClient.invalidateQueries({ queryKey: adminKeys.account(id) });
  return (
    <Card variant="outlined" component="section" aria-label="WhatsApp">
      <CardContent>
        <Stack
          direction="row"
          sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}
        >
          <Typography variant="subtitle1" component="h2">
            WhatsApp
          </Typography>
          <Stack direction="row" spacing={1}>
            {pinnacleOn && (
              <Button size="small" onClick={() => setManaged(true)}>
                {MANAGED_TEXTS.add}
              </Button>
            )}
            <Button size="small" onClick={() => setManual(true)}>
              Manual connect
            </Button>
          </Stack>
        </Stack>
        <DataTable
          aria-label="WhatsApp numbers"
          columns={[
            {
              key: 'label',
              header: 'Number',
              render: (r) => (
                <Stack spacing={0.5}>
                  <span>
                    {r.label} · {r.displayPhoneNumber ?? '—'}
                    {r.managed && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="info"
                        label="Managed"
                        sx={{ ml: 1 }}
                      />
                    )}
                  </span>
                  {r.managed && (
                    <ManagedDetails
                      row={r}
                      accountId={id}
                      onReplaceKey={() => setKeyFor(r)}
                      onChanged={refresh}
                    />
                  )}
                </Stack>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                  <Chip
                    size="small"
                    color={channelStatusColor(r.status)}
                    label={CHANNEL_STATUS_LABELS[r.status]}
                  />
                  {r.webhookStatus && r.status !== 'disconnected' && (
                    <WebhookChip
                      check={{
                        status: r.webhookStatus,
                        appSubscribed: null,
                        missingFields: [],
                        checkedAt: null,
                        fixedAt: null,
                        error: null,
                      }}
                    />
                  )}
                </Stack>
              ),
            },
            {
              key: 'quality',
              header: 'Quality',
              render: (r) => QUALITY_LABELS[r.qualityRating as WhatsAppQuality],
            },
            {
              key: 'payer',
              header: 'Meta billed to',
              render: (r) => (
                <Stack spacing={0.5}>
                  <span>
                    {r.managed
                      ? `Partner credit line (${r.creditLineStatus === 'partner_active' ? 'active' : 'requested'})`
                      : `${PAYER_LABELS[r.metaPayer]} (${r.creditLineStatus.replace('_', ' ')})`}
                  </span>
                  {r.creditLineAdminConfirmedAt && (
                    <Chip size="small" color="success" label="Admin confirmed in Meta" />
                  )}
                  {isJoint(r) && <JointCreditLineInfo row={r} />}
                </Stack>
              ),
            },
            {
              key: 'actions',
              header: '',
              render: (r) => (
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                  <Button size="small" onClick={() => setEdit(r)}>
                    Edit
                  </Button>
                  {r.status !== 'disconnected' && (
                    <>
                      {!r.managed &&
                        r.provider === 'meta' &&
                        r.metaPayer === 'platform' &&
                        r.creditLineStatus === 'failed' &&
                        r.statusReasonStep === 'billing' &&
                        !r.creditLineAdminConfirmedAt &&
                        !isJoint(r) && <ConfirmCreditLineAction row={r} onDone={refresh} />}
                      {isJoint(r) && (
                        <JointCreditLineActions
                          row={r}
                          onPause={() => setPauseFor(r)}
                          onDone={refresh}
                        />
                      )}
                      {!r.managed && (
                        <WebhookFixButton
                          run={() => adminWhatsappApi.fixChannelWebhook(r.id)}
                          invalidate={[adminKeys.account(id)]}
                        />
                      )}
                      <Button size="small" color="error" onClick={() => setForce(r)}>
                        Force disconnect
                      </Button>
                    </>
                  )}
                  <DeleteNumberAction row={r} onDone={refresh} />
                </Stack>
              ),
            },
          ]}
          rows={detail.whatsappChannels}
          getRowId={(r) => r.id}
          emptyTitle="No WhatsApp numbers"
        />
      </CardContent>
      {edit && (
        <EditNumberDialog
          row={edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            refresh();
          }}
        />
      )}
      {force && (
        <DisconnectDialog
          row={force}
          onClose={() => setForce(null)}
          onDone={() => {
            setForce(null);
            refresh();
          }}
        />
      )}
      {managed && (
        <ManagedNumberDialog
          accountId={id}
          onClose={() => setManaged(false)}
          onDone={() => {
            setManaged(false);
            refresh();
          }}
        />
      )}
      {pauseFor && (
        <PauseBillingDialog
          row={pauseFor}
          onClose={() => setPauseFor(null)}
          onDone={() => {
            setPauseFor(null);
            refresh();
          }}
        />
      )}
      {keyFor && (
        <ReplaceKeyDialog
          row={keyFor}
          onClose={() => setKeyFor(null)}
          onDone={() => {
            setKeyFor(null);
            refresh();
          }}
        />
      )}
      {manual && (
        <ManualConnectDialog
          accountId={id}
          onClose={() => setManual(false)}
          onDone={() => {
            setManual(false);
            refresh();
          }}
        />
      )}
    </Card>
  );
}
