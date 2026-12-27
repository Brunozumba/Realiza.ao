import { useState } from 'react';
import {
  ImagePlus,
  Plus,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { EventCategory, TicketEvent, TicketTier } from '../types';
import { formatKz } from '../utils/format';
import {
  computePriceTrend,
  readImageFileAsDataUrl,
  sanitizeImageSource,
} from '../utils/media';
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
  const [tiers, setTiers] = useState<EditableTier[]>(() =>
    event.tiers.map((t) => ({
      ...t,
      originalPriceKz: t.priceKz,
    }))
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

        return {
          ...tier,
          name: tier.name.trim(),
          description: tier.description.trim() || 'Acesso ao evento com QR Code digital.',
          priceKz: cleanPrice,
          previousPriceKz: priceChanged ? originalPriceKz : tier.previousPriceKz,
          priceUpdatedAt: priceChanged ? now : tier.priceUpdatedAt,
          ticketBannerUrl: safeTierImg || undefined,
          capacity: Math.round(tier.capacity),
        };
      }
    );

    const safeCover = sanitizeImageSource(imageUrl) || event.imageUrl;
    const safeBanner = sanitizeImageSource(bannerUrl) || undefined;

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
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#0284C7] dark:text-[#89CFF0]">
                        Ingresso #{idx + 1} · {tier.sold} vendidos
                      </span>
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
