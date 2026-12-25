import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';

import { DataTable, type Column } from '@/components/DataTable';
import { PageHeader } from '@/components/PageHeader';
import { RelativeTime } from '@/components/RelativeTime';
import { StatusChip } from '@/components/StatusChip';
import { AccountDeletionsCard } from '@/features/admin/AccountDeletionsCard';
import { CreateAccountDialog } from '@/features/admin/CreateAccountDialog';
import { CreatedByCell } from '@/features/admin/CreatedByCell';
import { adminKeys } from '@/features/admin/keys';
import { SignupSettingsCard } from '@/features/admin/SignupSettingsCard';
import { useIsPlatformAdmin } from '@/features/auth/hooks';
import { adminApi, type AdminAccountsQuery } from '@/services/api/admin';
import type { AdminAccountRow } from '@/services/api/types';

const columns: Column<AdminAccountRow>[] = [
  {
    key: 'name',
    header: 'Account',
    render: (a) => (
      <Link component={RouterLink} to={`/admin/accounts/${a.id}`}>
        {a.name}
      </Link>
    ),
  },
  {
    key: 'kind',
    header: 'Type',
    render: (a) =>
      a.kind === 'reseller' ? (
        <Chip
          size="small"
          color={a.resellerStatus === 'pending_approval' ? 'warning' : 'primary'}
          label={
            a.resellerStatus === 'pending_approval'
              ? 'Reseller · waiting for approval'
              : `Reseller · ${String(a.customersCount ?? 0)} customers`
          }
        />
      ) : a.parent ? (
        `Customer of ${a.parent.name}`
      ) : (
        'Business'
      ),
  },
  { key: 'owner', header: 'Owner', render: (a) => a.ownerEmail ?? '—' },
  {
    key: 'createdBy',
    header: 'Created by',
    render: (a) => <CreatedByCell createdBy={a.createdBy} />,
  },
  { key: 'users', header: 'Users', align: 'right', render: (a) => a.usersCount },
  { key: 'status', header: 'Status', render: (a) => <StatusChip status={a.status} /> },
  { key: 'created', header: 'Created', render: (a) => <RelativeTime value={a.createdAt} /> },
];

/** Superadmin and platform team: every customer account. */
export function AdminAccountsPage() {
  // signup settings and deletions stay with superadmins (the team sees the list only)
  const superadmin = useIsPlatformAdmin();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<AdminAccountsQuery['status'] | ''>('');
  const [params] = useSearchParams();
  const [kind, setKind] = useState<AdminAccountsQuery['kind'] | ''>('');
  const parentAccountId = params.get('reseller') ?? '';
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const query: AdminAccountsQuery = {
    page,
    limit,
    ...(status ? { status } : {}),
    ...(debounced ? { search: debounced } : {}),
    ...(kind ? { kind } : {}),
    ...(parentAccountId ? { parentAccountId } : {}),
  };
  const accounts = useQuery({
    queryKey: adminKeys.accounts(query),
    queryFn: () => adminApi.accounts(query),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });

  return (
    <>
      <PageHeader
        title="Accounts"
        subtitle="All customer accounts on the platform."
        actions={
          <Button variant="contained" onClick={() => setAdding(true)}>
            Add account
          </Button>
        }
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="Search name, slug or owner email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 280 }}
        />
        <TextField
          size="small"
          select
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as AdminAccountsQuery['status'] | '');
            setPage(1);
          }}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="suspended">Suspended</MenuItem>
        </TextField>
        <TextField
          size="small"
          select
          label="Type"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as AdminAccountsQuery['kind'] | '');
            setPage(1);
          }}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All</MenuItem>
          <MenuItem value="reseller">Resellers</MenuItem>
          <MenuItem value="business">Businesses</MenuItem>
        </TextField>
      </Stack>
      {parentAccountId && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Showing the customers of one reseller.{' '}
          <Link component={RouterLink} to="/admin/accounts">
            Show all
          </Link>
        </Alert>
      )}
      {superadmin && <SignupSettingsCard />}
      {superadmin && <AccountDeletionsCard />}
      <DataTable
        aria-label="Accounts"
        columns={columns}
        rows={accounts.data?.data}
        getRowId={(a) => a.id}
        loading={accounts.isPending}
        error={accounts.error}
        onRetry={() => void accounts.refetch()}
        emptyTitle="No accounts match"
        pagination={
          accounts.data
            ? {
                page,
                limit,
                total: accounts.data.meta.total,
                onPageChange: setPage,
                onLimitChange: (l) => {
                  setLimit(l);
                  setPage(1);
                },
              }
            : undefined
        }
      />
      {adding && <CreateAccountDialog onClose={() => setAdding(false)} />}
    </>
  );
}
