import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enqueueSnackbar } from 'notistack';
import { useState } from 'react';

import { useConfirm } from '@/components/confirm-context';
import { whatsappKeys } from '@/features/whatsapp/keys';
import { whatsappErrorMessage } from '@/features/whatsapp/labels';
import {
  adminWhatsappApi,
  JOINT_CURRENCIES,
  type JointCurrency,
  type JointSolutionSettings,
  type JointSolutionUpdate,
} from '@/services/api/admin-whatsapp';
import { toApiError } from '@/services/api/errors';

import { JOINT_TEXTS } from './joint-texts';

/** Console API key rule (contract): trimmed, no spaces, 8..512. */
const keyProblem = (key: string): string | null => {
  if (!key) return null;
  if (/\s/.test(key)) return 'No spaces';
  if (key.length < 8) return 'At least 8 characters';
  if (key.length > 512) return 'At most 512 characters';
  return null;
};

const intProblem = (value: string, min: number, max: number): string | null => {
  if (!/^\d+$/.test(value)) return 'Whole number';
  const n = Number(value);
  return n < min || n > max ? `${String(min)}–${String(max)}` : null;
};

function JointSolutionForm({ settings }: { settings: JointSolutionSettings }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [currency, setCurrency] = useState<JointCurrency>(settings.currency);
  const [delay, setDelay] = useState(String(settings.shareDelayMinutes));
  const [every, setEvery] = useState(String(settings.usageEveryHours));

  const save = useMutation({
    mutationFn: (body: JointSolutionUpdate) => adminWhatsappApi.updateJointSolution(body),
    meta: { silent: true },
    onSuccess: (data, body) => {
      queryClient.setQueryData(whatsappKeys.jointSolution, data);
      setApiKey('');
      setShowKey(false);
      enqueueSnackbar(
        body.apiKey === null ? 'Console API key removed' : 'Joint Solution settings saved',
        { variant: 'success' },
      );
    },
    onError: (err) => enqueueSnackbar(whatsappErrorMessage(toApiError(err)), { variant: 'error' }),
  });

  const keyError = keyProblem(apiKey);
  const delayError = intProblem(delay, 3, 30);
  const everyError = intProblem(every, 1, 24);
  const hasKey = settings.keyLast4 !== null || apiKey !== '';
  const needsKey = enabled && !hasKey;
  const invalid = Boolean(keyError ?? delayError ?? everyError) || needsKey;

  const onSave = () => {
    const body: JointSolutionUpdate = {
      enabled,
      currency,
      shareDelayMinutes: Number(delay),
      usageEveryHours: Number(every),
    };
    if (apiKey) body.apiKey = apiKey;
    save.mutate(body);
  };
  const onRemoveKey = async () => {
    const ok = await confirm({
      title: 'Remove the console API key?',
      message: settings.enabled
        ? 'New Meta-direct numbers stop getting the Joint Solution credit line until a new key is saved.'
        : 'A new key is needed before the Joint Solution credit line can be turned on.',
      confirmText: 'Remove key',
      destructive: true,
    });
    if (ok) save.mutate({ apiKey: null });
  };

  return (
    <Stack spacing={2}>
      {save.error && <Alert severity="error">{whatsappErrorMessage(toApiError(save.error))}</Alert>}
      <Typography variant="body2">
        Partner Solution ID:{' '}
        {settings.solutionId ? <code>{settings.solutionId}</code> : 'not set — set it above first.'}
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={enabled}
            disabled={save.isPending}
            onChange={(e) => setEnabled(e.target.checked)}
          />
        }
        label="Use the Joint Solution credit line for new numbers"
      />
      <Stack spacing={0.5}>
        <Typography variant="body2" aria-label="Saved console API key">
          Console API key: {settings.keyLast4 ? <code>•••• {settings.keyLast4}</code> : 'not saved'}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField
            size="small"
            label={settings.keyLast4 ? 'New console API key' : 'Console API key'}
            type={showKey ? 'text' : 'password'}
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value.trim())}
            error={Boolean(keyError) || needsKey}
            helperText={
              keyError ?? (needsKey ? 'Enter the key to turn this on' : JOINT_TEXTS.keyHelper)
            }
            sx={{ minWidth: 320 }}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label={showKey ? 'Hide API key' : 'Show API key'}
                      onClick={() => setShowKey((v) => !v)}
                    >
                      <Typography variant="caption">{showKey ? 'Hide' : 'Show'}</Typography>
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          {settings.keyLast4 && (
            <Button
              color="error"
              disabled={save.isPending}
              onClick={() => void onRemoveKey()}
              sx={{ alignSelf: 'flex-start' }}
            >
              Remove key
            </Button>
          )}
        </Stack>
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          select
          size="small"
          label="WABA currency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value as JointCurrency)}
          sx={{ minWidth: 160 }}
        >
          {JOINT_CURRENCIES.map((c) => (
            <MenuItem key={c} value={c}>
              {c}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="Share delay (minutes)"
          value={delay}
          onChange={(e) => setDelay(e.target.value.trim())}
          error={Boolean(delayError)}
          helperText={delayError ?? 'Wait after the relay before sharing (3–30)'}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
        <TextField
          size="small"
          label="Bill fetch every (hours)"
          value={every}
          onChange={(e) => setEvery(e.target.value.trim())}
          error={Boolean(everyError)}
          helperText={everyError ?? "How often Meta's bill is fetched (1–24)"}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
      </Stack>
      <div>
        <Button variant="contained" disabled={invalid || save.isPending} onClick={onSave}>
          Save
        </Button>
      </div>
      <Typography variant="body2" color="text.secondary">
        {JOINT_TEXTS.note}
      </Typography>
    </Stack>
  );
}

/** JS: superadmin settings of the Pinnacle Joint Solution credit line (`/admin/whatsapp`). */
export function JointSolutionCard() {
  const settings = useQuery({
    queryKey: whatsappKeys.jointSolution,
    queryFn: adminWhatsappApi.getJointSolution,
    meta: { silent: true },
  });
  const s = settings.data;
  return (
    <Card variant="outlined" component="section" aria-label={JOINT_TEXTS.title}>
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
          {JOINT_TEXTS.title}
        </Typography>
        {settings.isPending && <Skeleton variant="rounded" height={120} />}
        {settings.isError && (
          <Alert severity="error">{whatsappErrorMessage(toApiError(settings.error))}</Alert>
        )}
        {s && (
          // remount the form when the saved settings change (e.g. after Remove key)
          <JointSolutionForm
            key={`${String(s.enabled)}-${s.keyLast4 ?? ''}-${s.currency}-${String(s.shareDelayMinutes)}-${String(s.usageEveryHours)}`}
            settings={s}
          />
        )}
      </CardContent>
    </Card>
  );
}
