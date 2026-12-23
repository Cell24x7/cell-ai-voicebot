/** JS: Pinnacle Joint Solution credit line — superadmin texts. */
type ChipColor = 'default' | 'info' | 'success' | 'warning' | 'error';

const CHIP: Record<string, { label: string; color: ChipColor }> = {
  pending_share: { label: 'Waiting to share', color: 'info' },
  attached: { label: 'Active', color: 'success' },
  suspended: { label: 'Paused', color: 'warning' },
  failed: { label: 'Failed', color: 'error' },
};

export const jointChipLabel = (status: string): string =>
  CHIP[status]?.label ?? status.replace(/_/g, ' ');
export const jointChipColor = (status: string): ChipColor => CHIP[status]?.color ?? 'default';

export const JOINT_ROW_TEXTS = {
  pauseNote:
    'Pinnacle has no revoke API yet: the credit line stays at Meta. NotifyNow stops sending; messages sent outside NotifyNow are still charged to the wallet. Ask Pinnacle to remove the credit line if the customer must not send at all.',
  shareConfirm:
    'Sends this number to Pinnacle now, without waiting for the share delay. When Pinnacle shares the credit line, setup continues and the number connects.',
  resumeConfirm:
    'NotifyNow sends on this number again. If the credit line was never shared, it is shared first.',
} as const;

/** The settings card on `/admin/whatsapp`. */
export const JOINT_TEXTS = {
  title: 'Pinnacle Joint Solution credit line',
  note: 'Applies to new Meta-direct numbers where the platform pays Meta. Numbers already connected are not changed.',
  keyHelper: 'Stored encrypted; never shown again',
} as const;
