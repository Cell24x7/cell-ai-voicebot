import type { SvgIconComponent } from '@mui/icons-material';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import ContactsOutlined from '@mui/icons-material/ContactsOutlined';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import DialpadOutlined from '@mui/icons-material/DialpadOutlined';
import DomainOutlined from '@mui/icons-material/DomainOutlined';
import ExtensionOutlined from '@mui/icons-material/ExtensionOutlined';
import ForumOutlined from '@mui/icons-material/ForumOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import MonitorHeartOutlined from '@mui/icons-material/MonitorHeartOutlined';
import PhoneInTalkOutlined from '@mui/icons-material/PhoneInTalkOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import RequestQuoteOutlined from '@mui/icons-material/RequestQuoteOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import SmartToyOutlined from '@mui/icons-material/SmartToyOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';

export interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: SvgIconComponent;
  /** Hidden without this permission. */
  permission?: string;
  /** Hidden without at least one of these (the page shows the parts each allows). */
  anyPermission?: readonly string[];
  /** Platform superadmins only. */
  platformOnly?: boolean;
  /** With `platformOnly`: the platform team (staff) sees it too (Accounts). */
  staffToo?: boolean;
  /** Phase 19: reseller accounts only. */
  resellerOnly?: boolean;
  /** Not built yet — hidden until its phase ships. */
  phase?: number;
  /** Shows a count badge (see `Sidebar`). */
  badge?: 'inbox-unread';
}

/** Sidebar menu. Items with `phase` stay hidden until that phase is live. */
export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/', icon: DashboardOutlined },
  {
    key: 'contacts',
    label: 'Contacts',
    path: '/contacts',
    icon: ContactsOutlined,
    permission: 'contacts.read',
    phase: 3,
  },
  {
    key: 'wallet',
    label: 'Wallet',
    path: '/wallet',
    icon: AccountBalanceWalletOutlined,
    permission: 'wallet.read',
    phase: 4,
  },
  {
    key: 'agents',
    label: 'AI agents',
    path: '/agents',
    icon: SmartToyOutlined,
    permission: 'agents.read',
    phase: 5,
  },
  {
    key: 'knowledge',
    label: 'Knowledge',
    path: '/knowledge',
    icon: MenuBookOutlined,
    permission: 'agents.read',
    phase: 5,
  },
  {
    key: 'flows',
    label: 'Call flows',
    path: '/flows',
    icon: AccountTreeOutlined,
    permission: 'flows.read',
    phase: 6,
  },
  {
    key: 'calls',
    label: 'Calls',
    path: '/calls',
    icon: PhoneInTalkOutlined,
    permission: 'calls.read',
    phase: 7,
  },
  {
    key: 'campaigns',
    label: 'Campaigns',
    path: '/campaigns',
    icon: CampaignOutlined,
    anyPermission: ['campaigns.read', 'whatsapp.campaigns.read'],
    phase: 8,
  },
  {
    key: 'inbox',
    label: 'Inbox',
    path: '/inbox',
    icon: ForumOutlined,
    permission: 'inbox.read',
    phase: 10,
    badge: 'inbox-unread',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    path: '/whatsapp',
    icon: ChatOutlined,
    permission: 'whatsapp.read',
    phase: 9,
  },
  {
    key: 'reports',
    label: 'Reports',
    path: '/reports',
    icon: InsightsOutlined,
    permission: 'reports.read',
    phase: 14,
  },
  {
    key: 'integrations',
    label: 'Integrations',
    path: '/integrations',
    icon: ExtensionOutlined,
    // webhooks / after the call need integrations.manage; Google Sheets contacts.import
    anyPermission: ['integrations.manage', 'contacts.import'],
    phase: 15,
  },
  {
    key: 'reseller',
    label: 'Reseller',
    path: '/reseller',
    icon: StorefrontOutlined,
    permission: 'reseller.read',
    resellerOnly: true,
  },
  { key: 'team', label: 'Team', path: '/team', icon: GroupOutlined, permission: 'team.read' },
  { key: 'settings', label: 'Settings', path: '/settings/profile', icon: SettingsOutlined },
  {
    key: 'admin',
    label: 'Accounts',
    path: '/admin/accounts',
    icon: DomainOutlined,
    platformOnly: true,
    staffToo: true,
  },
  {
    key: 'admin-team',
    label: 'Platform team',
    path: '/admin/team',
    icon: BadgeOutlined,
    platformOnly: true,
  },
  {
    key: 'admin-billing',
    label: 'Billing',
    path: '/admin/billing',
    icon: ReceiptLongOutlined,
    platformOnly: true,
    phase: 4,
  },
  {
    key: 'admin-whatsapp',
    label: 'WhatsApp setup',
    path: '/admin/whatsapp',
    icon: ForumOutlined,
    platformOnly: true,
    phase: 9,
  },
  {
    key: 'admin-whatsapp-billing',
    label: 'WhatsApp billing',
    path: '/admin/whatsapp-billing',
    icon: RequestQuoteOutlined,
    platformOnly: true,
    phase: 11,
  },
  {
    key: 'admin-system',
    label: 'System',
    path: '/admin/system',
    icon: MonitorHeartOutlined,
    platformOnly: true,
    phase: 17,
  },
  {
    key: 'admin-phone-numbers',
    label: 'Phone numbers',
    path: '/admin/phone-numbers',
    icon: DialpadOutlined,
    platformOnly: true,
    phase: 18,
  },
];

/** The phase currently shipped — items of later phases are hidden. */
export const LIVE_PHASE = 19;

/** `platform`: `true` / `'superadmin'` = superadmin, `'staff'` = platform team (Accounts only). */
export const visibleNavItems = (
  can: (permission: string) => boolean,
  platform: boolean | 'superadmin' | 'staff' | null,
  livePhase = LIVE_PHASE,
  isReseller = false,
): NavItem[] => {
  const superadmin = platform === true || platform === 'superadmin';
  const staff = platform === 'staff';
  return NAV_ITEMS.filter(
    (item) =>
      (item.phase === undefined || item.phase <= livePhase) &&
      (!item.permission || can(item.permission)) &&
      (!item.anyPermission || item.anyPermission.some(can)) &&
      (!item.platformOnly || superadmin || (staff && item.staffToo === true)) &&
      (!item.resellerOnly || isReseller),
  );
};
