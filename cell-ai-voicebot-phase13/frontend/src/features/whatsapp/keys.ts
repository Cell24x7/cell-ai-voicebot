/** Query keys (src/README.md convention). */
export const whatsappKeys = {
  all: ['whatsapp'] as const,
  config: (accountId: string) => ['whatsapp', 'config', accountId] as const,
  channels: ['whatsapp', 'channels'] as const,
  channel: (id: string) => ['whatsapp', 'channel', id] as const,
  profile: (id: string) => ['whatsapp', 'profile', id] as const,
  adminProfile: (id: string) => ['whatsapp', 'admin', 'profile', id] as const,
  adminStatus: ['whatsapp', 'admin', 'status'] as const,
  // JS: Pinnacle Joint Solution credit line (superadmin)
  jointSolution: ['whatsapp', 'admin', 'joint-solution'] as const,
  jointUsage: (query: { accountId?: string; from?: string; to?: string }) =>
    ['whatsapp', 'admin', 'joint-usage', query] as const,
  adminEvents: (status?: string) => ['whatsapp', 'admin', 'events', status ?? 'all'] as const,
};
