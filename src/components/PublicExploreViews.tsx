import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
} from 'lucide-react';
import type { ResaleListing, SiteContentMap, TicketEvent } from '../types';
import { formatKz } from '../utils/format';
import { getEventPriceTrend } from '../utils/media';
import { getSiteText } from '../utils/siteContent';
import { EventImage } from './EventImage';
import { PriceChangeTag } from './PriceChangeTag';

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

function getMonthGroupLabel(isoDate: string): string {
  try {
    const label = new Intl.DateTimeFormat('pt-AO', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${isoDate}T12:00:00`));
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return 'Próximas datas';
  }
}

/* ============================================================================
 * 1. AGENDA PÚBLICA (Programação Cronológica por Mês e Cidade)
 * ========================================================================== */
interface AgendaPublicViewProps {
  events: TicketEvent[];
  siteContent?: SiteContentMap;
  onSelectEvent: (event: TicketEvent) => void;
  onQuickBuyEvent: (event: TicketEvent) => void;
}

export function AgendaPublicView({
  events,
  siteContent,
  onSelectEvent,
  onQuickBuyEvent,
}: AgendaPublicViewProps) {
  const [cityFilter, setCityFilter] = useState<string>('Todas');

  const cities = useMemo(() => {
    const set = Array.from(new Set(events.map((e) => e.city))).sort();
    return ['Todas', ...set];
  }, [events]);

  const groupedByMonth = useMemo(() => {
    const filtered = events
      .filter((e) => cityFilter === 'Todas' || e.city === cityFilter)
      .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

    const groups = new Map<string, TicketEvent[]>();
    for (const evt of filtered) {
      const month = getMonthGroupLabel(evt.isoDate);
      const list = groups.get(month) || [];
      list.push(evt);
      groups.set(month, list);
    }
    return Array.from(groups.entries());
  }, [events, cityFilter]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E8EDF2] dark:border-[#232734]">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
            Programação oficial realiza.ao
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white">
            {getSiteText(siteContent, 'agenda_title', 'Agenda de Eventos em Angola')}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] max-w-2xl">
            {getSiteText(
              siteContent,
              'agenda_subtitle',
              'Filtre por cidade e categoria para planear concertos, festivais, jogos e conferências nos próximos meses.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#EFF8FE] dark:bg-[#13161E] border border-[#DCEBF6] dark:border-[#232734]">
          {cities.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setCityFilter(city)}
              className={`px-3.5 h-8 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                cityFilter === city
                  ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
              }`}
            >
              {city === 'Todas' ? 'Todas as cidades' : city}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-10">
        {groupedByMonth.map(([monthLabel, monthEvents]) => (
          <section key={monthLabel} className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-white">
                {monthLabel}
              </h2>
              <span className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {monthEvents.length}{' '}
                {monthEvents.length === 1 ? 'evento' : 'eventos'}
              </span>
            </div>

            <div className="space-y-3">
              {monthEvents.map((evt) => {
                const stamp = parseDateStamp(evt.dateLabel);
                const minPrice = Math.min(...evt.tiers.map((t) => t.priceKz));
                const cap = evt.tiers.reduce((s, t) => s + t.capacity, 0);
                const sold = evt.tiers.reduce((s, t) => s + t.sold, 0);
                const pct = cap > 0 ? Math.round((sold / cap) * 100) : 0;
                const priceTrend = getEventPriceTrend(evt);

                return (
                  <article
                    key={evt.id}
                    className="group rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] hover:border-[#0A0A0C]/30 dark:hover:border-[#89CFF0]/45 p-4 flex flex-col md:flex-row md:items-center gap-4 transition-all duration-150"
                  >
                    {/* Date Stamp + Thumbnail */}
                    <div className="flex items-center gap-3.5 shrink-0">
                      <div className="w-14 h-14 rounded-2xl bg-[#0A0A0C] dark:bg-[#1A1E2A] text-white flex flex-col items-center justify-center leading-none shrink-0">
                        <span className="font-mono text-lg font-bold tabular-nums">
                          {stamp.day}
                        </span>
                        <span className="text-[10px] font-bold tracking-wider text-[#FF5A00] mt-0.5">
                          {stamp.month}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectEvent(evt)}
                        className="w-24 h-14 rounded-xl overflow-hidden bg-[#0A0A0C] shrink-0"
                      >
                        <EventImage
                          src={evt.imageUrl}
                          alt={evt.title}
                          title={evt.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </button>
                    </div>

                    {/* Event Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
                        {evt.category} · {evt.organizer}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectEvent(evt)}
                        className="text-left font-display text-lg font-bold text-[#0A0A0C] dark:text-white group-hover:text-[#FF5A00] transition-colors line-clamp-1"
                      >
                        {evt.title}
                      </button>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#FF5A00]" />
                          {evt.venue}, {evt.city}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
                          {evt.timeLabel}
                        </span>
                        <span className="tabular-nums font-medium text-[#0A0A0C] dark:text-white/80">
                          {pct}% lotado
                        </span>
                      </div>
                    </div>

                    {/* Price + Actions */}
                    <div className="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-dashed border-[#DDE5EC] dark:border-[#282D3B] shrink-0">
                      <div className="text-left md:text-right space-y-0.5">
                        <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          A partir de
                        </span>
                        <span className="block font-mono text-base font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                          {formatKz(minPrice)}
                        </span>
                        {priceTrend && (
                          <div className="flex md:justify-end">
                            <PriceChangeTag
                              currentPriceKz={priceTrend.currentPriceKz}
                              previousPriceKz={priceTrend.previousPriceKz}
                              compact
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectEvent(evt)}
                          className="px-3.5 h-9 rounded-full border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#0A0A0C] dark:hover:border-[#89CFF0] whitespace-nowrap"
                        >
                          Sectores
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickBuyEvent(evt)}
                          className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          <span>Comprar</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. OFERTAS & REVENDA VERIFICADA (Público para todos os visitantes)
 * ========================================================================== */
interface OfertasPublicViewProps {
  events: TicketEvent[];
  resaleListings: ResaleListing[];
  siteContent?: SiteContentMap;
  onSelectEvent: (event: TicketEvent) => void;
  onQuickBuyEvent: (event: TicketEvent) => void;
  onGoToSell: () => void;
}

export function OfertasPublicView({
  events,
  resaleListings,
  siteContent,
  onSelectEvent,
  onQuickBuyEvent,
  onGoToSell,
}: OfertasPublicViewProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const activeDeals = useMemo(() => {
    return resaleListings
      .filter((l) => l.status === 'ACTIVE' && l.quantityAvailable > 0)
      .map((listing) => {
        const event = events.find((e) => e.id === listing.eventId);
        const discountPct =
          listing.faceValueKz > listing.priceKz
            ? Math.round(
                ((listing.faceValueKz - listing.priceKz) / listing.faceValueKz) *
                  100
              )
            : 0;
        return { listing, event, discountPct };
      })
      .filter(
        (item): item is { listing: ResaleListing; event: TicketEvent; discountPct: number } =>
          Boolean(item.event)
      )
      .sort((a, b) => b.discountPct - a.discountPct);
  }, [resaleListings, events]);

  const copyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setCopiedCode(null);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-9">
      {/* Header + Promo Codes Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E8EDF2] dark:border-[#232734]">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#FF5A00] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Marketplace SafeTicket · Reemissão QR garantida</span>
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white">
            {getSiteText(
              siteContent,
              'ofertas_title',
              'Ofertas & Revenda Verificada SafeTicket'
            )}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] max-w-2xl">
            {getSiteText(
              siteContent,
              'ofertas_subtitle',
              'Bilhetes verificados com novo QR Code criptográfico, transferência instantânea e custódia protegida até ao dia do evento.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {[
            { code: 'BUYTICKET10', label: '10% OFF no checkout' },
            { code: 'SAFETICKET5', label: '5% OFF em revendas' },
          ].map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => copyCoupon(c.code)}
              className="inline-flex items-center gap-2.5 px-4 h-11 rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#13161E] text-left hover:border-[#FF5A00] transition-colors"
            >
              <div>
                <span className="block font-mono text-xs font-bold text-[#0A0A0C] dark:text-[#89CFF0]">
                  {c.code}
                </span>
                <span className="block text-[10px] text-[#475569] dark:text-[#94A3B8]">
                  {c.label}
                </span>
              </div>
              {copiedCode === c.code ? (
                <Check className="w-4 h-4 text-[#16A34A] dark:text-[#4ADE80]" />
              ) : (
                <Copy className="w-4 h-4 text-[#FF5A00]" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Deals Grid */}
      {activeDeals.length === 0 ? (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-10 text-center space-y-3">
          <p className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Sem bilhetes de revenda disponíveis neste momento
          </p>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8]">
            Tem um bilhete e não vai poder comparecer? Anuncie agora com custódia SafeTicket.
          </p>
          <button
            type="button"
            onClick={onGoToSell}
            className="inline-flex items-center gap-2 px-5 h-10 rounded-full bg-[#FF5A00] text-white text-xs font-bold hover:bg-[#E04E00]"
          >
            <span>Anunciar bilhete</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activeDeals.map(({ listing, event, discountPct }) => (
            <article
              key={listing.id}
              className="group rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-hidden hover:border-[#0A0A0C]/25 dark:hover:border-[#89CFF0]/45 hover:-translate-y-0.5 transition-all duration-150 flex flex-col"
            >
              <button
                type="button"
                onClick={() => onSelectEvent(event)}
                className="relative aspect-[16/9] w-full overflow-hidden bg-[#0A0A0C] block"
              >
                <EventImage
                  src={listing.ticketArtworkUrl || event.bannerUrl || event.imageUrl}
                  alt={event.title}
                  title={event.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0C]/80 via-transparent to-transparent" />
                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs font-semibold text-white">
                  <span className="truncate">
                    {event.dateLabel} · {event.city}
                  </span>
                  {discountPct > 0 && (
                    <span className="font-mono font-bold text-[#FF5A00] shrink-0">
                      -{discountPct}%
                    </span>
                  )}
                </div>
              </button>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
                    {listing.tierName} · {listing.ticketType}
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectEvent(event)}
                    className="text-left font-display text-base font-bold text-[#0A0A0C] dark:text-white group-hover:text-[#FF5A00] line-clamp-1"
                  >
                    {event.title}
                  </button>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Vendedor: {listing.sellerName} (★ {listing.sellerRating.toFixed(1)}) · Restam{' '}
                    <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white">
                      {listing.quantityAvailable}
                    </span>
                  </p>
                </div>

                <div className="pt-3 border-t border-dashed border-[#DDE5EC] dark:border-[#282D3B] flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="block font-mono text-base font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                      {formatKz(listing.priceKz)}
                    </span>
                    {listing.previousPriceKz &&
                    listing.previousPriceKz !== listing.priceKz ? (
                      <PriceChangeTag
                        currentPriceKz={listing.priceKz}
                        previousPriceKz={listing.previousPriceKz}
                        compact
                      />
                    ) : (
                      listing.faceValueKz > listing.priceKz && (
                        <span className="block font-mono text-[11px] text-[#94A3B8] line-through tabular-nums">
                          Bilheteira: {formatKz(listing.faceValueKz)}
                        </span>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onQuickBuyEvent(event)}
                    className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>Comprar</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* CTA to sell inside user dashboard */}
      <div className="rounded-2xl bg-[#0A0A0C] dark:bg-[#13161E] border border-[#1E222E] p-6 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#89CFF0]">
            Quer revender o seu bilhete com segurança?
          </p>
          <h2 className="font-display text-xl font-bold">
            Anuncie a partir do seu Painel do Utilizador e receba via Multicaixa Express
          </h2>
        </div>
        <button
          type="button"
          onClick={onGoToSell}
          className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap shrink-0"
        >
          <span>
            {getSiteText(siteContent, 'ofertas_cta_button', 'Anunciar meu bilhete')}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. COMO FUNCIONA & GARANTIA SAFETICKET (Público para todos os visitantes)
 * ========================================================================== */
interface ComoFuncionaPublicViewProps {
  siteContent?: SiteContentMap;
  onExploreEvents: () => void;
  onOpenUserPanel: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Como funciona o pagamento via Multicaixa Express na realiza.ao?',
    a: 'Ao escolher os seus bilhetes e avançar para o checkout, basta introduzir o seu número angolano associado à aplicação Multicaixa Express. Recebe a notificação push na hora (90 segundos para autorizar) ou pode gerar uma Referência EMIS válida por 48 horas.',
  },
  {
    q: 'Quando recebo o meu bilhete com código QR?',
    a: 'Assim que o pagamento é confirmado pela rede EMIS, os seus bilhetes digitais são emitidos instantaneamente com assinatura criptográfica única e ficam disponíveis na sua carteira do Painel do Utilizador.',
  },
  {
    q: 'O que é a Garantia SafeTicket para revenda entre fãs?',
    a: 'Quando compra um bilhete de revenda na realiza.ao, o valor fica protegido em custódia (escrow) até à realização do evento e é emitido um novo QR Code válido em seu nome, eliminando o risco de bilhetes duplicados.',
  },
  {
    q: 'Posso publicar os meus próprios eventos ou validar entradas na portaria?',
    a: 'Sim! Crie a sua conta gratuita na realiza.ao e aceda ao Painel do Utilizador: lá dentro encontra as ferramentas de Meus Bilhetes, Vender Bilhete, Validador de Portaria QR e Painel do Organizador.',
  },
];

export function ComoFuncionaPublicView({
  siteContent,
  onExploreEvents,
  onOpenUserPanel,
}: ComoFuncionaPublicViewProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Intro Header */}
      <div className="max-w-3xl space-y-3">
        <p className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
          Transparência e segurança realiza.ao
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white [text-wrap:balance]">
          {getSiteText(
            siteContent,
            'how_title',
            'Bilheteira digital segura, do pagamento à portaria'
          )}
        </h1>
        <p className="text-sm sm:text-base text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
          {getSiteText(
            siteContent,
            'how_subtitle',
            'A realiza.ao protege compradores, revendedores e produtores com Multicaixa Express, custódia SafeTicket e validação QR anti-clonagem.'
          )}
        </p>
      </div>

      {/* 3-Step Editorial Process */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            num: '01.',
            icon: Calendar,
            title: 'Escolha o evento e o sector',
            desc: 'Explore concertos, festivais, Girabola, teatro e conferências. Compare lotes oficiais e revendas verificadas num só ecrã.',
          },
          {
            num: '02.',
            icon: Smartphone,
            title: 'Pague no Multicaixa Express',
            desc: 'Autorize directamente na app Multicaixa Express com o seu número angolano ou liquide via Referência EMIS em qualquer ATM.',
          },
          {
            num: '03.',
            icon: QrCode,
            title: 'Entre com QR Code assinado',
            desc: 'Receba o passe digital na hora no seu telemóvel. Na portaria, a validação demora menos de 2 segundos e bloqueia duplicações.',
          },
        ].map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-6 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-[#FF5A00]">
                  {step.num}
                </span>
                <div className="w-10 h-10 rounded-xl bg-[#EFF8FE] dark:bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#232734] flex items-center justify-center text-[#0284C7] dark:text-[#89CFF0]">
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                {step.title}
              </h2>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {step.desc}
              </p>
            </div>
          );
        })}
      </section>

      {/* SafeTicket Guarantee Banner */}
      <section className="rounded-3xl bg-[#0A0A0C] text-white p-7 sm:p-9 border border-[#1E222E] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-8 space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#89CFF0]">
            <ShieldCheck className="w-4 h-4 text-[#FF5A00]" />
            <span>Protecção integral comprador & vendedor</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Garantia SafeTicket em cada transação
          </h2>
          <p className="text-sm text-[#CBD5E1] leading-relaxed max-w-2xl">
            Os fundos de revenda entre fãs ficam protegidos em custódia até à confirmação da entrada no recinto. Cada bilhete recebe um novo código QR único verificado criptograficamente.
          </p>
        </div>
        <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
          <button
            type="button"
            onClick={onExploreEvents}
            className="inline-flex items-center gap-2 px-5 h-11 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-sm font-bold whitespace-nowrap"
          >
            <span>
              {getSiteText(
                siteContent,
                'how_cta_button',
                'Explorar eventos disponíveis'
              )}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenUserPanel}
            className="inline-flex items-center gap-2 px-5 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold whitespace-nowrap"
          >
            <span>Criar Conta Grátis</span>
          </button>
        </div>
      </section>

      {/* Interactive FAQ Accordion */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-[#0A0A0C] dark:text-white">
          Perguntas Frequentes
        </h2>
        <div className="divide-y divide-[#E8EDF2] dark:divide-[#232734] rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-[#181C26] transition-colors"
                >
                  <span className="font-semibold text-sm sm:text-[15px] text-[#0A0A0C] dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#FF5A00] shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
