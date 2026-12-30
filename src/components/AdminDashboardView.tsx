import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Handshake,
  ImagePlus,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Repeat,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  Sun,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminOverviewResponse,
  AuthUser,
  CheckInLog,
  EventCategory,
  IssuedTicket,
  OrderRecord,
  PromoCampaign,
  ResaleListing,
  SellerEscrowEntry,
  SiteContentMap,
  StaffPermission,
  TicketEvent,
} from '../types';
import { formatDateTimePt, formatKz } from '../utils/format';
import { getEventPriceTrend } from '../utils/media';
import {
  getEffectivePermissions,
  hasPermission,
  PERMISSION_CATALOG,
  ROLE_META,
} from '../utils/rbac';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel';
import { AdminCmsEditorPanel } from './AdminCmsEditorPanel';
import { AdminNotificationsPanel } from './AdminNotificationsPanel';
import { AdminPartnersTestimonialsPanel } from './AdminPartnersTestimonialsPanel';
import { AdminPromoCampaignsPanel } from './AdminPromoCampaignsPanel';
import { AdminSystemLogsPanel } from './AdminSystemLogsPanel';
import { AdminUsersAccessPanel } from './AdminUsersAccessPanel';
import { BrandMark } from './BrandMark';
import { EventTicketEditorModal } from './EventTicketEditorModal';
import { PriceChangeTag } from './PriceChangeTag';

interface AdminDashboardViewProps {
  adminUser: AuthUser;
  adminToken: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  events: TicketEvent[];
  orders: OrderRecord[];
  tickets: IssuedTicket[];
  checkInLogs: CheckInLog[];
  resaleListings: ResaleListing[];
  escrowEntries: SellerEscrowEntry[];
  campaigns: PromoCampaign[];
  siteContent: SiteContentMap;
  onCreateEvent: (event: TicketEvent) => void;
  onUpdateEvent: (event: TicketEvent) => void;
  onToggleFeaturedEvent: (eventId: string) => void;
  onDeleteEvent: (eventId: string) => void;
  onSelectEvent: (event: TicketEvent) => void;
  onToggleListingStatus: (listingId: string) => void;
  onRemoveListing: (listingId: string) => void;
  onReleaseEscrow: (entryId: string) => void;
  onWithdrawEscrow: (entryId: string) => void;
  onCampaignsChanged: () => void;
  onNotificationsChanged: () => void;
  onSiteContentUpdated: (next: SiteContentMap) => void;
  onShowcaseChanged: () => void;
  onLogoutAdmin: () => void;
  onBackToStore: () => void;
}

type AdminSection =
  | 'overview'
  | 'analytics'
  | 'events'
  | 'transactions'
  | 'resales'
  | 'campaigns'
  | 'notifications'
  | 'cms'
  | 'partners'
  | 'users'
  | 'logs'
  | 'settings';

interface NavItemDef {
  id: AdminSection;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'Principal' | 'Operações' | 'Crescimento & Conteúdo' | 'Segurança & Sistema';
  requiredPermission?: StaffPermission;
  anyPermissions?: StaffPermission[];
}

const ADMIN_NAV: NavItemDef[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, group: 'Principal' },
  {
    id: 'analytics',
    label: 'Visitas & Tráfego',
    icon: BarChart3,
    group: 'Principal',
    requiredPermission: 'view_analytics',
  },
  {
    id: 'events',
    label: 'Eventos & Bilhetes',
    icon: CalendarDays,
    group: 'Operações',
    requiredPermission: 'manage_events',
  },
  {
    id: 'transactions',
    label: 'Transações MCX',
    icon: Receipt,
    group: 'Operações',
    requiredPermission: 'view_transactions',
  },
  {
    id: 'resales',
    label: 'Revendas & Custódia',
    icon: Repeat,
    group: 'Operações',
    requiredPermission: 'manage_resales',
  },
  {
    id: 'campaigns',
    label: 'Anúncios, Popups & CTAs',
    icon: Megaphone,
    group: 'Crescimento & Conteúdo',
    requiredPermission: 'manage_campaigns',
  },
  {
    id: 'notifications',
    label: 'Notificações',
    icon: Bell,
    group: 'Crescimento & Conteúdo',
    requiredPermission: 'manage_notifications',
  },
  {
    id: 'cms',
    label: 'Editor de Textos (CMS)',
    icon: FileText,
    group: 'Crescimento & Conteúdo',
    requiredPermission: 'manage_cms',
  },
  {
    id: 'partners',
    label: 'Parceiros & Depoimentos',
    icon: Handshake,
    group: 'Crescimento & Conteúdo',
    requiredPermission: 'manage_partners',
  },
  {
    id: 'users',
    label: 'Utilizadores & Equipa',
    icon: Users,
    group: 'Segurança & Sistema',
    requiredPermission: 'manage_users',
  },
  {
    id: 'logs',
    label: 'Logs & Eventos',
    icon: ScrollText,
    group: 'Segurança & Sistema',
    requiredPermission: 'view_audit',
  },
  {
    id: 'settings',
    label: 'Cupões & Config. EMIS',
    icon: Settings,
    group: 'Segurança & Sistema',
    anyPermissions: ['manage_coupons', 'manage_settings'],
  },
];

