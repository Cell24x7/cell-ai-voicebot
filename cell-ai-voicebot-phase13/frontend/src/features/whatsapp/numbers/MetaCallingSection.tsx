import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { enqueueSnackbar } from 'notistack';
import { useState } from 'react';

import { RelativeTime } from '@/components/RelativeTime';
import { useCanActAsOwner, usePermission } from '@/features/auth/hooks';
import { callingKeys } from '@/features/whatsapp-calling/keys';
import { toApiError } from '@/services/api/errors';
import type {
  MetaCallingMode,
  MetaCallingResult,
  WhatsAppChannel,
  WhatsAppConfig,
} from '@/services/api/types';

import { whatsappErrorMessage } from '../labels';
import { useCheckMetaCalling, useDisableMetaCalling } from '../queries';

import {
  META_CALLING_METHOD_LABELS,
  META_CALLING_STATUS_LABELS,
  META_DIRECT_OPTIONAL_EXPLAIN,
  META_EVENTS_EXPLAIN,
  META_EVENTS_STATUS_LABELS,
  PARTNER_CALLING_EXPLAIN,
} from './meta-calling-texts';
import { MetaCallingDialog, MetaCallingSteps } from './MetaCallingDialog';
import { WebhookChip } from './WebhookCheck';

/**
 * PMC / WPC: Number details → calls of a managed (partner) number. By default the calls run
 * over Pinnacle (WPC); Meta direct is an optional block (**Calling on karo (Meta direct)**).
 * On → status, webhook, **Check / Fix**, **Calling off** (back to Pinnacle).
 */
