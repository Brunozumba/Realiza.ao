import { useState } from 'react';
import {
  BellRing,
  Flame,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  EventCategory,
  EventSalesConfig,
  SoldOutAction,
  TicketEvent,
  TicketTier,
  TierStockStatus,
} from '../types';
import { formatKz } from '../utils/format';
import {
  computePriceTrend,
  readImageFileAsDataUrl,
  sanitizeImageSource,
} from '../utils/media';
import {
  formatScarcityMessage,
  getTierStock,
  resolveEventSalesConfig,
} from '../utils/ticketing';
import { EventImage } from './EventImage';
import { PriceChangeTag } from './PriceChangeTag';

interface EventTicketEditorModalProps {
  event: TicketEvent;
  onClose: () => void;
  onSave: (updatedEvent: TicketEvent) => void;
}

const CATEGORIES: EventCategory[] = [
  'Música',
  'Festivais',
  'Conferências',
  'Teatro & Cultura',
  'Desporto',
];

interface EditableTier extends TicketTier {
  originalPriceKz: number;
}

export function EventTicketEditorModal({
  event,
  onClose,
  onSave,
}: EventTicketEditorModalProps) {
  const [title, setTitle] = useState(event.title);
  const [subtitle, setSubtitle] = useState(event.subtitle);
  const [category, setCategory] = useState<EventCategory>(event.category);
  const [venue, setVenue] = useState(event.venue);
  const [city, setCity] = useState(event.city);
  const [isoDate, setIsoDate] = useState(event.isoDate);
  const [timeLabel, setTimeLabel] = useState(event.timeLabel);
  const [imageUrl, setImageUrl] = useState(event.imageUrl);
  const [bannerUrl, setBannerUrl] = useState(event.bannerUrl || '');
  const [salesConfig, setSalesConfig] = useState<EventSalesConfig>(() =>
    resolveEventSalesConfig(event)
  );
  const [tiers, setTiers] = useState<EditableTier[]>(() =>
    event.tiers.map((t) => {
      const stock = getTierStock(t);
      return {
        ...t,
        capacity: stock.quantidade_total,
        sold: stock.quantidade_vendida,
        quantidade_total: stock.quantidade_total,
        quantidade_vendida: stock.quantidade_vendida,
        quantidade_reservada: stock.quantidade_reservada,
        status: stock.status,
        originalPriceKz: t.priceKz,
      };
    })
  );
  const [error, setError] = useState<string | null>(null);

  const handleUploadEventImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'cover' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    if (target === 'cover') {
      setImageUrl(res.dataUrl);
    } else {
      setBannerUrl(res.dataUrl);
    }
  };

  const handleUploadTierImage = async (
    tierId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setTiers((prev) =>
      prev.map((t) =>
        t.id === tierId ? { ...t, ticketBannerUrl: res.dataUrl } : t
      )
    );
  };

  const updateTierField = <K extends keyof EditableTier>(
    tierId: string,
    field: K,
    value: EditableTier[K]
  ) => {
    setTiers((prev) =>
      prev.map((t) => (t.id === tierId ? { ...t, [field]: value } : t))
    );
  };

  const adjustTierPriceByPct = (tierId: string, pctDelta: number) => {
    setTiers((prev) =>
      prev.map((t) => {
        if (t.id !== tierId) return t;
        const rawNext = Math.round((t.priceKz * (1 + pctDelta / 100)) / 500) * 500;
        const nextPrice = Math.max(500, rawNext);
        return { ...t, priceKz: nextPrice };
      })
    );
  };

  const handleAddTier = () => {
    const newId = `${event.id}-tier-${Date.now()}`;
    setTiers((prev) => [
      ...prev,
      {
        id: newId,
        name: `Lote ${prev.length + 1}`,
        description: 'Acesso ao evento com QR Code verificado realiza.ao.',
        priceKz: 10000,
        originalPriceKz: 10000,
        capacity: 100,
        sold: 0,
        quantidade_total: 100,
        quantidade_vendida: 0,
        quantidade_reservada: 0,
        status: 'ATIVO',
        perks: ['Bilhete digital realiza.ao', 'Multicaixa Express'],
      },
    ]);
  };

  const handleRemoveTier = (tierId: string) => {
    if (tiers.length <= 1) {
      setError('O evento deve manter pelo menos um lote de ingressos activo.');
      return;
    }
    setTiers((prev) => prev.filter((t) => t.id !== tierId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 4 || venue.trim().length < 3) {
      setError('Informe o título do evento e o local de realização.');
      return;
    }

    for (const tier of tiers) {
      if (!tier.name.trim()) {
        setError('Todos os lotes de ingressos precisam de um nome.');
        return;
      }
      if (!Number.isFinite(tier.priceKz) || tier.priceKz < 500) {
        setError(`O preço do ingresso "${tier.name}" deve ser no mínimo 500 Kz.`);
        return;
      }
      if (!Number.isFinite(tier.capacity) || tier.capacity < tier.sold || tier.capacity < 1) {
        setError(
          `A lotação de "${tier.name}" não pode ser inferior aos bilhetes já vendidos (${tier.sold}).`
        );
        return;
      }
    }

    let formattedDate = event.dateLabel;
    try {
      formattedDate = new Intl.DateTimeFormat('pt-AO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
        .format(new Date(`${isoDate}T12:00:00`))
        .replace('.', '');
    } catch {
      formattedDate = event.dateLabel;
    }

    const now = new Date().toISOString();
    const nextTiers: TicketTier[] = tiers.map(
      ({ originalPriceKz, ...tier }) => {
        const cleanPrice = Math.round(tier.priceKz);
        const priceChanged = cleanPrice !== originalPriceKz;
        const safeTierImg = sanitizeImageSource(tier.ticketBannerUrl);
        const cleanCap = Math.round(tier.capacity);
        const cleanSold = Math.max(0, Math.round(tier.sold));
        const cleanReserved = Math.max(0, Math.round(tier.quantidade_reservada || 0));
        const nextStatus: TierStockStatus =
          tier.status === 'PAUSADO'
            ? 'PAUSADO'
            : cleanSold >= cleanCap
              ? 'ESGOTADO'
              : 'ATIVO';

        return {
          ...tier,
          name: tier.name.trim(),
          description: tier.description.trim() || 'Acesso ao evento com QR Code digital.',
          priceKz: cleanPrice,
          previousPriceKz: priceChanged ? originalPriceKz : tier.previousPriceKz,
          priceUpdatedAt: priceChanged ? now : tier.priceUpdatedAt,
          ticketBannerUrl: safeTierImg || undefined,
          capacity: cleanCap,
          sold: cleanSold,
          quantidade_total: cleanCap,
          quantidade_vendida: cleanSold,
          quantidade_reservada: cleanReserved,
          status: nextStatus,
        };
      }
    );

    const safeCover = sanitizeImageSource(imageUrl) || event.imageUrl;
    const safeBanner = sanitizeImageSource(bannerUrl) || undefined;

    const cleanSalesConfig: EventSalesConfig = {
      limite_alerta_escassez: Math.max(
        1,
        Math.round(Number(salesConfig.limite_alerta_escassez) || 10)
      ),
      scarcityUnit: salesConfig.scarcityUnit === 'percent' ? 'percent' : 'units',
      mostrar_quantidade_exata: Boolean(salesConfig.mostrar_quantidade_exata),
      texto_cta_escassez:
        salesConfig.texto_cta_escassez.trim() ||
        'Restam apenas {X} bilhetes! Garanta o seu agora.',
      acao_quando_esgotado: salesConfig.acao_quando_esgotado,
      whatsappContact: salesConfig.whatsappContact?.trim() || undefined,
      contactLabel: salesConfig.contactLabel?.trim() || undefined,
    };

    onSave({
      ...event,
      title: title.trim(),
      subtitle: subtitle.trim() || event.subtitle,
      category,
      venue: venue.trim(),
      city: city.trim() || 'Luanda',
      isoDate,
      dateLabel: formattedDate,
      timeLabel: timeLabel.trim() || event.timeLabel,
      imageUrl: safeCover,
      bannerUrl: safeBanner,
      salesConfig: cleanSalesConfig,
      tiers: nextTiers,
    });
    onClose();
  };

  const inputCls =
    'w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-event-tickets-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#13161E] border border-[#DCEBF6] dark:border-[#242834] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E8EDF2] dark:border-[#232734] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="edit-event-tickets-title"
              className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white truncate"
            >
              Editar evento e ingressos
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              Ajuste preços (subida/descida visível ao público), adicione banners e flyers no próprio ingresso.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor"
            className="w-9 h-9 rounded-full hover:bg-[#EFF8FE] dark:hover:bg-[#1E222E] flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form
          id="event-ticket-editor-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-6"
        >
          {/* Section 1: Event Details & Media (Cover + Flyer/Banner) */}
          <div className="space-y-4">
            <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
              Dados e imagens do evento
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Nome do evento
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Subtítulo / Descrição curta
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Categoria
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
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
                  Cidade
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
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
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Data
                  </label>
                  <input
                    type="date"
                    required
                    value={isoDate}
                    onChange={(e) => setIsoDate(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Horário
                  </label>
                  <input
                    type="text"
                    value={timeLabel}
                    onChange={(e) => setTimeLabel(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Cover & Flyer Upload Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-[#DCEBF6] dark:border-[#262A35] bg-[#F8FAFC] dark:bg-[#0E1016] p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[#0A0A0C] dark:text-white">
                  Cartaz / Capa principal
                </p>
                <div className="h-28 rounded-lg overflow-hidden bg-[#0A0A0C] flex items-center justify-center">
                  <EventImage
                    src={imageUrl}
                    alt={title}
                    title={title}
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-dashed border-[#89CFF0] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>Carregar nova capa</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleUploadEventImage(e, 'cover')}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[#DCEBF6] dark:border-[#262A35] bg-[#F8FAFC] dark:bg-[#0E1016] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#0A0A0C] dark:text-white">
                    Banner / Flyer do evento
                  </p>
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => setBannerUrl('')}
                      className="text-[11px] font-semibold text-[#FF5A00] hover:underline"
                    >
                      Remover
                    </button>
                  )}
                </div>
                <div className="h-28 rounded-lg overflow-hidden bg-[#0A0A0C] flex items-center justify-center">
                  {bannerUrl ? (
                    <img
                      src={bannerUrl}
                      alt="Flyer do evento"
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-white/55 px-3 text-center">
                      Opcional: adicione um flyer ou banner extra exibido na página do evento e nos bilhetes
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-dashed border-[#89CFF0] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>{bannerUrl ? 'Trocar banner / flyer' : 'Adicionar banner / flyer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleUploadEventImage(e, 'banner')}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Section 2: Ticket Tiers Pricing & Per-Ticket Banner/Flyer */}
          <div className="pt-5 border-t border-[#E8EDF2] dark:border-[#232734] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                  Ingressos / Lotes ({tiers.length})
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Baixe ou aumente o preço e adicione arte própria em cada ingresso. As alterações de preço ficam visíveis para todos os compradores.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddTier}
                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#FF5A00]" />
                <span>Novo ingresso</span>
              </button>
            </div>

            <div className="space-y-4">
              {tiers.map((tier, idx) => {
                const liveTrend = computePriceTrend(tier.priceKz, tier.originalPriceKz);
                const effectivePrev =
                  tier.priceKz !== tier.originalPriceKz
                    ? tier.originalPriceKz
                    : tier.previousPriceKz;

                return (
                  <div
                    key={tier.id}
                    className="rounded-xl border border-[#DCEBF6] dark:border-[#262A35] bg-[#F8FAFC] dark:bg-[#0E1016] p-4 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                          Ingresso #{idx + 1} · {tier.sold}/{tier.capacity} vendidos
                          {(tier.quantidade_reservada || 0) > 0
                            ? ` · ${tier.quantidade_reservada} reservados`
                            : ''}
                        </span>
                        {tier.sold >= tier.capacity && (
                          <span className="px-2 py-0.5 rounded-md bg-[#FEE2E2] dark:bg-[#3A161A] text-[#B91C1C] dark:text-[#FCA5A5] text-[10px] font-bold uppercase">
                            ESGOTADO
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <select
                          aria-label={`Estado do lote ${tier.name}`}
                          value={
                            tier.status === 'PAUSADO'
                              ? 'PAUSADO'
                              : tier.sold >= tier.capacity
                                ? 'ESGOTADO'
                                : 'ATIVO'
                          }
                          onChange={(e) => {
                            const val = e.target.value as TierStockStatus;
                            if (val === 'ATIVO' || val === 'PAUSADO') {
                              updateTierField(tier.id, 'status', val);
                            }
                          }}
                          className="h-7 px-2.5 rounded-lg border border-[#DCEBF6] dark:border-[#282D3A] bg-white dark:bg-[#14161C] text-[11px] font-semibold text-[#0A0A0C] dark:text-white"
                        >
                          <option value="ATIVO" disabled={tier.sold >= tier.capacity}>
                            ATIVO (Em venda)
                          </option>
                          <option value="PAUSADO">PAUSADO (Suspender vendas)</option>
                          {tier.sold >= tier.capacity && (
                            <option value="ESGOTADO">ESGOTADO (Automático)</option>
                          )}
                        </select>

                        {tiers.length > 1 && tier.sold === 0 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTier(tier.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          Nome do ingresso / lote
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.name}
                          onChange={(e) =>
                            updateTierField(tier.id, 'name', e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>

                      <div className="sm:col-span-4 space-y-1">
                        <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          Preço actual (Kz)
                        </label>
                        <input
                          type="number"
                          min={500}
                          step={500}
                          required
                          value={tier.priceKz}
                          onChange={(e) =>
                            updateTierField(
                              tier.id,
                              'priceKz',
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className={`${inputCls} font-mono font-semibold tabular-nums`}
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          Lotação
                        </label>
                        <input
                          type="number"
                          min={Math.max(1, tier.sold)}
                          required
                          value={tier.capacity}
                          onChange={(e) =>
                            updateTierField(
                              tier.id,
                              'capacity',
                              Math.max(tier.sold, Number(e.target.value) || 1)
                            )
                          }
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </div>
                    </div>

                    {/* Quick Price Lower / Raise Controls + Live Buyer Visibility Preview */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mr-1">
                          Ajuste rápido:
                        </span>
                        {[-15, -10, -5].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => adjustTierPriceByPct(tier.id, pct)}
                            className="inline-flex items-center gap-0.5 px-2 h-7 rounded-lg border border-[#BBF7D0] dark:border-[#166534] bg-[#F0FDF4] dark:bg-[#0D2818] text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80] hover:opacity-85 tabular-nums"
                          >
                            <TrendingDown className="w-3 h-3" />
                            <span>{pct}%</span>
                          </button>
                        ))}
                        {[5, 10, 15].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => adjustTierPriceByPct(tier.id, pct)}
                            className="inline-flex items-center gap-0.5 px-2 h-7 rounded-lg border border-[#FED7AA] dark:border-[#7C2D12] bg-[#FFF7ED] dark:bg-[#291409] text-[11px] font-semibold text-[#FF5A00] hover:opacity-85 tabular-nums"
                          >
                            <TrendingUp className="w-3 h-3" />
                            <span>+{pct}%</span>
                          </button>
                        ))}
                      </div>

                      <div>
                        {liveTrend ? (
                          <PriceChangeTag
                            currentPriceKz={tier.priceKz}
                            previousPriceKz={tier.originalPriceKz}
                          />
                        ) : effectivePrev && effectivePrev !== tier.priceKz ? (
                          <PriceChangeTag
                            currentPriceKz={tier.priceKz}
                            previousPriceKz={effectivePrev}
                          />
                        ) : (
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                            Base actual: {formatKz(tier.originalPriceKz)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Description + Per-Ticket Banner / Flyer Artwork */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-1">
                      <div className="sm:col-span-7 space-y-1">
                        <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          Descrição do ingresso
                        </label>
                        <input
                          type="text"
                          value={tier.description}
                          onChange={(e) =>
                            updateTierField(tier.id, 'description', e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>

                      <div className="sm:col-span-5 space-y-1">
                        <span className="block text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          Imagem / Banner / Flyer no ingresso
                        </span>
                        <div className="flex items-center gap-2.5">
                          <label className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-dashed border-[#89CFF0] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer whitespace-nowrap">
                            <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                            <span>
                              {tier.ticketBannerUrl ? 'Trocar arte' : 'Anexar flyer'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => handleUploadTierImage(tier.id, e)}
                              className="sr-only"
                            />
                          </label>

                          {tier.ticketBannerUrl && (
                            <div className="flex items-center gap-2">
                              <div className="w-14 h-9 rounded-md overflow-hidden bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#282D3A] flex items-center justify-center shrink-0">
                                <img
                                  src={tier.ticketBannerUrl}
                                  alt={`Arte do ingresso ${tier.name}`}
                                  referrerPolicy="no-referrer"
                                  className="max-w-full max-h-full object-contain"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTierField(tier.id, 'ticketBannerUrl', undefined)
                                }
                                className="text-[11px] font-semibold text-[#DC2626] hover:underline"
                              >
                                Remover
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Module 4 — Configurações de Venda e Alertas */}
          <div className="pt-5 border-t border-[#E8EDF2] dark:border-[#232734] space-y-4">
            <div className="flex items-start gap-2.5">
              <BellRing className="w-4 h-4 text-[#FF5A00] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                  Configurações de Venda e Alertas
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Defina quando activar os avisos automáticos de escassez e o comportamento da página quando os bilhetes esgotarem.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#DCEBF6] dark:border-[#262A35] bg-[#F8FAFC] dark:bg-[#0E1016] p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Limite de alerta de escassez
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      max={salesConfig.scarcityUnit === 'percent' ? 95 : 5000}
                      value={salesConfig.limite_alerta_escassez}
                      onChange={(e) =>
                        setSalesConfig((prev) => ({
                          ...prev,
                          limite_alerta_escassez: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                    <select
                      value={salesConfig.scarcityUnit}
                      onChange={(e) =>
                        setSalesConfig((prev) => ({
                          ...prev,
                          scarcityUnit:
                            e.target.value === 'percent' ? 'percent' : 'units',
                        }))
                      }
                      aria-label="Unidade do limite de escassez"
                      className="px-2.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-white shrink-0"
                    >
                      <option value="units">unidades</option>
                      <option value="percent">% do lote</option>
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-7 space-y-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Texto do aviso de escassez (use {'{X}'} para o número restante)
                  </label>
                  <input
                    type="text"
                    value={salesConfig.texto_cta_escassez}
                    onChange={(e) =>
                      setSalesConfig((prev) => ({
                        ...prev,
                        texto_cta_escassez: e.target.value,
                      }))
                    }
                    placeholder="Restam apenas {X} bilhetes! Garanta o seu agora."
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs font-medium text-[#0A0A0C] dark:text-white">
                  <input
                    type="checkbox"
                    checked={salesConfig.mostrar_quantidade_exata}
                    onChange={(e) =>
                      setSalesConfig((prev) => ({
                        ...prev,
                        mostrar_quantidade_exata: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#FF5A00] rounded"
                  />
                  <span>
                    Mostrar número exacto de bilhetes restantes (desmarque para mostrar apenas “Últimos bilhetes”)
                  </span>
                </label>
              </div>

              {/* Live preview of scarcity banner */}
              <div className="rounded-lg bg-[#FFF5EE] dark:bg-[#291409] border border-[#FDBA74] dark:border-[#9A3412] px-3 py-2 flex items-center gap-2 text-xs font-semibold text-[#C2410C] dark:text-[#FDBA74]">
                <Flame className="w-3.5 h-3.5 text-[#FF5A00] shrink-0" />
                <span>
                  Pré-visualização:{' '}
                  {formatScarcityMessage(
                    Math.min(5, salesConfig.limite_alerta_escassez),
                    salesConfig
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E2EAF0] dark:border-[#242834]">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Acção automática quando esgotar
                  </label>
                  <select
                    value={salesConfig.acao_quando_esgotado}
                    onChange={(e) =>
                      setSalesConfig((prev) => ({
                        ...prev,
                        acao_quando_esgotado: e.target.value as SoldOutAction,
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="WAITLIST">Ativar Lista de Espera</option>
                    <option value="WHATSAPP_CONTACT">
                      Mostrar botão de contacto / WhatsApp
                    </option>
                    <option value="SOLD_OUT_ONLY">Apenas mostrar Esgotado</option>
                  </select>
                </div>

                {salesConfig.acao_quando_esgotado === 'WHATSAPP_CONTACT' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Número WhatsApp da produção (+244)
                    </label>
                    <input
                      type="tel"
                      value={salesConfig.whatsappContact || ''}
                      onChange={(e) =>
                        setSalesConfig((prev) => ({
                          ...prev,
                          whatsappContact: e.target.value,
                        }))
                      }
                      placeholder="923 456 789"
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-semibold text-[#DC2626] dark:text-[#F87171] bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#5C1D24] rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#0E1016] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:bg-white dark:hover:bg-[#181C26]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="event-ticket-editor-form"
            className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold shadow-[0_6px_18px_rgba(255,90,0,0.3)]"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Guardar alterações nos ingressos</span>
          </button>
        </div>
      </div>
    </div>
  );
}
