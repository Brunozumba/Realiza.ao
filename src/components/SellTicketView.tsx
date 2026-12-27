import { Fragment, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Pause,
  Pencil,
  Play,
  Save,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ResaleDeliveryType,
  ResaleListing,
  SellerEscrowEntry,
  TicketEvent,
} from '../types';
import {
  formatAngolaPhone,
  formatDateTimePt,
  formatKz,
  isValidAngolaPhone,
} from '../utils/format';
import { computePriceTrend, readImageFileAsDataUrl } from '../utils/media';
import { PriceChangeTag } from './PriceChangeTag';

interface SellTicketViewProps {
  events: TicketEvent[];
  initialEventId?: string | null;
  resaleListings: ResaleListing[];
  escrowEntries: SellerEscrowEntry[];
  onPublishListing: (listing: ResaleListing) => void;
  onUpdateListing: (
    listingId: string,
    patch: {
      priceKz?: number;
      quantityAvailable?: number;
      notes?: string;
      ticketArtworkUrl?: string | null;
    }
  ) => void;
  onToggleListingStatus: (listingId: string) => void;
  onRemoveListing: (listingId: string) => void;
  onReleaseEscrow: (entryId: string) => void;
  onWithdrawEscrow: (entryId: string) => void;
  onOpenEvent: (event: TicketEvent) => void;
}

const SELLER_FEE_RATE = 0.1;

