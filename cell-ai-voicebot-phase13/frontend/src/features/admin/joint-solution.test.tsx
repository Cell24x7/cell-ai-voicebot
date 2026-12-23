import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { JointSolutionCard } from '@/features/admin/JointSolutionCard';
import { WhatsAppCard } from '@/features/admin/WhatsAppCard';
import { inboxErrorMessage } from '@/features/inbox/labels';
import { templateErrorMessage } from '@/features/templates/labels';
import { whatsappErrorMessage } from '@/features/whatsapp/labels';
import { JointUsageTab } from '@/features/whatsapp-billing/JointUsageTab';
import {
  adminWhatsappApi,
  type JointSolutionSettings,
  type JointUsageReport,
} from '@/services/api/admin-whatsapp';
import { ApiError } from '@/services/api/errors';
import type { AdminAccountDetail, AdminWhatsAppChannelRow } from '@/services/api/types';
import { fakeSession, signInAs } from '@/test/auth';
import { renderWithProviders } from '@/test/render';
import { fakeRetention } from '@/test/retention';
import { fakeAdminWhatsAppRow, fakeAdminWhatsAppStatus } from '@/test/whatsapp';

vi.mock('@/services/api/admin-whatsapp', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    adminWhatsappApi: {
      status: vi.fn(),
      fixChannelWebhook: vi.fn(),
      deleteChannel: vi.fn(),
      getJointSolution: vi.fn(),
      updateJointSolution: vi.fn(),
      shareJointCreditLine: vi.fn(),
      disableJointCreditLine: vi.fn(),
      enableJointCreditLine: vi.fn(),
      jointUsage: vi.fn(),
    },
  };
});

const admin = vi.mocked(adminWhatsappApi);
const routes = (element: ReactNode) => [{ path: '/', element }];
const httpError = (status: number, code: string, message: string, details: string[] = []) =>
  new ApiError({
    status,
    code,
    message,
    kind: 'http',
    details: details.map((m) => ({ path: '', message: m })),
  });

const SETTINGS: JointSolutionSettings = {
  enabled: false,
  keyLast4: null,
  solutionId: '1234567890',
  currency: 'INR',
  shareDelayMinutes: 4,
  usageEveryHours: 6,
};
const FAKE_KEY = 'test-key-1234';

beforeEach(() => {
  for (const fn of Object.values(admin)) fn.mockReset();
  admin.status.mockResolvedValue(fakeAdminWhatsAppStatus());
  signInAs('superadmin');
});

