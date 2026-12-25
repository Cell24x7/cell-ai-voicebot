import ArrowBack from '@mui/icons-material/ArrowBack';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enqueueSnackbar } from 'notistack';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';

import { useConfirm } from '@/components/confirm-context';
import { DataTable } from '@/components/DataTable';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { CreatedByCell } from '@/features/admin/CreatedByCell';
import { adminKeys } from '@/features/admin/keys';
import { OwnerPasswordDialog } from '@/features/admin/OwnerPasswordDialog';
import { ResellerCard } from '@/features/admin/ResellerCard';
import { SuspendDialog } from '@/features/admin/SuspendDialog';
import { AccountRatesTab } from '@/features/admin-billing/AccountRatesTab';
import { AccountWalletTab } from '@/features/admin-billing/AccountWalletTab';
import { useIsPlatformAdmin } from '@/features/auth/hooks';
import { useAuthStore } from '@/features/auth/store';
import { adminApi } from '@/services/api/admin';
import { getErrorMessage } from '@/services/api/errors';
import type { AdminAccountDetail } from '@/services/api/types';
import { auditActorText, auditMetaText } from '@/utils/audit-format';
import { formatInAccountTz } from '@/utils/datetime';

const RetentionCapCard = lazy(async () => ({
  default: (await import('@/features/admin/RetentionCapCard')).RetentionCapCard,
}));
const VoiceApiCard = lazy(async () => ({
  default: (await import('@/features/admin/VoiceApiCard')).VoiceApiCard,
}));
const PhoneLineCard = lazy(async () => ({
  default: (await import('@/features/admin/PhoneLineCard')).PhoneLineCard,
}));
const SipTrunkCard = lazy(async () => ({
  default: (await import('@/features/admin/SipTrunkCard')).SipTrunkCard,
}));
const LimitsCard = lazy(async () => ({
  default: (await import('@/features/admin/LimitsCard')).LimitsCard,
}));

const AccountWhatsAppBillingCard = lazy(async () => ({
  default: (await import('@/features/whatsapp-billing/AccountWhatsAppBillingCard'))
    .AccountWhatsAppBillingCard,
}));
const WhatsAppCard = lazy(async () => ({
  default: (await import('@/features/admin/WhatsAppCard')).WhatsAppCard,
}));

const TAB_KEYS = ['overview', 'rates', 'wallet'] as const;

const LANGUAGES: Record<string, string> = { hi: 'Hindi', en: 'English', hinglish: 'Hinglish' };

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" component="div">
        {value}
      </Typography>
    </Box>
  );
}

function Overview({ detail, superadmin }: { detail: AdminAccountDetail; superadmin: boolean }) {
  const { account, owner, usersByStatus } = detail;
  const queryClient = useQueryClient();
  const [changingPassword, setChangingPassword] = useState(false);
  return (
    <Stack spacing={3}>
      {superadmin && account.kind !== 'platform' && <ResellerCard account={account} />}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={1.5}>
                <Fact label="Slug" value={account.slug} />
                <Fact label="Time zone" value={account.timezone} />
                <Fact label="Country" value={account.country} />
                <Fact label="Default language" value={LANGUAGES[account.defaultLanguage]} />
                <Fact
                  label="Created"
                  value={formatInAccountTz(account.createdAt, account.timezone)}
                />
                <Fact label="Created by" value={<CreatedByCell createdBy={detail.createdBy} />} />
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={1.5}>
                <Fact label="Owner" value={owner ? `${owner.name} · ${owner.email}` : '—'} />
                {superadmin && owner && (
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                  >
                    {owner.status === 'invited' && (
                      <Typography variant="body2" color="text.secondary">
                        The owner hasn&apos;t set a password yet.
                      </Typography>
                    )}
                    <Button size="small" onClick={() => setChangingPassword(true)}>
                      {owner.status === 'invited' ? 'Set password' : 'Change password'}
                    </Button>
                  </Stack>
                )}
                {owner && changingPassword && (
                  <OwnerPasswordDialog
                    accountId={account.id}
                    ownerEmail={owner.email}
                    onClose={() => setChangingPassword(false)}
                    onDone={() => void queryClient.invalidateQueries({ queryKey: adminKeys.all })}
                  />
                )}
                <Fact
                  label="Users"
                  value={`${detail.usersCount} total · ${usersByStatus.active} active · ${usersByStatus.invited} invited · ${usersByStatus.disabled} disabled`}
                />
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      {superadmin && <SuperadminCards detail={detail} />}
    </Stack>
  );
}