export function SellTicketView({
  events,
  initialEventId,
  resaleListings,
  escrowEntries,
  onPublishListing,
  onUpdateListing,
  onToggleListingStatus,
  onRemoveListing,
  onReleaseEscrow,
  onWithdrawEscrow,
  onOpenEvent,
}: SellTicketViewProps) {
  const [activeTab, setActiveTab] = useState<'anunciar' | 'carteira'>('anunciar');

  const defaultEvent =
    events.find((e) => e.id === initialEventId) || events[0];

  const [selectedEventId, setSelectedEventId] = useState<string>(
    defaultEvent?.id || ''
  );
  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || events[0],
    [events, selectedEventId]
  );

  const [selectedTierId, setSelectedTierId] = useState<string>(
    defaultEvent?.tiers[0]?.id || ''
  );

  const activeTier = useMemo(() => {
    if (!selectedEvent) return undefined;
    return (
      selectedEvent.tiers.find((t) => t.id === selectedTierId) ||
      selectedEvent.tiers[0]
    );
  }, [selectedEvent, selectedTierId]);

  const [ticketType, setTicketType] = useState<ResaleListing['ticketType']>('Inteira');
  const [deliveryType, setDeliveryType] = useState<ResaleDeliveryType>(
    'Transferência Digital'
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [askingPrice, setAskingPrice] = useState<string>(
    String(defaultEvent?.tiers[0]?.priceKz || 12000)
  );
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [ticketArtworkUrl, setTicketArtworkUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [publishedSuccess, setPublishedSuccess] = useState<string | null>(null);

  // Inline editing state for already-published resale listings
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editQty, setEditQty] = useState<number>(1);
  const [editNotes, setEditNotes] = useState<string>('');
  const [editArtworkUrl, setEditArtworkUrl] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);

  const handleUploadNewArtwork = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setTicketArtworkUrl(res.dataUrl);
    setFormError(null);
  };

  const handleUploadEditArtwork = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file);
    if (!res.ok) {
      setEditError(res.error);
      return;
    }
    setEditArtworkUrl(res.dataUrl);
    setEditError(null);
  };

  const startEditingListing = (listing: ResaleListing) => {
    setEditingListingId(listing.id);
    setEditPrice(listing.priceKz);
    setEditQty(listing.quantityAvailable);
    setEditNotes(listing.notes || '');
    setEditArtworkUrl(listing.ticketArtworkUrl || '');
    setEditError(null);
  };

  const adjustEditPricePct = (pctDelta: number) => {
    setEditPrice((curr) =>
      Math.max(1000, Math.round((curr * (1 + pctDelta / 100)) / 500) * 500)
    );
  };

  const saveEditedListing = (listing: ResaleListing) => {
    if (!Number.isFinite(editPrice) || editPrice < 1000) {
      setEditError('Defina um preço unitário válido (mínimo 1.000 Kz).');
      return;
    }
    if (!Number.isInteger(editQty) || editQty < 1 || editQty > 10) {
      setEditError('A quantidade deve estar entre 1 e 10 bilhetes.');
      return;
    }
    onUpdateListing(listing.id, {
      priceKz: Math.round(editPrice),
      quantityAvailable: editQty,
      notes: editNotes.trim(),
      ticketArtworkUrl: editArtworkUrl ? editArtworkUrl : null,
    });
    setEditingListingId(null);
    setEditError(null);
  };

  const handleEventChange = (nextEventId: string) => {
    setSelectedEventId(nextEventId);
    const evt = events.find((e) => e.id === nextEventId);
    if (evt && evt.tiers[0]) {
      setSelectedTierId(evt.tiers[0].id);
      setAskingPrice(String(evt.tiers[0].priceKz));
    }
  };

  const handleTierChange = (nextTierId: string) => {
    setSelectedTierId(nextTierId);
    const tier = selectedEvent?.tiers.find((t) => t.id === nextTierId);
    if (tier) {
      setAskingPrice(String(tier.priceKz));
    }
  };

  const parsedPrice = Math.max(0, Number(askingPrice) || 0);
  const grossTotal = parsedPrice * quantity;
  const platformFee = Math.round(grossTotal * SELLER_FEE_RATE);
  const netPayout = Math.max(0, grossTotal - platformFee);

  const userListings = useMemo(
    () => resaleListings.filter((l) => l.isUserListing),
    [resaleListings]
  );

  const walletStats = useMemo(() => {
    const inEscrow = escrowEntries
      .filter((e) => e.status === 'IN_ESCROW')
      .reduce((sum, e) => sum + e.netPayoutKz, 0);
    const available = escrowEntries
      .filter((e) => e.status === 'RELEASED')
      .reduce((sum, e) => sum + e.netPayoutKz, 0);
    const withdrawn = escrowEntries
      .filter((e) => e.status === 'WITHDRAWN')
      .reduce((sum, e) => sum + e.netPayoutKz, 0);
    return { inEscrow, available, withdrawn };
  }, [escrowEntries]);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setPublishedSuccess(null);

    if (!selectedEvent || !activeTier) {
      setFormError('Seleccione um evento e um sector válido.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1000) {
      setFormError('Defina um preço unitário válido (mínimo 1.000 Kz).');
      return;
    }
    if (sellerName.trim().length < 3) {
      setFormError('Indique o seu nome completo para verificação de vendedor.');
      return;
    }
    if (!isValidAngolaPhone(sellerPhone)) {
      setFormError(
        'Indique o número Multicaixa Express (+244 9XX XXX XXX) onde deseja receber o repasse.'
      );
      return;
    }

    const newListing: ResaleListing = {
      id: `rsl-user-${Date.now()}`,
      eventId: selectedEvent.id,
      tierId: activeTier.id,
      tierName: activeTier.name,
      ticketType,
      sellerName: sellerName.trim(),
      sellerRating: 5.0,
      sellerSalesCount: 1,
      sellerPhone: `+244 ${formatAngolaPhone(sellerPhone)}`,
      sellerVerified: true,
      isUserListing: true,
      deliveryType,
      faceValueKz: activeTier.priceKz,
      priceKz: Math.round(parsedPrice),
      quantityAvailable: quantity,
      quantityInitial: quantity,
      notes: notes.trim() || undefined,
      ticketArtworkUrl: ticketArtworkUrl || undefined,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };

    onPublishListing(newListing);
    setNotes('');
    setTicketArtworkUrl('');
    setPublishedSuccess(
      `Anúncio publicado para ${selectedEvent.title}. Já está visível para compradores com Garantia SafeTicket.`
    );
    setActiveTab('carteira');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-10">
      {/* Header + Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E2EAF0] dark:border-[#242834] pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0A0A0C] dark:text-white">
            Vender Bilhete — De Fã para Fã
          </h1>
          <p className="text-sm text-[#525866] dark:text-[#94A3B8] max-w-2xl">
            Não poderá comparecer? Anuncie o seu ingresso com intermediação SafeTicket e receba o repasse directo via Multicaixa Express após o evento.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EFF8FE] dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-full self-start">
          <button
            type="button"
            onClick={() => setActiveTab('anunciar')}
            className={`px-4 py-2 min-h-[38px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'anunciar'
                ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                : 'text-[#525866] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
            }`}
          >
            Anunciar Bilhete
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('carteira')}
            className={`px-4 py-2 min-h-[38px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              activeTab === 'carteira'
                ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                : 'text-[#525866] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
            }`}
          >
            Meus Anúncios & Carteira ({userListings.length + escrowEntries.length})
          </button>
        </div>
      </div>

      {publishedSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-[#EFF8FE] dark:bg-[#132231] border border-[#BAE6FD] dark:border-[#243B53] text-sm text-[#0369A1] dark:text-[#89CFF0]"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{publishedSuccess}</span>
        </div>
      )}

      {/* TAB 1: PUBLISH RESALE LISTING */}
      {activeTab === 'anunciar' && (
        <form
          onSubmit={handlePublish}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          <div className="lg:col-span-7 bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-2xl p-6 sm:p-8 space-y-6">
            <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-white">
              Detalhes do ingresso a anunciar
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="sell-event"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Evento
                </label>
                <select
                  id="sell-event"
                  value={selectedEvent?.id || ''}
                  onChange={(e) => handleEventChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                >
                  {events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.title} · {evt.dateLabel} ({evt.city})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sell-tier"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Sector / Lote
                </label>
                <select
                  id="sell-tier"
                  value={activeTier?.id || ''}
                  onChange={(e) => handleTierChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                >
                  {selectedEvent?.tiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (Oficial: {formatKz(t.priceKz)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sell-type"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Tipo de bilhete
                </label>
                <select
                  id="sell-type"
                  value={ticketType}
                  onChange={(e) =>
                    setTicketType(e.target.value as ResaleListing['ticketType'])
                  }
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                >
                  <option value="Inteira">Inteira</option>
                  <option value="Meia / Estudante">Meia / Estudante</option>
                  <option value="VIP">VIP</option>
                  <option value="Camarote">Camarote</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sell-qty"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Quantidade de bilhetes
                </label>
                <select
                  id="sell-qty"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] font-mono text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'bilhete' : 'bilhetes'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sell-price"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Preço por bilhete (Kz)
                </label>
                <input
                  id="sell-price"
                  type="number"
                  min={1000}
                  step={500}
                  required
                  value={askingPrice}
                  onChange={(e) => setAskingPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] font-mono text-sm text-[#0A0A0C] dark:text-white tabular-nums focus:outline-none focus:border-[#FF5A00]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="sell-delivery"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Modo de transferência ao comprador
                </label>
                <select
                  id="sell-delivery"
                  value={deliveryType}
                  onChange={(e) =>
                    setDeliveryType(e.target.value as ResaleDeliveryType)
                  }
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                >
                  <option value="Transferência Digital">
                    Transferência Digital realiza.ao (Imediata)
                  </option>
                  <option value="QR Code Verificado">
                    QR Code Verificado (Validação SafeTicket)
                  </option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2EAF0] dark:border-[#242834] space-y-4">
              <h3 className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                Verificação do vendedor e conta Multicaixa Express para repasse
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="seller-name"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Nome completo
                  </label>
                  <input
                    id="seller-name"
                    type="text"
                    required
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    placeholder="Ex.: Bruno Leonardo"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="seller-phone"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Telemóvel MCX Express para receber
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#16181F] font-mono text-sm text-[#525866] dark:text-[#89CFF0]">
                      +244
                    </span>
                    <input
                      id="seller-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      value={sellerPhone}
                      onChange={(e) =>
                        setSellerPhone(formatAngolaPhone(e.target.value))
                      }
                      placeholder="923 456 789"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-r-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] font-mono text-sm text-[#0A0A0C] dark:text-white tabular-nums focus:outline-none focus:border-[#FF5A00]"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="seller-notes"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  Observação opcional para o comprador
                </label>
                <input
                  id="seller-notes"
                  type="text"
                  maxLength={140}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Dois lugares juntos na fila central, transferência imediata."
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                  Banner, flyer ou imagem do ingresso (opcional)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 h-10 rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer transition-colors">
                    <ImagePlus className="w-4 h-4 text-[#FF5A00]" />
                    <span>
                      {ticketArtworkUrl ? 'Trocar imagem / flyer' : 'Anexar banner ou flyer no ingresso'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleUploadNewArtwork}
                      className="sr-only"
                    />
                  </label>
                  {ticketArtworkUrl && (
                    <div className="flex items-center gap-2">
                      <img
                        src={ticketArtworkUrl}
                        alt="Pré-visualização da arte do ingresso"
                        className="w-14 h-10 object-contain rounded-lg bg-[#0A0A0C] border border-[#CFE7F7] dark:border-[#2A2E38]"
                      />
                      <button
                        type="button"
                        onClick={() => setTicketArtworkUrl('')}
                        className="text-xs font-semibold text-[#FF5A00] hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#7F1D1D] text-sm text-[#991B1B] dark:text-[#FCA5A5]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 px-5 min-h-[48px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors"
            >
              Publicar anúncio com Garantia SafeTicket
            </button>
          </div>

          {/* Right Column: Payout Simulator */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-[#EFF8FE] dark:bg-[#14161C] text-[#0A0A0C] dark:text-white rounded-2xl p-6 space-y-6 border border-[#CFE7F7] dark:border-[#262A35]">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#FF5A00]">
                Simulador de repasse ao vendedor
              </p>
              <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-white">
                Quanto vai receber via Multicaixa Express
              </h2>
            </div>

            <div className="divide-y divide-[#DCEBF6] dark:divide-[#242834] text-sm">
              <div className="py-3 flex justify-between">
                <span className="text-[#525866] dark:text-[#94A3B8]">
                  Venda bruta ({quantity}x {formatKz(parsedPrice)})
                </span>
                <span className="font-mono font-medium text-[#0A0A0C] dark:text-white tabular-nums">
                  {formatKz(grossTotal)}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-[#525866] dark:text-[#94A3B8]">
                  Taxa de intermediação SafeTicket (10%)
                </span>
                <span className="font-mono text-[#DC2626] dark:text-[#FCA5A5] tabular-nums">
                  -{formatKz(platformFee)}
                </span>
              </div>
              <div className="py-4 flex justify-between items-baseline">
                <span className="font-semibold text-[#0A0A0C] dark:text-white">
                  Repasse líquido ao vendedor
                </span>
                <span className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                  {formatKz(netPayout)}
                </span>
              </div>
            </div>

            {activeTier && parsedPrice > 0 && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#242834] text-xs text-[#525866] dark:text-[#94A3B8] space-y-1">
                <p className="font-semibold text-[#0A0A0C] dark:text-white">
                  Referência do lote oficial: {formatKz(activeTier.priceKz)}
                </p>
                <p>
                  {parsedPrice <= activeTier.priceKz
                    ? 'Preço competitivo — anúncios até ao valor oficial costumam vender até 3x mais rápido.'
                    : 'Preço acima do valor de face. Pode ajustar a qualquer momento na sua carteira.'}
                </p>
              </div>
            )}

            <div className="flex items-start gap-2.5 text-xs text-[#525866] dark:text-[#94A3B8]">
              <ShieldCheck className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0] shrink-0 mt-0.5" />
              <span>
                O valor fica retido em custódia segura após a venda e fica disponível para saque Multicaixa Express no 3.º dia útil após o evento.
              </span>
            </div>
          </aside>
        </form>
      )}

      {/* TAB 2: SELLER LISTINGS & ESCROW WALLET */}
      {activeTab === 'carteira' && (
        <div className="space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#525866] dark:text-[#94A3B8]">
                Saldo retido em garantia (Escrow)
              </p>
              <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
                {formatKz(walletStats.inEscrow)}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Libertado D+3 após realização do evento
              </p>
            </div>

            <div className="bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#525866] dark:text-[#94A3B8]">
                Disponível para saque MCX Express
              </p>
              <p className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                {formatKz(walletStats.available)}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Transferência imediata para o seu telemóvel
              </p>
            </div>

            <div className="bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#525866] dark:text-[#94A3B8]">
                Total já sacado
              </p>
              <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                {formatKz(walletStats.withdrawn)}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Histórico liquidado
              </p>
            </div>
          </div>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
              Os meus anúncios publicados
            </h2>

            {userListings.length === 0 ? (
              <div className="bg-[#EFF8FE] dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl p-10 text-center space-y-3">
                <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-white">
                  Ainda não publicou nenhum anúncio
                </p>
                <p className="text-sm text-[#525866] dark:text-[#94A3B8]">
                  Anuncie um bilhete em menos de 2 minutos para vender com segurança a outro fã.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('anunciar')}
                  className="px-4 py-2 min-h-[40px] rounded-xl bg-[#FF5A00] text-white text-xs font-semibold hover:bg-[#E04E00]"
                >
                  Criar primeiro anúncio
                </button>
              </div>
            ) : (
              <div className="bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2EAF0] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] text-xs font-semibold text-[#525866] dark:text-[#94A3B8]">
                      <th className="py-3 px-4">Evento / Sector</th>
                      <th className="py-3 px-4">Disponível</th>
                      <th className="py-3 px-4 text-right">Preço Unit.</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4 text-right">Acções</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2EAF0] dark:divide-[#242834]">
                    {userListings.map((listing) => {
                      const evt = events.find((e) => e.id === listing.eventId);
                      const isEditing = editingListingId === listing.id;
                      const liveEditTrend = isEditing
                        ? computePriceTrend(editPrice, listing.priceKz)
                        : null;

                      return (
                        <Fragment key={listing.id}>
                          <tr className="hover:bg-[#F5FAFE] dark:hover:bg-[#1A1D26]">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                {listing.ticketArtworkUrl && (
                                  <img
                                    src={listing.ticketArtworkUrl}
                                    alt={`Flyer ${listing.tierName}`}
                                    className="w-11 h-9 rounded-md object-contain bg-[#0A0A0C] border border-[#CFE7F7] dark:border-[#2A2E38] shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => evt && onOpenEvent(evt)}
                                    className="font-semibold text-[#0A0A0C] dark:text-white hover:text-[#FF5A00] text-left"
                                  >
                                    {evt?.title || listing.eventId}
                                  </button>
                                  <p className="text-xs text-[#525866] dark:text-[#94A3B8]">
                                    {listing.tierName} · {listing.ticketType}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-[#0A0A0C] dark:text-white">
                              {listing.quantityAvailable} / {listing.quantityInitial}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <span className="block font-mono font-semibold tabular-nums text-[#0A0A0C] dark:text-[#89CFF0]">
                                {formatKz(listing.priceKz)}
                              </span>
                              {listing.previousPriceKz &&
                                listing.previousPriceKz !== listing.priceKz && (
                                  <div className="mt-0.5 flex justify-end">
                                    <PriceChangeTag
                                      currentPriceKz={listing.priceKz}
                                      previousPriceKz={listing.previousPriceKz}
                                      compact
                                    />
                                  </div>
                                )}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                              {listing.status === 'ACTIVE' && (
                                <span className="text-[#0284C7] dark:text-[#89CFF0]">
                                  Activo
                                </span>
                              )}
                              {listing.status === 'PAUSED' && (
                                <span className="text-[#FF5A00]">Pausado</span>
                              )}
                              {listing.status === 'SOLD' && (
                                <span className="text-[#64748B]">Vendido</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                {listing.status !== 'SOLD' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isEditing
                                          ? setEditingListingId(null)
                                          : startEditingListing(listing)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00]"
                                    >
                                      {isEditing ? (
                                        <>
                                          <X className="w-3.5 h-3.5" />
                                          <span>Fechar</span>
                                        </>
                                      ) : (
                                        <>
                                          <Pencil className="w-3.5 h-3.5 text-[#FF5A00]" />
                                          <span>Editar</span>
                                        </>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onToggleListingStatus(listing.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] text-xs font-medium text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D]"
                                    >
                                      {listing.status === 'ACTIVE' ? (
                                        <>
                                          <Pause className="w-3.5 h-3.5" />
                                          <span>Pausar</span>
                                        </>
                                      ) : (
                                        <>
                                          <Play className="w-3.5 h-3.5" />
                                          <span>Reactivar</span>
                                        </>
                                      )}
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onRemoveListing(listing.id)}
                                  aria-label="Remover anúncio"
                                  className="p-1.5 text-[#64748B] hover:text-[#DC2626]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isEditing && (
                            <tr className="bg-[#F8FAFC] dark:bg-[#0E1016]">
                              <td colSpan={5} className="p-4 sm:p-5">
                                <div className="space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-[#0A0A0C] dark:text-white">
                                      Editar ingresso anunciado — baixar ou aumentar preço e anexar flyer/banner
                                    </p>
                                    {liveEditTrend && (
                                      <PriceChangeTag
                                        currentPriceKz={editPrice}
                                        previousPriceKz={listing.priceKz}
                                      />
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                                    <div className="sm:col-span-4 space-y-1">
                                      <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                                        Novo preço unitário (Kz)
                                      </label>
                                      <input
                                        type="number"
                                        min={1000}
                                        step={500}
                                        value={editPrice}
                                        onChange={(e) =>
                                          setEditPrice(Math.max(0, Number(e.target.value) || 0))
                                        }
                                        className="w-full px-3 h-9 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#14161C] font-mono text-sm font-semibold text-[#0A0A0C] dark:text-white tabular-nums focus:outline-none focus:border-[#FF5A00]"
                                      />
                                    </div>

                                    <div className="sm:col-span-2 space-y-1">
                                      <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                                        Quantidade
                                      </label>
                                      <input
                                        type="number"
                                        min={1}
                                        max={10}
                                        value={editQty}
                                        onChange={(e) =>
                                          setEditQty(Math.max(1, Number(e.target.value) || 1))
                                        }
                                        className="w-full px-3 h-9 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#14161C] font-mono text-sm text-[#0A0A0C] dark:text-white tabular-nums focus:outline-none focus:border-[#FF5A00]"
                                      />
                                    </div>

                                    <div className="sm:col-span-6 space-y-1">
                                      <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                                        Observação do ingresso
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={140}
                                        value={editNotes}
                                        onChange={(e) => setEditNotes(e.target.value)}
                                        placeholder="Ex.: Baixei o preço para vender rápido hoje!"
                                        className="w-full px-3 h-9 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#14161C] text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                                      />
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mr-1">
                                        Ajustar preço:
                                      </span>
                                      {[-15, -10, -5].map((pct) => (
                                        <button
                                          key={pct}
                                          type="button"
                                          onClick={() => adjustEditPricePct(pct)}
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
                                          onClick={() => adjustEditPricePct(pct)}
                                          className="inline-flex items-center gap-0.5 px-2 h-7 rounded-lg border border-[#FED7AA] dark:border-[#7C2D12] bg-[#FFF7ED] dark:bg-[#291409] text-[11px] font-semibold text-[#FF5A00] hover:opacity-85 tabular-nums"
                                        >
                                          <TrendingUp className="w-3 h-3" />
                                          <span>+{pct}%</span>
                                        </button>
                                      ))}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2.5">
                                      <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-dashed border-[#89CFF0] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer">
                                        <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                                        <span>
                                          {editArtworkUrl ? 'Trocar banner/flyer' : 'Adicionar banner/flyer'}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/png,image/jpeg,image/webp,image/gif"
                                          onChange={handleUploadEditArtwork}
                                          className="sr-only"
                                        />
                                      </label>
                                      {editArtworkUrl && (
                                        <div className="flex items-center gap-2">
                                          <img
                                            src={editArtworkUrl}
                                            alt="Arte do ingresso"
                                            className="w-12 h-8 object-contain rounded bg-[#0A0A0C] border border-[#CFE7F7] dark:border-[#2A2E38]"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setEditArtworkUrl('')}
                                            className="text-[11px] font-semibold text-[#DC2626] hover:underline"
                                          >
                                            Remover
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {editError && (
                                    <p className="text-xs font-semibold text-[#DC2626] dark:text-[#F87171]">
                                      {editError}
                                    </p>
                                  )}

                                  <div className="flex items-center justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => setEditingListingId(null)}
                                      className="px-3.5 h-8 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] text-xs font-semibold text-[#525866] dark:text-[#CBD5E1]"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => saveEditedListing(listing)}
                                      className="inline-flex items-center gap-1.5 px-4 h-8 rounded-lg bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      <span>Guardar alteração</span>
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
              Repasses e custódia SafeTicket
            </h2>

            {escrowEntries.length === 0 ? (
              <div className="bg-[#EFF8FE] dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl p-10 text-center space-y-2">
                <Wallet
                  className="w-8 h-8 text-[#89CFF0] mx-auto"
                  strokeWidth={1.5}
                />
                <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-white">
                  Sem vendas em custódia ainda
                </p>
                <p className="text-sm text-[#525866] dark:text-[#94A3B8] max-w-md mx-auto">
                  Sempre que um bilhete de revenda for comprado via Multicaixa Express, o repasse líquido aparece aqui com controlo total de liberação e saque.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2EAF0] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] text-xs font-semibold text-[#525866] dark:text-[#94A3B8]">
                      <th className="py-3 px-4">Pedido / Evento</th>
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4 text-right">Líquido (MCX)</th>
                      <th className="py-3 px-4">Estado Escrow</th>
                      <th className="py-3 px-4 text-right">Acção</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2EAF0] dark:divide-[#242834]">
                    {escrowEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-[#F5FAFE] dark:hover:bg-[#1A1D26]"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0A0A0C] dark:text-white">
                            {entry.eventTitle}
                          </p>
                          <p className="text-xs text-[#525866] dark:text-[#94A3B8] font-mono tabular-nums">
                            {entry.orderId} · {entry.quantity}x {entry.tierName}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#525866] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {formatDateTimePt(entry.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums whitespace-nowrap">
                          {formatKz(entry.netPayoutKz)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                          {entry.status === 'IN_ESCROW' && (
                            <span className="text-[#FF5A00]">
                              Retido (Liberação D+3)
                            </span>
                          )}
                          {entry.status === 'RELEASED' && (
                            <span className="text-[#0284C7] dark:text-[#89CFF0]">
                              Disponível para saque
                            </span>
                          )}
                          {entry.status === 'WITHDRAWN' && (
                            <span className="text-[#64748B]">
                              Pago via MCX Express
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {entry.status === 'IN_ESCROW' && (
                            <button
                              type="button"
                              onClick={() => onReleaseEscrow(entry.id)}
                              className="px-3 py-1.5 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D]"
                            >
                              Simular pós-evento
                            </button>
                          )}
                          {entry.status === 'RELEASED' && (
                            <button
                              type="button"
                              onClick={() => onWithdrawEscrow(entry.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#FF5A00] text-white text-xs font-semibold hover:bg-[#E04E00]"
                            >
                              Sacar MCX Express
                            </button>
                          )}
                          {entry.status === 'WITHDRAWN' && (
                            <span className="text-xs text-[#64748B]">Concluído</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