describe('JS: Pinnacle Joint Solution credit line settings card', () => {
  const open = () => renderWithProviders({ routes: routes(<JointSolutionCard />) });
  const region = () => screen.findByRole('region', { name: 'Pinnacle Joint Solution credit line' });

  it('shows the solution id and the note; saves the key and the settings; never the key after', async () => {
    admin.getJointSolution.mockResolvedValue(SETTINGS);
    admin.updateJointSolution.mockResolvedValue({ ...SETTINGS, enabled: true, keyLast4: '1234' });
    open();
    const card = await region();
    expect(await within(card).findByText('1234567890')).toBeInTheDocument();
    expect(
      within(card).getByText(
        'Applies to new Meta-direct numbers where the platform pays Meta. Numbers already connected are not changed.',
      ),
    ).toBeInTheDocument();
    expect(within(card).getByText(/not saved/)).toBeInTheDocument();

    // turning it on needs a key
    await userEvent.click(
      within(card).getByLabelText('Use the Joint Solution credit line for new numbers'),
    );
    expect(within(card).getByText('Enter the key to turn this on')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Save' })).toBeDisabled();

    const key = within(card).getByLabelText('Console API key');
    expect(key).toHaveAttribute('type', 'password');
    fireEvent.change(key, { target: { value: 'bad key 1234' } });
    expect(within(card).getByText('No spaces')).toBeInTheDocument();
    await userEvent.clear(key);
    await userEvent.type(key, 'short');
    expect(within(card).getByText('At least 8 characters')).toBeInTheDocument();
    await userEvent.clear(key);
    fireEvent.change(key, { target: { value: `  ${FAKE_KEY}  ` } });
    expect(key).toHaveValue(FAKE_KEY);
    expect(within(card).getByText('Stored encrypted; never shown again')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Show API key' }));
    expect(key).toHaveAttribute('type', 'text');

    const delay = within(card).getByLabelText('Share delay (minutes)');
    await userEvent.clear(delay);
    await userEvent.type(delay, '2');
    expect(within(card).getByText('3–30')).toBeInTheDocument();
    await userEvent.clear(delay);
    await userEvent.type(delay, '5');

    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Joint Solution settings saved')).toBeInTheDocument();
    expect(admin.updateJointSolution).toHaveBeenCalledWith({
      enabled: true,
      currency: 'INR',
      shareDelayMinutes: 5,
      usageEveryHours: 6,
      apiKey: FAKE_KEY,
    });
    const after = await region();
    expect(await within(after).findByText('•••• 1234')).toBeInTheDocument();
    expect(within(after).getByLabelText('New console API key')).toHaveValue('');
    expect(within(after).queryByDisplayValue(FAKE_KEY)).not.toBeInTheDocument();
    expect(after).not.toHaveTextContent(FAKE_KEY);
  });

  it('settings without a new key leave the key out; Remove key sends null after a confirm', async () => {
    admin.getJointSolution.mockResolvedValue({ ...SETTINGS, enabled: true, keyLast4: '1234' });
    admin.updateJointSolution
      .mockResolvedValueOnce({ ...SETTINGS, enabled: true, keyLast4: '1234', usageEveryHours: 12 })
      .mockResolvedValueOnce({ ...SETTINGS, enabled: true, keyLast4: null, usageEveryHours: 12 });
    open();
    const card = await region();
    const every = await within(card).findByLabelText('Bill fetch every (hours)');
    await userEvent.clear(every);
    await userEvent.type(every, '25');
    expect(within(card).getByText('1–24')).toBeInTheDocument();
    await userEvent.clear(every);
    await userEvent.type(every, '12');
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(admin.updateJointSolution).toHaveBeenCalledWith({
        enabled: true,
        currency: 'INR',
        shareDelayMinutes: 4,
        usageEveryHours: 12,
      }),
    );

    await userEvent.click(await within(card).findByRole('button', { name: 'Remove key' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/stop getting the Joint Solution credit line/),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove key' }));
    expect(await screen.findByText('Console API key removed')).toBeInTheDocument();
    expect(admin.updateJointSolution).toHaveBeenLastCalledWith({ apiKey: null });
    expect(await within(await region()).findByText(/not saved/)).toBeInTheDocument();
  });

  it('a rejected key shows our words', async () => {
    admin.getJointSolution.mockResolvedValue({ ...SETTINGS, solutionId: null });
    admin.updateJointSolution.mockRejectedValue(
      httpError(422, 'JOINT_SOLUTION_KEY_INVALID', 'Authentication failed'),
    );
    open();
    const card = await region();
    expect(await within(card).findByText(/not set — set it above first/)).toBeInTheDocument();
    fireEvent.change(within(card).getByLabelText('Console API key'), {
      target: { value: FAKE_KEY },
    });
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));
    expect(
      await within(card).findByText(
        'Pinnacle rejected the console API key. Save a new key and try again.',
      ),
    ).toBeInTheDocument();
  });
});

describe('JS: account WhatsApp card rows on the joint credit line', () => {
  const base = fakeSession('owner');
  const detail = (rows: AdminWhatsAppChannelRow[]): AdminAccountDetail =>
    ({
      account: { ...base.account, id: 'acc1' },
      whatsappBilling: {
        metaPayer: 'platform',
        markupBps: null,
        fixedPrices: null,
        platformFeeMicros: null,
      },
      retention: fakeRetention(),
      whatsappChannels: rows,
    }) as AdminAccountDetail;
  const joint = (over: Partial<AdminWhatsAppChannelRow>): AdminWhatsAppChannelRow => ({
    ...fakeAdminWhatsAppRow({ provider: 'meta', status: 'action_needed' }),
    creditLineVia: 'pinnacle_joint',
    creditLineStatus: 'pending_share',
    creditLineRelayedAt: '2026-12-23T08:00:00.000Z',
    creditLineSharedAt: null,
    creditLineSuspendedAt: null,
    creditLineSuspendReason: null,
    creditLineError: null,
    ...over,
  });
  const pending = joint({ id: 'wa1', label: 'Sales' });
  const paused = joint({
    id: 'wa2',
    label: 'Support',
    status: 'connected',
    creditLineStatus: 'suspended',
    creditLineSharedAt: '2026-12-23T08:05:00.000Z',
    creditLineSuspendedAt: '2026-12-23T09:00:00.000Z',
    creditLineSuspendReason: 'Unpaid invoice',
  });
  const active = joint({
    id: 'wa3',
    label: 'Alerts',
    status: 'connected',
    creditLineStatus: 'attached',
  });
  const failed = joint({
    id: 'wa4',
    label: 'Promo',
    creditLineStatus: 'failed',
    creditLineError: 'waba currency mismatch',
  });
  const plain = fakeAdminWhatsAppRow({ id: 'wa5', label: 'Old', provider: 'meta' });
  const open = () =>
    renderWithProviders({
      routes: routes(<WhatsAppCard detail={detail([pending, paused, active, failed, plain])} />),
    });
  const row = async (label: string) => {
    const table = await screen.findByRole('table', { name: 'WhatsApp numbers' });
    const cell = await within(table).findByText(new RegExp(`^${label} ·`));
    const tr = cell.closest('tr');
    if (!tr) throw new Error('no row');
    return tr;
  };

  it('chips per status, times, reason and error words; nothing on other numbers', async () => {
    open();
    const p = await row('Sales');
    expect(within(p).getByText('Joint credit line: Waiting to share')).toBeInTheDocument();
    expect(within(p).getByRole('button', { name: 'Share now' })).toBeInTheDocument();
    expect(within(p).getByRole('button', { name: 'Pause billing' })).toBeInTheDocument();
    expect(within(p).queryByRole('button', { name: 'Resume billing' })).not.toBeInTheDocument();

    const s = await row('Support');
    expect(within(s).getByText('Joint credit line: Paused')).toBeInTheDocument();
    expect(within(s).getByText(/Unpaid invoice/)).toBeInTheDocument();
    expect(within(s).getByRole('button', { name: 'Resume billing' })).toBeInTheDocument();
    expect(within(s).queryByRole('button', { name: 'Pause billing' })).not.toBeInTheDocument();
    expect(within(s).queryByRole('button', { name: 'Share now' })).not.toBeInTheDocument();

    const a = await row('Alerts');
    expect(within(a).getByText('Joint credit line: Active')).toBeInTheDocument();
    expect(within(a).queryByRole('button', { name: 'Share now' })).not.toBeInTheDocument();
    expect(within(a).getByRole('button', { name: 'Pause billing' })).toBeInTheDocument();

    const f = await row('Promo');
    expect(within(f).getByText('Joint credit line: Failed')).toBeInTheDocument();
    expect(within(f).getByText('waba currency mismatch')).toBeInTheDocument();
    expect(within(f).getByRole('button', { name: 'Share now' })).toBeInTheDocument();
    expect(
      within(f).queryByRole('button', { name: 'Confirm credit line active' }),
    ).not.toBeInTheDocument();

    const o = await row('Old');
    expect(within(o).queryByText(/Joint credit line/)).not.toBeInTheDocument();
    expect(within(o).queryByRole('button', { name: 'Pause billing' })).not.toBeInTheDocument();
  });

  it('Share now: confirm, partner error words, then done', async () => {
    admin.shareJointCreditLine
      .mockRejectedValueOnce(
        httpError(502, 'JOINT_SOLUTION_PARTNER_ERROR', 'Partner error', ['WABA not found']),
      )
      .mockResolvedValueOnce({ ...pending, creditLineStatus: 'attached' });
    open();
    await userEvent.click(within(await row('Sales')).getByRole('button', { name: 'Share now' }));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/without waiting for the share delay/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Share now' }));
    expect(await screen.findByText('Pinnacle refused: WABA not found')).toBeInTheDocument();
    expect(admin.shareJointCreditLine).toHaveBeenCalledWith('wa1');

    await userEvent.click(within(await row('Sales')).getByRole('button', { name: 'Share now' }));
    dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Share now' }));
    expect(await screen.findByText('Credit line shared')).toBeInTheDocument();
  });

  it('Pause billing: the Pinnacle note, a 3–200 character reason, then done', async () => {
    admin.disableJointCreditLine.mockResolvedValue({ ...active, creditLineStatus: 'suspended' });
    open();
    await userEvent.click(
      within(await row('Alerts')).getByRole('button', { name: 'Pause billing' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Pause billing — Alerts' });
    expect(
      within(dialog).getByText(
        'Pinnacle has no revoke API yet: the credit line stays at Meta. NotifyNow stops sending; messages sent outside NotifyNow are still charged to the wallet. Ask Pinnacle to remove the credit line if the customer must not send at all.',
      ),
    ).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Pause billing' });
    const reason = within(dialog).getByLabelText('Reason');
    await userEvent.type(reason, 'ab');
    expect(confirm).toBeDisabled();
    fireEvent.change(reason, { target: { value: 'x'.repeat(201) } });
    expect(within(dialog).getByText('At most 200 characters')).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    fireEvent.change(reason, { target: { value: '  Customer asked to stop  ' } });
    await userEvent.click(confirm);
    expect(await screen.findByText('Billing paused')).toBeInTheDocument();
    expect(admin.disableJointCreditLine).toHaveBeenCalledWith('wa3', 'Customer asked to stop');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Resume billing: confirm, then done; cancel does nothing', async () => {
    admin.enableJointCreditLine.mockResolvedValue({ ...paused, creditLineStatus: 'attached' });
    open();
    await userEvent.click(
      within(await row('Support')).getByRole('button', { name: 'Resume billing' }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(admin.enableJointCreditLine).not.toHaveBeenCalled();
    await userEvent.click(
      within(await row('Support')).getByRole('button', { name: 'Resume billing' }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Resume billing' }),
    );
    expect(await screen.findByText('Billing resumed')).toBeInTheDocument();
    expect(admin.enableJointCreditLine).toHaveBeenCalledWith('wa2');
  });
});

describe('JS: outside-platform usage table', () => {
  const REPORT: JointUsageReport = {
    rows: [
      {
        accountId: 'a'.repeat(24),
        accountName: 'Demo Finance',
        wabaId: 'waba1',
        day: '2026-12-21',
        category: 'marketing',
        metaVolume: 12,
        ourVolume: 10,
        outsideVolume: 2,
        targetMicros: 1_985_000,
        metaCostMicros: 10_357_200,
        capturedMicros: 8_631_000,
        recoveredMicros: 1_985_000,
      },
      {
        accountId: 'a'.repeat(24),
        accountName: 'Demo Finance',
        wabaId: 'waba1',
        day: '2026-12-22',
        category: 'utility',
        metaVolume: 3,
        ourVolume: 0,
        outsideVolume: 3,
        targetMicros: 396_750,
        metaCostMicros: 345_000,
        capturedMicros: 0,
        recoveredMicros: 396_750,
      },
    ],
    totals: { metaCostMicros: 10_702_200, capturedMicros: 8_631_000, recoveredMicros: 2_381_750 },
  };
  const open = () => renderWithProviders({ routes: routes(<JointUsageTab />) });

  it('rows and totals in rupees; account and date filters; range limits', async () => {
    admin.jointUsage.mockResolvedValue(REPORT);
    open();
    const table = await screen.findByRole('table', { name: 'Outside-platform usage' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('2026-12-21Demo Financewaba1marketing12₹10.36₹8.63₹1.99');
    expect(rows[3]).toHaveTextContent('Total₹10.70₹8.63₹2.38');
    const first = admin.jointUsage.mock.calls[0]?.[0];
    expect(first?.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(first?.accountId).toBeUndefined();

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-22' } });
    await waitFor(() =>
      expect(admin.jointUsage).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-22' }),
    );
    const account = screen.getByRole('textbox', { name: 'Account id (optional)' });
    await userEvent.type(account, 'abc');
    expect(screen.getByText('A 24-character account id')).toBeInTheDocument();
    await userEvent.clear(account);
    await userEvent.type(account, 'a'.repeat(24));
    await waitFor(() =>
      expect(admin.jointUsage).toHaveBeenLastCalledWith({
        from: '2026-12-01',
        to: '2026-12-22',
        accountId: 'a'.repeat(24),
      }),
    );

    const calls = admin.jointUsage.mock.calls.length;
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-08-01' } });
    expect(screen.getByText('At most 92 days')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-23' } });
    expect(screen.getByText('"From" must be on or before "To"')).toBeInTheDocument();
    expect(admin.jointUsage).toHaveBeenCalledTimes(calls);
  });

  it('empty and error states', async () => {
    admin.jointUsage.mockResolvedValueOnce({
      rows: [],
      totals: { metaCostMicros: 0, capturedMicros: 0, recoveredMicros: 0 },
    });
    const a = open();
    expect(await screen.findByText('No Joint Solution usage in these days')).toBeInTheDocument();
    a.unmount();
    admin.jointUsage.mockRejectedValueOnce(httpError(500, 'INTERNAL_ERROR', 'Nope'));
    open();
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  });

  it('the WhatsApp billing page has the tab', async () => {
    admin.jointUsage.mockResolvedValue(REPORT);
    renderWithProviders({ route: '/admin/whatsapp-billing?tab=joint-usage' });
    expect(
      await screen.findByRole('heading', { name: 'Outside-platform usage (Joint Solution)' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('table', { name: 'Outside-platform usage' }),
    ).toBeInTheDocument();
  });
});

describe('JS: send refused while the joint credit line is not active', () => {
  it('WA_CREDIT_LINE_INACTIVE reads the same in WhatsApp, inbox and template errors', () => {
    const err = httpError(409, 'WA_CREDIT_LINE_INACTIVE', 'server words');
    const text = 'WhatsApp billing for this number is not active. Contact support.';
    expect(whatsappErrorMessage(err)).toBe(text);
    expect(inboxErrorMessage(err)).toBe(text);
    expect(templateErrorMessage(err)).toBe(text);
  });
});
