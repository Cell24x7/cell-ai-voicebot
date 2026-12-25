import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WhatsAppCard } from '@/features/admin/WhatsAppCard';
import { adminWhatsappApi } from '@/services/api/admin-whatsapp';
import { ApiError } from '@/services/api/errors';
import type { AdminAccountDetail } from '@/services/api/types';
import { fakeSession, signInAs } from '@/test/auth';
import { fakeBusinessProfile } from '@/test/inbox';
import { renderWithProviders } from '@/test/render';
import { fakeRetention } from '@/test/retention';
import { fakeAdminWhatsAppRow, fakeAdminWhatsAppStatus, fakeChannel } from '@/test/whatsapp';

vi.mock('@/services/api/admin-whatsapp', () => ({
  adminWhatsappApi: {
    status: vi.fn(),
    disconnect: vi.fn(),
    renameChannel: vi.fn(),
    deleteChannel: vi.fn(),
    profile: vi.fn(),
    updateProfile: vi.fn(),
    fixChannelWebhook: vi.fn(),
  },
}));

const admin = vi.mocked(adminWhatsappApi);
const routes = (element: ReactNode) => [{ path: '/', element }];

const base = fakeSession('owner');
const detail = (rows = [fakeAdminWhatsAppRow()]): AdminAccountDetail => ({
  account: { ...base.account, id: 'acc1' },
  owner: base.user as AdminAccountDetail['owner'],
  usersCount: 1,
  apiLimits: null,
  voiceLine: 'dryrun',
  phoneLine: { server: 'dryrun', connected: false },
  sipSettings: { pulseSec: null, spendMinutesPerHour: null },
  voiceApi: {
    enabled: false,
    ivrIds: [],
    ivrEstimateSec: 60,
    credentials: {
      mode: 'platform',
      tokenHint: null,
      callerId: null,
      verifiedAt: null,
      webhookRegisteredAt: null,
      checkError: null,
    },
  },
  usersByStatus: { active: 1, invited: 0, disabled: 0 },
  retention: fakeRetention(),
  limits: { maxConcurrentCalls: 10, dialsPerMinute: 60 },
  activeCampaigns: 0,
  adminPausedCampaigns: [],
  whatsappBilling: {
    metaPayer: 'platform',
    markupBps: null,
    fixedPrices: null,
    platformFeeMicros: null,
  },
  whatsappChannels: rows,
  createdBy: null,
  recentAudit: [],
});

const live = fakeAdminWhatsAppRow({ id: 'wa1', label: 'Cell', verifiedName: 'Cell24x7' });
const old = fakeAdminWhatsAppRow({ id: 'wa2', label: 'Cell24x7', status: 'disconnected' });
const open = () =>
  renderWithProviders({ routes: routes(<WhatsAppCard detail={detail([live, old])} />) });
const row = async (label: string) => {
  const table = await screen.findByRole('table', { name: 'WhatsApp numbers' });
  const cell = await within(table).findByText(new RegExp(`^${label} ·`));
  const tr = cell.closest('tr');
  if (!tr) throw new Error('no row');
  return tr;
};

beforeEach(() => {
  for (const fn of Object.values(admin)) fn.mockReset();
  admin.status.mockResolvedValue(fakeAdminWhatsAppStatus());
  signInAs('superadmin');
});

describe('superadmin: edit / delete a number', () => {
  it('Edit and Delete on every number, connected or not', async () => {
    open();
    for (const label of ['Cell', 'Cell24x7']) {
      const tr = await row(label);
      expect(within(tr).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
      expect(within(tr).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    }
    expect(
      within(await row('Cell24x7')).queryByRole('button', { name: 'Force disconnect' }),
    ).not.toBeInTheDocument();
  });

  it('edit: rename and business profile', async () => {
    admin.profile.mockResolvedValue(fakeBusinessProfile({ about: 'Old about' }));
    admin.renameChannel.mockResolvedValue(fakeChannel({ id: 'wa1', label: 'Cell sales' }));
    admin.updateProfile.mockResolvedValue(fakeBusinessProfile({ about: 'New about' }));
    open();
    await userEvent.click(within(await row('Cell')).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Display name on WhatsApp: Cell24x7/)).toBeInTheDocument();
    const name = within(dialog).getByLabelText('Name in this app');
    await userEvent.clear(name);
    expect(within(dialog).getByText('Enter a name')).toBeInTheDocument();
    await userEvent.type(name, 'Cell sales');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText('Number renamed')).toBeInTheDocument();
    expect(admin.renameChannel).toHaveBeenCalledWith('wa1', 'Cell sales');
  });

  it('edit: business profile through the admin routes (no photo upload)', async () => {
    admin.profile.mockResolvedValue(fakeBusinessProfile({ about: 'Old about' }));
    admin.updateProfile.mockResolvedValue(fakeBusinessProfile({ about: 'New about' }));
    open();
    await userEvent.click(within(await row('Cell')).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const about = await within(dialog).findByLabelText('About');
    expect(within(dialog).queryByText('Change photo')).not.toBeInTheDocument();
    await userEvent.clear(about);
    await userEvent.type(about, 'New about');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Business profile saved')).toBeInTheDocument();
    expect(admin.profile).toHaveBeenCalledWith('wa1');
    expect(admin.updateProfile).toHaveBeenCalledWith('wa1', { about: 'New about' });
  });

  it('edit of a disconnected number: name only', async () => {
    open();
    await userEvent.click(within(await row('Cell24x7')).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('The business profile can be edited while the number is connected.'),
    ).toBeInTheDocument();
    expect(admin.profile).not.toHaveBeenCalled();
  });

  it('delete: confirm says a connected number is disconnected first; cancel; error; done', async () => {
    open();
    await userEvent.click(within(await row('Cell')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/It is disconnected first/)).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(admin.deleteChannel).not.toHaveBeenCalled();

    admin.deleteChannel.mockRejectedValueOnce(
      new ApiError({
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
        message: 'WhatsApp number not found',
        kind: 'http',
      }),
    );
    await userEvent.click(within(await row('Cell')).getByRole('button', { name: 'Delete' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );
    await waitFor(() => expect(admin.deleteChannel).toHaveBeenCalledWith('wa1'));

    admin.deleteChannel.mockResolvedValueOnce({ id: 'wa2', deleted: true, disconnected: false });
    await userEvent.click(within(await row('Cell24x7')).getByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('dialog');
    expect(within(confirm).queryByText(/It is disconnected first/)).not.toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Number deleted')).toBeInTheDocument();
    expect(admin.deleteChannel).toHaveBeenLastCalledWith('wa2');
  });
});
