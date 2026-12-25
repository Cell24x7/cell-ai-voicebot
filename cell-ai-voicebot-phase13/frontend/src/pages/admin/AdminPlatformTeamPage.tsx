import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enqueueSnackbar } from 'notistack';
import { useState } from 'react';

import { useConfirm } from '@/components/confirm-context';
import { DataTable, type Column } from '@/components/DataTable';
import { PageHeader } from '@/components/PageHeader';
import { RelativeTime } from '@/components/RelativeTime';
import { StatusChip } from '@/components/StatusChip';
import { adminKeys } from '@/features/admin/keys';
import { PASSWORD_MIN } from '@/features/auth/schemas';
import { adminApi } from '@/services/api/admin';
import { getErrorMessage } from '@/services/api/errors';
import type { PlatformMember } from '@/services/api/types';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function PasswordFields({
  password,
  repeat,
  onPassword,
  onRepeat,
  label = 'Password',
}: {
  password: string;
  repeat: string;
  onPassword: (v: string) => void;
  onRepeat: (v: string) => void;
  label?: string;
}) {
  return (
    <>
      <TextField
        label={label}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => onPassword(e.target.value)}
        helperText={`At least ${PASSWORD_MIN} characters.`}
      />
      <TextField
        label="Repeat password"
        type="password"
        autoComplete="new-password"
        value={repeat}
        onChange={(e) => onRepeat(e.target.value)}
        error={repeat !== '' && repeat !== password}
        helperText={repeat !== '' && repeat !== password ? "Passwords don't match." : ' '}
      />
    </>
  );
}

