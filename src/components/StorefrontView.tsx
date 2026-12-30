import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Flame,
  Heart,
  LayoutGrid,
  MapPin,
  Mic2,
  Music,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Theater,
  Ticket,
  Trophy,
  X,
} from 'lucide-react';
import type {
  EventCategory,
  PlatformPartner,
  PlatformTestimonial,
  ResaleListing,
  SiteContentMap,
  TicketEvent,
} from '../types';
import { formatKz } from '../utils/format';
import { getEventPriceTrend } from '../utils/media';
import { getSiteText } from '../utils/siteContent';
import {
  getTierStock,
  isTierInScarcity,
  resolveEventSalesConfig,
} from '../utils/ticketing';
import { EventImage } from './EventImage';
import { GlassyCarousel, type GlassyCarouselItem } from './GlassyCarousel';
import { PartnersTestimonialsSection } from './PartnersTestimonialsSection';
import { PriceChangeTag } from './PriceChangeTag';

interface StorefrontViewProps {
  events: TicketEvent[];
  resaleListings: ResaleListing[];
  favoriteIds: string[];
  partners: PlatformPartner[];
  testimonials: PlatformTestimonial[];
  siteContent?: SiteContentMap;
  onToggleFavorite: (eventId: string) => void;
  onSelectEvent: (event: TicketEvent) => void;
  onQuickBuyEvent: (event: TicketEvent) => void;
  onGoToSell: () => void;
}

type CategoryTab = 'Todos' | EventCategory | 'Ofertas' | 'Favoritos';
type SortMode = 'relevancia' | 'menor_preco' | 'mais_vendidos' | 'avaliacao';

const SERVICE_FEE_RATE = 0.05;

const CATEGORY_TABS: Array<{
  id: CategoryTab;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'Todos', label: 'Todos', icon: LayoutGrid },
  { id: 'Festivais', label: 'Festivais', icon: Flame },
  { id: 'Música', label: 'Música', icon: Music },
  { id: 'Desporto', label: 'Desporto', icon: Trophy },
  { id: 'Teatro & Cultura', label: 'Teatro', icon: Theater },
  { id: 'Conferências', label: 'Conferências', icon: Mic2 },
  { id: 'Ofertas', label: 'Com desconto', icon: Sparkles },
  { id: 'Favoritos', label: 'Favoritos', icon: Heart },
];

function getEventRating(eventId: string, resaleList: ResaleListing[]): number {
  if (resaleList.length > 0) {
    const avg =
      resaleList.reduce((sum, l) => sum + l.sellerRating, 0) / resaleList.length;
    return Number(avg.toFixed(1));
  }
  const hash = eventId
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return Number((4.7 + (hash % 3) * 0.1).toFixed(1));
}

function parseDateStamp(dateLabel: string): { day: string; month: string } {
  const parts = dateLabel.trim().split(/\s+/);
  if (parts.length >= 2) {
    return {
      day: parts[0].padStart(2, '0'),
      month: parts[1].replace('.', '').slice(0, 3).toUpperCase(),
    };
  }
  return { day: '—', month: 'EVT' };
}