export function MetaCallingSection({
  channel,
  config,
}: {
  channel: WhatsAppChannel;
  config: WhatsAppConfig;
}) {
  const canEdit = usePermission('whatsapp.manage');
  const actsAsOwner = useCanActAsOwner();
  const canManage = canEdit && actsAsOwner;
  const client = useQueryClient();
  const [open, setOpen] = useState<MetaCallingMode | null>(null);
  const [offOpen, setOffOpen] = useState(false);
  const [turnOff, setTurnOff] = useState(false);
  const [checked, setChecked] = useState<MetaCallingResult | null>(null);
  const [showOptional, setShowOptional] = useState(false);
  const check = useCheckMetaCalling();
  const disable = useDisableMetaCalling();
  const m = channel.metaCalling;
  // WCE: our Meta app only receives the call events; actions stay on Pinnacle
  const events = m.mode === 'events';

  const refreshCalling = () => {
    void client.invalidateQueries({ queryKey: callingKeys.settings(channel.id) });
    void client.invalidateQueries({ queryKey: callingKeys.readiness(channel.id) });
  };

  const runCheck = async () => {
    try {
      setChecked(await check.mutateAsync(channel.id));
    } catch (err) {
      enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' });
    } finally {
      refreshCalling();
    }
  };

  const off = async () => {
    try {
      await disable.mutateAsync({ id: channel.id, turnOffAtWhatsApp: events ? false : turnOff });
      enqueueSnackbar(
        events
          ? 'Meta se call events band — calls Pinnacle se chalti rahengi.'
          : 'Meta direct off — calls ab Pinnacle se chalengi (Calling section se ON karo).',
        {
          variant: 'success',
        },
      );
      setOffOpen(false);
    } catch (err) {
      enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' });
    } finally {
      refreshCalling();
    }
  };

  return (
    <Stack spacing={1} aria-label="Calls via Meta direct" role="region">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2">
          {m.status === 'off'
            ? 'Calls on this number'
            : events
              ? 'Call events via Meta direct'
              : 'Calls via Meta direct'}
        </Typography>
        <Chip
          size="small"
          variant="outlined"
          color={m.status === 'on' ? 'success' : m.status === 'error' ? 'error' : 'default'}
          label={(events ? META_EVENTS_STATUS_LABELS : META_CALLING_STATUS_LABELS)[m.status]}
        />
        {m.status !== 'off' && <WebhookChip check={m.webhookCheck} />}
      </Stack>
      {m.status === 'off' && (
        <Typography variant="body2" color="text.secondary">
          {PARTNER_CALLING_EXPLAIN}
        </Typography>
      )}
      {events && m.status !== 'off' && (
        <Typography variant="body2" color="text.secondary">
          Call events Meta se seedhe aate hain; Accept / Call / settings Pinnacle ki API key se.
        </Typography>
      )}
      {m.status === 'error' && m.error && (
        <Alert severity="error">
          {m.error.message}
          {m.error.step ? ` (step: ${m.error.step})` : ''}
        </Alert>
      )}
      {m.status !== 'off' && (
        <Typography variant="body2" color="text.secondary">
          {m.method ? META_CALLING_METHOD_LABELS[m.method] : ''}
          {m.tokenLast4 ? ` · token …${m.tokenLast4}` : ''}
          {m.tokenExpiresAt ? ' · expires ' : ''}
          {m.tokenExpiresAt && <RelativeTime value={m.tokenExpiresAt} />}
          {m.checkedAt ? ' · checked ' : ''}
          {m.checkedAt && <RelativeTime value={m.checkedAt} />}
        </Typography>
      )}
      {checked && <MetaCallingSteps steps={checked.steps} />}
      {canManage && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
          {m.status === 'error' && (
            <Button
              size="small"
              variant="contained"
              onClick={() => setOpen(events ? 'events' : 'calls')}
            >
              {events ? 'Call events Meta se lo' : 'Calling on karo (Meta direct)'}
            </Button>
          )}
          {m.status === 'off' && (
            <Button size="small" variant="outlined" onClick={() => setOpen('events')}>
              Call events Meta se lo
            </Button>
          )}
          {m.status === 'off' && (
            <Button
              size="small"
              aria-expanded={showOptional}
              onClick={() => setShowOptional((v) => !v)}
            >
              Optional: calls via Meta direct
            </Button>
          )}
          {m.status !== 'off' && (
            <Button size="small" disabled={check.isPending} onClick={() => void runCheck()}>
              {m.status === 'error' ? 'Retry check' : 'Check / Fix'}
            </Button>
          )}
          {m.status !== 'off' && (
            <Button size="small" color="error" onClick={() => setOffOpen(true)}>
              {events ? 'Meta call events off' : 'Calling off'}
            </Button>
          )}
        </Stack>
      )}
      {canManage && m.status === 'off' && (
        <Typography variant="caption" color="text.secondary">
          {META_EVENTS_EXPLAIN}
        </Typography>
      )}
      {canManage && m.status === 'off' && showOptional && (
        <Stack spacing={1} sx={{ pl: 1 }}>
          <Typography variant="body2" color="text.secondary">
            {META_DIRECT_OPTIONAL_EXPLAIN}
          </Typography>
          <div>
            <Button size="small" variant="outlined" onClick={() => setOpen('calls')}>
              Calling on karo (Meta direct)
            </Button>
          </div>
        </Stack>
      )}
      {open && (
        <MetaCallingDialog
          channel={channel}
          config={config}
          mode={open}
          onClose={() => setOpen(null)}
        />
      )}
      <Dialog open={offOpen} onClose={() => setOffOpen(false)}>
        <DialogTitle>
          {events ? 'Meta se call events band karein?' : 'Calling off (Meta direct)?'}
        </DialogTitle>
        <DialogContent>
          {events ? (
            <Typography variant="body2">
              Calling on rahegi aur calls Pinnacle se chalengi, lekin call events sirf tab aayenge
              jab Pinnacle unhe forward kare.
            </Typography>
          ) : (
            <>
              <Typography variant="body2">
                Calls wapas Pinnacle par chalengi — Calling section se ON karne tak calling off
                rahegi. Messages Pinnacle par chalte rahenge.
              </Typography>
              <FormControlLabel
                control={
                  <Checkbox checked={turnOff} onChange={(e) => setTurnOff(e.target.checked)} />
                }
                label="Turn calling off at WhatsApp too"
              />
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOffOpen(false)}>Cancel</Button>
          <Button color="error" disabled={disable.isPending} onClick={() => void off()}>
            {events ? 'Meta call events off' : 'Calling off'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
