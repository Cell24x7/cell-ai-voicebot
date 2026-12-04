import type { ApiError, ApiErrorDetail } from '@/services/api/errors';

type MetaErrorShape = Partial<Pick<ApiErrorDetail, 'metaCode' | 'metaSubcode' | 'fbtraceId'>> & {
  op?: string;
  message?: string;
  /** WPC: `provider_*` = the partner's (Pinnacle's) answer. */
  type?: string;
};

/** WPC: an error that came from Pinnacle (managed number), not from Meta. */
export const isPartnerErrorType = (type: string | null | undefined): boolean =>
  Boolean(type?.startsWith('provider_'));

const knownHint = (code: number | undefined): string | undefined => {
  if (code === 131009 || code === 100)
    return 'Call audio ka format Meta ne mana kiya — support ko bhejein.';
  // WCF: our app may read the WhatsApp account but not place / answer calls on it
  if (code === 10 || code === 200)
    return "Meta ne humare app ko is WhatsApp account par calls ki permission nahi di. Meta App Dashboard → App Review mein whatsapp_business_messaging 'Advanced access' chahiye, aur partner (Pinnacle) credit line wale number ke liye Pinnacle ke saath Multi-Partner Solution — Check / Fix se ye theek nahi hoga.";
  if (code === 190) return 'Meta access band — Calls via Meta direct → Check / Fix.';
  // the call's SDP (audio setup), not a calling block on the number
  if (code === 138007 || code === 138008)
    return 'Call audio (SDP) ka format Meta ne mana kiya — support ko bhejein.';
  if (code !== undefined && code >= 138000 && code <= 138999)
    return 'WhatsApp ne is number par calling rok rakhi hai.';
  return undefined;
};

export const metaErrorText = (
  error: MetaErrorShape | ApiError | null | undefined,
): string | null => {
  if (!error) return null;
  const shape = error as MetaErrorShape;
  const detail =
    'details' in error ? error.details.find((item) => item.metaCode !== undefined) : undefined;
  const code = shape.metaCode ?? detail?.metaCode;
  const subcode = shape.metaSubcode ?? detail?.metaSubcode;
  const op = shape.op ?? detail?.op;
  const message = detail?.message || shape.message;
  // WPC: Pinnacle's own words — no Meta code / Meta App Review hint
  if (isPartnerErrorType(shape.type)) {
    return [`Pinnacle${op ? ` (${op})` : ''}`, message].filter(Boolean).join(': ');
  }
  const title =
    code === undefined
      ? 'Meta error'
      : `Meta ${code}${subcode === undefined ? '' : `/${subcode}`}${op ? ` (${op})` : ''}`;
  const hint =
    knownHint(code) ??
    (message && /messaging limit|not eligible|calling is unavailable/i.test(message)
      ? 'Is number ki messaging limit kam ho sakti hai — Meta calling ke liye 2,000/din chahta hai.'
      : undefined);
  return [title, message, hint].filter(Boolean).join(': ');
};
