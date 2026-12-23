import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableFooter from '@mui/material/TableFooter';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { whatsappKeys } from '@/features/whatsapp/keys';
import { adminWhatsappApi, type JointUsageQuery } from '@/services/api/admin-whatsapp';
import { getErrorMessage } from '@/services/api/errors';
import { formatCurrencyMicros, formatNumber } from '@/utils/format';

const ACCOUNT_ID = /^[a-f0-9]{24}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
/** The backend answers at most 92 days. */
const JOINT_USAGE_MAX_DAYS = 92;

/** `YYYY-MM-DD` (UTC, like the usage rows) `back` days before `now`. */
const utcDay = (now: Date, back = 0): string =>
  new Date(now.getTime() - back * DAY_MS).toISOString().slice(0, 10);

const rangeProblem = (from: string, to: string): string | null => {
  if (!DAY.test(from) || !DAY.test(to)) return 'Pick both dates';
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days < 1) return '"From" must be on or before "To"';
  if (days > JOINT_USAGE_MAX_DAYS) return `At most ${String(JOINT_USAGE_MAX_DAYS)} days`;
  return null;
};

/**
 * JS: what Meta billed on the Pinnacle Joint Solution credit line per account × WABA × UTC day ×
 * category, what per-message charges covered, and what the bill fetch charged the wallet
 * (messages sent outside NotifyNow).
 */
export function JointUsageTab() {
  const [from, setFrom] = useState(() => utcDay(new Date(), 29));
  const [to, setTo] = useState(() => utcDay(new Date()));
  const [account, setAccount] = useState('');
  const badAccount = account !== '' && !ACCOUNT_ID.test(account);
  const badRange = rangeProblem(from, to);
  const query: JointUsageQuery = {
    from,
    to,
    ...(ACCOUNT_ID.test(account) ? { accountId: account } : {}),
  };
  const usage = useQuery({
    queryKey: whatsappKeys.jointUsage(query),
    queryFn: () => adminWhatsappApi.jointUsage(query),
    enabled: !badRange,
    meta: { silent: true },
  });
  const rows = usage.data?.rows ?? [];
  const totals = usage.data?.totals;
  return (
    <Stack spacing={2}>
      <Typography variant="subtitle1" component="h2">
        Outside-platform usage (Joint Solution)
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Meta&apos;s bill for numbers on the Pinnacle Joint Solution credit line, against what
        NotifyNow charged per message. The rest (messages sent outside NotifyNow) is charged to the
        wallet with the account&apos;s markup. Days are UTC.
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          label="From"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          error={Boolean(badRange)}
          helperText={badRange ?? ' '}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="To"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          error={Boolean(badRange)}
          helperText=" "
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="Account id (optional)"
          value={account}
          onChange={(e) => setAccount(e.target.value.trim())}
          error={badAccount}
          helperText={badAccount ? 'A 24-character account id' : 'Empty = every account'}
          sx={{ minWidth: 280 }}
        />
      </Stack>
      {!badRange && usage.isPending && (
        <Skeleton variant="rounded" height={200} aria-label="Loading outside-platform usage" />
      )}
      {usage.isError && <Alert severity="error">{getErrorMessage(usage.error)}</Alert>}
      {usage.data && !rows.length && (
        <EmptyState
          title="No Joint Solution usage in these days"
          description="Meta's bill is fetched every few hours for numbers on the Joint Solution credit line."
        />
      )}
      {rows.length > 0 && totals && (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" aria-label="Outside-platform usage">
            <TableHead>
              <TableRow>
                <TableCell>Day</TableCell>
                <TableCell>Account</TableCell>
                <TableCell>WABA</TableCell>
                <TableCell>Category</TableCell>
                <TableCell align="right">Meta messages</TableCell>
                <TableCell align="right">Meta bill</TableCell>
                <TableCell align="right">Charged per message</TableCell>
                <TableCell align="right">Charged from the bill</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={`${r.accountId}-${r.wabaId}-${r.day}-${r.category}`}>
                  <TableCell>{r.day}</TableCell>
                  <TableCell>{r.accountName ?? r.accountId}</TableCell>
                  <TableCell>{r.wabaId}</TableCell>
                  <TableCell>{r.category}</TableCell>
                  <TableCell align="right">{formatNumber(r.metaVolume)}</TableCell>
                  <TableCell align="right">{formatCurrencyMicros(r.metaCostMicros)}</TableCell>
                  <TableCell align="right">{formatCurrencyMicros(r.capturedMicros)}</TableCell>
                  <TableCell align="right">{formatCurrencyMicros(r.recoveredMicros)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={5}>Total</TableCell>
                <TableCell align="right">{formatCurrencyMicros(totals.metaCostMicros)}</TableCell>
                <TableCell align="right">{formatCurrencyMicros(totals.capturedMicros)}</TableCell>
                <TableCell align="right">{formatCurrencyMicros(totals.recoveredMicros)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </Box>
      )}
    </Stack>
  );
}