/** Superadmin adds a team member with a name, e-mail and password (no e-mail is sent). */
function AddMemberDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const add = useMutation({
    mutationFn: () =>
      adminApi.addPlatformMember({ name: name.trim(), email: email.trim(), password }),
    meta: { silent: true },
    onSuccess: (member) => {
      enqueueSnackbar(`${member.name} added`, { variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.platformTeam });
      onClose();
    },
  });
  const valid =
    name.trim().length > 0 &&
    EMAIL_RE.test(email.trim()) &&
    password.length >= PASSWORD_MIN &&
    password === repeat;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="add-member-title">
      <DialogTitle id="add-member-title">Add team member</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          They can sign in at once with this e-mail and password, and see Accounts only: the account
          list, adding an account, account details and log in as the owner (View as / Log in as).
          Share the password with them yourself — no e-mail is sent.
        </DialogContentText>
        <Stack spacing={2}>
          {add.error && <Alert severity="error">{getErrorMessage(add.error)}</Alert>}
          <TextField
            label="Name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 80 } }}
          />
          <TextField
            label="E-mail"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PasswordFields
            password={password}
            repeat={repeat}
            onPassword={setPassword}
            onRepeat={setRepeat}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!valid || add.isPending} onClick={() => add.mutate()}>
          Add member
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function RenameDialog({ member, onClose }: { member: PlatformMember; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(member.name);
  const save = useMutation({
    mutationFn: () => adminApi.updatePlatformMember(member.id, { name: name.trim() }),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Name saved', { variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.platformTeam });
      onClose();
    },
  });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="rename-member-title">
      <DialogTitle id="rename-member-title">Rename {member.email}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {save.error && <Alert severity="error">{getErrorMessage(save.error)}</Alert>}
          <TextField
            label="Name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 80 } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!name.trim() || name.trim() === member.name || save.isPending}
          onClick={() => save.mutate()}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function PasswordDialog({ member, onClose }: { member: PlatformMember; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const change = useMutation({
    mutationFn: () => adminApi.setPlatformMemberPassword(member.id, password),
    meta: { silent: true },
    onSuccess: () => {
      enqueueSnackbar('Password changed', { variant: 'success' });
      onClose();
    },
  });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="member-password-title">
      <DialogTitle id="member-password-title">Set a new password</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          {member.email} is signed out everywhere and must use the new password. No e-mail is sent.
        </DialogContentText>
        <Stack spacing={2}>
          {change.error && <Alert severity="error">{getErrorMessage(change.error)}</Alert>}
          <PasswordFields
            label="New password"
            password={password}
            repeat={repeat}
            onPassword={setPassword}
            onRepeat={setRepeat}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={password.length < PASSWORD_MIN || password !== repeat || change.isPending}
          onClick={() => change.mutate()}
        >
          Change password
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Superadmin: Platform team — people who help with Accounts (staff), and the superadmins. */
export function AdminPlatformTeamPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<PlatformMember | null>(null);
  const [resetting, setResetting] = useState<PlatformMember | null>(null);
  const team = useQuery({
    queryKey: adminKeys.platformTeam,
    queryFn: adminApi.platformTeam,
    meta: { silent: true },
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: adminKeys.platformTeam });
  const setStatus = useMutation({
    mutationFn: (v: { member: PlatformMember; status: 'active' | 'disabled' }) =>
      adminApi.updatePlatformMember(v.member.id, { status: v.status }),
    onSuccess: (member) => {
      enqueueSnackbar(
        member.status === 'disabled' ? `${member.name} disabled` : `${member.name} enabled`,
        { variant: 'success' },
      );
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (member: PlatformMember) => adminApi.removePlatformMember(member.id),
    onSuccess: () => {
      enqueueSnackbar('Team member removed', { variant: 'success' });
      refresh();
    },
  });

  const onDisable = async (member: PlatformMember) => {
    const ok = await confirm({
      title: `Disable ${member.name}?`,
      message: 'They are signed out at once and can’t sign in until you enable them again.',
      confirmText: 'Disable',
      destructive: true,
    });
    if (ok) setStatus.mutate({ member, status: 'disabled' });
  };
  const onRemove = async (member: PlatformMember) => {
    const ok = await confirm({
      title: `Remove ${member.name}?`,
      message:
        'They are signed out at once and lose access. Accounts they added keep showing their e-mail under Created by.',
      confirmText: 'Remove',
      destructive: true,
    });
    if (ok) remove.mutate(member);
  };

  const columns: Column<PlatformMember>[] = [
    { key: 'name', header: 'Name', render: (m) => m.name },
    { key: 'email', header: 'E-mail', render: (m) => m.email },
    {
      key: 'role',
      header: 'Access',
      render: (m) =>
        m.platformRole === 'superadmin' ? (
          <Chip size="small" color="primary" label="Superadmin" />
        ) : (
          <Chip size="small" variant="outlined" label="Accounts only" />
        ),
    },
    { key: 'status', header: 'Status', render: (m) => <StatusChip status={m.status} /> },
    {
      key: 'accounts',
      header: 'Accounts added',
      align: 'right',
      render: (m) => m.accountsCreated,
    },
    {
      key: 'lastLogin',
      header: 'Last sign-in',
      render: (m) => (m.lastLoginAt ? <RelativeTime value={m.lastLoginAt} /> : 'Never'),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (m) =>
        m.platformRole === 'staff' ? (
          <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
            <Button size="small" onClick={() => setRenaming(m)}>
              Rename
            </Button>
            <Button size="small" onClick={() => setResetting(m)}>
              Password
            </Button>
            {m.status === 'active' ? (
              <Button size="small" onClick={() => void onDisable(m)}>
                Disable
              </Button>
            ) : (
              <Button
                size="small"
                onClick={() => setStatus.mutate({ member: m, status: 'active' })}
              >
                Enable
              </Button>
            )}
            <Button size="small" color="error" onClick={() => void onRemove(m)}>
              Remove
            </Button>
          </Stack>
        ) : null,
    },
  ];

  const error = setStatus.error ?? remove.error;
  return (
    <>
      <PageHeader
        title="Platform team"
        subtitle="People who help you run the platform. Team members see Accounts only; everything else stays with superadmins."
        actions={
          <Button variant="contained" onClick={() => setAdding(true)}>
            Add team member
          </Button>
        }
      />
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {getErrorMessage(error)}
        </Alert>
      )}
      <DataTable
        aria-label="Platform team"
        columns={columns}
        rows={team.data}
        getRowId={(m) => m.id}
        loading={team.isPending}
        error={team.error}
        onRetry={() => void team.refetch()}
        emptyTitle="No team members yet"
      />
      {adding && <AddMemberDialog onClose={() => setAdding(false)} />}
      {renaming && <RenameDialog member={renaming} onClose={() => setRenaming(null)} />}
      {resetting && <PasswordDialog member={resetting} onClose={() => setResetting(null)} />}
    </>
  );
}