const NAV_GROUPS: NavItemDef['group'][] = [
  'Principal',
  'Operações',
  'Crescimento & Conteúdo',
  'Segurança & Sistema',
];

const CATEGORIES: EventCategory[] = [
  'Festivais',
  'Música',
  'Desporto',
  'Teatro & Cultura',
  'Conferências',
];

const DEFAULT_COVER_BY_CATEGORY: Record<EventCategory, string> = {
  Festivais: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
  Música: '/src/assets/images/event_semba_orchestra_1797204353509.jpg',
  Conferências: '/src/assets/images/event_tech_summit_1797204353762.jpg',
  'Teatro & Cultura': '/src/assets/images/event_cinema_teatro_1797204355024.jpg',
  Desporto: '/src/assets/images/event_girabola_derby_1797204355609.jpg',
};

export function AdminDashboardView({
  adminUser,
  adminToken,
  theme,
  onToggleTheme,
  events,
  orders,
  tickets,
  checkInLogs,
  resaleListings,
  escrowEntries,
  campaigns,
  siteContent,
  onCreateEvent,
  onUpdateEvent,
  onToggleFeaturedEvent,
  onDeleteEvent,
  onSelectEvent,
  onToggleListingStatus,
  onRemoveListing,
  onReleaseEscrow,
  onWithdrawEscrow,
  onCampaignsChanged,
  onNotificationsChanged,
  onSiteContentUpdated,
  onShowcaseChanged,
  onLogoutAdmin,
  onBackToStore,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [txStatusFilter, setTxStatusFilter] = useState<string>('ALL');

  // Create & Edit Event state
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TicketEvent | null>(null);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtSubtitle, setEvtSubtitle] = useState('');
  const [evtCategory, setEvtCategory] = useState<EventCategory>('Festivais');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtCity, setEvtCity] = useState('Luanda');
  const [evtDate, setEvtDate] = useState('2027-02-20');
  const [evtTime, setEvtTime] = useState('19h00 — 01h00');
  const [evtOrganizer, setEvtOrganizer] = useState('realiza.ao Produções');
  const [evtPrice, setEvtPrice] = useState('12000');
  const [evtCap, setEvtCap] = useState('300');
  const [evtPoster, setEvtPoster] = useState('');

  // Coupons & Settings form state
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState('15');
  const [feePctInput, setFeePctInput] = useState('5');
  const [entityInput, setEntityInput] = useState('00741');
  const [noticeInput, setNoticeInput] = useState('');

  const showNotice = useCallback((msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        onLogoutAdmin();
        return;
      }
      const data = (await res.json()) as AdminOverviewResponse & { error?: string };
      if (!res.ok) {
        setApiError(data.error || 'Erro ao carregar dados do painel administrativo.');
      } else {
        setOverview(data);
        setFeePctInput(String(Number((data.settings.serviceFeeRate * 100).toFixed(2))));
        setEntityInput(data.settings.mcxEntityCode);
        setNoticeInput(data.settings.maintenanceNotice || '');
      }
    } catch {
      setApiError('Falha de ligação ao servidor realiza.ao.');
    } finally {
      setLoading(false);
    }
  }, [adminToken, onLogoutAdmin]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Effective actor role & permissions synced fresh from server
  const actorRole = overview?.actor?.role || adminUser.role;
  const actorId = overview?.actor?.id || adminUser.id;
  const actorDepartment = overview?.actor?.department || adminUser.department;
  const effectivePermissions = useMemo(
    () =>
      getEffectivePermissions(
        actorRole,
        overview?.actor?.permissions || adminUser.permissions
      ),
    [actorRole, overview?.actor?.permissions, adminUser.permissions]
  );

  const can = useCallback(
    (perm: StaffPermission) => hasPermission(actorRole, effectivePermissions, perm),
    [actorRole, effectivePermissions]
  );

  const visibleNav = useMemo(
    () =>
      ADMIN_NAV.filter((item) => {
        if (item.requiredPermission) return can(item.requiredPermission);
        if (item.anyPermissions) return item.anyPermissions.some((p) => can(p));
        return true;
      }),
    [can]
  );

  useEffect(() => {
    if (!visibleNav.some((n) => n.id === section)) {
      setSection('overview');
    }
  }, [visibleNav, section]);

  const isStaffWorkspace = actorRole === 'staff';
  const roleMeta = ROLE_META[actorRole] || ROLE_META.admin;

  const metrics = useMemo(() => {
    const totalCapacity = events.reduce(
      (s, e) => s + e.tiers.reduce((ts, t) => ts + t.capacity, 0),
      0
    );
    const totalSold = events.reduce(
      (s, e) => s + e.tiers.reduce((ts, t) => ts + t.sold, 0),
      0
    );
    const catalogRevenueKz = events.reduce(
      (s, e) => s + e.tiers.reduce((ts, t) => ts + t.sold * t.priceKz, 0),
      0
    );
    const serverTxTotalKz = (overview?.transactions || [])
      .filter((t) => t.status === 'AUTHORIZED')
      .reduce((s, t) => s + t.amountKz, 0);
    const sessionOrderTotalKz = orders.reduce((s, o) => s + o.totalKz, 0);
    const checkedInCount = tickets.filter((t) => t.checkedIn).length;
    const occupancyPct =
      totalCapacity > 0 ? Math.round((totalSold / totalCapacity) * 100) : 0;
    const restrictedUsersCount = (overview?.users || []).filter(
      (u) => u.status !== 'ACTIVE'
    ).length;

    return {
      totalCapacity,
      totalSold,
      catalogRevenueKz,
      liveVolumeKz: Math.max(serverTxTotalKz, sessionOrderTotalKz),
      checkedInCount,
      occupancyPct,
      restrictedUsersCount,
    };
  }, [events, overview, orders, tickets]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<EventCategory, { count: number; sold: number; revenueKz: number }>();
    for (const cat of CATEGORIES) {
      map.set(cat, { count: 0, sold: 0, revenueKz: 0 });
    }
    for (const evt of events) {
      const entry = map.get(evt.category) || { count: 0, sold: 0, revenueKz: 0 };
      entry.count += 1;
      entry.sold += evt.tiers.reduce((s, t) => s + t.sold, 0);
      entry.revenueKz += evt.tiers.reduce((s, t) => s + t.sold * t.priceKz, 0);
      map.set(evt.category, entry);
    }
    const maxRev = Math.max(1, ...Array.from(map.values()).map((v) => v.revenueKz));
    return Array.from(map.entries()).map(([cat, stats]) => ({
      cat,
      ...stats,
      pct: Math.round((stats.revenueKz / maxRev) * 100),
    }));
  }, [events]);

  const combinedTransactions = useMemo(() => {
    const serverList = overview?.transactions || [];
    const seenOrders = new Set(serverList.map((t) => t.orderId));
    const localExtras = orders
      .filter((o) => !seenOrders.has(o.id))
      .map((o) => ({
        txId: o.txId,
        orderId: o.id,
        mode: 'sandbox' as const,
        method: o.method,
        status: o.status,
        amountKz: o.totalKz,
        subtotalKz: o.subtotalKz,
        serviceFeeKz: o.serviceFeeKz,
        discountKz: o.discountKz,
        couponCode: o.couponCode,
        mcxReference: o.mcxReference,
        phoneMasked: o.buyerPhone,
        buyerName: o.buyerName,
        buyerEmail: o.buyerEmail,
        itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
        createdAt: o.createdAt,
        paidAt: o.paidAt,
      }));
    const merged = [...serverList, ...localExtras];
    if (txStatusFilter === 'ALL') return merged;
    return merged.filter((t) => t.status === txStatusFilter);
  }, [overview, orders, txStatusFilter]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          code: couponCode.trim().toUpperCase(),
          discountPct: Number(couponPct),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setApiError(data.error || 'Erro ao criar cupão.');
        return;
      }
      setCouponCode('');
      showNotice('Cupão promocional activado no checkout MCX.');
      loadOverview();
    } catch {
      setApiError('Erro de comunicação ao criar cupão.');
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    try {
      const res = await fetch(`/api/admin/coupons/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        showNotice(`Cupão ${code} removido.`);
        loadOverview();
      }
    } catch {
      setApiError('Erro ao remover cupão.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          serviceFeeRate: Number(feePctInput) / 100,
          mcxEntityCode: entityInput.trim(),
          maintenanceNotice: noticeInput.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setApiError(data.error || 'Erro ao guardar configurações.');
        return;
      }
      showNotice('Configurações da plataforma realiza.ao guardadas.');
      loadOverview();
    } catch {
      setApiError('Falha ao guardar configurações.');
    }
  };

  const handlePosterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/') || file.size > 2.5 * 1024 * 1024) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        setEvtPoster(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAdminCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Math.max(500, Math.round(Number(evtPrice) || 10000));
    const cap = Math.max(10, Math.round(Number(evtCap) || 200));
    const formattedDate = new Intl.DateTimeFormat('pt-AO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
      .format(new Date(`${evtDate}T12:00:00`))
      .replace('.', '');
    const id = `evt-adm-${Date.now()}`;

    onCreateEvent({
      id,
      slug: evtTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, ''),
      title: evtTitle.trim(),
      subtitle:
        evtSubtitle.trim() ||
        'Evento oficial publicado pela administração realiza.ao.',
      category: evtCategory,
      dateLabel: formattedDate,
      isoDate: evtDate,
      timeLabel: evtTime.trim() || '19h00 — 01h00',
      doorsOpen: '1 hora antes',
      venue: evtVenue.trim(),
      city: evtCity.trim() || 'Luanda',
      organizer: evtOrganizer.trim() || 'realiza.ao Produções',
      imageUrl: evtPoster || DEFAULT_COVER_BY_CATEGORY[evtCategory],
      featured: true,
      ageRating: '+16 anos',
      description:
        evtSubtitle.trim() ||
        'Bilhetes digitais verificados com QR Code assinado e pagamento Multicaixa Express.',
      highlights: [
        'Emissão instantânea de QR Code assinado',
        'Pagamento Multicaixa Express e Referência EMIS',
        'Garantia SafeTicket na portaria',
      ],
      tiers: [
        {
          id: `${id}-geral`,
          name: 'Bilhete Geral',
          description: 'Acesso completo ao evento com entrada QR rápida.',
          priceKz: price,
          capacity: cap,
          sold: 0,
          quantidade_total: cap,
          quantidade_vendida: 0,
          quantidade_reservada: 0,
          status: 'ATIVO',
          perks: ['Bilhete digital realiza.ao', 'Acesso rápido na portaria'],
        },
        {
          id: `${id}-vip`,
          name: 'Área VIP',
          description: 'Zona privilegiada com acesso prioritário.',
          priceKz: Math.round(price * 2),
          capacity: Math.max(20, Math.round(cap * 0.25)),
          sold: 0,
          quantidade_total: Math.max(20, Math.round(cap * 0.25)),
          quantidade_vendida: 0,
          quantidade_reservada: 0,
          status: 'ATIVO',
          perks: ['Acesso VIP prioritário', 'Área reservada'],
        },
      ],
    });

    setEvtTitle('');
    setEvtSubtitle('');
    setEvtVenue('');
    setEvtPoster('');
    setShowCreateEvent(false);
    showNotice('Novo evento publicado no palco principal.');
  };

  const handleExportTransactionsCsv = () => {
    const headers = [
      'Pedido',
      'Ref_MCX',
      'Metodo',
      'Estado',
      'Titular',
      'Email',
      'Valor_Kz',
      'Data',
    ];
    const rows = combinedTransactions.map((t) => [
      t.orderId,
      t.mcxReference,
      t.method,
      t.status,
      t.buyerName,
      t.buyerEmail,
      String(t.amountKz),
      t.paidAt || t.createdAt,
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `realiza-ao-admin-transacoes-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activeNavItem = ADMIN_NAV.find((item) => item.id === section) || ADMIN_NAV[0];
  const resolvedCampaigns = overview?.campaigns || campaigns;
  const resolvedSiteContent = overview?.siteContent || siteContent;

  const dailyVisits = overview?.analytics?.dailySeries || [];
  const maxMiniVisits = Math.max(1, ...dailyVisits.map((d) => d.visits));

  const inputCls =
    'w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  const selectSection = (next: AdminSection) => {
    setSection(next);
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0A0A0C] text-white border-r border-white/10">
      {/* Sidebar Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold tracking-tight text-white truncate">
              realiza<span className="text-[#89CFF0]">.ao</span>
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#FF5A00] truncate">
              {isStaffWorkspace ? 'Painel Equipa' : 'Consola Admin'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Fechar menu lateral"
          className="lg:hidden w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Left Navigation */}
      <nav
        aria-label="Menu lateral administrativo"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {NAV_GROUPS.map((group) => {
          const items = visibleNav.filter((item) => item.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              <p className="px-3 text-[10px] font-mono font-semibold uppercase tracking-wider text-white/40">
                {group}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSection(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 h-9 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#FF5A00] text-white font-semibold shadow-[0_4px_14px_rgba(255,90,0,0.35)]'
                        : 'text-white/75 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Operator Card + Footer Controls */}
      <div className="p-3 border-t border-white/10 space-y-2.5 shrink-0 bg-[#0E1016]">
        <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] text-[#89CFF0] uppercase tracking-wider">
              {roleMeta.shortLabel} · L{roleMeta.level}
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#FF5A00] shrink-0" />
          </div>
          <p className="font-semibold text-white truncate">{adminUser.name}</p>
          <p className="text-[11px] text-white/55 truncate">{adminUser.email}</p>
          {actorDepartment && (
            <p className="text-[11px] text-[#89CFF0] flex items-center gap-1.5 truncate">
              <Briefcase className="w-3 h-3 shrink-0" />
              <span className="truncate">{actorDepartment}</span>
            </p>
          )}
          <div className="pt-1.5 mt-1 border-t border-white/10 flex items-center justify-between text-[10px] text-white/60 font-mono tabular-nums">
            <span>Módulos: {effectivePermissions.length}/{PERMISSION_CATALOG.length}</span>
            <span className="text-[#FF5A00]">
              {overview?.settings.mcxMode === 'live' ? 'EMIS LIVE' : 'SANDBOX'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            className="h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/85"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            title="Abrir Loja Pública"
            className="h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center gap-1 text-[11px] font-semibold text-white/85"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Loja</span>
          </button>
          <button
            type="button"
            onClick={onLogoutAdmin}
            title="Terminar Sessão"
            className="h-8 rounded-lg bg-[#FF5A00]/20 hover:bg-[#FF5A00] text-[#FF8A4C] hover:text-white flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0A0A0C] text-[#0A0A0C] dark:text-[#F8FAFC] flex">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 fixed inset-y-0 left-0 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-black/65 backdrop-blur-[2px]"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-[272px] max-w-[85vw] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 lg:pl-[264px] min-w-0 flex flex-col min-h-screen">
        {/* Clean Context Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#0E1016]/95 backdrop-blur-md border-b border-[#E5EAF0] dark:border-[#1E222E] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu lateral"
              className="lg:hidden w-9 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] flex items-center justify-center text-[#0A0A0C] dark:text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-[#0284C7] dark:text-[#89CFF0] truncate">
                {activeNavItem.group} / {activeNavItem.label}
              </p>
              <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#0A0A0C] dark:text-white truncate">
                {activeNavItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#89CFF0] whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sincronizar</span>
            </button>
            {can('view_transactions') && (
              <button
                type="button"
                onClick={handleExportTransactionsCsv}
                className="hidden md:inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#89CFF0] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
                <span>CSV MCX</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <div className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Feedback / Error Strip */}
          {feedback && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl bg-[#F0FDF4] dark:bg-[#0D2818] border border-[#BBF7D0] dark:border-[#166534] px-4 py-2.5 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
          {apiError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#5C1D24] px-4 py-2.5 text-xs font-semibold text-[#DC2626] dark:text-[#F87171]"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {/* 1. EXECUTIVE DASHBOARD OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Volume bruto do catálogo
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                    {formatKz(metrics.catalogRevenueKz)}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {events.length} eventos · {metrics.totalSold} bilhetes
                  </p>
                </div>

                <div className="rounded-xl border border-[#CFE7F7] dark:border-[#89CFF0]/30 bg-[#EFF8FE]/70 dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#0369A1] dark:text-[#89CFF0]">
                    Liquidado Multicaixa Express
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
                    {formatKz(metrics.liveVolumeKz)}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                    {combinedTransactions.length} transações registadas
                  </p>
                </div>

                <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Visitas (7d) & Contas
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                    {(overview?.analytics?.visitsLast7Days ?? 0).toLocaleString('pt-AO')}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {overview?.users.length ?? 0} utilizadores ·{' '}
                    {metrics.restrictedUsersCount} restritos
                  </p>
                </div>

                <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Ocupação & Portaria QR
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                    {metrics.occupancyPct}%
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {metrics.checkedInCount} / {tickets.length} validados
                  </p>
                </div>
              </div>

              {/* Charts Row: Traffic 7d + Revenue by Category */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-6 rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                        Tráfego Diário (Últimos 7 Dias)
                      </h2>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {overview?.analytics?.visitsToday ?? 0} visitas hoje ·{' '}
                        {overview?.analytics?.uniqueVisitors ?? 0} visitantes únicos
                      </p>
                    </div>
                    {can('view_analytics') && (
                      <button
                        type="button"
                        onClick={() => selectSection('analytics')}
                        className="text-xs font-semibold text-[#FF5A00] hover:underline whitespace-nowrap"
                      >
                        Ver detalhe
                      </button>
                    )}
                  </div>

                  {dailyVisits.length === 0 ? (
                    <div className="h-36 flex items-center justify-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Aguardando registos de visitas.
                    </div>
                  ) : (
                    <div className="grid grid-cols-7 gap-2 items-end h-36 pt-3">
                      {dailyVisits.map((d) => {
                        const h = Math.max(
                          8,
                          Math.round((d.visits / maxMiniVisits) * 100)
                        );
                        return (
                          <div
                            key={d.date}
                            className="flex flex-col items-center justify-end h-full gap-1"
                          >
                            <span className="font-mono text-[10px] font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                              {d.visits}
                            </span>
                            <div className="w-full max-w-[28px] flex-1 flex items-end">
                              <div
                                style={{ height: `${h}%` }}
                                className="w-full rounded-t-md bg-gradient-to-t from-[#FF5A00] to-[#FF8A4C]"
                              />
                            </div>
                            <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                              {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="xl:col-span-6 rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
                  <h2 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                    Receita por categoria de eventos
                  </h2>
                  <div className="space-y-3">
                    {categoryBreakdown.map((item) => (
                      <div key={item.cat} className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-semibold text-[#0A0A0C] dark:text-white">
                            {item.cat}{' '}
                            <span className="text-[#64748B] dark:text-[#94A3B8] font-normal">
                              ({item.count})
                            </span>
                          </span>
                          <span className="font-mono font-bold text-[#0A0A0C] dark:text-[#89CFF0]">
                            {formatKz(item.revenueKz)}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#F1F5F9] dark:bg-[#232734] overflow-hidden">
                          <div
                            style={{ width: `${Math.max(4, item.pct)}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#FF5A00] to-[#89CFF0]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Audit / Staff Scope */}
              <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#FF5A00]" />
                    <h2 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                      {can('view_audit')
                        ? 'Últimos eventos e logs de segurança'
                        : 'Módulos autorizados no seu painel'}
                    </h2>
                  </div>
                  {can('view_audit') && (
                    <button
                      type="button"
                      onClick={() => selectSection('logs')}
                      className="text-xs font-semibold text-[#FF5A00] hover:underline whitespace-nowrap"
                    >
                      Abrir todos os logs
                    </button>
                  )}
                </div>

                {can('view_audit') ? (
                  (overview?.auditLogs.length || 0) === 0 ? (
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">
                      Sem acções administrativas registadas ainda.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                      {overview!.auditLogs.slice(0, 8).map((log) => (
                        <div
                          key={log.id}
                          className="py-2.5 flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-[#0A0A0C] dark:text-white">
                              {log.action}
                            </p>
                            <p className="text-[#64748B] dark:text-[#94A3B8] truncate">
                              {log.target} · {log.actorEmail}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap tabular-nums shrink-0">
                            {formatDateTimePt(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {effectivePermissions.map((pid) => {
                      const meta = PERMISSION_CATALOG.find((p) => p.id === pid);
                      return (
                        <div
                          key={pid}
                          className="rounded-xl border border-[#E2EAF0] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#0A0A0C] px-3 py-2.5 text-xs"
                        >
                          <p className="font-semibold text-[#0A0A0C] dark:text-white">
                            {meta?.label || pid}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                            {meta?.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. TRAFFIC & VISITS ANALYTICS */}
          {section === 'analytics' && can('view_analytics') && (
            <AdminAnalyticsPanel
              analytics={overview?.analytics}
              loading={loading}
              onRefresh={loadOverview}
            />
          )}

          {/* 3. EVENTS CRUD */}
          {section === 'events' && can('manage_events') && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                    Gestão de Eventos e Bilhetes ({events.length})
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Publique eventos, edite lotes/stock/preços, destaque no slide principal ou remova eventos encerrados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateEvent((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-semibold whitespace-nowrap"
                >
                  {showCreateEvent ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{showCreateEvent ? 'Fechar formulário' : 'Publicar Evento'}</span>
                </button>
              </div>

              {showCreateEvent && (
                <form
                  onSubmit={handleAdminCreateEvent}
                  className="rounded-2xl border border-[#DCEBF6] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Título do evento
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={evtTitle}
                        onChange={(e) => setEvtTitle(e.target.value)}
                        placeholder="Ex.: Luanda Sunset Festival 2027"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Subtítulo / Destaque
                      </label>
                      <input
                        type="text"
                        value={evtSubtitle}
                        onChange={(e) => setEvtSubtitle(e.target.value)}
                        placeholder="Descrição curta exibida no palco principal"
                        className={inputCls}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Categoria
                      </label>
                      <select
                        value={evtCategory}
                        onChange={(e) => setEvtCategory(e.target.value as EventCategory)}
                        className={inputCls}
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Organizador
                      </label>
                      <input
                        type="text"
                        value={evtOrganizer}
                        onChange={(e) => setEvtOrganizer(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Recinto / Local
                      </label>
                      <input
                        type="text"
                        required
                        value={evtVenue}
                        onChange={(e) => setEvtVenue(e.target.value)}
                        placeholder="Ex.: Baía de Luanda"
                        className={inputCls}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Cidade
                      </label>
                      <input
                        type="text"
                        required
                        value={evtCity}
                        onChange={(e) => setEvtCity(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Data
                      </label>
                      <input
                        type="date"
                        required
                        value={evtDate}
                        onChange={(e) => setEvtDate(e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Horário
                      </label>
                      <input
                        type="text"
                        value={evtTime}
                        onChange={(e) => setEvtTime(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Preço base (Kz)
                      </label>
                      <input
                        type="number"
                        min={500}
                        step={500}
                        value={evtPrice}
                        onChange={(e) => setEvtPrice(e.target.value)}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        Lotação Geral
                      </label>
                      <input
                        type="number"
                        min={10}
                        value={evtCap}
                        onChange={(e) => setEvtCap(e.target.value)}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 px-3.5 h-9 rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] cursor-pointer">
                        <ImagePlus className="w-4 h-4 text-[#FF5A00]" />
                        <span>{evtPoster ? 'Trocar cartaz' : 'Carregar cartaz / flyer'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePosterUpload}
                          className="sr-only"
                        />
                      </label>
                      {evtPoster && (
                        <button
                          type="button"
                          onClick={() => setEvtPoster('')}
                          className="text-xs font-semibold text-[#FF5A00] hover:underline"
                        >
                          Remover imagem
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateEvent(false)}
                      className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold"
                    >
                      Publicar agora
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      <th className="py-3 px-4">Evento</th>
                      <th className="py-3 px-4">Data · Cidade</th>
                      <th className="py-3 px-4 text-right">Vendidos</th>
                      <th className="py-3 px-4 text-right">Receita</th>
                      <th className="py-3 px-4 text-right">Acções</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                    {events.map((evt) => {
                      const cap = evt.tiers.reduce((s, t) => s + t.capacity, 0);
                      const sold = evt.tiers.reduce((s, t) => s + t.sold, 0);
                      const rev = evt.tiers.reduce((s, t) => s + t.sold * t.priceKz, 0);
                      const trend = getEventPriceTrend(evt);
                      return (
                        <tr
                          key={evt.id}
                          className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                        >
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0A0A0C] dark:text-white">
                              {evt.title}
                            </p>
                            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                              {evt.category} · {evt.venue}
                            </p>
                            {trend && (
                              <div className="mt-1">
                                <PriceChangeTag
                                  currentPriceKz={trend.currentPriceKz}
                                  previousPriceKz={trend.previousPriceKz}
                                  compact
                                />
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                            {evt.dateLabel} · {evt.city}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-[#0A0A0C] dark:text-white tabular-nums whitespace-nowrap">
                            {sold} / {cap}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-bold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums whitespace-nowrap">
                            {formatKz(rev)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingEvent(evt)}
                                title="Editar preços, ingressos e flyers"
                                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00]"
                              >
                                <Pencil className="w-3 h-3 text-[#FF5A00]" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleFeaturedEvent(evt.id)}
                                title={evt.featured ? 'Remover destaque' : 'Marcar destaque'}
                                className={`p-1.5 rounded-lg border transition-colors ${
                                  evt.featured
                                    ? 'border-[#FF5A00] text-[#FF5A00] bg-[#FF5A00]/10'
                                    : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#94A3B8] hover:text-[#FF5A00]'
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${evt.featured ? 'fill-current' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectEvent(evt)}
                                className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0] hover:underline"
                              >
                                Abrir
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteEvent(evt.id)}
                                aria-label={`Eliminar ${evt.title}`}
                                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. PROMO CAMPAIGNS, POPUPS, ADS & CTAS */}
          {section === 'campaigns' && can('manage_campaigns') && (
            <AdminPromoCampaignsPanel
              adminToken={adminToken}
              campaigns={resolvedCampaigns}
              events={events}
              onRefresh={loadOverview}
              onCampaignsChanged={onCampaignsChanged}
              onNotice={showNotice}
              onError={setApiError}
            />
          )}

          {/* 5. REAL NOTIFICATIONS CENTER */}
          {section === 'notifications' && can('manage_notifications') && (
            <AdminNotificationsPanel
              adminToken={adminToken}
              notifications={overview?.notifications || []}
              users={overview?.users || []}
              onRefresh={loadOverview}
              onNotificationsChanged={onNotificationsChanged}
              onNotice={showNotice}
              onError={setApiError}
            />
          )}

          {/* 6. LIVE SITE CONTENT (CMS TEXT EDITOR) */}
          {section === 'cms' && can('manage_cms') && (
            <AdminCmsEditorPanel
              adminToken={adminToken}
              siteContent={resolvedSiteContent}
              onSiteContentUpdated={(next) => {
                onSiteContentUpdated(next);
                loadOverview();
              }}
              onNotice={showNotice}
              onError={setApiError}
            />
          )}

          {/* 7. PARTNERS & TESTIMONIALS */}
          {section === 'partners' && can('manage_partners') && (
            <AdminPartnersTestimonialsPanel
              adminToken={adminToken}
              partners={overview?.partners || []}
              testimonials={overview?.testimonials || []}
              onRefresh={loadOverview}
              onShowcaseChanged={onShowcaseChanged}
              onNotice={showNotice}
              onError={setApiError}
            />
          )}

          {/* 8. USERS, STAFF & ADMINS ACCESS + MODERATION */}
          {section === 'users' && can('manage_users') && (
            <AdminUsersAccessPanel
              actorRole={actorRole}
              actorId={actorId}
              adminToken={adminToken}
              users={overview?.users || []}
              onRefresh={loadOverview}
              onNotice={showNotice}
              onError={setApiError}
            />
          )}

          {/* 9. SYSTEM LOGS & SECURITY EVENTS */}
          {section === 'logs' && can('view_audit') && (
            <AdminSystemLogsPanel
              auditLogs={overview?.auditLogs || []}
              checkInLogs={checkInLogs}
              loading={loading}
              onRefresh={loadOverview}
            />
          )}

          {/* 10. MCX TRANSACTIONS */}
          {section === 'transactions' && can('view_transactions') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                    Livro de Transações Multicaixa Express
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Monitorização em tempo real dos pagamentos EMIS e referências geradas.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#13161E] border border-[#E2E8F0] dark:border-[#232734]">
                  {(['ALL', 'AUTHORIZED', 'PENDING', 'DECLINED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTxStatusFilter(st)}
                      className={`px-3 h-7 rounded-lg text-xs font-semibold transition-colors ${
                        txStatusFilter === st
                          ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {st === 'ALL'
                        ? 'Todas'
                        : st === 'AUTHORIZED'
                          ? 'Liquidadas'
                          : st === 'PENDING'
                            ? 'Pendentes'
                            : 'Recusadas'}
                    </button>
                  ))}
                </div>
              </div>

              {combinedTransactions.length === 0 ? (
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                  Nenhuma transação Multicaixa Express corresponde ao filtro seleccionado.
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        <th className="py-3 px-4">Pedido · Ref. MCX</th>
                        <th className="py-3 px-4">Titular</th>
                        <th className="py-3 px-4">Método</th>
                        <th className="py-3 px-4 text-right">Valor</th>
                        <th className="py-3 px-4 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                      {combinedTransactions.map((tx) => (
                        <tr
                          key={tx.txId}
                          className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                        >
                          <td className="py-3 px-4">
                            <p className="font-mono text-xs font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                              {tx.orderId}
                            </p>
                            <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                              {tx.mcxReference}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-xs font-semibold text-[#0A0A0C] dark:text-white">
                              {tx.buyerName}
                            </p>
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              {tx.buyerEmail} · {tx.phoneMasked}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap">
                            {tx.method === 'mcx_express' ? 'MCX Express' : 'Ref. EMIS'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-bold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums whitespace-nowrap">
                            {formatKz(tx.amountKz)}
                          </td>
                          <td className="py-3 px-4 text-right text-xs font-semibold whitespace-nowrap">
                            <span
                              className={
                                tx.status === 'AUTHORIZED'
                                  ? 'text-[#16A34A] dark:text-[#4ADE80]'
                                  : tx.status === 'PENDING'
                                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                                    : 'text-[#DC2626] dark:text-[#F87171]'
                              }
                            >
                              {tx.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 11. RESALES & ESCROW */}
          {section === 'resales' && can('manage_resales') && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                  Moderação de Revendas SafeTicket ({resaleListings.length})
                </h2>
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                  {resaleListings.map((listing) => {
                    const evt = events.find((e) => e.id === listing.eventId);
                    return (
                      <div
                        key={listing.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#0A0A0C] dark:text-white truncate">
                            {evt?.title || listing.eventId} — {listing.tierName}
                          </p>
                          <p className="text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            Vendedor: {listing.sellerName} ·{' '}
                            <strong className="font-mono text-[#0A0A0C] dark:text-[#89CFF0]">
                              {formatKz(listing.priceKz)}
                            </strong>{' '}
                            ({listing.quantityAvailable} disp.) · {listing.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {listing.status !== 'SOLD' && (
                            <button
                              type="button"
                              onClick={() => onToggleListingStatus(listing.id)}
                              className="px-3 h-8 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] font-semibold text-[#0A0A0C] dark:text-white hover:border-[#FF5A00]"
                            >
                              {listing.status === 'ACTIVE' ? 'Pausar' : 'Activar'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveListing(listing.id)}
                            className="px-3 h-8 rounded-lg font-semibold text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]"
                          >
                            Remover
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                  Custódia SafeTicket & Libertação de Repasses ({escrowEntries.length})
                </h2>
                {escrowEntries.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Nenhuma operação em custódia nesta sessão.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {escrowEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-sm text-[#0A0A0C] dark:text-white">
                            {entry.eventTitle} ({entry.quantity}x)
                          </p>
                          <p className="text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            Repasse líquido:{' '}
                            <strong className="font-mono text-[#0A0A0C] dark:text-[#89CFF0]">
                              {formatKz(entry.netPayoutKz)}
                            </strong>{' '}
                            · MCX {entry.sellerPhone} · Estado: {entry.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {entry.status === 'IN_ESCROW' && (
                            <button
                              type="button"
                              onClick={() => onReleaseEscrow(entry.id)}
                              className="px-3.5 h-8 rounded-lg bg-[#0284C7] text-white font-semibold hover:opacity-90"
                            >
                              Libertar custódia
                            </button>
                          )}
                          {entry.status === 'RELEASED' && (
                            <button
                              type="button"
                              onClick={() => onWithdrawEscrow(entry.id)}
                              className="px-3.5 h-8 rounded-lg bg-[#FF5A00] text-white font-semibold hover:bg-[#E04E00]"
                            >
                              Executar saque MCX
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 12. COUPONS & PLATFORM EMIS SETTINGS */}
          {section === 'settings' && (can('manage_coupons') || can('manage_settings')) && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {can('manage_coupons') && (
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#FF5A00]" />
                    <h2 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
                      Cupões Promocionais Activos
                    </h2>
                  </div>

                  <form onSubmit={handleCreateCoupon} className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="EX.: REALIZA20"
                      className={`${inputCls} font-mono uppercase`}
                    />
                    <input
                      type="number"
                      min={1}
                      max={50}
                      required
                      value={couponPct}
                      onChange={(e) => setCouponPct(e.target.value)}
                      aria-label="Percentagem de desconto"
                      className={`${inputCls} w-24 font-mono tabular-nums`}
                    />
                    <button
                      type="submit"
                      className="px-4 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold shrink-0"
                    >
                      Criar
                    </button>
                  </form>

                  <div className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                    {(overview?.coupons || []).map((c) => (
                      <div
                        key={c.code}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#0A0A0C] dark:text-[#89CFF0]">
                            {c.code}
                          </span>
                          <span className="ml-2 text-[#FF5A00] font-semibold tabular-nums">
                            -{Math.round(c.discountRate * 100)}% OFF
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.code)}
                          className="text-[#94A3B8] hover:text-[#DC2626] font-semibold"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {can('manage_settings') && (
                <form
                  onSubmit={handleSaveSettings}
                  className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4"
                >
                  <h2 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
                    Parâmetros Multicaixa Express & Taxas
                  </h2>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="adm-fee"
                      className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                    >
                      Taxa de serviço SafeTicket (%)
                    </label>
                    <input
                      id="adm-fee"
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={feePctInput}
                      onChange={(e) => setFeePctInput(e.target.value)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="adm-entity"
                      className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                    >
                      Entidade EMIS (5 dígitos)
                    </label>
                    <input
                      id="adm-entity"
                      type="text"
                      pattern="\d{5}"
                      maxLength={5}
                      value={entityInput}
                      onChange={(e) => setEntityInput(e.target.value)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="adm-notice"
                      className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                    >
                      Aviso operacional (opcional)
                    </label>
                    <input
                      id="adm-notice"
                      type="text"
                      maxLength={180}
                      value={noticeInput}
                      onChange={(e) => setNoticeInput(e.target.value)}
                      placeholder="Ex.: Manutenção programada EMIS às 03h00"
                      className={inputCls}
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full h-10 rounded-xl bg-[#0A0A0C] dark:bg-[#FF5A00] hover:bg-[#FF5A00] dark:hover:bg-[#E04E00] text-white text-xs font-bold transition-colors"
                  >
                    Guardar parâmetros no servidor
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {editingEvent && (
        <EventTicketEditorModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSave={(updated) => {
            onUpdateEvent(updated);
            setEditingEvent(null);
            showNotice(`Ingressos e preços de "${updated.title}" actualizados.`);
          }}
        />
      )}
    </div>
  );
}
