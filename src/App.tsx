import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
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
  TicketEvent,
} from './types';
import { hasAdminPanelAccess } from './utils/rbac';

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

  // Public Partners, Sponsors, Supporters, Client Companies & Testimonials (fetched from server)
  const [partners, setPartners] = useState<PlatformPartner[]>([]);
  const [testimonials, setTestimonials] = useState<PlatformTestimonial[]>([]);

  const refreshShowcase = useCallback(() => {
    fetch('/api/showcase')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { partners?: PlatformPartner[]; testimonials?: PlatformTestimonial[] } | null) => {
        if (!data) return;
        if (Array.isArray(data.partners)) setPartners(data.partners);
        if (Array.isArray(data.testimonials)) setTestimonials(data.testimonials);
      })
      .catch(() => {
        // ignore transient errors
      });
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/campaigns')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { campaigns?: PromoCampaign[] } | null) => {
        if (active && Array.isArray(data?.campaigns)) setPromoCampaigns(data.campaigns);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/events')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { events?: TicketEvent[] } | null) => {
        if (active && Array.isArray(data?.events)) setEvents(data.events);
      })
      .catch(() => {
        // Keep the local read-only cache if the server is temporarily unavailable.
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    refreshShowcase();
  }, [refreshShowcase]);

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
      .filter((t) => t.capacity - t.sold > 0)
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
              return {
                ...tier,
                sold: Math.min(tier.capacity, tier.sold + purchased),
              };
            }),
          };
        })
      );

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
    []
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
    async (rawCode: string) => {
      const normalized = rawCode.trim().toUpperCase();
      const token = userToken || adminToken;
      const scannedAt = new Date().toISOString();

      if (!token) {
        return {
          result: 'INVALID' as const,
          message: 'Inicie sessão com uma conta da equipa autorizada para validar entradas.',
        };
      }

      try {
        const res = await fetch('/api/tickets/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ code: normalized }),
        });
        const data = (await res.json()) as {
          result?: 'VALID' | 'ALREADY_USED' | 'INVALID';
          reason?: string;
          signatureVerified?: boolean;
          checkedInAt?: string;
          ticket?: IssuedTicket;
        };

        const result = data.result || 'INVALID';
        const serverTicket = data.ticket;
        if (serverTicket) {
          setTickets((prev) => {
            const exists = prev.some((ticket) => ticket.code === serverTicket.code);
            return exists
              ? prev.map((ticket) => ticket.code === serverTicket.code ? serverTicket : ticket)
              : [serverTicket, ...prev];
          });
        }

        const log: CheckInLog = {
          id: `log-${Date.now()}`,
          ticketCode: normalized,
          holderName: serverTicket?.holderName || 'Desconhecido',
          eventTitle: serverTicket?.eventTitle || 'Código não localizado',
          tierName: serverTicket?.tierName || '—',
          result,
          scannedAt: data.checkedInAt || scannedAt,
          note: data.reason || 'Validação processada pelo servidor.',
        };
        setCheckInLogs((prev) => [log, ...prev].slice(0, 50));

        if (!res.ok && result === 'INVALID') {
          return {
            result: 'INVALID' as const,
            message: data.reason || 'Bilhete inválido ou não autorizado.',
            signatureVerified: Boolean(data.signatureVerified),
            ticket: serverTicket,
          };
        }

        return {
          result,
          message: data.reason || (
            result === 'VALID'
              ? 'Entrada autorizada e registada.'
              : result === 'ALREADY_USED'
                ? 'Este bilhete já foi utilizado. Entrada bloqueada.'
                : 'Bilhete inválido.'
          ),
          signatureVerified: Boolean(data.signatureVerified),
          ticket: serverTicket,
        };
      } catch {
        return {
          result: 'INVALID' as const,
          message: 'Não foi possível contactar o servidor. A entrada não foi autorizada.',
        };
      }
    },
    [userToken, adminToken]
  );

  const handleCreateEvent = async (newEvent: TicketEvent) => {
    const token = adminToken || userToken;
    if (!token) {
      showToast('Inicie sessão como organizador ou administrador para publicar eventos.');
      return;
    }
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ event: newEvent }),
      });
      const data = (await res.json()) as { event?: TicketEvent; error?: string };
      if (!res.ok || !data.event) throw new Error(data.error || 'Não foi possível publicar o evento.');
      setEvents((prev) => [data.event!, ...prev.filter((event) => event.id !== data.event!.id)]);
      showToast(`Evento "${data.event.title}" publicado e guardado na base de dados.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao publicar evento.');
    }
  };

  const handleUpdateEvent = async (updatedEvent: TicketEvent) => {
    const token = adminToken || userToken;
    if (!token) {
      showToast('Inicie sessão para actualizar o evento.');
      return;
    }
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(updatedEvent.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ event: updatedEvent }),
      });
      const data = (await res.json()) as { event?: TicketEvent; error?: string };
      if (!res.ok || !data.event) throw new Error(data.error || 'Não foi possível actualizar o evento.');
      let sawDrop = false;
      let sawRise = false;
      setEvents((prev) => prev.map((evt) => {
        if (evt.id !== data.event!.id) return evt;
        for (const nextTier of data.event!.tiers) {
          const prevTier = evt.tiers.find((tier) => tier.id === nextTier.id);
          if (prevTier && nextTier.priceKz < prevTier.priceKz) sawDrop = true;
          if (prevTier && nextTier.priceKz > prevTier.priceKz) sawRise = true;
        }
        return data.event!;
      }));
      if (sawDrop && !sawRise) showToast('Preços reduzidos e guardados na base de dados.');
      else if (sawRise && !sawDrop) showToast('Preços actualizados e guardados na base de dados.');
      else showToast(`Evento "${data.event.title}" actualizado.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao actualizar evento.');
    }
  };

  const handleToggleFeaturedEvent = async (eventId: string) => {
    const event = events.find((item) => item.id === eventId);
    if (!event) return;
    await handleUpdateEvent({ ...event, featured: !event.featured });
  };

  const handleDeleteEvent = async (eventId: string) => {
    const token = adminToken || userToken;
    if (!token) {
      showToast('Inicie sessão para remover o evento.');
      return;
    }
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Não foi possível remover o evento.');
      setEvents((prev) => prev.filter((event) => event.id !== eventId));
      if (selectedEventId === eventId) setSelectedEventId(null);
      showToast('Evento removido da base de dados.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao remover evento.');
    }
  };

  const handleUserAuthenticated = (token: string, user: AuthUser) => {
    setUserToken(token);
    setCurrentUser(user);
    if (hasAdminPanelAccess(user.role)) {
      fetch('/api/admin/campaigns', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { campaigns?: PromoCampaign[] } | null) => {
          if (Array.isArray(data?.campaigns)) setPromoCampaigns(data.campaigns);
        })
        .catch(() => {});
      fetch('/api/tickets/checkins', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { logs?: CheckInLog[] } | null) => {
          if (Array.isArray(data?.logs)) setCheckInLogs(data.logs);
        })
        .catch(() => {});
      setAdminToken(token);
      setAdminUser(user);
      setActiveSection('admin');
      setSelectedEventId(null);
      window.scrollTo({ top: 0 });
      showToast(
        user.role === 'staff'
          ? `Painel do Funcionário aberto para ${user.name.split(' ')[0]}.`
          : `Consola Administrativa aberta para ${user.name.split(' ')[0]}.`
      );
      return;
    }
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
    fetch('/api/admin/campaigns', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { campaigns?: PromoCampaign[] } | null) => {
        if (Array.isArray(data?.campaigns)) setPromoCampaigns(data.campaigns);
      })
      .catch(() => {});
    fetch('/api/tickets/checkins', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { logs?: CheckInLog[] } | null) => {
        if (Array.isArray(data?.logs)) setCheckInLogs(data.logs);
      })
      .catch(() => {});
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

  const handleCreateCampaign = async (campaign: PromoCampaign) => {
    if (!adminToken) {
      showToast('Inicie sessão como administrador para gerir campanhas.');
      return;
    }
    try {
      const res = await fetch('/api/admin/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ campaign }),
      });
      const data = (await res.json()) as { campaign?: PromoCampaign; error?: string };
      if (!res.ok || !data.campaign) throw new Error(data.error || 'Não foi possível guardar a campanha.');
      setPromoCampaigns((prev) => [data.campaign!, ...prev.filter((item) => item.id !== data.campaign!.id)]);
      showToast(`Campanha "${data.campaign.title}" guardada na base de dados.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao criar campanha.');
    }
  };

  const handleUpdateCampaign = async (updated: PromoCampaign) => {
    if (!adminToken) {
      showToast('Inicie sessão como administrador para gerir campanhas.');
      return;
    }
    try {
      const res = await fetch(`/api/admin/campaigns/${encodeURIComponent(updated.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ campaign: updated }),
      });
      const data = (await res.json()) as { campaign?: PromoCampaign; error?: string };
      if (!res.ok || !data.campaign) throw new Error(data.error || 'Não foi possível actualizar a campanha.');
      setPromoCampaigns((prev) => prev.map((item) => item.id === updated.id ? data.campaign! : item));
      showToast(`Campanha "${data.campaign.title}" actualizada.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao actualizar campanha.');
    }
  };

  const handleToggleCampaign = async (campaignId: string) => {
    const campaign = promoCampaigns.find((item) => item.id === campaignId);
    if (campaign) await handleUpdateCampaign({ ...campaign, active: !campaign.active });
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    if (!adminToken) {
      showToast('Inicie sessão como administrador para gerir campanhas.');
      return;
    }
    try {
      const res = await fetch(`/api/admin/campaigns/${encodeURIComponent(campaignId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Não foi possível remover a campanha.');
      setPromoCampaigns((prev) => prev.filter((item) => item.id !== campaignId));
      showToast('Campanha removida da base de dados.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao remover campanha.');
    }
  };

  const currentPromoScreen: Exclude<PromoTargetScreen, 'all'> | null =
    activeSection === 'admin'
      ? null
      : activeSection === 'eventos'
        ? selectedEvent
          ? 'event_detail'
          : 'home'
        : activeSection === 'conta'
          ? 'user_dashboard'
          : 'agenda_ofertas';

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0A0A0C] text-[#0A0A0C] dark:text-[#F8FAFC] transition-colors">
      <Navbar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        currentUser={currentUser}
        onOpenUserAuth={() => setUserAuthOpen(true)}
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
            onSelectEvent={handleSelectEvent}
            onQuickBuyEvent={handleQuickBuyEvent}
          />
        )}

        {activeSection === 'ofertas' && (
          <OfertasPublicView
            events={events}
            resaleListings={resaleListings}
            onSelectEvent={handleSelectEvent}
            onQuickBuyEvent={handleQuickBuyEvent}
            onGoToSell={() => openUserTool('sell')}
          />
        )}

        {activeSection === 'como-funciona' && (
          <ComoFuncionaPublicView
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

        {activeSection === 'admin' && adminUser && adminToken && (
          <AdminDashboardView
            adminUser={adminUser}
            adminToken={adminToken}
            events={events}
            orders={orders}
            tickets={tickets}
            resaleListings={resaleListings}
            escrowEntries={escrowEntries}
            campaigns={promoCampaigns}
            onCreateEvent={handleCreateEvent}
            onUpdateEvent={handleUpdateEvent}
            onToggleFeaturedEvent={handleToggleFeaturedEvent}
            onDeleteEvent={handleDeleteEvent}
            onSelectEvent={handleSelectEvent}
            onToggleListingStatus={handleToggleListingStatus}
            onRemoveListing={handleRemoveListing}
            onReleaseEscrow={handleReleaseEscrow}
            onWithdrawEscrow={handleWithdrawEscrow}
            onCreateCampaign={handleCreateCampaign}
            onUpdateCampaign={handleUpdateCampaign}
            onToggleCampaign={handleToggleCampaign}
            onDeleteCampaign={handleDeleteCampaign}
            onShowcaseChanged={refreshShowcase}
            onLogoutAdmin={handleAdminLogout}
            onBackToStore={() => handleNavigate('eventos')}
          />
        )}

        {activeSection === 'admin' && (!adminUser || !adminToken) && (
          <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
            <BrandMark className="w-12 h-12 mx-auto" />
            <h1 className="font-display text-2xl font-bold text-[#0A0A0C] dark:text-white">
              Área Administrativa realiza.ao
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              Autentique-se com as credenciais administrativas para aceder ao painel de controlo Master.
            </p>
            <button
              type="button"
              onClick={() => setAdminAuthOpen(true)}
              className="inline-flex items-center justify-center px-6 h-11 rounded-full bg-[#0A0A0C] dark:bg-[#FF5A00] text-white text-sm font-bold hover:opacity-90"
            >
              Abrir Login Administrativo
            </button>
          </div>
        )}
      </main>

      {/* Multi-Column Footer with Right-Side Admin Access Button featuring System Icon */}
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
                  Pagamentos Multicaixa Express (EMIS)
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
              <span>© 2026 realiza.ao Bilheteira Digital</span>
              <span aria-hidden="true">·</span>
              <span>Português (AO)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white">
                Kz AOA
              </span>
            </div>

            {/* Right-Side Admin Access Button — Logo Only */}
            <button
              type="button"
              onClick={() => {
                if (adminUser && adminToken) {
                  handleNavigate('admin');
                } else {
                  setAdminAuthOpen(true);
                }
              }}
              aria-label="Acesso administrativo realiza.ao"
              title="realiza.ao"
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border bg-white dark:bg-[#14161C] transition-all duration-150 shrink-0 shadow-xs hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] ${
                adminUser && adminToken
                  ? 'border-[#FF5A00] ring-2 ring-[#FF5A00]/25'
                  : 'border-[#D4E6F1] dark:border-[#2A2E38] hover:border-[#FF5A00] dark:hover:border-[#89CFF0]'
              }`}
            >
              <BrandMark className="w-7 h-7 shrink-0" />
            </button>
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
