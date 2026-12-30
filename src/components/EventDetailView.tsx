import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Expand,
  Flame,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  PauseCircle,
  Plus,
  ShieldCheck,
  Star,
  Tag,
  X,
} from 'lucide-react';
import type { CartItem, ResaleListing, TicketEvent } from '../types';
import { formatKz } from '../utils/format';
import {
  buildSafeWhatsAppUrl,
  formatScarcityMessage,
  getTierStock,
  isTierInScarcity,
  resolveEventSalesConfig,
} from '../utils/ticketing';
import { EventImage } from './EventImage';
import { PriceChangeTag } from './PriceChangeTag';

interface EventDetailViewProps {
  event: TicketEvent;
  resaleListings: ResaleListing[];
  isFavorite: boolean;
  onToggleFavorite: (eventId: string) => void;
  onBack: () => void;
  onAddToCart: (items: CartItem[], openCheckoutImmediately: boolean) => void;
  onSellForEvent: (eventId: string) => void;
}

const SERVICE_FEE_RATE = 0.05;

export function EventDetailView({
  event,
  resaleListings,
  isFavorite,
  onToggleFavorite,
  onBack,
  onAddToCart,
  onSellForEvent,
}: EventDetailViewProps) {
  const salesConfig = useMemo(() => resolveEventSalesConfig(event), [event]);

  const tiersWithStock = useMemo(
    () =>
      event.tiers.map((tier) => {
        const stock = getTierStock(tier);
        const scarcity = isTierInScarcity(stock, salesConfig);
        return { tier, stock, scarcity };
      }),
    [event.tiers, salesConfig]
  );

  const officialSummary = useMemo(() => {
    const totalAvailable = tiersWithStock.reduce(
      (sum, item) => sum + (item.stock.status === 'ATIVO' ? item.stock.disponiveis : 0),
      0
    );
    const allSoldOut =
      tiersWithStock.length > 0 &&
      tiersWithStock.every((item) => item.stock.status === 'ESGOTADO');
    const allUnavailable =
      tiersWithStock.length > 0 &&
      tiersWithStock.every((item) => item.stock.status !== 'ATIVO' || item.stock.disponiveis === 0);
    const scarcityTiers = tiersWithStock.filter((item) => item.scarcity);
    const lowestScarcity = scarcityTiers.sort(
      (a, b) => a.stock.disponiveis - b.stock.disponiveis
    )[0];
    return {
      totalAvailable,
      allSoldOut,
      allUnavailable,
      hasScarcity: scarcityTiers.length > 0,
      lowestScarcity,
    };
  }, [tiersWithStock]);

  const activeListings = useMemo(
    () =>
      resaleListings
        .filter(
          (l) =>
            l.eventId === event.id &&
            l.status === 'ACTIVE' &&
            l.quantityAvailable > 0
        )
        .sort((a, b) => a.priceKz - b.priceKz),
    [resaleListings, event.id]
  );

  const [marketTab, setMarketTab] = useState<'resale' | 'official'>(() =>
    activeListings.length > 0 && !officialSummary.allSoldOut ? 'resale' : 'official'
  );
  const [previewArtwork, setPreviewArtwork] = useState<{
    src: string;
    title: string;
  } | null>(null);

  // Waitlist form state (Module 3: Sold-out alternative CTA)
  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistContact, setWaitlistContact] = useState('');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistFeedback, setWaitlistFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [resaleQtyById, setResaleQtyById] = useState<Record<string, number>>({});
  const [tierQuantities, setTierQuantities] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    const firstAvailable = event.tiers.find((t) => {
      const s = getTierStock(t);
      return s.status === 'ATIVO' && s.disponiveis > 0;
    });
    if (firstAvailable) {
      initial[firstAvailable.id] = 1;
    }
    return initial;
  });

  // Clamp quantities whenever live inventory updates (e.g. another buyer finishes checkout)
  useEffect(() => {
    setTierQuantities((prev) => {
      let changed = false;
      const next: Record<string, number> = { ...prev };
      for (const { tier, stock } of tiersWithStock) {
        const cur = next[tier.id] || 0;
        const maxAllowed =
          stock.status === 'ATIVO' ? Math.min(10, stock.disponiveis) : 0;
        if (cur > maxAllowed) {
          next[tier.id] = maxAllowed;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [tiersWithStock]);

  const updateTierQty = (tierId: string, delta: number, maxAvailable: number) => {
    setTierQuantities((prev) => {
      const current = prev[tierId] || 0;
      const maxPerOrder = Math.min(10, maxAvailable);
      const next = Math.max(0, Math.min(maxPerOrder, current + delta));
      return { ...prev, [tierId]: next };
    });
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistFeedback(null);
    if (waitlistName.trim().length < 2 || waitlistContact.trim().length < 5) {
      setWaitlistFeedback({
        type: 'error',
        text: 'Preencha o seu nome e um contacto (telemóvel ou e-mail) válido.',
      });
      return;
    }
    setWaitlistSubmitting(true);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(event.id)}/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: waitlistName.trim(),
          contact: waitlistContact.trim(),
          eventTitle: event.title,
        }),
      });
      const data = (await res.json()) as { entry?: { id: string }; error?: string };
      if (!res.ok || !data.entry) {
        setWaitlistFeedback({
          type: 'error',
          text: data.error || 'Não foi possível registar o seu contacto na lista de espera.',
        });
      } else {
        setWaitlistName('');
        setWaitlistContact('');
        setWaitlistFeedback({
          type: 'success',
          text: 'Contacto registado na Lista de Espera! Avisaremos assim que libertarem novos bilhetes.',
        });
      }
    } catch {
      setWaitlistFeedback({
        type: 'error',
        text: 'Sem ligação ao servidor. Tente novamente dentro de instantes.',
      });
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const getResaleQty = (listing: ResaleListing) =>
    Math.min(listing.quantityAvailable, Math.max(1, resaleQtyById[listing.id] || 1));

  const handleBuyResaleListing = (
    listing: ResaleListing,
    openCheckoutImmediately: boolean
  ) => {
    const qty = getResaleQty(listing);
    const item: CartItem = {
      eventId: event.id,
      eventTitle: event.title,
      eventDate: `${event.dateLabel} · ${event.timeLabel}`,
      eventVenue: event.venue,
      eventCity: event.city,
      eventImageUrl: listing.ticketArtworkUrl || event.bannerUrl || event.imageUrl,
      tierId: listing.tierId,
      tierName: `${listing.tierName} (${listing.ticketType})`,
      unitPriceKz: listing.priceKz,
      quantity: qty,
      source: 'resale',
      resaleListingId: listing.id,
      sellerName: listing.sellerName,
    };
    onAddToCart([item], openCheckoutImmediately);
  };

  const selectedOfficialItems = useMemo<CartItem[]>(() => {
    const list: CartItem[] = [];
    for (const { tier, stock } of tiersWithStock) {
      if (stock.status !== 'ATIVO' || stock.disponiveis <= 0) continue;
      const qty = Math.min(stock.disponiveis, tierQuantities[tier.id] || 0);
      if (qty > 0) {
        list.push({
          eventId: event.id,
          eventTitle: event.title,
          eventDate: `${event.dateLabel} · ${event.timeLabel}`,
          eventVenue: event.venue,
          eventCity: event.city,
          eventImageUrl: tier.ticketBannerUrl || event.bannerUrl || event.imageUrl,
          tierId: tier.id,
          tierName: tier.name,
          unitPriceKz: tier.priceKz,
          quantity: qty,
          source: 'official',
        });
      }
    }
    return list;
  }, [event, tiersWithStock, tierQuantities]);

  const officialCount = selectedOfficialItems.reduce((sum, i) => sum + i.quantity, 0);
  const officialSubtotalKz = selectedOfficialItems.reduce(
    (sum, i) => sum + i.unitPriceKz * i.quantity,
    0
  );
  const officialFeeKz = Math.round(officialSubtotalKz * SERVICE_FEE_RATE);
  const officialTotalKz = officialSubtotalKz + officialFeeKz;

  const selectedHasScarcity = useMemo(
    () =>
      selectedOfficialItems.some((item) =>
        tiersWithStock.some((t) => t.tier.id === item.tierId && t.scarcity)
      ),
    [selectedOfficialItems, tiersWithStock]
  );

  const safeWhatsappUrl = useMemo(
    () => buildSafeWhatsAppUrl(salesConfig.whatsappContact, event.title),
    [salesConfig.whatsappContact, event.title]
  );

  const avgRating =
    activeListings.length > 0
      ? (
          activeListings.reduce((s, l) => s + l.sellerRating, 0) /
          activeListings.length
        ).toFixed(1)
      : '4.9';

  return (
    <div className="bg-white dark:bg-[#0A0A0C] transition-colors duration-150">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-16">
        {/* Top Breadcrumb & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0A0A0C] dark:text-white hover:text-[#FF5A00] transition-colors duration-150 h-9"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar aos eventos</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(event.id)}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#16181F] transition-colors duration-150"
            >
              <Heart
                className={`w-4 h-4 ${
                  isFavorite
                    ? 'fill-[#FF5A00] text-[#FF5A00]'
                    : 'text-[#0A0A0C] dark:text-white'
                }`}
              />
              <span>{isFavorite ? 'Guardado' : 'Guardar'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSellForEvent(event.id)}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] transition-colors duration-150 whitespace-nowrap"
            >
              <Tag className="w-3.5 h-3.5 text-[#FF5A00]" />
              <span>Anunciar bilhete</span>
            </button>
          </div>
        </div>

        {/* Title Header */}
        <div className="space-y-1 mb-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A0A0C] dark:text-white [text-wrap:balance]">
            {event.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#525866] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums">
              <Star className="w-3.5 h-3.5 fill-current" />
              {avgRating}
            </span>
            <span aria-hidden="true">·</span>
            <span>{event.category}</span>
            <span aria-hidden="true">·</span>
            <span className="underline text-[#0A0A0C] dark:text-white">
              {event.venue}, {event.city}
            </span>
            <span aria-hidden="true">·</span>
            <span>{event.ageRating}</span>
          </div>
        </div>

        {/* Hero Visual Frame */}
        <div className="aspect-[16/7] sm:aspect-[16/6] w-full rounded-2xl overflow-hidden bg-[#EFF8FE] dark:bg-[#14161C] border border-[#E2EAF0] dark:border-[#242834] mb-7">
          <EventImage
            src={event.imageUrl}
            alt={event.title}
            title={event.title}
            priority
            className="w-full h-full object-cover"
          />
        </div>

        {/* 2-Column Content + Floating Sticky Reservation Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-6 space-y-8">
            <div className="pb-6 border-b border-[#E2EAF0] dark:border-[#242834] space-y-2">
              <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-white">
                Organizado por {event.organizer}
              </h2>
              <p className="text-[15px] leading-relaxed text-[#525866] dark:text-[#94A3B8]">
                {event.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-8 border-b border-[#E2EAF0] dark:border-[#242834]">
              <div className="flex items-start gap-3">
                <Calendar
                  className="w-5 h-5 text-[#FF5A00] mt-0.5 shrink-0"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Data</p>
                  <p className="text-sm font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                    {event.dateLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock
                  className="w-5 h-5 text-[#FF5A00] mt-0.5 shrink-0"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Horário</p>
                  <p className="text-sm font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                    {event.timeLabel}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    Portas às {event.doorsOpen}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin
                  className="w-5 h-5 text-[#FF5A00] mt-0.5 shrink-0"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Recinto</p>
                  <p className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                    {event.venue}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {event.city}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                O que este bilhete oferece
              </h2>
              <ul className="space-y-3">
                {event.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-sm text-[#334155] dark:text-[#CBD5E1]"
                  >
                    <Check className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0] mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {event.bannerUrl && (
              <div className="space-y-2.5 pt-2">
                <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                  Banner / Flyer oficial do evento
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewArtwork({
                      src: event.bannerUrl!,
                      title: `Flyer oficial — ${event.title}`,
                    })
                  }
                  className="group relative w-full rounded-2xl overflow-hidden border border-[#CFE7F7] dark:border-[#262A35] bg-[#0A0A0C] flex items-center justify-center max-h-72"
                >
                  <img
                    src={event.bannerUrl}
                    alt={`Banner e flyer de ${event.title}`}
                    referrerPolicy="no-referrer"
                    className="max-h-72 w-auto object-contain"
                  />
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-semibold opacity-90 group-hover:bg-[#FF5A00] transition-colors">
                    <Expand className="w-3 h-3" />
                    <span>Ampliar flyer</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Floating Reservation Card */}
          <aside className="lg:col-span-6 lg:sticky lg:top-24 bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-2xl shadow-[0_6px_24px_rgba(10,10,12,0.08)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)] p-6 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-white">
                  Escolher bilhetes
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Garantia SafeTicket</span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFF8FE] dark:bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl">
                <button
                  type="button"
                  onClick={() => setMarketTab('resale')}
                  className={`py-2.5 px-3 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    marketTab === 'resale'
                      ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
                  }`}
                >
                  De Fã para Fã ({activeListings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMarketTab('official')}
                  className={`py-2.5 px-3 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    marketTab === 'official'
                      ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
                  }`}
                >
                  Bilheteira Oficial ({event.tiers.length})
                </button>
              </div>

              {/* Dynamic Top-Level Scarcity or Sold-Out Status Strip */}
              {officialSummary.allSoldOut ? (
                <div
                  role="status"
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#7F1D1D] text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
                >
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>BILHETEIRA OFICIAL ESGOTADA</span>
                  </span>
                  {salesConfig.acao_quando_esgotado === 'WAITLIST' && (
                    <button
                      type="button"
                      onClick={() => setMarketTab('official')}
                      className="underline font-bold whitespace-nowrap"
                    >
                      Entrar na Lista de Espera
                    </button>
                  )}
                </div>
              ) : (
                officialSummary.hasScarcity &&
                officialSummary.lowestScarcity && (
                  <div
                    role="status"
                    className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#FFF5EE] dark:bg-[#291409] border border-[#FDBA74] dark:border-[#9A3412] text-xs font-semibold text-[#C2410C] dark:text-[#FDBA74]"
                  >
                    <Flame className="w-4 h-4 text-[#FF5A00] shrink-0" />
                    <span className="min-w-0">
                      <strong className="text-[#0A0A0C] dark:text-white">
                        {officialSummary.lowestScarcity.tier.name}:
                      </strong>{' '}
                      {formatScarcityMessage(
                        officialSummary.lowestScarcity.stock.disponiveis,
                        salesConfig
                      )}
                    </span>
                  </div>
                )
              )}
            </div>

            {/* TAB 1: FAN-TO-FAN RESALE LISTINGS */}
            {marketTab === 'resale' && (
              <div className="space-y-4">
                {activeListings.length === 0 ? (
                  <div className="py-10 text-center space-y-3 border border-dashed border-[#CFE7F7] dark:border-[#2A2E38] rounded-xl px-4">
                    <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-white">
                      Sem anúncios de fãs neste momento
                    </p>
                    <p className="text-xs text-[#525866] dark:text-[#94A3B8] max-w-sm mx-auto">
                      Compre directamente nos lotes oficiais ou anuncie o seu bilhete excedente para este evento.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setMarketTab('official')}
                        className="px-4 py-2 min-h-[38px] rounded-xl bg-[#0A0A0C] dark:bg-[#FF5A00] text-white text-xs font-semibold"
                      >
                        Ver Bilheteira Oficial
                      </button>
                      <button
                        type="button"
                        onClick={() => onSellForEvent(event.id)}
                        className="px-4 py-2 min-h-[38px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] text-xs font-semibold text-[#0A0A0C] dark:text-white"
                      >
                        Anunciar Bilhete
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2EAF0] dark:divide-[#242834]">
                    {activeListings.map((listing) => {
                      const qty = getResaleQty(listing);
                      const savings = listing.faceValueKz - listing.priceKz;

                      return (
                        <div
                          key={listing.id}
                          className="py-5 first:pt-1 last:pb-1 space-y-3.5"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0">
                              {listing.ticketArtworkUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewArtwork({
                                      src: listing.ticketArtworkUrl!,
                                      title: `${listing.tierName} — ${event.title}`,
                                    })
                                  }
                                  title="Ampliar banner/flyer deste ingresso"
                                  className="group relative w-16 h-14 rounded-lg overflow-hidden bg-[#0A0A0C] border border-[#CFE7F7] dark:border-[#2A2E38] shrink-0 flex items-center justify-center"
                                >
                                  <img
                                    src={listing.ticketArtworkUrl}
                                    alt={`Flyer do ingresso ${listing.tierName}`}
                                    referrerPolicy="no-referrer"
                                    className="max-w-full max-h-full object-contain group-hover:scale-105 transition-transform"
                                  />
                                </button>
                              )}

                              <div className="space-y-1 min-w-0">
                                <p className="text-[15px] font-semibold text-[#0A0A0C] dark:text-white">
                                  {listing.tierName}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525866] dark:text-[#94A3B8]">
                                  <span>{listing.ticketType}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{listing.deliveryType}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {listing.quantityAvailable}{' '}
                                    {listing.quantityAvailable === 1
                                      ? 'disponível'
                                      : 'disponíveis'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#0A0A0C] dark:text-[#E2E8F0] pt-0.5">
                                  <span className="font-medium">
                                    {listing.sellerName}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 font-mono text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                                    <Star className="w-3 h-3 fill-current" />
                                    {listing.sellerRating.toFixed(1)}
                                  </span>
                                  <span className="text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                                    ({listing.sellerSalesCount} vendas)
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-0.5">
                              <p className="font-mono text-lg font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                                {formatKz(listing.priceKz)}
                              </p>
                              {listing.previousPriceKz &&
                              listing.previousPriceKz !== listing.priceKz ? (
                                <div className="flex justify-end">
                                  <PriceChangeTag
                                    currentPriceKz={listing.priceKz}
                                    previousPriceKz={listing.previousPriceKz}
                                    compact
                                  />
                                </div>
                              ) : savings > 0 ? (
                                <p className="text-xs font-semibold text-[#FF5A00] tabular-nums">
                                  Poupa {formatKz(savings)}
                                </p>
                              ) : (
                                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                                  por bilhete
                                </p>
                              )}
                            </div>
                          </div>

                          {listing.notes && (
                            <p className="text-xs text-[#525866] dark:text-[#94A3B8] leading-relaxed">
                              “{listing.notes}”
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="inline-flex items-center border border-[#CFE7F7] dark:border-[#2A2E38] rounded-full bg-white dark:bg-[#0A0A0C]">
                              <button
                                type="button"
                                disabled={qty <= 1}
                                onClick={() =>
                                  setResaleQtyById((prev) => ({
                                    ...prev,
                                    [listing.id]: Math.max(1, qty - 1),
                                  }))
                                }
                                aria-label="Diminuir quantidade"
                                className="w-9 h-9 flex items-center justify-center text-[#0A0A0C] dark:text-white disabled:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] rounded-l-full"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center font-mono text-xs font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                disabled={qty >= listing.quantityAvailable}
                                onClick={() =>
                                  setResaleQtyById((prev) => ({
                                    ...prev,
                                    [listing.id]: Math.min(
                                      listing.quantityAvailable,
                                      qty + 1
                                    ),
                                  }))
                                }
                                aria-label="Aumentar quantidade"
                                className="w-9 h-9 flex items-center justify-center text-[#0A0A0C] dark:text-white disabled:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] rounded-r-full"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleBuyResaleListing(listing, false)}
                                className="px-3.5 py-2 min-h-[40px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] transition-colors whitespace-nowrap"
                              >
                                + Carrinho
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBuyResaleListing(listing, true)}
                                className="px-4 py-2 min-h-[40px] rounded-xl bg-[#FF5A00] text-white text-xs font-semibold hover:bg-[#E04E00] transition-colors whitespace-nowrap tabular-nums"
                              >
                                Comprar MCX ({formatKz(listing.priceKz * qty)})
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-4 border-t border-[#E2EAF0] dark:border-[#242834] flex items-start gap-2 text-xs text-[#525866] dark:text-[#94A3B8]">
                  <ShieldCheck className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0] shrink-0 mt-0.5" />
                  <span>
                    Pagamento Multicaixa Express protegido em custódia até a realização do evento.
                  </span>
                </div>
              </div>
            )}

            {/* TAB 2: OFFICIAL BOX OFFICE */}
            {marketTab === 'official' && (
              <div className="space-y-6">
                <div className="divide-y divide-[#E2EAF0] dark:divide-[#242834]">
                  {tiersWithStock.map(({ tier, stock, scarcity }) => {
                    const available = stock.disponiveis;
                    const qty = tierQuantities[tier.id] || 0;
                    const isSoldOut = stock.status === 'ESGOTADO';
                    const isPaused = stock.status === 'PAUSADO';
                    const isBlocked = isSoldOut || isPaused || available === 0;
                    const soldPct =
                      stock.quantidade_total > 0
                        ? Math.min(
                            100,
                            Math.round(
                              ((stock.quantidade_vendida + stock.quantidade_reservada) /
                                stock.quantidade_total) *
                                100
                            )
                          )
                        : 100;

                    return (
                      <div
                        key={tier.id}
                        className={`py-4 first:pt-0 last:pb-0 space-y-3 ${
                          isSoldOut ? 'opacity-80' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0">
                            {tier.ticketBannerUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewArtwork({
                                    src: tier.ticketBannerUrl!,
                                    title: `${tier.name} — ${event.title}`,
                                  })
                                }
                                title="Ampliar arte/flyer deste ingresso"
                                className="group relative w-16 h-14 rounded-lg overflow-hidden bg-[#0A0A0C] border border-[#CFE7F7] dark:border-[#2A2E38] shrink-0 flex items-center justify-center"
                              >
                                <img
                                  src={tier.ticketBannerUrl}
                                  alt={`Flyer do lote ${tier.name}`}
                                  referrerPolicy="no-referrer"
                                  className="max-w-full max-h-full object-contain group-hover:scale-105 transition-transform"
                                />
                              </button>
                            )}
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-[15px] font-semibold text-[#0A0A0C] dark:text-white">
                                  {tier.name}
                                </p>
                                {isSoldOut && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEE2E2] dark:bg-[#3A161A] text-[#B91C1C] dark:text-[#FCA5A5] text-[10px] font-bold tracking-wide uppercase">
                                    ESGOTADO
                                  </span>
                                )}
                                {isPaused && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] dark:bg-[#33240B] text-[#92400E] dark:text-[#FCD34D] text-[10px] font-bold tracking-wide uppercase">
                                    <PauseCircle className="w-3 h-3" />
                                    <span>PAUSADO</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-xs leading-relaxed text-[#525866] dark:text-[#94A3B8]">
                                {tier.description}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0 space-y-0.5">
                            <p className="font-mono text-sm font-semibold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums whitespace-nowrap">
                              {formatKz(tier.priceKz)}
                            </p>
                            {tier.previousPriceKz &&
                              tier.previousPriceKz !== tier.priceKz && (
                                <div className="flex justify-end">
                                  <PriceChangeTag
                                    currentPriceKz={tier.priceKz}
                                    previousPriceKz={tier.previousPriceKz}
                                    compact
                                  />
                                </div>
                              )}
                          </div>
                        </div>

                        {/* Scarcity Urgency Banner per Tier */}
                        {scarcity && (
                          <div className="rounded-xl bg-[#FFF5EE] dark:bg-[#291409] border border-[#FDBA74] dark:border-[#9A3412] px-3 py-2 space-y-1.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[#C2410C] dark:text-[#FDBA74]">
                              <Flame className="w-3.5 h-3.5 text-[#FF5A00] shrink-0" />
                              <span>{formatScarcityMessage(available, salesConfig)}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#FED7AA] dark:bg-[#431407] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#FF5A00] transition-all duration-300"
                                style={{ width: `${soldPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-4">
                          <div className="text-xs tabular-nums">
                            {isSoldOut ? (
                              <span className="text-[#DC2626] dark:text-[#F87171] font-semibold">
                                Lote esgotado ({stock.quantidade_vendida}/{stock.quantidade_total})
                              </span>
                            ) : isPaused ? (
                              <span className="text-[#B45309] dark:text-[#FBBF24] font-medium">
                                Vendas temporariamente pausadas pelo organizador
                              </span>
                            ) : (
                              <span
                                className={
                                  scarcity
                                    ? 'text-[#FF5A00] font-semibold'
                                    : 'text-[#64748B] dark:text-[#94A3B8]'
                                }
                              >
                                {salesConfig.mostrar_quantidade_exata
                                  ? `${available} ${available === 1 ? 'bilhete restante' : 'bilhetes restantes'}`
                                  : scarcity
                                    ? 'Últimos bilhetes'
                                    : 'Disponível'}
                                {stock.quantidade_reservada > 0 && (
                                  <span className="text-[#64748B] dark:text-[#94A3B8] font-normal">
                                    {' '}
                                    · {stock.quantidade_reservada} em pagamento
                                  </span>
                                )}
                              </span>
                            )}
                          </div>

                          {isBlocked ? (
                            <span className="inline-flex items-center justify-center px-3 h-9 rounded-full border border-[#E2E8F0] dark:border-[#2A2E38] bg-[#F8FAFC] dark:bg-[#0E1016] text-xs font-bold text-[#94A3B8] uppercase tracking-wide">
                              {isPaused ? 'Pausado' : 'Esgotado'}
                            </span>
                          ) : (
                            <div className="inline-flex items-center border border-[#CFE7F7] dark:border-[#2A2E38] rounded-full bg-white dark:bg-[#0A0A0C]">
                              <button
                                type="button"
                                disabled={qty === 0}
                                onClick={() => updateTierQty(tier.id, -1, available)}
                                aria-label={`Diminuir quantidade de ${tier.name}`}
                                className="w-9 h-9 flex items-center justify-center text-[#0A0A0C] dark:text-white disabled:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] rounded-l-full transition-colors"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-8 text-center font-mono text-sm font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                disabled={qty >= Math.min(10, available)}
                                onClick={() => updateTierQty(tier.id, 1, available)}
                                aria-label={`Aumentar quantidade de ${tier.name}`}
                                className="w-9 h-9 flex items-center justify-center text-[#0A0A0C] dark:text-white disabled:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] rounded-r-full transition-colors"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* SOLD-OUT MODE: Disable Checkout + Show Configured Alternative CTA */}
                {officialSummary.allUnavailable ? (
                  <div className="border-t border-[#E2EAF0] dark:border-[#242834] pt-5 space-y-4">
                    <button
                      type="button"
                      disabled
                      className="w-full py-3.5 px-4 min-h-[48px] rounded-xl bg-[#E2E8F0] dark:bg-[#1F2430] text-[#64748B] dark:text-[#94A3B8] text-sm font-bold uppercase tracking-wide cursor-not-allowed whitespace-nowrap"
                    >
                      {officialSummary.allSoldOut
                        ? 'ESGOTADO — Bilheteira Encerrada'
                        : 'Vendas Temporariamente Indisponíveis'}
                    </button>

                    {/* Alternative CTA 1: Waitlist Form */}
                    {salesConfig.acao_quando_esgotado === 'WAITLIST' && (
                      <form
                        onSubmit={handleJoinWaitlist}
                        className="rounded-xl border border-[#CFE7F7] dark:border-[#2A3242] bg-[#EFF8FE] dark:bg-[#10141D] p-4 space-y-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <BellRing className="w-4 h-4 text-[#FF5A00] shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <p className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                              Entrar na Lista de Espera
                            </p>
                            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                              Deixe o seu contacto para ser avisado em primeiro lugar caso sejam libertados novos lotes ou bilhetes.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={waitlistName}
                            onChange={(e) => setWaitlistName(e.target.value)}
                            placeholder="Seu nome completo"
                            aria-label="Nome para lista de espera"
                            className="w-full px-3 h-10 rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-xs text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00]"
                          />
                          <input
                            type="text"
                            required
                            value={waitlistContact}
                            onChange={(e) => setWaitlistContact(e.target.value)}
                            placeholder="Telemóvel (+244) ou E-mail"
                            aria-label="Contacto para lista de espera"
                            className="w-full px-3 h-10 rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-xs text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00]"
                          />
                        </div>

                        {waitlistFeedback && (
                          <div
                            role="status"
                            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                              waitlistFeedback.type === 'success'
                                ? 'bg-[#DCFCE7] dark:bg-[#0D2818] text-[#15803D] dark:text-[#4ADE80]'
                                : 'bg-[#FEE2E2] dark:bg-[#2A1215] text-[#B91C1C] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {waitlistFeedback.type === 'success' && (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{waitlistFeedback.text}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={waitlistSubmitting}
                          className="w-full h-10 px-4 rounded-xl bg-[#0A0A0C] dark:bg-[#FF5A00] hover:opacity-90 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-opacity whitespace-nowrap"
                        >
                          {waitlistSubmitting ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>A registar na lista...</span>
                            </>
                          ) : (
                            <span>Avisar-me quando houver bilhetes</span>
                          )}
                        </button>
                      </form>
                    )}

                    {/* Alternative CTA 2: Direct WhatsApp Contact */}
                    {salesConfig.acao_quando_esgotado === 'WHATSAPP_CONTACT' && (
                      <div className="rounded-xl border border-[#BBF7D0] dark:border-[#166534] bg-[#F0FDF4] dark:bg-[#0D2818] p-4 space-y-3">
                        <div className="space-y-0.5">
                          <p className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                            Procura lugares extra ou mesas VIP?
                          </p>
                          <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
                            Fale directamente com a equipa de produção deste evento para confirmar disponibilidade de última hora.
                          </p>
                        </div>
                        {safeWhatsappUrl ? (
                          <a
                            href={safeWhatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>
                              {salesConfig.contactLabel || 'Falar com a produção no WhatsApp'}
                            </span>
                          </a>
                        ) : (
                          <p className="text-xs font-mono text-[#15803D] dark:text-[#4ADE80]">
                            Contacto da organização: {salesConfig.whatsappContact || 'Indisponível'}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Alternative CTA 3: Sold Out Only */}
                    {salesConfig.acao_quando_esgotado === 'SOLD_OUT_ONLY' && (
                      <p className="text-xs text-center text-[#64748B] dark:text-[#94A3B8]">
                        Todos os bilhetes oficiais foram vendidos. Verifique a aba “De Fã para Fã” para eventuais revendas verificadas SafeTicket.
                      </p>
                    )}
                  </div>
                ) : (
                  /* ACTIVE CHECKOUT SUMMARY */
                  <div className="border-t border-[#E2EAF0] dark:border-[#242834] pt-5 space-y-4">
                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between text-[#525866] dark:text-[#94A3B8]">
                        <span>
                          Subtotal ({officialCount}{' '}
                          {officialCount === 1 ? 'bilhete' : 'bilhetes'})
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatKz(officialSubtotalKz)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#525866] dark:text-[#94A3B8]">
                        <span>Taxa SafeTicket e emissão (5%)</span>
                        <span className="font-mono tabular-nums">
                          {formatKz(officialFeeKz)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-[#E2EAF0] dark:border-[#242834] text-base font-bold text-[#0A0A0C] dark:text-white">
                        <span>Total</span>
                        <span className="font-mono tabular-nums">
                          {formatKz(officialTotalKz)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={officialCount === 0}
                        onClick={() => onAddToCart(selectedOfficialItems, true)}
                        className={`w-full py-3.5 px-4 min-h-[48px] rounded-xl text-white text-sm font-bold disabled:opacity-45 transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 ${
                          selectedHasScarcity || officialSummary.hasScarcity
                            ? 'bg-[#FF5A00] hover:bg-[#E04E00] ring-2 ring-[#FF5A00]/35 shadow-[0_8px_22px_rgba(255,90,0,0.35)]'
                            : 'bg-[#FF5A00] hover:bg-[#E04E00]'
                        }`}
                      >
                        {(selectedHasScarcity || officialSummary.hasScarcity) && (
                          <Flame className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {selectedHasScarcity
                            ? 'Garantir últimos bilhetes · Multicaixa Express'
                            : 'Comprar Ingresso · Multicaixa Express'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={officialCount === 0}
                        onClick={() => onAddToCart(selectedOfficialItems, false)}
                        className="w-full py-2.5 px-4 min-h-[42px] rounded-xl border border-[#0A0A0C] dark:border-[#89CFF0] bg-white dark:bg-transparent text-[#0A0A0C] dark:text-[#89CFF0] text-sm font-semibold hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        Adicionar ao carrinho
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>

      {previewArtwork && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewArtwork.title}
          onClick={() => setPreviewArtwork(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl bg-[#0A0A0C] border border-white/15 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-white truncate">
                {previewArtwork.title}
              </p>
              <button
                type="button"
                onClick={() => setPreviewArtwork(null)}
                aria-label="Fechar pré-visualização"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[80vh]">
              <img
                src={previewArtwork.src}
                alt={previewArtwork.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