export function StorefrontView({
  events,
  resaleListings,
  favoriteIds,
  partners,
  testimonials,
  siteContent,
  onToggleFavorite,
  onSelectEvent,
  onQuickBuyEvent,
  onGoToSell,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>('Todos');
  const [selectedCity, setSelectedCity] = useState<string>('Todas');
  const [maxPriceKz, setMaxPriceKz] = useState<number>(0);
  const [onlyDiscounts, setOnlyDiscounts] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('relevancia');
  const [includeFees, setIncludeFees] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [copiedCoupon, setCopiedCoupon] = useState(false);

  const activeResaleByEvent = useMemo(() => {
    const map = new Map<string, ResaleListing[]>();
    for (const listing of resaleListings) {
      if (listing.status !== 'ACTIVE' || listing.quantityAvailable <= 0) continue;
      const list = map.get(listing.eventId) || [];
      list.push(listing);
      map.set(listing.eventId, list);
    }
    return map;
  }, [resaleListings]);

  const enrichedEvents = useMemo(() => {
    return events.map((event) => {
      const fanListings = activeResaleByEvent.get(event.id) || [];
      const officialPrices = event.tiers
        .filter((t) => t.capacity - t.sold > 0)
        .map((t) => t.priceKz);
      const minOfficialPrice =
        officialPrices.length > 0 ? Math.min(...officialPrices) : 0;
      const fanPrices = fanListings.map((l) => l.priceKz);
      const minFanPrice = fanPrices.length > 0 ? Math.min(...fanPrices) : null;
      const lowestPrice =
        minFanPrice !== null && (minOfficialPrice === 0 || minFanPrice < minOfficialPrice)
          ? minFanPrice
          : minOfficialPrice;
      const hasDiscount =
        minFanPrice !== null &&
        minOfficialPrice > 0 &&
        minFanPrice < minOfficialPrice;
      const discountPct = hasDiscount
        ? Math.round(((minOfficialPrice - minFanPrice) / minOfficialPrice) * 100)
        : 0;
      const totalSold = event.tiers.reduce((sum, t) => sum + t.sold, 0);
      const totalCapacity = event.tiers.reduce((sum, t) => sum + t.capacity, 0);
      const soldPct =
        totalCapacity > 0
          ? Math.min(100, Math.round((totalSold / totalCapacity) * 100))
          : 0;
      const fanTicketsCount = fanListings.reduce(
        (sum, l) => sum + l.quantityAvailable,
        0
      );
      const rating = getEventRating(event.id, fanListings);
      const stamp = parseDateStamp(event.dateLabel);
      const priceTrend = getEventPriceTrend(event, fanListings);

      return {
        event,
        lowestPrice,
        minOfficialPrice,
        hasDiscount,
        discountPct,
        totalSold,
        totalCapacity,
        soldPct,
        fanTicketsCount,
        rating,
        stamp,
        priceTrend,
      };
    });
  }, [events, activeResaleByEvent]);

  const displayPrice = (basePriceKz: number) =>
    includeFees ? Math.round(basePriceKz * (1 + SERVICE_FEE_RATE)) : basePriceKz;

  const carouselItems = useMemo<GlassyCarouselItem[]>(() => {
    return enrichedEvents.map((item) => {
      const salesCfg = resolveEventSalesConfig(item.event);
      const tierStocks = item.event.tiers.map((t) => getTierStock(t));
      const allSoldOut =
        tierStocks.length > 0 &&
        tierStocks.every((s) => s.status === 'ESGOTADO');
      const scarcityTier = tierStocks.find((s) => isTierInScarcity(s, salesCfg));

      let statusTag: string | undefined;
      let statusTone: 'danger' | 'warning' | 'info' | undefined;
      if (allSoldOut) {
        statusTag = 'ESGOTADO';
        statusTone = 'danger';
      } else if (scarcityTier) {
        statusTag = salesCfg.mostrar_quantidade_exata
          ? `Restam ${scarcityTier.disponiveis}`
          : 'Últimos bilhetes';
        statusTone = 'warning';
      } else if (item.hasDiscount) {
        statusTag = `-${item.discountPct}% SafeTicket`;
        statusTone = 'info';
      }

      return {
        id: item.event.id,
        title: item.event.title,
        subtitle: `${item.event.dateLabel} · ${item.event.venue}, ${item.event.city}`,
        badge: `realiza.ao · ${item.event.category} · ${item.event.city}`,
        image: item.event.imageUrl,
        accent: allSoldOut ? '#DC2626' : '#FF5A00',
        description: item.event.description || item.event.subtitle,
        priceLabel:
          item.lowestPrice > 0
            ? formatKz(
                includeFees
                  ? Math.round(item.lowestPrice * (1 + SERVICE_FEE_RATE))
                  : item.lowestPrice
              )
            : 'Ver bilheteira',
        statusTag,
        statusTone,
      };
    });
  }, [enrichedEvents, includeFees]);

  const fanDeals = useMemo(() => {
    return resaleListings
      .filter(
        (l) =>
          l.status === 'ACTIVE' &&
          l.quantityAvailable > 0 &&
          l.priceKz < l.faceValueKz
      )
      .map((listing) => {
        const event = events.find((e) => e.id === listing.eventId);
        const discountPct = Math.round(
          ((listing.faceValueKz - listing.priceKz) / listing.faceValueKz) * 100
        );
        return { listing, event, discountPct };
      })
      .filter(
        (item): item is { listing: ResaleListing; event: TicketEvent; discountPct: number } =>
          Boolean(item.event)
      )
      .sort((a, b) => b.discountPct - a.discountPct)
      .slice(0, 4);
  }, [resaleListings, events]);

  const cities = useMemo(() => {
    const unique = Array.from(new Set(events.map((e) => e.city))).sort();
    return ['Todas', ...unique];
  }, [events]);

  const activeFilterCount =
    (selectedCity !== 'Todas' ? 1 : 0) +
    (maxPriceKz > 0 ? 1 : 0) +
    (onlyDiscounts ? 1 : 0) +
    (sortMode !== 'relevancia' ? 1 : 0);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedEvents.filter((item) => {
      if ((selectedCategory === 'Ofertas' || onlyDiscounts) && !item.hasDiscount) {
        return false;
      }
      if (
        selectedCategory === 'Favoritos' &&
        !favoriteIds.includes(item.event.id)
      ) {
        return false;
      }
      if (
        selectedCategory !== 'Todos' &&
        selectedCategory !== 'Ofertas' &&
        selectedCategory !== 'Favoritos' &&
        item.event.category !== selectedCategory
      ) {
        return false;
      }
      if (selectedCity !== 'Todas' && item.event.city !== selectedCity) {
        return false;
      }
      if (maxPriceKz > 0 && item.lowestPrice > maxPriceKz) {
        return false;
      }
      if (!q) return true;
      return (
        item.event.title.toLowerCase().includes(q) ||
        item.event.venue.toLowerCase().includes(q) ||
        item.event.city.toLowerCase().includes(q) ||
        item.event.category.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'menor_preco') {
      return [...list].sort((a, b) => a.lowestPrice - b.lowestPrice);
    }
    if (sortMode === 'mais_vendidos') {
      return [...list].sort((a, b) => b.totalSold - a.totalSold);
    }
    if (sortMode === 'avaliacao') {
      return [...list].sort((a, b) => b.rating - a.rating);
    }
    return list;
  }, [
    enrichedEvents,
    selectedCategory,
    selectedCity,
    maxPriceKz,
    onlyDiscounts,
    searchQuery,
    sortMode,
    favoriteIds,
  ]);


  const handleCopyCoupon = async () => {
    try {
      await navigator.clipboard.writeText('BUYTICKET10');
      setCopiedCoupon(true);
      window.setTimeout(() => setCopiedCoupon(false), 1800);
    } catch {
      setCopiedCoupon(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = document.getElementById('grade-eventos');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const resetAllFilters = () => {
    setSelectedCategory('Todos');
    setSelectedCity('Todas');
    setMaxPriceKz(0);
    setOnlyDiscounts(false);
    setSearchQuery('');
    setSortMode('relevancia');
  };

  return (
    <div className="bg-white dark:bg-[#0A0A0C] pb-14 transition-colors duration-150">
      {/* CENTERED 3D GLASSY COVERFLOW HERO SLIDER WITH DYNAMIC TICKET BACKDROP */}
      {carouselItems.length > 0 && (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2">
          <GlassyCarousel
            items={carouselItems}
            layout="website"
            autoPlay
            interval={5500}
            label="Palco principal de eventos e bilhetes em destaque"
            className="rounded-[28px] border border-black/10 dark:border-white/10 shadow-[0_20px_55px_rgba(0,0,0,0.22)] dark:shadow-[0_20px_55px_rgba(0,0,0,0.55)]"
            onPrimaryAction={(item) => {
              const target = events.find((e) => e.id === item.id);
              if (target) onQuickBuyEvent(target);
            }}
            onOpenDetails={(item) => {
              const target = events.find((e) => e.id === item.id);
              if (target) onSelectEvent(target);
            }}
            topSlot={
              <form
                onSubmit={handleSearchSubmit}
                className="w-full bg-white/95 dark:bg-[#11131C]/92 backdrop-blur-xl border border-white/80 dark:border-white/15 rounded-2xl sm:rounded-full shadow-[0_14px_40px_rgba(0,0,0,0.42)] p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1 sm:gap-0"
              >
                {/* Segment 1: Onde */}
                <div className="sm:w-[195px] px-4 sm:px-5 py-1.5 rounded-xl sm:rounded-full hover:bg-[#EFF8FE] dark:hover:bg-white/5 transition-colors duration-150">
                  <label
                    htmlFor="realiza-search-city"
                    className="block text-[10px] font-bold tracking-wide text-[#0A0A0C] dark:text-[#89CFF0] leading-tight"
                  >
                    Onde
                  </label>
                  <select
                    id="realiza-search-city"
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    className="w-full text-[13px] font-medium text-[#334155] dark:text-white/90 bg-transparent dark:bg-[#11131C] focus:outline-none cursor-pointer truncate"
                  >
                    {cities.map((city) => (
                      <option key={city} value={city}>
                        {city === 'Todas' ? 'Todas as cidades' : city}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  aria-hidden="true"
                  className="hidden sm:block w-px h-7 bg-[#E2EAF0] dark:bg-white/10 shrink-0"
                />

                {/* Segment 2: Evento, artista ou bilhete */}
                <div className="flex-1 min-w-0 px-4 sm:px-5 py-1.5 rounded-xl sm:rounded-full hover:bg-[#EFF8FE] dark:hover:bg-white/5 transition-colors duration-150">
                  <label
                    htmlFor="realiza-search-query"
                    className="block text-[10px] font-bold tracking-wide text-[#0A0A0C] dark:text-[#89CFF0] leading-tight"
                  >
                    Buscar eventos, artistas ou bilhetes
                  </label>
                  <input
                    id="realiza-search-query"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={getSiteText(
                      siteContent,
                      'home_search_placeholder',
                      'Concertos, festivais, Girabola, teatro, conferências...'
                    )}
                    className="w-full text-[13px] font-medium text-[#0A0A0C] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] bg-transparent focus:outline-none truncate"
                  />
                </div>

                <div
                  aria-hidden="true"
                  className="hidden sm:block w-px h-7 bg-[#E2EAF0] dark:bg-white/10 shrink-0"
                />

                {/* Segment 3: Preço máximo + Buscar CTA */}
                <div className="flex items-center justify-between gap-2 pl-4 sm:pl-5 pr-1 py-0.5 sm:py-0 rounded-xl sm:rounded-full hover:bg-[#EFF8FE] dark:hover:bg-white/5 transition-colors duration-150">
                  <div className="sm:w-[150px] py-1">
                    <label
                      htmlFor="realiza-search-price"
                      className="block text-[10px] font-bold tracking-wide text-[#0A0A0C] dark:text-[#89CFF0] leading-tight"
                    >
                      Preço máximo
                    </label>
                    <select
                      id="realiza-search-price"
                      value={maxPriceKz}
                      onChange={(e) => setMaxPriceKz(Number(e.target.value))}
                      className="w-full text-[13px] font-medium text-[#334155] dark:text-white/90 bg-transparent dark:bg-[#11131C] focus:outline-none cursor-pointer tabular-nums"
                    >
                      <option value={0}>Qualquer valor</option>
                      <option value={10000}>Até 10.000 Kz</option>
                      <option value={20000}>Até 20.000 Kz</option>
                      <option value={40000}>Até 40.000 Kz</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    aria-label="Pesquisar bilhetes"
                    className="inline-flex items-center justify-center gap-2 h-11 px-5 sm:px-6 rounded-xl sm:rounded-full bg-[#FF5A00] text-white text-sm font-bold hover:bg-[#E04E00] transition-all duration-150 shrink-0 shadow-[0_6px_20px_rgba(255,90,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                  >
                    <Search className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                    <span>Buscar</span>
                  </button>
                </div>
              </form>
            }
          />
        </div>
      )}

      {/* CLEAN STICKY CATEGORY BAR + FILTERS + DISPLAY TOTAL PRICE */}
      <div className="sticky top-14 z-30 bg-white/95 dark:bg-[#0A0A0C]/95 backdrop-blur-md border-b border-[#EBEBEB] dark:border-[#24262D] transition-colors duration-150">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Categorias de eventos"
            className="flex flex-wrap items-center gap-x-5 gap-y-1"
          >
            {CATEGORY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = selectedCategory === tab.id;
              const label =
                tab.id === 'Favoritos' && favoriteIds.length > 0
                  ? `${tab.label} (${favoriteIds.length})`
                  : tab.label;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`group inline-flex items-center gap-1.5 py-2.5 border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none ${
                    active
                      ? 'border-[#FF5A00] text-[#0A0A0C] dark:text-white font-semibold'
                      : 'border-transparent text-[#64748B] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white hover:border-[#CBD5E1] dark:hover:border-[#3A3F4B]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
                      active
                        ? 'text-[#FF5A00]'
                        : 'text-[#64748B] dark:text-[#94A3B8] group-hover:text-[#0A0A0C] dark:group-hover:text-white'
                    }`}
                    strokeWidth={1.9}
                  />
                  <span className="text-xs tabular-nums">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                activeFilterCount > 0
                  ? 'border-[#0A0A0C] dark:border-[#FF5A00] bg-[#EFF8FE] dark:bg-[#16181F] text-[#0A0A0C] dark:text-white'
                  : 'border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#14161C] text-[#0A0A0C] dark:text-white hover:border-[#0A0A0C] dark:hover:border-[#89CFF0]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>
                Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={includeFees}
              onClick={() => setIncludeFees((prev) => !prev)}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#14161C] hover:border-[#0A0A0C] dark:hover:border-[#89CFF0] text-xs font-medium text-[#0A0A0C] dark:text-white transition-colors duration-150 whitespace-nowrap"
            >
              <span>Preço total</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors duration-150 ${
                  includeFees
                    ? 'bg-[#0A0A0C] dark:bg-[#FF5A00]'
                    : 'bg-[#B0B0B0] dark:bg-[#333846]'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform duration-150 ${
                    includeFees ? 'translate-x-[17px]' : 'translate-x-[2px]'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT CONTAINER */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 space-y-12">
        {/* SECTION 1: ELEVATED EVENT POSTER GALLERY WITH TICKET MOTIF */}
        <section id="grade-eventos" className="space-y-5 scroll-mt-28">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white">
                {selectedCategory === 'Todos'
                  ? getSiteText(
                      siteContent,
                      'home_events_title',
                      'Eventos em cartaz em Angola'
                    )
                  : selectedCategory === 'Ofertas'
                    ? 'Bilhetes abaixo do preço oficial'
                    : selectedCategory === 'Favoritos'
                      ? 'Os seus eventos guardados'
                      : `${selectedCategory} em destaque`}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8]">
                {getSiteText(
                  siteContent,
                  'home_events_subtitle',
                  'Bilheteira oficial com QR Code anti-clonagem e pagamento instantâneo Multicaixa Express.'
                )}
              </p>
            </div>
            <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
              {filteredEvents.length}{' '}
              {filteredEvents.length === 1 ? 'evento disponível' : 'eventos disponíveis'}
            </span>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="bg-[#F8FAFC] dark:bg-[#14161C] border border-[#E2E8F0] dark:border-[#242834] rounded-2xl p-10 text-center space-y-3">
              <p className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
                Nenhum evento corresponde aos filtros escolhidos
              </p>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
                Experimente limpar os filtros ou ajustar o preço máximo para explorar todos os bilhetes disponíveis.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-1 inline-flex items-center px-5 h-10 rounded-full bg-[#0A0A0C] dark:bg-[#FF5A00] text-white text-xs font-semibold hover:opacity-90 transition-opacity duration-150"
              >
                Remover filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredEvents.map(
                (
                  {
                    event,
                    lowestPrice,
                    minOfficialPrice,
                    hasDiscount,
                    discountPct,
                    soldPct,
                    fanTicketsCount,
                    rating,
                    stamp,
                    priceTrend,
                  },
                  idx
                ) => {
                  const isFavorite = favoriteIds.includes(event.id);
                  const shownPrice = displayPrice(lowestPrice);

                  return (
                    <article
                      key={event.id}
                      className="group flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#13161E] border border-[#E8EDF2] dark:border-[#232734] hover:border-[#0A0A0C]/25 dark:hover:border-[#89CFF0]/45 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(10,10,12,0.10)] dark:hover:shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition-all duration-200"
                    >
                      {/* Poster Stage */}
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0A0A0C]">
                        <button
                          type="button"
                          onClick={() => onSelectEvent(event)}
                          className="w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] focus-visible:ring-inset"
                        >
                          <EventImage
                            src={event.imageUrl}
                            alt={event.title}
                            title={event.title}
                            priority={idx < 3}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                          />
                        </button>

                        {/* Measured Contrast Veil for Crisp Bottom Caption */}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0A0A0C]/85 via-[#0A0A0C]/35 to-transparent" />

                        {/* Calendar Date Stamp (Top-Left) */}
                        <div className="pointer-events-none absolute top-3 left-3 rounded-xl bg-white/95 dark:bg-[#0A0A0C]/90 backdrop-blur-md border border-black/5 dark:border-white/15 px-2.5 py-1.5 text-center leading-none shadow-md">
                          <span className="block font-mono text-sm font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                            {stamp.day}
                          </span>
                          <span className="block text-[9px] font-bold tracking-widest text-[#FF5A00] mt-0.5">
                            {stamp.month}
                          </span>
                        </div>

                        {/* Heart Favorite Toggle (Top-Right) */}
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(event.id)}
                          aria-label={
                            isFavorite
                              ? `Remover ${event.title} dos favoritos`
                              : `Guardar ${event.title} nos favoritos`
                          }
                          aria-pressed={isFavorite}
                          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 backdrop-blur-sm flex items-center justify-center hover:scale-105 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isFavorite
                                ? 'fill-[#FF5A00] text-[#FF5A00]'
                                : 'fill-transparent text-white'
                            }`}
                            strokeWidth={2}
                          />
                        </button>

                        {/* Quiet Category & City Overlay on Bottom-Left */}
                        <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-white/95">
                          <span className="truncate">
                            {event.category} · {event.city}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#89CFF0] shrink-0 tabular-nums">
                            <Star className="w-3 h-3 fill-current" />
                            {rating.toFixed(1)}
                          </span>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                        <button
                          type="button"
                          onClick={() => onSelectEvent(event)}
                          className="text-left space-y-2 focus-visible:outline-none"
                        >
                          <h3 className="font-display text-[17px] font-bold text-[#0A0A0C] dark:text-white leading-snug line-clamp-1 group-hover:text-[#FF5A00] transition-colors duration-150">
                            {event.title}
                          </h3>

                          <div className="space-y-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#FF5A00] shrink-0" />
                              <span className="truncate">{event.venue}</span>
                            </p>
                            <p className="flex items-center gap-1.5 tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0] shrink-0" />
                              <span className="truncate">
                                {event.timeLabel}
                                {fanTicketsCount > 0
                                  ? ` · ${fanTicketsCount} revenda verificada`
                                  : ''}
                              </span>
                            </p>
                          </div>

                          {/* Real Lot Occupancy Meter */}
                          <div className="pt-1 space-y-1">
                            <div className="flex items-center justify-between text-[11px] tabular-nums">
                              <span className="text-[#64748B] dark:text-[#94A3B8]">
                                Lote em curso
                              </span>
                              <span className="font-semibold text-[#0A0A0C] dark:text-[#89CFF0]">
                                {soldPct}% vendido
                              </span>
                            </div>
                            <div className="h-1 w-full rounded-full bg-[#E8EDF2] dark:bg-[#232734] overflow-hidden">
                              <div
                                style={{ width: `${soldPct}%` }}
                                className="h-full rounded-full bg-gradient-to-r from-[#FF5A00] to-[#89CFF0]"
                              />
                            </div>
                          </div>
                        </button>

                        {/* Perforated Ticket Divider + Price & Instant Buy */}
                        <div className="pt-3 border-t border-dashed border-[#DDE5EC] dark:border-[#282D3B] flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <span className="block text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                              A partir de
                            </span>
                            <div className="flex items-baseline flex-wrap gap-x-1.5">
                              <span className="font-mono text-base font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                                {formatKz(shownPrice)}
                              </span>
                              {hasDiscount && !priceTrend && (
                                <span className="text-[11px] font-bold text-[#FF5A00] tabular-nums">
                                  -{discountPct}%
                                </span>
                              )}
                              {hasDiscount && !includeFees && !priceTrend && (
                                <span className="font-mono text-[11px] text-[#94A3B8] line-through tabular-nums">
                                  {formatKz(minOfficialPrice)}
                                </span>
                              )}
                            </div>
                            {priceTrend && (
                              <PriceChangeTag
                                currentPriceKz={priceTrend.currentPriceKz}
                                previousPriceKz={priceTrend.previousPriceKz}
                                compact
                              />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onQuickBuyEvent(event)}
                            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#0A0A0C] dark:bg-[#FF5A00] text-white text-xs font-bold hover:bg-[#FF5A00] dark:hover:bg-[#E04E00] transition-colors duration-150 whitespace-nowrap shrink-0"
                          >
                            <Ticket className="w-3.5 h-3.5 shrink-0" />
                            <span>Comprar</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                }
              )}
            </div>
          )}
        </section>

        {/* SECTION 2: CURATED VERIFIED FAN-RESALE TICKETS */}
        {fanDeals.length > 0 &&
          selectedCategory === 'Todos' &&
          !searchQuery.trim() && (
            <section className="pt-8 border-t border-[#EBEBEB] dark:border-[#24262D] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white">
                    {getSiteText(
                      siteContent,
                      'home_deals_title',
                      'Oportunidades verificadas abaixo do valor oficial'
                    )}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8]">
                    Reemissão segura com Garantia SafeTicket e pagamento via Multicaixa Express.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs shrink-0">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    Cupão 10% OFF:{' '}
                    <strong className="font-mono text-[#0A0A0C] dark:text-[#89CFF0]">
                      BUYTICKET10
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCoupon}
                    className="inline-flex items-center gap-1 font-semibold text-[#FF5A00] hover:underline whitespace-nowrap"
                  >
                    {copiedCoupon ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
                        <span className="text-[#0284C7] dark:text-[#89CFF0]">
                          Copiado
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {fanDeals.map(({ listing, event, discountPct }) => (
                  <button
                    key={listing.id}
                    type="button"
                    onClick={() => onSelectEvent(event)}
                    className="group text-left flex items-center gap-3 p-2.5 rounded-2xl border border-[#E8EDF2] dark:border-[#242834] hover:border-[#0A0A0C] dark:hover:border-[#89CFF0] bg-white dark:bg-[#13161E] hover:-translate-y-0.5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#0A0A0C] dark:bg-[#1C1F28] shrink-0">
                      <EventImage
                        src={listing.ticketArtworkUrl || event.bannerUrl || event.imageUrl}
                        alt={event.title}
                        title={event.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {listing.previousPriceKz && listing.previousPriceKz !== listing.priceKz ? (
                        <PriceChangeTag
                          currentPriceKz={listing.priceKz}
                          previousPriceKz={listing.previousPriceKz}
                          compact
                          showPrevious={false}
                        />
                      ) : (
                        <p className="text-[11px] font-bold text-[#FF5A00] tabular-nums">
                          -{discountPct}% · Restam {listing.quantityAvailable}
                        </p>
                      )}
                      <p className="text-xs font-bold text-[#0A0A0C] dark:text-white truncate">
                        {event.title}
                      </p>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-xs font-bold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums">
                          {formatKz(displayPrice(listing.priceKz))}
                        </span>
                        <span className="font-mono text-[11px] text-[#94A3B8] line-through tabular-nums">
                          {formatKz(listing.faceValueKz)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

        {/* SECTION 2B: PARTNERS, SPONSORS, SUPPORTERS, CLIENT COMPANIES & TESTIMONIALS */}
        <PartnersTestimonialsSection
          partners={partners}
          testimonials={testimonials}
        />

        {/* SECTION 3: SAFETICKET SELLER CALLOUT */}
        <section className="relative overflow-hidden rounded-3xl bg-[#0A0A0C] dark:bg-[#13161E] border border-[#1E222E] px-6 py-7 sm:px-9 sm:py-8 flex flex-col md:flex-row md:items-center justify-between gap-6 text-white">
          <div
            aria-hidden="true"
            className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-[#FF5A00]/20 blur-[90px] pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -left-20 -bottom-24 w-72 h-72 rounded-full bg-[#89CFF0]/15 blur-[90px] pointer-events-none"
          />

          <div className="relative z-10 space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#89CFF0]">
              <ShieldCheck className="w-4 h-4 text-[#FF5A00]" />
              <span>Protecção SafeTicket · Pagamento garantido via Multicaixa Express</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              {getSiteText(
                siteContent,
                'home_cta_title',
                'Tem um bilhete que não vai usar ou quer vender para o seu evento?'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1]">
              {getSiteText(
                siteContent,
                'home_cta_subtitle',
                'Publique bilhetes com Garantia SafeTicket e pagamento protegido em custódia ou crie a bilheteira digital completa do seu espectáculo.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSell}
            className="relative z-10 inline-flex items-center justify-center gap-2 px-6 h-11 rounded-full bg-[#FF5A00] text-white text-sm font-bold hover:bg-[#E04E00] transition-colors duration-150 whitespace-nowrap shrink-0 shadow-[0_8px_24px_rgba(255,90,0,0.4)]"
          >
            <span>
              {getSiteText(
                siteContent,
                'home_cta_button',
                'Vender ou criar bilhetes'
              )}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </div>

      {/* FILTERS MODAL */}
      {filtersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="airbnb-filters-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFiltersOpen(false);
          }}
        >
          <div className="w-full max-w-[520px] bg-white dark:bg-[#14161C] border border-[#EBEBEB] dark:border-[#242834] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-3.5 border-b border-[#EBEBEB] dark:border-[#242834] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Fechar filtros"
                className="w-8 h-8 rounded-full hover:bg-[#F7F7F7] dark:hover:bg-[#1E222E] flex items-center justify-center text-[#0A0A0C] dark:text-white"
              >
                <X className="w-4 h-4" />
              </button>
              <h2
                id="airbnb-filters-title"
                className="font-display text-base font-bold text-[#0A0A0C] dark:text-white"
              >
                Filtros
              </h2>
              <span className="w-8" aria-hidden="true" />
            </div>

            <div className="p-5 space-y-5 overflow-y-auto">
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                  Ordenar resultados
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'relevancia', label: 'Em destaque' },
                      { id: 'menor_preco', label: 'Menor preço' },
                      { id: 'mais_vendidos', label: 'Mais vendidos' },
                      { id: 'avaliacao', label: 'Melhor avaliação' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSortMode(opt.id)}
                      className={`px-3.5 h-10 rounded-xl border text-xs font-semibold text-left transition-colors duration-150 ${
                        sortMode === opt.id
                          ? 'border-[#0A0A0C] dark:border-[#FF5A00] bg-[#0A0A0C] dark:bg-[#FF5A00] text-white'
                          : 'border-[#DDDDDD] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-[#0A0A0C] dark:text-white hover:border-[#0A0A0C] dark:hover:border-[#89CFF0]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#EBEBEB] dark:border-[#242834] space-y-2.5">
                <h3 className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                  Faixa de preço (em Kwanza)
                </h3>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: 0, label: 'Qualquer valor' },
                    { value: 10000, label: 'Até 10.000 Kz' },
                    { value: 20000, label: 'Até 20.000 Kz' },
                    { value: 40000, label: 'Até 40.000 Kz' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMaxPriceKz(opt.value)}
                      className={`px-3.5 h-9 rounded-full border text-xs font-semibold tabular-nums transition-colors duration-150 ${
                        maxPriceKz === opt.value
                          ? 'border-[#0A0A0C] dark:border-[#89CFF0] bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                          : 'border-[#DDDDDD] dark:border-[#2A2E38] text-[#0A0A0C] dark:text-white hover:border-[#0A0A0C]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#EBEBEB] dark:border-[#242834] space-y-2.5">
                <h3 className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                  Cidade
                </h3>
                <div className="flex flex-wrap gap-2">
                  {cities.map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setSelectedCity(city)}
                      className={`px-3.5 h-9 rounded-full border text-xs font-semibold transition-colors duration-150 ${
                        selectedCity === city
                          ? 'border-[#0A0A0C] dark:border-[#89CFF0] bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                          : 'border-[#DDDDDD] dark:border-[#2A2E38] text-[#0A0A0C] dark:text-white hover:border-[#0A0A0C]'
                      }`}
                    >
                      {city === 'Todas' ? 'Todas as cidades' : city}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#EBEBEB] dark:border-[#242834] flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                    Apenas bilhetes com desconto
                  </p>
                  <p className="text-xs text-[#717171] dark:text-[#94A3B8]">
                    Mostrar apenas eventos com revenda verificada abaixo do valor oficial.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={onlyDiscounts}
                  onClick={() => setOnlyDiscounts((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full shrink-0 transition-colors duration-150 ${
                    onlyDiscounts
                      ? 'bg-[#FF5A00]'
                      : 'bg-[#B0B0B0] dark:bg-[#333846]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-150 ${
                      onlyDiscounts ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#EBEBEB] dark:border-[#242834] flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-sm font-semibold text-[#0A0A0C] dark:text-[#89CFF0] underline hover:text-[#FF5A00]"
              >
                Remover tudo
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="px-5 h-10 rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors duration-150 tabular-nums"
              >
                Mostrar {filteredEvents.length}{' '}
                {filteredEvents.length === 1 ? 'evento' : 'eventos'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
