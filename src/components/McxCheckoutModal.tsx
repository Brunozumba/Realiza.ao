import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Hash,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';
import { PROMO_COUPONS } from '../data/resaleListings';
import type {
  CartItem,
  IssuedTicket,
  McxTransactionResponse,
  OrderRecord,
  PaymentMethod,
} from '../types';
import {
  formatAngolaPhone,
  formatCountdown,
  formatKz,
  isValidAngolaPhone,
} from '../utils/format';

interface McxCheckoutModalProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onPaymentConfirmed: (order: OrderRecord, tickets: IssuedTicket[]) => void;
  onGoToTickets: () => void;
  onInventoryChanged?: () => void;
}

const SERVICE_FEE_RATE = 0.05;

function getOperatorName(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 2) return null;
  const prefix = digits.slice(0, 2);
  if (prefix === '92' || prefix === '93' || prefix === '94') return 'Unitel';
  if (prefix === '95') return 'Africell';
  if (prefix === '91' || prefix === '99') return 'Movicel';
  return null;
}

export function McxCheckoutModal({
  open,
  items,
  onClose,
  onPaymentConfirmed,
  onGoToTickets,
  onInventoryChanged,
}: McxCheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('mcx_express');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [tx, setTx] = useState<McxTransactionResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(90);
  const [sandboxPin, setSandboxPin] = useState('123456');
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [recordedTxId, setRecordedTxId] = useState<string | null>(null);

  const hasResaleItem = useMemo(
    () => items.some((item) => item.source === 'resale'),
    [items]
  );

  const subtotalKz = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPriceKz * item.quantity, 0),
    [items]
  );
  const serviceFeeKz = Math.round(subtotalKz * SERVICE_FEE_RATE);
  const couponMeta = appliedCoupon ? PROMO_COUPONS[appliedCoupon] : null;
  const discountKz = couponMeta
    ? Math.round(subtotalKz * (couponMeta.percentOff / 100))
    : 0;
  const totalKz = Math.max(500, subtotalKz + serviceFeeKz - discountKz);

  const operatorHint = getOperatorName(buyerPhone);

  useEffect(() => {
    if (!open) {
      setTx(null);
      setFormError(null);
      setSubmitting(false);
      setSandboxBusy(false);
      setRecordedTxId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !tx || tx.status !== 'PENDING') return;

    const updateTimer = () => {
      const diff = Math.ceil((new Date(tx.expiresAt).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, diff));
    };
    updateTimer();

    const timerInterval = window.setInterval(updateTimer, 1000);
    const pollInterval = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/mcx/status/${encodeURIComponent(tx.txId)}`);
        if (!res.ok) return;
        const latest = (await res.json()) as McxTransactionResponse;
        if (latest.status !== tx.status) {
          onInventoryChanged?.();
        }
        setTx(latest);
      } catch {
        // Silent retry
      }
    }, 2500);

    return () => {
      window.clearInterval(timerInterval);
      window.clearInterval(pollInterval);
    };
  }, [open, tx, onInventoryChanged]);

  useEffect(() => {
    if (!tx || tx.status !== 'AUTHORIZED' || !tx.tickets) return;
    if (recordedTxId === tx.txId) return;

    const order: OrderRecord = {
      id: tx.orderId,
      txId: tx.txId,
      mcxReference: tx.mcxReference,
      entityCode: tx.entityCode,
      method: tx.method,
      status: tx.status,
      totalKz: tx.amountKz,
      serviceFeeKz: tx.serviceFeeKz,
      discountKz: tx.discountKz || 0,
      couponCode: tx.couponCode,
      subtotalKz: tx.subtotalKz,
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim(),
      buyerPhone: `+244 ${formatAngolaPhone(buyerPhone)}`,
      createdAt: tx.createdAt,
      paidAt: new Date().toISOString(),
      items: items.map((item) => ({
        eventId: item.eventId,
        eventTitle: item.eventTitle,
        tierId: item.tierId,
        tierName: item.tierName,
        quantity: item.quantity,
        unitPriceKz: item.unitPriceKz,
        source: item.source,
        resaleListingId: item.resaleListingId,
        sellerName: item.sellerName,
      })),
      ticketIds: tx.tickets.map((t) => t.id),
    };

    const enrichedTickets: IssuedTicket[] = tx.tickets.map((t) => {
      const matchedItem = items.find(
        (i) => i.eventId === t.eventId && i.tierName === t.tierName
      ) || items.find((i) => i.eventId === t.eventId);
      return {
        ...t,
        ticketBannerUrl: t.ticketBannerUrl || matchedItem?.eventImageUrl,
      };
    });

    setRecordedTxId(tx.txId);
    onPaymentConfirmed(order, enrichedTickets);
  }, [
    tx,
    recordedTxId,
    buyerName,
    buyerEmail,
    buyerPhone,
    items,
    onPaymentConfirmed,
  ]);

  if (!open) return null;

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponMessage(null);
      return;
    }
    const found = PROMO_COUPONS[code];
    if (found) {
      setAppliedCoupon(found.code);
      setCouponMessage(`Cupão ${found.code} aplicado (${found.label}).`);
    } else {
      setAppliedCoupon(null);
      setCouponMessage('Cupão inválido. Experimente BUYTICKET10 ou SAFETICKET5.');
    }
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (buyerName.trim().length < 3) {
      setFormError('Indique o nome completo do titular do bilhete.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(buyerEmail.trim())) {
      setFormError('Indique um e-mail válido para receber a confirmação.');
      return;
    }
    if (!isValidAngolaPhone(buyerPhone)) {
      setFormError(
        'Indique um telemóvel angolano válido de 9 dígitos associado ao Multicaixa Express (ex.: 923 456 789).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/payments/mcx/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          phone: buyerPhone,
          couponCode: appliedCoupon || undefined,
          items: items.map((i) => ({
            eventId: i.eventId,
            eventTitle: i.eventTitle,
            eventDate: i.eventDate,
            eventVenue: i.eventVenue,
            eventCity: i.eventCity,
            tierId: i.tierId,
            tierName: i.tierName,
            unitPriceKz: i.unitPriceKz,
            quantity: i.quantity,
            source: i.source || 'official',
            resaleListingId: i.resaleListingId,
            sellerName: i.sellerName,
          })),
        }),
      });

      const data = (await response.json()) as McxTransactionResponse & {
        error?: string;
        code?: string;
      };
      if (!response.ok) {
        if (response.status === 409) {
          onInventoryChanged?.();
        }
        setFormError(data.error || 'Não foi possível iniciar o pagamento.');
        return;
      }

      onInventoryChanged?.();
      setTx(data);
    } catch {
      setFormError('Falha de comunicação com o servidor de pagamentos. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxDecision = async (action: 'approve' | 'decline') => {
    if (!tx) return;
    if (
      action === 'approve' &&
      tx.method === 'mcx_express' &&
      sandboxPin.trim().length < 6
    ) {
      setFormError('Introduza o PIN de 6 dígitos no simulador MCX Express.');
      return;
    }
    setFormError(null);
    setSandboxBusy(true);
    try {
      const res = await fetch('/api/payments/mcx/sandbox-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ txId: tx.txId, action }),
      });
      const data = (await res.json()) as McxTransactionResponse & { error?: string };
      if (!res.ok) {
        setFormError(data.error || 'Não foi possível processar a resposta.');
        return;
      }
      onInventoryChanged?.();
      setTx(data);
    } catch {
      setFormError('Erro ao comunicar com o simulador de pagamento.');
    } finally {
      setSandboxBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcx-checkout-title"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#111318] border border-[#CFE7F7] dark:border-[#262A35] rounded-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col text-[#0A0A0C] dark:text-white">
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-[#E2EAF0] dark:border-[#242834] flex items-center justify-between gap-4 bg-white dark:bg-[#14161C]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FF5A00] text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
              MCX
            </div>
            <div className="min-w-0">
              <h2
                id="mcx-checkout-title"
                className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white truncate"
              >
                Checkout Seguro · Multicaixa Express
              </h2>
              <p className="text-xs text-[#525866] dark:text-[#89CFF0] truncate">
                Garantia SafeTicket · Pagamento protegido via rede EMIS
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de pagamento"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#525866] dark:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] hover:text-[#0A0A0C] dark:hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6 sm:p-8">
          {/* STAGE 1: Form + Summary + Coupon */}
          {!tx && (
            <form
              onSubmit={handleInitiate}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              <div className="lg:col-span-7 space-y-6">
                {/* Payment Method Switcher */}
                <div className="space-y-2.5">
                  <span className="block text-sm font-semibold text-[#0A0A0C] dark:text-white">
                    Escolha o método Multicaixa
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setMethod('mcx_express')}
                      className={`p-4 rounded-xl border text-left transition-colors ${
                        method === 'mcx_express'
                          ? 'border-[#FF5A00] bg-[#FFF5EE] dark:bg-[#FF5A00]/10'
                          : 'border-[#DCEBF6] dark:border-[#262A35] bg-white dark:bg-[#16181F] hover:border-[#89CFF0]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0A0C] dark:text-white">
                        <Smartphone className="w-4 h-4 text-[#FF5A00]" />
                        <span>MCX Express (App)</span>
                      </div>
                      <p className="mt-1 text-xs text-[#525866] dark:text-[#94A3B8]">
                        Notificação directa no telemóvel. Confirmação imediata em até 90 segundos.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMethod('mcx_reference')}
                      className={`p-4 rounded-xl border text-left transition-colors ${
                        method === 'mcx_reference'
                          ? 'border-[#FF5A00] bg-[#FFF5EE] dark:bg-[#FF5A00]/10'
                          : 'border-[#DCEBF6] dark:border-[#262A35] bg-white dark:bg-[#16181F] hover:border-[#89CFF0]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0A0C] dark:text-white">
                        <Hash className="w-4 h-4 text-[#FF5A00]" />
                        <span>Referência Multicaixa</span>
                      </div>
                      <p className="mt-1 text-xs text-[#525866] dark:text-[#94A3B8]">
                        Entidade e Referência válida por 48h para pagar no App ou ATM.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Buyer Fields */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                    Dados do comprador e telemóvel MCX
                  </h3>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="buyer-name"
                      className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                    >
                      Nome completo
                    </label>
                    <input
                      id="buyer-name"
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Ex.: Nádia Mateus"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="buyer-email"
                        className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                      >
                        E-mail para receber o bilhete
                      </label>
                      <input
                        id="buyer-email"
                        type="email"
                        required
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder="nadia@exemplo.ao"
                        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="buyer-phone"
                          className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                        >
                          Telemóvel Multicaixa Express
                        </label>
                        {operatorHint && (
                          <span className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
                            {operatorHint}
                          </span>
                        )}
                      </div>
                      <div className="flex">
                        <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#16181F] font-mono text-sm text-[#475569] dark:text-[#89CFF0] shrink-0">
                          +244
                        </span>
                        <input
                          id="buyer-phone"
                          type="tel"
                          inputMode="numeric"
                          required
                          value={buyerPhone}
                          onChange={(e) =>
                            setBuyerPhone(formatAngolaPhone(e.target.value))
                          }
                          placeholder="923 456 789"
                          className="w-full px-3.5 py-2.5 min-h-[44px] rounded-r-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] font-mono text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00] tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Promo Coupon Field */}
                <div className="space-y-2 pt-2 border-t border-[#E2EAF0] dark:border-[#242834]">
                  <label
                    htmlFor="promo-coupon"
                    className="flex items-center gap-1.5 text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#FF5A00]" />
                    <span>Cupão de desconto (opcional — ex.: BUYTICKET10)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo-coupon"
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Introduza o código do cupão"
                      className="flex-1 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#0A0A0C] font-mono text-xs uppercase text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A00]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="px-4 py-2 min-h-[40px] rounded-xl border border-[#0A0A0C] dark:border-[#89CFF0] bg-white dark:bg-transparent text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:bg-[#0A0A0C] hover:text-white dark:hover:bg-[#89CFF0] dark:hover:text-[#0A0A0C] transition-colors whitespace-nowrap"
                    >
                      Aplicar
                    </button>
                  </div>
                  {couponMessage && (
                    <p
                      className={`text-xs ${
                        appliedCoupon
                          ? 'text-[#0284C7] dark:text-[#89CFF0] font-medium'
                          : 'text-[#DC2626]'
                      }`}
                    >
                      {couponMessage}
                    </p>
                  )}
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
                  disabled={submitting || items.length === 0}
                  className="w-full py-3.5 px-5 min-h-[48px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] focus-visible:ring-offset-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>A iniciar transacção EMIS...</span>
                    </>
                  ) : method === 'mcx_express' ? (
                    <span>Enviar notificação MCX Express ({formatKz(totalKz)})</span>
                  ) : (
                    <span>Gerar Referência Multicaixa ({formatKz(totalKz)})</span>
                  )}
                </button>
              </div>

              {/* Right Column: Summary */}
              <div className="lg:col-span-5 bg-[#EFF8FE] dark:bg-[#161922] border border-[#CFE7F7] dark:border-[#262A35] rounded-xl p-5 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <h3 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
                    Resumo do pedido
                  </h3>
                  <ul className="divide-y divide-[#DCEBF6] dark:divide-[#242834]">
                    {items.map((item) => (
                      <li
                        key={`${item.eventId}-${item.tierId}-${item.resaleListingId || 'official'}`}
                        className="py-3 first:pt-0 flex justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#0A0A0C] dark:text-white truncate">
                            {item.eventTitle}
                          </p>
                          <p className="text-xs text-[#525866] dark:text-[#94A3B8]">
                            {item.quantity}x {item.tierName}
                          </p>
                          {item.source === 'resale' && item.sellerName && (
                            <p className="text-xs text-[#0284C7] dark:text-[#89CFF0]">
                              De fã para fã · Vendedor: {item.sellerName}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-sm font-medium text-[#0A0A0C] dark:text-white tabular-nums shrink-0">
                          {formatKz(item.unitPriceKz * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4">
                  {hasResaleItem && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-[#0A0A0C] border border-[#BAE6FD] dark:border-[#243242] text-xs text-[#0369A1] dark:text-[#89CFF0] flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>Custódia SafeTicket activa:</strong> o valor pago fica retido na plataforma e só é libertado ao vendedor após o evento.
                      </span>
                    </div>
                  )}

                  <div className="border-t border-[#DCEBF6] dark:border-[#242834] pt-4 space-y-2 text-sm">
                    <div className="flex justify-between text-[#525866] dark:text-[#94A3B8]">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">
                        {formatKz(subtotalKz)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#525866] dark:text-[#94A3B8]">
                      <span>Taxa SafeTicket & emissão (5%)</span>
                      <span className="font-mono tabular-nums">
                        {formatKz(serviceFeeKz)}
                      </span>
                    </div>
                    {discountKz > 0 && (
                      <div className="flex justify-between text-[#0284C7] dark:text-[#89CFF0] font-medium">
                        <span>Desconto ({appliedCoupon})</span>
                        <span className="font-mono tabular-nums">
                          -{formatKz(discountKz)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-[#DCEBF6] dark:border-[#242834] text-base font-bold text-[#0A0A0C] dark:text-white">
                      <span>Total a pagar</span>
                      <span className="font-mono tabular-nums">
                        {formatKz(totalKz)}
                      </span>
                    </div>
                    <p className="pt-2 text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Transacção protegida via Gateway EMIS (GPO)</span>
                    </p>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* STAGE 2: PENDING AUTHORIZATION */}
          {tx && tx.status === 'PENDING' && (
            <div className="space-y-6">
              {tx.frameUrl ? (
                <div className="space-y-4">
                  <p className="text-sm text-[#525866] dark:text-[#94A3B8]">
                    Conclua a autorização segura na janela oficial do Gateway de Pagamentos Online EMIS abaixo.
                  </p>
                  <iframe
                    src={tx.frameUrl}
                    title="EMIS Multicaixa Express WebFrame"
                    sandbox="allow-scripts allow-forms allow-same-origin"
                    className="w-full h-[520px] rounded-xl border border-[#CFE7F7] dark:border-[#242834] bg-white"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left: Awaiting authorization */}
                  <div className="lg:col-span-6 space-y-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#FF5A00]">
                        <Clock className="w-4 h-4" />
                        <span>
                          {tx.method === 'mcx_express'
                            ? 'Aguardando confirmação no telemóvel'
                            : 'Referência Multicaixa emitida — aguarda pagamento'}
                        </span>
                      </div>
                      <h3 className="font-display text-2xl font-bold text-[#0A0A0C] dark:text-white">
                        {tx.method === 'mcx_express'
                          ? 'Confirme na aplicação Multicaixa Express'
                          : 'Efectue o pagamento por referência'}
                      </h3>
                      <p className="text-sm text-[#525866] dark:text-[#94A3B8]">
                        {tx.method === 'mcx_express'
                          ? `Enviámos um pedido de autorização para ${tx.phoneMasked}. Abra o Multicaixa Express e valide com o seu PIN.`
                          : 'Aceda ao Multicaixa Express (Pagamentos por Referência) ou a qualquer Caixa Automático Multicaixa com os dados abaixo.'}
                      </p>
                    </div>

                    {tx.method === 'mcx_express' && (
                      <div className="p-4 rounded-xl bg-[#EFF8FE] dark:bg-[#161922] border border-[#CFE7F7] dark:border-[#242834] flex items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-[#525866] dark:text-[#94A3B8]">
                            Tempo restante para confirmar
                          </p>
                          <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
                            {formatCountdown(secondsLeft)}
                          </p>
                        </div>
                        <Loader2 className="w-6 h-6 text-[#FF5A00] animate-spin shrink-0" />
                      </div>
                    )}

                    <div className="border border-[#DCEBF6] dark:border-[#242834] rounded-xl divide-y divide-[#E2EAF0] dark:divide-[#242834] text-sm">
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-[#525866] dark:text-[#94A3B8]">Pedido</span>
                        <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                          {tx.orderId}
                        </span>
                      </div>

                      {tx.method === 'mcx_reference' && (
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <span className="text-[#525866] dark:text-[#94A3B8]">
                            Entidade
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                              {tx.entityCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy('entidade', tx.entityCode)}
                              className="p-1 text-[#525866] dark:text-[#89CFF0] hover:text-[#FF5A00]"
                              aria-label="Copiar entidade"
                            >
                              {copiedField === 'entidade' ? (
                                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-[#525866] dark:text-[#94A3B8]">
                          Referência MCX
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                            {tx.mcxReference}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy('referencia', tx.mcxReference.replace(/\s/g, ''))
                            }
                            className="p-1 text-[#525866] dark:text-[#89CFF0] hover:text-[#FF5A00]"
                            aria-label="Copiar referência"
                          >
                            {copiedField === 'referencia' ? (
                              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-[#525866] dark:text-[#94A3B8]">
                          Montante exacto
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums">
                            {formatKz(tx.amountKz)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy('montante', String(tx.amountKz))}
                            className="p-1 text-[#525866] dark:text-[#89CFF0] hover:text-[#FF5A00]"
                            aria-label="Copiar montante"
                          >
                            {copiedField === 'montante' ? (
                              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Sandbox MCX Mobile Approval Panel */}
                  <div className="lg:col-span-6 bg-[#0A0A0C] text-white rounded-2xl p-6 space-y-5 border border-[#262A35]">
                    <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div>
                        <p className="text-xs text-[#89CFF0]">
                          Ambiente de testes EMIS Sandbox
                        </p>
                        <p className="font-display text-base font-semibold tracking-wide">
                          Notificação Multicaixa Express
                        </p>
                      </div>
                      <span className="font-mono text-xs text-[#FF5A00] font-semibold">
                        MCX Express
                      </span>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">Comerciante</span>
                        <span className="font-medium">realiza.ao SafeTicket</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">Telemóvel</span>
                        <span className="font-mono tabular-nums">{tx.phoneMasked}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">Valor a debitar</span>
                        <span className="font-mono text-base font-bold text-[#89CFF0] tabular-nums">
                          {formatKz(tx.amountKz)}
                        </span>
                      </div>
                    </div>

                    {tx.method === 'mcx_express' && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="sandbox-pin"
                          className="block text-xs text-[#CBD5E1]"
                        >
                          PIN Multicaixa Express (6 dígitos para teste)
                        </label>
                        <input
                          id="sandbox-pin"
                          type="password"
                          maxLength={6}
                          inputMode="numeric"
                          value={sandboxPin}
                          onChange={(e) =>
                            setSandboxPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#161922] border border-white/15 font-mono text-center text-base tracking-[0.35em] text-white focus:outline-none focus:border-[#89CFF0]"
                        />
                      </div>
                    )}

                    {formError && (
                      <p className="text-xs text-[#FCA5A5]">{formError}</p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={sandboxBusy}
                        onClick={() => handleSandboxDecision('approve')}
                        className="py-3 px-4 min-h-[44px] rounded-xl bg-[#FF5A00] text-white text-sm font-bold hover:bg-[#E04E00] disabled:opacity-60 transition-colors"
                      >
                        {sandboxBusy
                          ? 'A confirmar...'
                          : tx.method === 'mcx_express'
                            ? 'Autorizar Pagamento'
                            : 'Simular Liquidação'}
                      </button>

                      <button
                        type="button"
                        disabled={sandboxBusy}
                        onClick={() => handleSandboxDecision('decline')}
                        className="py-3 px-4 min-h-[44px] rounded-xl bg-white/10 text-white text-sm font-medium hover:bg-white/15 disabled:opacity-60 transition-colors"
                      >
                        Recusar / Cancelar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE 3A: AUTHORIZED RECEIPT */}
          {tx && tx.status === 'AUTHORIZED' && (
            <div className="max-w-2xl mx-auto py-4 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-[#EFF8FE] dark:bg-[#162535] text-[#0284C7] dark:text-[#89CFF0] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
                  Pagamento Multicaixa Express confirmado · Protegido por SafeTicket
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#0A0A0C] dark:text-white">
                  Pedido {tx.orderId} aprovado
                </h3>
                <p className="text-sm text-[#525866] dark:text-[#94A3B8]">
                  Os seus {tx.tickets?.length || 0} bilhetes digitais já foram emitidos com código QR único e guardados na sua carteira.
                </p>
              </div>

              <div className="bg-[#EFF8FE] dark:bg-[#161922] border border-[#CFE7F7] dark:border-[#242834] rounded-xl divide-y divide-[#DCEBF6] dark:divide-[#242834] text-sm">
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[#525866] dark:text-[#94A3B8]">Titular</span>
                  <span className="font-medium text-[#0A0A0C] dark:text-white">
                    {buyerName}
                  </span>
                </div>
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[#525866] dark:text-[#94A3B8]">
                    Referência EMIS / MCX
                  </span>
                  <span className="font-mono font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                    {tx.mcxReference}
                  </span>
                </div>
                {tx.discountKz > 0 && (
                  <div className="px-5 py-3 flex justify-between text-[#0284C7] dark:text-[#89CFF0]">
                    <span>Desconto aplicado ({tx.couponCode})</span>
                    <span className="font-mono font-semibold tabular-nums">
                      -{formatKz(tx.discountKz)}
                    </span>
                  </div>
                )}
                <div className="px-5 py-3 flex justify-between">
                  <span className="text-[#525866] dark:text-[#94A3B8]">Total pago</span>
                  <span className="font-mono font-bold text-[#FF5A00] tabular-nums">
                    {formatKz(tx.amountKz)}
                  </span>
                </div>
                {tx.tickets && tx.tickets.length > 0 && (
                  <div className="px-5 py-3 space-y-1.5">
                    <span className="block text-xs text-[#525866] dark:text-[#94A3B8]">
                      Códigos emitidos
                    </span>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0]">
                      {tx.tickets.map((t) => (
                        <span key={t.id}>{t.code}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToTickets();
                  }}
                  className="px-6 py-3 min-h-[44px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors whitespace-nowrap"
                >
                  Ver meus bilhetes e QR Codes
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-3 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-transparent text-[#0A0A0C] dark:text-white text-sm font-medium hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] transition-colors whitespace-nowrap"
                >
                  Voltar aos eventos
                </button>
              </div>
            </div>
          )}

          {/* STAGE 3B: DECLINED OR EXPIRED */}
          {tx && (tx.status === 'DECLINED' || tx.status === 'EXPIRED') && (
            <div className="max-w-lg mx-auto py-6 text-center space-y-5">
              <div className="w-12 h-12 rounded-full bg-[#FEE2E2] dark:bg-[#2A1215] text-[#DC2626] flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-bold text-[#0A0A0C] dark:text-white">
                  {tx.status === 'EXPIRED'
                    ? 'Tempo de confirmação expirado'
                    : 'Pagamento não autorizado'}
                </h3>
                <p className="text-sm text-[#525866] dark:text-[#94A3B8]">
                  {tx.declineReason ||
                    'A transacção Multicaixa Express não foi concluída. Nenhum valor foi debitado.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTx(null);
                    setFormError(null);
                  }}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors"
                >
                  Tentar novamente
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl border border-[#CFE7F7] dark:border-[#2A2E38] text-[#0A0A0C] dark:text-white text-sm font-medium hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] transition-colors"
                >
                  Fechar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
