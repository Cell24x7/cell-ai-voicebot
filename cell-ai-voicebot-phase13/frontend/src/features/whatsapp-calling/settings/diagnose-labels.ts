/** Test calling API steps (backend `diagnose.service.ts`). */
export const DIAGNOSE_STEP_LABELS: Record<string, string> = {
  token: 'Meta access (token)',
  phone: 'Number (messaging limit, quality)',
  settings: 'Calling at WhatsApp',
  webhook: 'Call events to us (webhook)',
  send: 'Our app may place / answer calls',
  permission: 'Customer call permission',
};

/** WPC: the same steps on a managed number, checked against Pinnacle's API. */
export const PARTNER_DIAGNOSE_STEP_LABELS: Record<string, string> = {
  token: 'Pinnacle API key',
  phone: 'Number facts',
  settings: 'Call settings (set from here)',
  webhook: 'Call events to us (Pinnacle webhook)',
  send: 'Pinnacle calls API',
  permission: 'Customer call permission',
};

export const diagnoseLabel = (key: string, partner: boolean): string =>
  (partner ? PARTNER_DIAGNOSE_STEP_LABELS : DIAGNOSE_STEP_LABELS)[key] ?? key;
