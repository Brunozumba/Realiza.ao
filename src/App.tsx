import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BrandMark } from './components/BrandMark';
import { CartDrawer } from './components/CartDrawer';
import { EventDetailView } from './components/EventDetailView';
import { McxCheckoutModal } from './components/McxCheckoutModal';
import { Navbar, type AppSection } from './components/Navbar';
import { PromoPlacementRenderer } from './components/PromoPlacementRenderer';
import {
  AgendaPublicView,
  ComoFuncionaPublicView,
  OfertasPublicView,
} from './components/PublicExploreViews';
import { StorefrontView } from './components/StorefrontView';
import { UserAuthModal } from './components/UserAuthModal';
import {
  UserDashboardView,
  type UserDashboardTab,
} from './components/UserDashboardView';
import type { CheckInOutcome } from './components/CheckInValidatorView';
import { INITIAL_EVENTS } from './data/events';
import { INITIAL_RESALE_LISTINGS } from './data/resaleListings';
import type {
  AuthUser,
  CartItem,
  CheckInLog,
  IssuedTicket,
  OrderRecord,
  PlatformPartner,
  PlatformTestimonial,
  PromoCampaign,
  PromoTargetScreen,
  ResaleListing,
  SellerEscrowEntry,
  SiteContentMap,
  SystemNotification,
  TicketEvent,
  TierInventoryRecord,
} from './types';
import { hasAdminPanelAccess } from './utils/rbac';
import { DEFAULT_SITE_CONTENT, getSiteText } from './utils/siteContent';
import { getTierStock } from './utils/ticketing';

const STORAGE_KEYS = {
  events: 'palcopass_events_v2',
  resale: 'palcopass_resale_v2',
  escrow: 'palcopass_escrow_v2',
  tickets: 'palcopass_tickets_v2',
  orders: 'palcopass_orders_v2',
  checkins: 'palcopass_checkins_v2',
  cart: 'palcopass_cart_v2',
  favorites: 'palcopass_favorites_v2',
  campaigns: 'realiza_ao_promo_campaigns_v1',
  theme: 'palcopass_theme_v1',
};

const INITIAL_PROMO_CAMPAIGNS: PromoCampaign[] = [
  {
    id: 'cmp-user-panel-banner',
    title: 'Use o cupão BUYTICKET10 e ganhe 10% OFF nos próximos eventos em Luanda',
    subtitle: 'Válido para pagamentos instantâneos via Multicaixa Express e revenda SafeTicket.',
    ctaLabel: 'Ver Festival Baía',
    targetEventId: 'evt-sons-da-baia',
    imageUrl: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
    kind: 'banner',
    targetScreen: 'user_dashboard',
    behavior: 'stretch',
    accentTone: 'dark',
    autoHideSeconds: 0,
    active: true,
    createdAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'cmp-home-popup-demo',
    title: 'Novos lotes VIP libertados para o Festival Sons da Baía',
    subtitle: 'Active esta campanha no Painel Admin para exibir o popup promocional na tela inicial.',
    ctaLabel: 'Explorar bilhetes',
    targetEventId: 'evt-sons-da-baia',
    imageUrl: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
    kind: 'popup',
    targetScreen: 'home',
    behavior: 'zoom',
    accentTone: 'orange',
    autoHideSeconds: 0,
    active: false,
    createdAt: '2026-12-21T12:00:00.000Z',
  },
];