/** Settings cards and the audit trail — superadmins only (the platform team sees the facts). */
function SuperadminCards({ detail }: { detail: AdminAccountDetail }) {
  const { account } = detail;
  return (
    <Stack spacing={3}>
      <Suspense fallback={<Skeleton variant="rounded" height={200} />}>
        <LimitsCard
          key={`${String(detail.limits.maxConcurrentCalls)}:${String(detail.limits.dialsPerMinute)}`}
          detail={detail}
        />
      </Suspense>
      <Suspense fallback={<Skeleton variant="rounded" height={160} />}>
        <RetentionCapCard key={JSON.stringify(detail.retention.cap)} detail={detail} />
        <PhoneLineCard
          key={`${detail.voiceLine}:${JSON.stringify(detail.sipSettings)}`}
          detail={detail}
        />
        <SipTrunkCard
          accountId={detail.account.id}
          voiceApi={detail.voiceApi}
          serverSip={detail.phoneLine.server === 'sip'}
        />
        <VoiceApiCard key={JSON.stringify(detail.voiceApi)} detail={detail} />
      </Suspense>
      <Suspense fallback={<Skeleton variant="rounded" height={160} />}>
        <WhatsAppCard detail={detail} />
      </Suspense>
      <Suspense fallback={<Skeleton variant="rounded" height={160} />}>
        <AccountWhatsAppBillingCard key={JSON.stringify(detail.whatsappBilling)} detail={detail} />
      </Suspense>
      <div>
        <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
          Recent activity
        </Typography>
        <DataTable
          aria-label="Recent activity"
          columns={[
            {
              key: 'at',
              header: 'Time',
              render: (e) => formatInAccountTz(e.at, account.timezone),
              width: 170,
            },
            { key: 'actor', header: 'Who', render: auditActorText },
            { key: 'action', header: 'What', render: (e) => <code>{e.action}</code> },
            { key: 'meta', header: 'Details', render: (e) => auditMetaText(e.meta) },
          ]}
          rows={detail.recentAudit}
          getRowId={(e) => e.id}
          emptyTitle="No activity yet"
        />
      </div>
    </Stack>
  );
}

