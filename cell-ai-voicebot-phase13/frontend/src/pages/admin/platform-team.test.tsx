import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { adminApi } from '@/services/api/admin';
import type { AdminAccountDetail, AdminAccountRow, PlatformMember } from '@/services/api/types';
import { fakeSession, signInAs } from '@/test/auth';
import { renderWithProviders } from '@/test/render';

vi.mock('@/services/api/admin', () => ({
  adminApi: {
    accounts: vi.fn(),
    account: vi.fn(),
    impersonate: vi.fn(),
    accountDeletions: vi.fn(() => new Promise(() => undefined)),
    signupSettings: vi.fn(() => new Promise(() => undefined)),
    platformTeam: vi.fn(),
    addPlatformMember: vi.fn(),
    updatePlatformMember: vi.fn(),
    setPlatformMemberPassword: vi.fn(),
    removePlatformMember: vi.fn(),
  },
}));
vi.mock('@/services/api/phone-numbers', async (original) => ({
  ...(await original<object>()),
  phoneNumbersApi: { list: vi.fn(() => Promise.resolve([])) },
}));
vi.mock('@/services/api/auth', () => ({
  authApi: { refresh: vi.fn(() => Promise.reject(new Error('x'))), me: vi.fn() },
}));

const api = vi.mocked(adminApi);
afterEach(() => vi.clearAllMocks());

/** A platform team member: platform account, tenant role viewer, `platformRole: 'staff'`. */
const signInAsStaff = () => {
  const base = fakeSession('viewer');
  return signInAs('viewer', {
    user: { ...base.user, platformRole: 'staff' },
    account: { ...base.account, isPlatform: true, kind: 'platform' },
    permissions: [...base.permissions, 'platform.accounts.read', 'platform.impersonate'],
  });
};

const ROW: AdminAccountRow = {
  id: 'acc1',
  name: 'Acme Loans',
  slug: 'acme-loans',
  status: 'active',
  ownerEmail: 'owner@acme.com',
  usersCount: 2,
  kind: 'business',
  parent: null,
  customersCount: null,
  resellerStatus: null,
  createdBy: { kind: 'staff', email: 'ravi@notifynow.in' },
  createdAt: '2026-12-20T00:00:00Z',
};

const page = (data: AdminAccountRow[]) => ({
  success: true as const,
  data,
  meta: { page: 1, limit: 20, total: data.length, totalPages: 1 },
});

const owner = fakeSession('owner').user;
const DETAIL = {
  account: { ...fakeSession('owner').account, id: 'acc1', name: 'Acme Loans' },
  owner,
  usersCount: 2,
  usersByStatus: { invited: 0, active: 2, disabled: 0 },
  createdBy: { kind: 'self', email: 'owner@acme.com' },
  recentAudit: [],
} as unknown as AdminAccountDetail;

const member = (over: Partial<PlatformMember> = {}): PlatformMember => ({
  id: 'm1',
  name: 'Ravi Kumar',
  email: 'ravi@notifynow.in',
  platformRole: 'staff',
  status: 'active',
  lastLoginAt: null,
  accountsCreated: 3,
  createdAt: '2026-12-20T00:00:00Z',
  ...over,
});

describe('platform team member (staff)', () => {
  it('sees Accounts only, with Created by, and no superadmin cards', async () => {
    signInAsStaff();
    api.accounts.mockResolvedValue(page([ROW]));
    renderWithProviders({ route: '/admin/accounts' });
    await screen.findByText('Acme Loans');
    const table = screen.getByRole('table', { name: 'Accounts' });
    expect(within(table).getByRole('columnheader', { name: 'Created by' })).toBeInTheDocument();
    expect(within(table).getByText('ravi@notifynow.in')).toBeInTheDocument();
    expect(within(table).getByText('Team')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add account' })).toBeInTheDocument();
    expect(api.signupSettings).not.toHaveBeenCalled();
    expect(api.accountDeletions).not.toHaveBeenCalled();
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;
    expect(within(nav).getByText('Platform')).toBeInTheDocument();
    expect(within(nav).getByText('Accounts')).toBeInTheDocument();
    for (const hidden of ['Platform team', 'WhatsApp setup', 'System', 'WhatsApp billing']) {
      expect(within(nav).queryByText(hidden)).not.toBeInTheDocument();
    }
  });

  it('opens an account with View as / Log in as only', async () => {
    signInAsStaff();
    api.account.mockResolvedValue(DETAIL);
    renderWithProviders({ route: '/admin/accounts/acc1' });
    expect(await screen.findByRole('button', { name: 'View as' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Log in as' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Full access' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Wallet' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /password/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Recent activity')).not.toBeInTheDocument();
    expect(screen.getByText('Created by')).toBeInTheDocument();
    expect(screen.getByText('Self')).toBeInTheDocument();
  });

  it('is sent to 403 from superadmin pages', async () => {
    signInAsStaff();
    renderWithProviders({ route: '/admin/team' });
    expect(await screen.findByRole('heading', { name: '403' })).toBeInTheDocument();
    expect(api.platformTeam).not.toHaveBeenCalled();
  });
});

describe('Admin → Platform team (superadmin)', () => {
  it('lists the team and adds a member with name, e-mail and password', async () => {
    signInAs('superadmin');
    api.platformTeam.mockResolvedValue([
      member({ id: 's1', name: 'Root', email: 'root@notifynow.in', platformRole: 'superadmin' }),
      member(),
    ]);
    api.addPlatformMember.mockResolvedValue(member({ id: 'm2', name: 'Neha' }));
    renderWithProviders({ route: '/admin/team' });
    await screen.findByText('Root');
    const table = screen.getByRole('table', { name: 'Platform team' });
    expect(within(table).getByText('Superadmin')).toBeInTheDocument();
    expect(within(table).getByText('Accounts only')).toBeInTheDocument();
    // superadmins have no actions here
    const rootRow = within(table).getByText('Root').closest('tr')!;
    expect(within(rootRow).queryByRole('button')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Add team member' }));
    const dialog = await screen.findByRole('dialog');
    const add = within(dialog).getByRole('button', { name: 'Add member' });
    expect(add).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Neha');
    await userEvent.type(within(dialog).getByLabelText('E-mail'), 'neha@notifynow.in');
    await userEvent.type(within(dialog).getByLabelText('Password'), 'silver-maple-ocean-12');
    await userEvent.type(within(dialog).getByLabelText('Repeat password'), 'silver-maple-ocean-1');
    expect(add).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('Repeat password'), '2');
    await userEvent.click(add);
    await waitFor(() =>
      expect(api.addPlatformMember).toHaveBeenCalledWith({
        name: 'Neha',
        email: 'neha@notifynow.in',
        password: 'silver-maple-ocean-12',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('disables and removes a member after a confirm', async () => {
    signInAs('superadmin');
    api.platformTeam.mockResolvedValue([member()]);
    api.updatePlatformMember.mockResolvedValue(member({ status: 'disabled' }));
    api.removePlatformMember.mockResolvedValue(undefined);
    renderWithProviders({ route: '/admin/team' });
    const row = (await screen.findByText('Ravi Kumar')).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Disable' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disable' }),
    );
    await waitFor(() =>
      expect(api.updatePlatformMember).toHaveBeenCalledWith('m1', { status: 'disabled' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(within(row).getByRole('button', { name: 'Remove' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }),
    );
    await waitFor(() => expect(api.removePlatformMember).toHaveBeenCalledWith('m1'));
  });
});