const SELLER_FEE_RATE = 0.1;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('eventos');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [sellPreselectEventId, setSellPreselectEventId] = useState<string | null>(
    null
  );

  const [events, setEvents] = useState<TicketEvent[]>(() =>
    readStorage<TicketEvent[]>(STORAGE_KEYS.events, INITIAL_EVENTS)
  );
  const [resaleListings, setResaleListings] = useState<ResaleListing[]>(() =>
    readStorage<ResaleListing[]>(STORAGE_KEYS.resale, INITIAL_RESALE_LISTINGS)
  );
  const [escrowEntries, setEscrowEntries] = useState<SellerEscrowEntry[]>(() =>
    readStorage<SellerEscrowEntry[]>(STORAGE_KEYS.escrow, [])
  );
  const [tickets, setTickets] = useState<IssuedTicket[]>(() =>
    readStorage<IssuedTicket[]>(STORAGE_KEYS.tickets, [])
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readStorage<OrderRecord[]>(STORAGE_KEYS.orders, [])
  );
  const [checkInLogs, setCheckInLogs] = useState<CheckInLog[]>(() =>
    readStorage<CheckInLog[]>(STORAGE_KEYS.checkins, [])
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>(STORAGE_KEYS.cart, [])
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.favorites, ['evt-sons-da-baia'])
  );
  const [promoCampaigns, setPromoCampaigns] = useState<PromoCampaign[]>(() =>
    readStorage<PromoCampaign[]>(STORAGE_KEYS.campaigns, INITIAL_PROMO_CAMPAIGNS)
  );

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.theme);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // In-memory authenticated sessions (never persisted in localStorage/sessionStorage)
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [userAuthOpen, setUserAuthOpen] = useState(false);
  const [userDashboardTab, setUserDashboardTab] =
    useState<UserDashboardTab>('overview');

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);

  // Public Partners, Sponsors, Supporters, Client Companies, Testimonials, CMS & Notifications (fetched from server)
  const [partners, setPartners] = useState<PlatformPartner[]>([]);
  const [testimonials, setTestimonials] = useState<PlatformTestimonial[]>([]);
  const [siteContent, setSiteContent] = useState<SiteContentMap>(DEFAULT_SITE_CONTENT);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);

  const refreshShowcase = useCallback(() => {
    fetch('/api/showcase')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { partners?: PlatformPartner[]; testimonials?: PlatformTestimonial[] } | null) => {
        if (!data) return;
        if (Array.isArray(data.partners)) setPartners(data.partners);
        if (Array.isArray(data.testimonials)) setTestimonials(data.testimonials);
      })
      .catch(() => {});
  }, []);

  const refreshCampaigns = useCallback(() => {
    fetch('/api/campaigns')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { campaigns?: PromoCampaign[] } | null) => {
        if (data && Array.isArray(data.campaigns)) {
          setPromoCampaigns(data.campaigns);
        }
      })
      .catch(() => {});
  }, []);

  const refreshSiteContent = useCallback(() => {
    fetch('/api/site-content')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { content?: SiteContentMap } | null) => {
        if (data && data.content && typeof data.content === 'object') {
          setSiteContent({ ...DEFAULT_SITE_CONTENT, ...data.content });
        }
      })
      .catch(() => {});
  }, []);

  const refreshNotifications = useCallback(() => {
    const headers: Record<string, string> = {};
    if (userToken) {
      headers.Authorization = `Bearer ${userToken}`;
    }
    fetch('/api/notifications', { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { notifications?: SystemNotification[] } | null) => {
        if (data && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      })
      .catch(() => {});
  }, [userToken]);

  const handleMarkNotificationRead = useCallback(
    (id: string) => {
      if (!userToken) return;
      fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
      })
        .then(() => refreshNotifications())
        .catch(() => {});
    },
    [userToken, refreshNotifications]
  );

  const refreshInventory = useCallback(() => {
    fetch('/api/inventory')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tiers?: TierInventoryRecord[]; inventory?: TierInventoryRecord[] } | null) => {
        const list = data?.tiers || data?.inventory;
        if (!Array.isArray(list) || list.length === 0) {
          return;
        }
        const byKey = new Map<string, TierInventoryRecord>();
        const ownerByEvent = new Map<string, string>();
        for (const rec of list) {
          byKey.set(`${rec.eventId}::${rec.tierId}`, rec);
          if (rec.ownerUserId) {
            ownerByEvent.set(rec.eventId, rec.ownerUserId);
          }
        }
        setEvents((prev) =>
          prev.map((evt) => {
            let changed = false;
            const syncedOwner = ownerByEvent.get(evt.id);
            const nextTiers = evt.tiers.map((tier) => {
              const rec = byKey.get(`${evt.id}::${tier.id}`);
              if (!rec) return tier;
              if (
                tier.capacity === rec.quantidade_total &&
                tier.sold === rec.quantidade_vendida &&
                tier.quantidade_total === rec.quantidade_total &&
                tier.quantidade_vendida === rec.quantidade_vendida &&
                (tier.quantidade_reservada || 0) === rec.quantidade_reservada &&
                tier.status === rec.status
              ) {
                return tier;
              }
              changed = true;
              return {
                ...tier,
                capacity: rec.quantidade_total,
                sold: rec.quantidade_vendida,
                quantidade_total: rec.quantidade_total,
                quantidade_vendida: rec.quantidade_vendida,
                quantidade_reservada: rec.quantidade_reservada,
                status: rec.status,
              };
            });
            if (!changed && (!syncedOwner || evt.ownerUserId === syncedOwner)) {
              return evt;
            }
            return {
              ...evt,
              ownerUserId: evt.ownerUserId || syncedOwner,
              tiers: nextTiers,
            };
          })
        );
      })
      .catch(() => {
        // ignore transient network errors
      });
  }, []);

  useEffect(() => {
    refreshShowcase();
    refreshInventory();
    refreshCampaigns();
    refreshSiteContent();
  }, [refreshShowcase, refreshInventory, refreshCampaigns, refreshSiteContent]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  // Real Page Visit Tracking Beacon (non-PII session ID)
  useEffect(() => {
    if (activeSection === 'admin') return;
    let sessionId = 'anon';
    try {
      const existing = window.sessionStorage.getItem('realiza_visit_sid');
      if (existing) {
        sessionId = existing;
      } else {
        sessionId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `sid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        window.sessionStorage.setItem('realiza_visit_sid', sessionId);
      }
    } catch {
      sessionId = `sid-${Date.now()}`;
    }

    const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const deviceType: 'desktop' | 'mobile' | 'tablet' =
      width < 640 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
    const path =
      activeSection === 'eventos' && selectedEventId
        ? `/eventos/${selectedEventId}`
        : `/${activeSection === 'eventos' ? '' : activeSection}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (userToken) {
      headers.Authorization = `Bearer ${userToken}`;
    }

    fetch('/api/analytics/visit', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        page: selectedEventId ? 'event_detail' : activeSection,
        path,
        eventId: selectedEventId || undefined,
        sessionId,
        deviceType,
        referrer: document.referrer || undefined,
      }),
    }).catch(() => {});
  }, [activeSection, selectedEventId, userToken]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.events, JSON.stringify(events));
    } catch {
      // ignore quota errors
    }
  }, [events]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.campaigns,
        JSON.stringify(promoCampaigns)
      );
    } catch {
      // ignore quota errors
    }
  }, [promoCampaigns]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.resale,
        JSON.stringify(resaleListings)
      );
    } catch {
      // ignore quota errors
    }
  }, [resaleListings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.escrow,
        JSON.stringify(escrowEntries)
      );
    } catch {
      // ignore quota errors
    }
  }, [escrowEntries]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.tickets, JSON.stringify(tickets));
    } catch {
      // ignore quota errors
    }
  }, [tickets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
    } catch {
      // ignore quota errors
    }
  }, [orders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.checkins,
        JSON.stringify(checkInLogs)
      );
    } catch {
      // ignore quota errors
    }
  }, [checkInLogs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {
      // ignore quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.favorites,
        JSON.stringify(favoriteIds)
      );
    } catch {
      // ignore quota errors
    }
  }, [favoriteIds]);

  const handleToggleFavorite = useCallback((eventId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId]
    );
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 3000);
  }, []);

  const handleNavigate = (section: AppSection) => {
    // Strict isolation: regular users can never navigate to the admin workspace
    if (
      section === 'admin' &&
      (!adminUser || !adminToken || !hasAdminPanelAccess(adminUser.role))
    ) {
      setActiveSection('eventos');
      setSelectedEventId(null);
      return;
    }
    setActiveSection(section);
    setSelectedEventId(null);
    window.scrollTo({ top: 0 });
  };

  const handleSelectEvent = (event: TicketEvent) => {
    setActiveSection('eventos');
    setSelectedEventId(event.id);
    window.scrollTo({ top: 0 });
  };

  const openUserTool = (tab: UserDashboardTab, preselectEventId?: string) => {
    setUserDashboardTab(tab);
    setSellPreselectEventId(preselectEventId || null);
    if (currentUser && userToken) {
      setActiveSection('conta');
      setSelectedEventId(null);
      window.scrollTo({ top: 0 });
    } else {
      setUserAuthOpen(true);
    }
  };

  const handleGoToSellForEvent = (eventId?: string) => {
    openUserTool('sell', eventId);
  };

  const handleAddToCart = (
    newItems: CartItem[],
    openCheckoutImmediately: boolean
  ) => {
    setCart((prev) => {
      const next = [...prev];
      for (const incoming of newItems) {
        const idx = next.findIndex(
          (i) =>
            i.eventId === incoming.eventId &&
            i.tierId === incoming.tierId &&
            (i.resaleListingId || '') === (incoming.resaleListingId || '')
        );
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: Math.min(10, next[idx].quantity + incoming.quantity),
          };
        } else {
          next.push(incoming);
        }
      }
      return next;
    });

    if (openCheckoutImmediately) {
      setCartOpen(false);
      setCheckoutOpen(true);
    } else {
      const addedCount = newItems.reduce((s, i) => s + i.quantity, 0);
      showToast(
        `${addedCount} ${addedCount === 1 ? 'bilhete adicionado' : 'bilhetes adicionados'} ao carrinho.`
      );
      setCartOpen(true);
    }
  };

  const handleQuickBuyEvent = (event: TicketEvent) => {
    const activeResale = resaleListings
      .filter(
        (l) =>
          l.eventId === event.id &&
          l.status === 'ACTIVE' &&
          l.quantityAvailable > 0
      )
      .sort((a, b) => a.priceKz - b.priceKz)[0];

    const availableOfficial = [...event.tiers]
      .filter((t) => {
        const st = getTierStock(t);
        return st.status === 'ATIVO' && st.disponiveis > 0;
      })
      .sort((a, b) => a.priceKz - b.priceKz)[0];

    if (
      activeResale &&
      (!availableOfficial || activeResale.priceKz <= availableOfficial.priceKz)
    ) {
      const quickItem: CartItem = {
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.dateLabel,
        eventVenue: event.venue,
        eventCity: event.city,
        eventImageUrl: activeResale.ticketArtworkUrl || event.bannerUrl || event.imageUrl,
        tierId: activeResale.tierId,
        tierName: activeResale.tierName,
        unitPriceKz: activeResale.priceKz,
        quantity: 1,
        source: 'resale',
        resaleListingId: activeResale.id,
        sellerName: activeResale.sellerName,
      };
      handleAddToCart([quickItem], true);
      return;
    }

    if (availableOfficial) {
      const quickItem: CartItem = {
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.dateLabel,
        eventVenue: event.venue,
        eventCity: event.city,
        eventImageUrl: availableOfficial.ticketBannerUrl || event.bannerUrl || event.imageUrl,
        tierId: availableOfficial.id,
        tierName: availableOfficial.name,
        unitPriceKz: availableOfficial.priceKz,
        quantity: 1,
        source: 'official',
      };
      handleAddToCart([quickItem], true);
      return;
    }

    showToast('Todos os bilhetes deste evento estão esgotados.');
    handleSelectEvent(event);
  };

  const handleUpdateCartQty = (
    eventId: string,
    tierId: string,
    delta: number,
    resaleListingId?: string
  ) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (
            item.eventId === eventId &&
            item.tierId === tierId &&
            (item.resaleListingId || '') === (resaleListingId || '')
          ) {
            return { ...item, quantity: Math.min(10, item.quantity + delta) };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (
    eventId: string,
    tierId: string,
    resaleListingId?: string
  ) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.eventId === eventId &&
            item.tierId === tierId &&
            (item.resaleListingId || '') === (resaleListingId || '')
          )
      )
    );
  };

  const handlePaymentConfirmed = useCallback(
    (order: OrderRecord, issuedTickets: IssuedTicket[]) => {
      setOrders((prev) => [order, ...prev]);
      setTickets((prev) => [...issuedTickets, ...prev]);

      // Update official box office inventory for official items
      setEvents((prev) =>
        prev.map((evt) => {
          const officialItems = order.items.filter(
            (i) => i.eventId === evt.id && i.source !== 'resale'
          );
          if (officialItems.length === 0) return evt;
          return {
            ...evt,
            tiers: evt.tiers.map((tier) => {
              const purchased = officialItems
                .filter((m) => m.tierId === tier.id)
                .reduce((sum, m) => sum + m.quantity, 0);
              if (purchased === 0) return tier;
              const nextSold = Math.min(tier.capacity, tier.sold + purchased);
              const nextTotal =
                typeof tier.quantidade_total === 'number'
                  ? tier.quantidade_total
                  : tier.capacity;
              return {
                ...tier,
                sold: nextSold,
                quantidade_total: nextTotal,
                quantidade_vendida: nextSold,
                status:
                  tier.status === 'PAUSADO'
                    ? 'PAUSADO'
                    : nextSold >= nextTotal
                      ? 'ESGOTADO'
                      : 'ATIVO',
              };
            }),
          };
        })
      );

      refreshInventory();

      // Update fan-to-fan resale listing stock & credit Seller SafeTicket Escrow ledger
      const resaleItems = order.items.filter(
        (i) => i.source === 'resale' && i.resaleListingId
      );
      if (resaleItems.length > 0) {
        const newEscrowEntries: SellerEscrowEntry[] = [];

        setResaleListings((prev) =>
          prev.map((listing) => {
            const matched = resaleItems.filter(
              (r) => r.resaleListingId === listing.id
            );
            if (matched.length === 0) return listing;
            const boughtQty = matched.reduce((s, m) => s + m.quantity, 0);
            const remaining = Math.max(0, listing.quantityAvailable - boughtQty);

            const grossKz = listing.priceKz * boughtQty;
            const platformFeeKz = Math.round(grossKz * SELLER_FEE_RATE);
            const netPayoutKz = Math.max(0, grossKz - platformFeeKz);

            newEscrowEntries.push({
              id: `esc-${Date.now()}-${listing.id.slice(-4)}`,
              listingId: listing.id,
              orderId: order.id,
              eventTitle: matched[0].eventTitle,
              tierName: listing.tierName,
              quantity: boughtQty,
              grossKz,
              platformFeeKz,
              netPayoutKz,
              sellerPhone: listing.sellerPhone,
              status: 'IN_ESCROW',
              createdAt: new Date().toISOString(),
              releaseEstimate: 'D+3 após o evento',
            });

            return {
              ...listing,
              quantityAvailable: remaining,
              status: remaining === 0 ? 'SOLD' : listing.status,
            };
          })
        );

        if (newEscrowEntries.length > 0) {
          setEscrowEntries((prev) => [...newEscrowEntries, ...prev]);
        }
      }

      setCart([]);
    },
    [refreshInventory]
  );

  const handlePublishListing = (listing: ResaleListing) => {
    setResaleListings((prev) => [listing, ...prev]);
    showToast('Anúncio publicado com Garantia SafeTicket.');
  };

  const handleToggleListingStatus = (listingId: string) => {
    setResaleListings((prev) =>
      prev.map((l) => {
        if (l.id !== listingId || l.status === 'SOLD') return l;
        return {
          ...l,
          status: l.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',
        };
      })
    );
  };

  const handleUpdateListing = (
    listingId: string,
    patch: {
      priceKz?: number;
      quantityAvailable?: number;
      notes?: string;
      ticketArtworkUrl?: string | null;
    }
  ) => {
    let priceDirection: 'down' | 'up' | null = null;
    setResaleListings((prev) =>
      prev.map((l) => {
        if (l.id !== listingId) return l;
        const nextPrice =
          typeof patch.priceKz === 'number' && Number.isFinite(patch.priceKz)
            ? Math.max(500, Math.round(patch.priceKz))
            : l.priceKz;
        const priceChanged = nextPrice !== l.priceKz;
        if (priceChanged) {
          priceDirection = nextPrice < l.priceKz ? 'down' : 'up';
        }
        return {
          ...l,
          priceKz: nextPrice,
          previousPriceKz: priceChanged ? l.priceKz : l.previousPriceKz,
          priceUpdatedAt: priceChanged ? new Date().toISOString() : l.priceUpdatedAt,
          quantityAvailable:
            typeof patch.quantityAvailable === 'number'
              ? Math.max(1, Math.round(patch.quantityAvailable))
              : l.quantityAvailable,
          notes: patch.notes !== undefined ? patch.notes || undefined : l.notes,
          ticketArtworkUrl:
            patch.ticketArtworkUrl !== undefined
              ? patch.ticketArtworkUrl || undefined
              : l.ticketArtworkUrl,
        };
      })
    );

    if (priceDirection === 'down') {
      showToast('Preço reduzido — a descida já está visível para os compradores.');
    } else if (priceDirection === 'up') {
      showToast('Preço actualizado — o ajuste já está visível para os compradores.');
    } else {
      showToast('Ingresso actualizado com sucesso.');
    }
  };

  const handleRemoveListing = (listingId: string) => {
    setResaleListings((prev) => prev.filter((l) => l.id !== listingId));
    showToast('Anúncio removido do marketplace.');
  };

  const handleReleaseEscrow = (entryId: string) => {
    setEscrowEntries((prev) =>
      prev.map((e) => (e.id === entryId ? { ...e, status: 'RELEASED' } : e))
    );
    showToast('Evento confirmado — saldo libertado para saque MCX Express.');
  };

  const handleWithdrawEscrow = (entryId: string) => {
    setEscrowEntries((prev) =>
      prev.map((e) => (e.id === entryId ? { ...e, status: 'WITHDRAWN' } : e))
    );
    showToast('Transferência Multicaixa Express enviada para a conta do vendedor.');
  };

  const handleCheckIn = useCallback(
    async (rawCode: string, expectedEventId?: string): Promise<CheckInOutcome> => {
      const token = userToken || adminToken;
      const scannedAt = new Date().toISOString();

      if (!token) {
        return {
          result: 'INVALID',
          reason: 'UNAUTHENTICATED',
          message:
            'Sessão expirada ou sem autenticação. Inicie sessão como gestor do evento ou equipa autorizada.',
        };
      }

      try {
        const res = await fetch('/api/tickets/checkin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            code: rawCode.trim(),
            eventId: expectedEventId || undefined,
          }),
        });

        const data = (await res.json()) as {
          result?: 'VALID' | 'ALREADY_USED' | 'INVALID';
          reason?: string;
          message?: string;
          error?: string;
          checkedInAt?: string;
          firstUsedAt?: string;
          signatureVerified?: boolean;
          ticket?: IssuedTicket;
        };

        if (res.status === 401 || res.status === 403) {
          return {
            result: 'INVALID',
            reason: 'FORBIDDEN',
            message:
              data.error ||
              'Acesso negado. Apenas o gestor do evento ou equipa autorizada podem validar entradas.',
          };
        }

        const outcomeResult = data.result || 'INVALID';
        const outcomeMessage =
          data.message ||
          data.error ||
          'Bilhete inválido ou não reconhecido pela bilheteira.';

        if (data.ticket) {
          const serverTicket = data.ticket;
          setTickets((prev) => {
            const exists = prev.some(
              (t) =>
                t.id === serverTicket.id ||
                t.code === serverTicket.code ||
                (serverTicket.qrToken && t.qrToken === serverTicket.qrToken)
            );
            if (!exists) return [serverTicket, ...prev];
            return prev.map((t) =>
              t.id === serverTicket.id ||
              t.code === serverTicket.code ||
              (serverTicket.qrToken && t.qrToken === serverTicket.qrToken)
                ? {
                    ...t,
                    status: 'USADO',
                    checkedIn: true,
                    checkedInAt: serverTicket.checkedInAt || data.checkedInAt || scannedAt,
                  }
                : t
            );
          });
        }

        const log: CheckInLog = {
          id: `log-${Date.now()}`,
          ticketCode: data.ticket?.code || rawCode.trim().slice(0, 36),
          holderName: data.ticket?.holderName || 'Desconhecido',
          eventId: data.ticket?.eventId || expectedEventId,
          eventTitle: data.ticket?.eventTitle || 'Código não localizado',
          tierName: data.ticket?.tierName || '—',
          result: outcomeResult,
          scannedAt: data.checkedInAt || scannedAt,
          firstUsedAt: data.firstUsedAt,
          note: outcomeMessage,
        };
        setCheckInLogs((prev) => [log, ...prev].slice(0, 60));

        return {
          result: outcomeResult,
          reason: data.reason,
          message: outcomeMessage,
          checkedInAt: data.checkedInAt,
          firstUsedAt: data.firstUsedAt,
          signatureVerified: Boolean(data.signatureVerified),
          ticket: data.ticket,
        };
      } catch {
        return {
          result: 'INVALID',
          reason: 'NETWORK_ERROR',
          message:
            'Sem ligação ao servidor de validação. Por segurança anti-clonagem, a entrada não pode ser autorizada offline.',
        };
      }
    },
    [userToken, adminToken]
  );

  const syncEventInventoryToServer = useCallback(
    (evt: TicketEvent) => {
      const token = userToken || adminToken;
      if (!token) return;
      fetch('/api/inventory/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          eventId: evt.id,
          tiers: evt.tiers.map((t) => {
            const st = getTierStock(t);
            return {
              tierId: t.id,
              tierName: t.name,
              quantidade_total: st.quantidade_total,
              quantidade_vendida: st.quantidade_vendida,
              status: st.status,
            };
          }),
        }),
      })
        .then(() => refreshInventory())
        .catch(() => {});
    },
    [userToken, adminToken, refreshInventory]
  );

  const handleCreateEvent = (newEvent: TicketEvent) => {
    const ownedEvent: TicketEvent = {
      ...newEvent,
      ownerUserId: newEvent.ownerUserId || currentUser?.id || adminUser?.id,
    };
    setEvents((prev) => [ownedEvent, ...prev]);
    syncEventInventoryToServer(ownedEvent);
    showToast(`Evento "${ownedEvent.title}" publicado na bilheteira.`);
  };

  const handleUpdateEvent = (updatedEvent: TicketEvent) => {
    let sawDrop = false;
    let sawRise = false;
    setEvents((prev) =>
      prev.map((evt) => {
        if (evt.id !== updatedEvent.id) return evt;
        for (const nextTier of updatedEvent.tiers) {
          const prevTier = evt.tiers.find((t) => t.id === nextTier.id);
          if (prevTier && nextTier.priceKz < prevTier.priceKz) sawDrop = true;
          if (prevTier && nextTier.priceKz > prevTier.priceKz) sawRise = true;
        }
        return updatedEvent;
      })
    );
    syncEventInventoryToServer(updatedEvent);
    if (sawDrop && !sawRise) {
      showToast('Preços reduzidos — os utilizadores já vêem o aviso de descida.');
    } else if (sawRise && !sawDrop) {
      showToast('Preços actualizados — a subida já está visível na bilheteira.');
    } else {
      showToast(`Evento, alertas e stock de "${updatedEvent.title}" actualizados.`);
    }
  };

  const handleToggleFeaturedEvent = (eventId: string) => {
    setEvents((prev) =>
      prev.map((evt) =>
        evt.id === eventId ? { ...evt, featured: !evt.featured } : evt
      )
    );
  };

  const handleDeleteEvent = (eventId: string) => {
    setEvents((prev) => prev.filter((evt) => evt.id !== eventId));
    if (selectedEventId === eventId) setSelectedEventId(null);
    showToast('Evento removido do catálogo realiza.ao.');
  };

  const handleUserAuthenticated = (token: string, user: AuthUser) => {
    // Strict separation: regular login only opens customer/organizer dashboard
    if (hasAdminPanelAccess(user.role)) {
      showToast('Utilize o acesso reservado da administração.');
      return;
    }
    setUserToken(token);
    setCurrentUser(user);
    setActiveSection('conta');
    setSelectedEventId(null);
    window.scrollTo({ top: 0 });
    showToast(`Bem-vindo(a), ${user.name.split(' ')[0]}!`);
  };

  const handleUserLogout = useCallback(async () => {
    if (userToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
      }).catch(() => {});
    }
    if (userToken && userToken === adminToken) {
      setAdminToken(null);
      setAdminUser(null);
    }
    setUserToken(null);
    setCurrentUser(null);
    if (activeSection === 'conta' || activeSection === 'admin') {
      setActiveSection('eventos');
    }
    showToast('Sessão encerrada com segurança.');
  }, [userToken, adminToken, activeSection, showToast]);

  const handleAdminAuthenticated = (token: string, admin: AuthUser) => {
    setAdminToken(token);
    setAdminUser(admin);
    setActiveSection('admin');
    setSelectedEventId(null);
    window.scrollTo({ top: 0 });
    showToast(
      admin.role === 'staff'
        ? `Painel operacional do funcionário activado (${admin.department || 'Equipa'}).`
        : 'Acesso administrativo realiza.ao activado.'
    );
  };

  const handleAdminLogout = useCallback(async () => {
    if (adminToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    if (adminToken && adminToken === userToken) {
      setUserToken(null);
      setCurrentUser(null);
    }
    setAdminToken(null);
    setAdminUser(null);
    if (activeSection === 'admin') {
      setActiveSection('eventos');
    }
    showToast('Sessão administrativa terminada.');
  }, [adminToken, userToken, activeSection, showToast]);

  const selectedEvent = selectedEventId
    ? events.find((e) => e.id === selectedEventId) || null
    : null;

  const isAdminWorkspaceActive =
    activeSection === 'admin' &&
    Boolean(adminUser && adminToken && hasAdminPanelAccess(adminUser.role));

  // If someone lands on 'admin' without valid admin session, bounce cleanly to storefront
  useEffect(() => {
    if (activeSection === 'admin' && !isAdminWorkspaceActive) {
      setActiveSection('eventos');
    }
  }, [activeSection, isAdminWorkspaceActive]);

  const currentPromoScreen: Exclude<PromoTargetScreen, 'all'> | null =
    isAdminWorkspaceActive
      ? null
      : activeSection === 'eventos'
        ? selectedEvent
          ? 'event_detail'
          : 'home'
        : activeSection === 'conta'
          ? 'user_dashboard'
          : 'agenda_ofertas';

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const globalAnnouncementText = getSiteText(
    siteContent,
    'global_announcement_text',
    ''
  ).trim();
  const globalAnnouncementCta = getSiteText(
    siteContent,
    'global_announcement_cta',
    'Explorar eventos'
  ).trim();

  // Regular logged-in users NEVER see the footer admin login icon
  const showFooterAdminIcon =
    !currentUser || Boolean(adminUser && adminToken && hasAdminPanelAccess(adminUser.role));

  // FULL-BLEED LEFT-SIDEBAR ADMIN CONSOLE (separate from public storefront chrome)
  if (isAdminWorkspaceActive && adminUser && adminToken) {
    return (
      <>
        <AdminDashboardView
          adminUser={adminUser}
          adminToken={adminToken}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          events={events}
          orders={orders}
          tickets={tickets}
          checkInLogs={checkInLogs}
          resaleListings={resaleListings}
          escrowEntries={escrowEntries}
          campaigns={promoCampaigns}
          siteContent={siteContent}
          onCreateEvent={handleCreateEvent}
          onUpdateEvent={handleUpdateEvent}
          onToggleFeaturedEvent={handleToggleFeaturedEvent}
          onDeleteEvent={handleDeleteEvent}
          onSelectEvent={handleSelectEvent}
          onToggleListingStatus={handleToggleListingStatus}
          onRemoveListing={handleRemoveListing}
          onReleaseEscrow={handleReleaseEscrow}
          onWithdrawEscrow={handleWithdrawEscrow}
          onCampaignsChanged={refreshCampaigns}
          onNotificationsChanged={refreshNotifications}
          onSiteContentUpdated={(next) =>
            setSiteContent({ ...DEFAULT_SITE_CONTENT, ...next })
          }
          onShowcaseChanged={refreshShowcase}
          onLogoutAdmin={handleAdminLogout}
          onBackToStore={() => handleNavigate('eventos')}
        />
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#0A0A0C] dark:bg-[#1A1D26] text-white text-sm border border-[#89CFF0]/30 shadow-lg no-print"
          >
            <CheckCircle2 className="w-4 h-4 text-[#FF5A00] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0A0A0C] text-[#0A0A0C] dark:text-[#F8FAFC] transition-colors">
      {/* Optional CMS Global Announcement Bar */}
      {globalAnnouncementText && (
        <div className="bg-[#0A0A0C] dark:bg-[#141824] text-white border-b border-white/10 no-print">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
            <span className="font-medium text-white/95 text-center">
              {globalAnnouncementText}
            </span>
            {globalAnnouncementCta && (
              <button
                type="button"
                onClick={() => handleNavigate('eventos')}
                className="font-bold text-[#FF5A00] hover:underline whitespace-nowrap"
              >
                {globalAnnouncementCta} →
              </button>
            )}
          </div>
        </div>
      )}

      <Navbar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        currentUser={currentUser}
        onOpenUserAuth={() => setUserAuthOpen(true)}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
      />

      <main className="flex-1">
        {currentPromoScreen && (
          <PromoPlacementRenderer
            campaigns={promoCampaigns}
            screen={currentPromoScreen}
            events={events}
            onSelectEvent={handleSelectEvent}
          />
        )}

        {activeSection === 'eventos' && !selectedEvent && (
          <StorefrontView
            events={events}
            resaleListings={resaleListings}
            favoriteIds={favoriteIds}
            partners={partners}
            testimonials={testimonials}
            siteContent={siteContent}
            onToggleFavorite={handleToggleFavorite}
            onSelectEvent={handleSelectEvent}
            onQuickBuyEvent={handleQuickBuyEvent}
            onGoToSell={() => handleGoToSellForEvent()}
          />
        )}

        {activeSection === 'eventos' && selectedEvent && (
          <EventDetailView
            event={selectedEvent}
            resaleListings={resaleListings}
            isFavorite={favoriteIds.includes(selectedEvent.id)}
            onToggleFavorite={handleToggleFavorite}
            onBack={() => setSelectedEventId(null)}
            onAddToCart={handleAddToCart}
            onSellForEvent={(eventId) => handleGoToSellForEvent(eventId)}
          />
        )}

        {activeSection === 'agenda' && (
          <AgendaPublicView
            events={events}
            siteContent={siteContent}
            onSelectEvent={handleSelectEvent}
            onQuickBuyEvent={handleQuickBuyEvent}
          />
        )}

        {activeSection === 'ofertas' && (
          <OfertasPublicView
            events={events}
            resaleListings={resaleListings}
            siteContent={siteContent}
            onSelectEvent={handleSelectEvent}
            onQuickBuyEvent={handleQuickBuyEvent}
            onGoToSell={() => openUserTool('sell')}
          />
        )}

        {activeSection === 'como-funciona' && (
          <ComoFuncionaPublicView
            siteContent={siteContent}
            onExploreEvents={() => handleNavigate('eventos')}
            onOpenUserPanel={() => openUserTool('overview')}
          />
        )}

        {activeSection === 'conta' && currentUser && userToken && (
          <UserDashboardView
            user={currentUser}
            userToken={userToken}
            initialTab={userDashboardTab}
            sellPreselectEventId={sellPreselectEventId}
            events={events}
            tickets={tickets}
            orders={orders}
            checkInLogs={checkInLogs}
            favoriteIds={favoriteIds}
            resaleListings={resaleListings}
            escrowEntries={escrowEntries}
            onProfileUpdated={(updated) => setCurrentUser(updated)}
            onLogout={handleUserLogout}
            onExploreEvents={() => handleNavigate('eventos')}
            onSelectEvent={handleSelectEvent}
            onQuickBuyEvent={handleQuickBuyEvent}
            onToggleFavorite={handleToggleFavorite}
            onPublishListing={handlePublishListing}
            onUpdateListing={handleUpdateListing}
            onToggleListingStatus={handleToggleListingStatus}
            onRemoveListing={handleRemoveListing}
            onReleaseEscrow={handleReleaseEscrow}
            onWithdrawEscrow={handleWithdrawEscrow}
            onCheckIn={handleCheckIn}
            onCreateEvent={handleCreateEvent}
            onUpdateEvent={handleUpdateEvent}
          />
        )}

        {activeSection === 'conta' && (!currentUser || !userToken) && (
          <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
            <BrandMark className="w-12 h-12 mx-auto" />
            <h1 className="font-display text-2xl font-bold text-[#0A0A0C] dark:text-white">
              Inicie sessão na realiza.ao
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              Entre na sua conta para aceder a Meus Bilhetes, Vender Bilhete, Validar Entrada e Painel do Organizador.
            </p>
            <button
              type="button"
              onClick={() => setUserAuthOpen(true)}
              className="inline-flex items-center justify-center px-6 h-11 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-sm font-bold"
            >
              Entrar ou Criar Conta
            </button>
          </div>
        )}
      </main>

      {/* Multi-Column Footer with Discreet Icon-Only Admin Access (strictly hidden from logged-in regular users) */}
      <footer className="border-t border-[#EBEBEB] dark:border-[#242834] bg-[#F7F7F7] dark:bg-[#101217] text-[#475569] dark:text-[#94A3B8] no-print transition-colors duration-150">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-5 border-b border-[#DDDDDD] dark:border-[#242834]">
            <div className="space-y-3">
              <p className="font-semibold text-[#0A0A0C] dark:text-white text-[13px]">
                Explorar
              </p>
              <ul className="space-y-2.5">
                <li>
                  <button
                    type="button"
                    onClick={() => handleNavigate('eventos')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Eventos em destaque
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleNavigate('agenda')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Agenda por mês e cidade
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleNavigate('ofertas')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Ofertas e revenda verificada
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <p className="font-semibold text-[#0A0A0C] dark:text-white text-[13px]">
                Painel do Utilizador
              </p>
              <ul className="space-y-2.5">
                <li>
                  <button
                    type="button"
                    onClick={() => openUserTool('tickets')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Meus Bilhetes e QR Codes
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openUserTool('sell')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Vender bilhete com custódia
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openUserTool('organizer')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Organizador e validação na portaria
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <p className="font-semibold text-[#0A0A0C] dark:text-white text-[13px]">
                realiza.ao
              </p>
              <ul className="space-y-2.5">
                <li>
                  <button
                    type="button"
                    onClick={() => handleNavigate('como-funciona')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    Como funciona e Garantia SafeTicket
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openUserTool('overview')}
                    className="hover:text-[#0A0A0C] dark:hover:text-[#89CFF0] hover:underline"
                  >
                    {currentUser ? 'Aceder ao meu painel' : 'Entrar / Criar conta'}
                  </button>
                </li>
                <li className="text-[#717171] dark:text-[#94A3B8]">
                  {getSiteText(
                    siteContent,
                    'footer_payment_note',
                    'Pagamentos Multicaixa Express (EMIS)'
                  )}
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-bold text-[#FF5A00]">
                realiza<span className="text-[#0A0A0C] dark:text-[#89CFF0]">.ao</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getSiteText(
                  siteContent,
                  'footer_copyright',
                  '© 2026 realiza.ao Bilheteira Digital'
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>Português (AO)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white">
                Kz AOA
              </span>
            </div>

            {/* Discreet Icon-Only Footer Login Button — Strictly hidden when a regular user is logged in */}
            {showFooterAdminIcon && (
              <button
                type="button"
                onClick={() => {
                  if (adminUser && adminToken && hasAdminPanelAccess(adminUser.role)) {
                    handleNavigate('admin');
                  } else {
                    setAdminAuthOpen(true);
                  }
                }}
                aria-label="Acesso reservado"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border bg-white dark:bg-[#14161C] text-[#64748B] dark:text-[#94A3B8] hover:text-[#FF5A00] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] ${
                  adminUser && adminToken
                    ? 'border-[#FF5A00] text-[#FF5A00]'
                    : 'border-[#DCE6EE] dark:border-[#242834] hover:border-[#FF5A00]'
                }`}
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      {/* Multicaixa Express Checkout Modal */}
      <McxCheckoutModal
        open={checkoutOpen}
        items={cart}
        onClose={() => setCheckoutOpen(false)}
        onPaymentConfirmed={handlePaymentConfirmed}
        onGoToTickets={() => openUserTool('tickets')}
        onInventoryChanged={refreshInventory}
      />

      {/* User Login & Registration Modal */}
      <UserAuthModal
        open={userAuthOpen}
        onClose={() => setUserAuthOpen(false)}
        onAuthenticated={handleUserAuthenticated}
      />

      {/* Admin Login / Master Setup Modal */}
      <AdminAuthModal
        open={adminAuthOpen}
        onClose={() => setAdminAuthOpen(false)}
        onAuthenticated={handleAdminAuthenticated}
      />

      {/* Subtle Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#0A0A0C] dark:bg-[#1A1D26] text-white text-sm border border-[#89CFF0]/30 shadow-lg no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-[#FF5A00] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