/** Superadmin: one account — overview, suspend / enable, impersonate. */
export function AdminAccountDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  // the platform team (staff): facts + View as / Log in as only
  const superadmin = useIsPlatformAdmin();
  const tab = (superadmin ? TAB_KEYS.find((t) => t === params.get('tab')) : null) ?? 'overview';
  const [suspendOpen, setSuspendOpen] = useState(false);

  const detail = useQuery({
    queryKey: adminKeys.account(id),
    queryFn: () => adminApi.account(id),
    meta: { silent: true },
  });
  const enable = useMutation({
    mutationFn: () => adminApi.enable(id),
    onSuccess: (account) => {
      enqueueSnackbar(`${account.name} enabled`, { variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });
  const impersonate = useMutation({
    mutationFn: (mode: 'view' | 'act' | 'full') => adminApi.impersonate(id, mode),
    onSuccess: (session) => {
      queryClient.clear();
      useAuthStore.getState().startImpersonation(session);
      void navigate('/', { replace: true });
    },
  });

  const back = (
    <Button component={RouterLink} to="/admin/accounts" startIcon={<ArrowBack />} sx={{ mb: 2 }}>
      All accounts
    </Button>
  );

  if (detail.isPending)
    return (
      <>
        {back}
        <Skeleton variant="text" width={240} height={40} />
        <Skeleton variant="rounded" height={160} />
      </>
    );
  if (detail.error)
    return (
      <>
        {back}
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void detail.refetch()}>
              Retry
            </Button>
          }
        >
          {getErrorMessage(detail.error)}
        </Alert>
      </>
    );

  const { account } = detail.data;
  const suspended = account.status === 'suspended';

  const onImpersonate = async (mode: 'view' | 'act' | 'full') => {
    const ok = await confirm(
      mode === 'full'
        ? {
            title: `Full access to ${account.name}?`,
            message:
              'You will work in this account as its owner — everything the owner can do, including calls. Account delete / export, ownership, the owner’s password and API keys ask for your own password first. Add money stays with Admin → Wallet. Up to 4 hours (extendable to 12). Everything you do is recorded in their audit log.',
            confirmText: 'Enter with full access',
            destructive: true,
          }
        : mode === 'view'
          ? {
              title: `View as the owner of ${account.name}?`,
              message:
                'You will see the app exactly as the account owner does, read-only, for up to an hour. Everything you do is recorded in their audit log.',
              confirmText: 'Start viewing',
            }
          : {
              title: `Log in as the owner of ${account.name}?`,
              message:
                'You can work in the account for up to an hour. Password, sign-in, API keys, payments, ownership and account delete / export stay blocked. Everything you do is recorded in their audit log.',
              confirmText: 'Log in',
            },
    );
    if (ok) impersonate.mutate(mode);
  };
  const onEnable = async () => {
    const ok = await confirm({
      title: `Enable ${account.name}?`,
      message: 'Users can sign in and make calls again.',
      confirmText: 'Enable',
    });
    if (ok) enable.mutate();
  };

  return (
    <>
      {back}
      <PageHeader
        title={account.name}
        subtitle={<StatusChip status={account.status} />}
        actions={
          <>
            {superadmin &&
              (suspended ? (
                <Button
                  variant="outlined"
                  onClick={() => void onEnable()}
                  disabled={enable.isPending}
                >
                  Enable
                </Button>
              ) : (
                <Button variant="outlined" color="error" onClick={() => setSuspendOpen(true)}>
                  Suspend
                </Button>
              ))}
            <Button
              variant="outlined"
              onClick={() => void onImpersonate('view')}
              disabled={impersonate.isPending || !detail.data.owner}
            >
              View as
            </Button>
            <Button
              variant="contained"
              onClick={() => void onImpersonate('act')}
              disabled={impersonate.isPending || !detail.data.owner}
            >
              Log in as
            </Button>
            {superadmin && (
              <Button
                variant="contained"
                color="error"
                onClick={() => void onImpersonate('full')}
                disabled={impersonate.isPending || !detail.data.owner}
              >
                Full access
              </Button>
            )}
          </>
        }
      />
      {suspended && account.suspendReason && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Suspended: {account.suspendReason}
        </Alert>
      )}
      {impersonate.error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {getErrorMessage(impersonate.error)}
        </Alert>
      )}
      {superadmin && (
        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
          <Tabs
            value={tab}
            onChange={(_e, v: (typeof TAB_KEYS)[number]) =>
              setParams({ tab: v }, { replace: true })
            }
            aria-label="Account sections"
          >
            <Tab value="overview" label="Overview" />
            <Tab value="rates" label="Rates" />
            <Tab value="wallet" label="Wallet" />
          </Tabs>
        </Box>
      )}
      {tab === 'overview' && <Overview detail={detail.data} superadmin={superadmin} />}
      {tab === 'rates' && <AccountRatesTab accountId={account.id} accountName={account.name} />}
      {tab === 'wallet' && (
        <AccountWalletTab
          accountId={account.id}
          accountName={account.name}
          timezone={account.timezone}
        />
      )}
      {suspendOpen && (
        <SuspendDialog
          accountId={account.id}
          accountName={account.name}
          onClose={() => setSuspendOpen(false)}
        />
      )}
    </>
  );
}
