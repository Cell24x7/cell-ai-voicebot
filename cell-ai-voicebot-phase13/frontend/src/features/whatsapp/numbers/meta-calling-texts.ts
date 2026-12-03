import type { MetaCalling, MetaCallingStepKey } from '@/services/api/types';

/** PMC: texts of "Calling on karo (Meta direct)" (managed numbers). */
export const META_CALLING_EXPLAIN =
  'Messages, templates, campaigns aur credit line Pinnacle par hi rahenge. Sirf calls Meta Graph se chalengi. Call ka Meta charge Pinnacle credit line se hi jayega.';

export const META_CALLING_STEP_LABELS: Record<MetaCallingStepKey, string> = {
  token: 'Meta access mila',
  verify: 'Number verified (same WhatsApp account + number)',
  app_subscribed: 'Hamara app WhatsApp account par subscribed',
  fields: '`calls` webhook humare URL par',
  calling_on: 'Calling ON at WhatsApp',
};

/** WPC: a managed number's calls run over Pinnacle unless Meta direct is on. */
export const PARTNER_CALLING_EXPLAIN =
  'Calls Pinnacle ke API (is number ki API key) se chalengi — incoming aur outgoing dono. Meta direct optional hai.';

export const META_DIRECT_OPTIONAL_EXPLAIN =
  'Optional: sirf calls Meta Graph se chalana (Meta App Review / Multi-Partner Solution chahiye). Pinnacle se calls ke liye iski zaroorat nahi.';

/** WCE: Pinnacle doesn't relay `calls` — our Meta app receives them, actions stay on Pinnacle. */
export const META_EVENTS_EXPLAIN =
  'Agar call aane par ring hoti hai lekin yahan card nahi aata, to Pinnacle call events forward nahi kar raha. Is option se call events Meta se seedhe hum tak aayenge; Accept, Call aur settings Pinnacle ki API key se hi chalenge (Meta App Review ki zaroorat nahi).';

export const META_EVENTS_DIALOG_EXPLAIN =
  'Hamara Meta app is WhatsApp account ke call events (webhook) sunega. Calls ka Accept / Call / Reject aur calling settings Pinnacle se hi chalenge. Messages, templates, campaigns aur credit line Pinnacle par hi rahenge.';

export const META_EVENTS_STATUS_LABELS: Record<MetaCalling['status'], string> = {
  off: 'Calls via Pinnacle',
  on: 'Call events via Meta',
  error: 'Call events via Meta — stopped',
};

export const META_CALLING_STATUS_LABELS: Record<MetaCalling['status'], string> = {
  off: 'Calls via Pinnacle',
  on: 'Calls via Meta',
  error: 'Calls via Meta — stopped',
};

export const META_CALLING_METHOD_LABELS: Record<NonNullable<MetaCalling['method']>, string> = {
  embedded_signup: 'Continue with Facebook',
  system_user_token: 'System User token',
};
