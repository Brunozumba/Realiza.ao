import { useState } from 'react';
import { Check, CheckCircle2, Copy, Printer, QrCode, Ticket } from 'lucide-react';
import type { IssuedTicket, OrderRecord, TicketEvent } from '../types';
import { formatDateTimePt, formatKz } from '../utils/format';
import { QrCodeSvg } from './QrCodeSvg';

interface MyTicketsViewProps {
  tickets: IssuedTicket[];
  orders: OrderRecord[];
  events?: TicketEvent[];
  onExploreEvents: () => void;
}

export function MyTicketsView({
  tickets,
  orders,
  events = [],
  onExploreEvents,
}: MyTicketsViewProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'used'>('all');

  const visibleTickets = tickets.filter((t) => {
    if (filterStatus === 'active') return !t.checkedIn;
    if (filterStatus === 'used') return t.checkedIn;
    return true;
  });

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setCopiedCode(null);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-14">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCEBF6] dark:border-[#242834] pb-6 no-print">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0A0A0C] dark:text-[#F8FAFC]">
            Meus Bilhetes
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            Apresente o código QR na entrada do evento. Todos os bilhetes são validados com assinatura criptográfica.
          </p>
        </div>

        {tickets.length > 0 && (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#EFF8FE] dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#242834] rounded-lg">
              {(
                [
                  { id: 'all', label: `Todos (${tickets.length})` },
                  {
                    id: 'active',
                    label: `Válidos (${tickets.filter((t) => !t.checkedIn).length})`,
                  },
                  {
                    id: 'used',
                    label: `Utilizados (${tickets.filter((t) => t.checkedIn).length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    filterStatus === tab.id
                      ? 'bg-[#0A0A0C] text-white dark:bg-[#FF5A00] dark:text-white'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-lg border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] text-xs font-medium text-[#0A0A0C] dark:text-[#F8FAFC] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222E] transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0]" />
              <span>Imprimir</span>
            </button>
          </div>
        )}
      </div>

      {/* Tickets List or Empty State */}
      {tickets.length === 0 ? (
        <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl p-12 text-center space-y-4">
          <Ticket
            className="w-9 h-9 text-[#0284C7] dark:text-[#89CFF0] mx-auto"
            strokeWidth={1.5}
          />
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-[#F8FAFC]">
              Ainda não tem bilhetes emitidos
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md mx-auto">
              Escolha um concerto, festival, conferência ou jogo de futebol e finalize a compra com Multicaixa Express para emitir os seus bilhetes digitais.
            </p>
          </div>
          <button
            type="button"
            onClick={onExploreEvents}
            className="inline-flex items-center px-5 py-2.5 min-h-[44px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors"
          >
            Explorar eventos
          </button>
        </div>
      ) : visibleTickets.length === 0 ? (
        <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl p-10 text-center space-y-2">
          <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]">
            Nenhum bilhete neste filtro
          </p>
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className="text-sm font-medium text-[#FF5A00] hover:underline"
          >
            Mostrar todos os bilhetes
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleTickets.map((ticket) => {
            // Security: QR Code contains ONLY the opaque unique UUID v4 token (never open PII)
            const qrPayload = ticket.qrToken || ticket.code;
            const isUsed = ticket.status === 'USADO' || ticket.checkedIn;
            const matchingEvent = events.find((e) => e.id === ticket.eventId);
            const matchingTier = matchingEvent?.tiers.find(
              (t) =>
                t.id === ticket.tierId ||
                t.name.toLowerCase() === ticket.tierName.toLowerCase() ||
                ticket.tierName.toLowerCase().startsWith(t.name.toLowerCase())
            );
            const passArtwork =
              ticket.ticketBannerUrl ||
              matchingTier?.ticketBannerUrl ||
              matchingEvent?.bannerUrl ||
              matchingEvent?.imageUrl;

            return (
              <article
                key={ticket.id}
                className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl overflow-hidden flex flex-col"
              >
                {passArtwork && (
                  <div className="relative h-28 w-full bg-[#0A0A0C] overflow-hidden border-b border-[#DCEBF6] dark:border-[#242834]">
                    <img
                      src={passArtwork}
                      alt={`Banner do ingresso ${ticket.eventTitle}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-85"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0C]/80 via-[#0A0A0C]/20 to-transparent" />
                    <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between gap-2 text-[11px] font-mono text-white">
                      <span className="truncate font-semibold">
                        {ticket.eventTitle}
                      </span>
                      <span className="text-[#89CFF0] shrink-0">
                        {ticket.tierName}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row flex-1">
                {/* Ticket Main Details */}
                <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-mono text-[#475569] dark:text-[#94A3B8] tabular-nums">
                        Pedido {ticket.orderId}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isUsed
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#16A34A] dark:text-[#4ADE80]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {isUsed
                            ? `USADO${ticket.checkedInAt ? ` · ${formatDateTimePt(ticket.checkedInAt)}` : ''}`
                            : 'VÁLIDO'}
                        </span>
                      </span>
                    </div>

                    <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-[#F8FAFC] leading-snug">
                      {ticket.eventTitle}
                    </h2>

                    <div className="text-sm text-[#475569] dark:text-[#94A3B8] space-y-0.5">
                      <p className="font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]">
                        {ticket.tierName}
                      </p>
                      <p className="tabular-nums">{ticket.eventDate}</p>
                      <p>
                        {ticket.eventVenue} · {ticket.eventCity}
                      </p>
                      {ticket.source === 'resale' && ticket.sellerName && (
                        <p className="text-xs font-medium text-[#0284C7] dark:text-[#89CFF0] pt-0.5">
                          Protecção SafeTicket · Transferência de {ticket.sellerName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#E6F1F8] dark:border-[#242834] grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">Titular</span>
                      <span className="font-medium text-[#0A0A0C] dark:text-[#F8FAFC]">
                        {ticket.holderName}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">
                        Ref. Multicaixa
                      </span>
                      <span className="font-mono font-medium text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums">
                        {ticket.mcxReference}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">
                        Valor do bilhete
                      </span>
                      <span className="font-mono font-semibold text-[#FF5A00] tabular-nums">
                        {formatKz(ticket.unitPriceKz)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">Emissão</span>
                      <span className="font-mono text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums">
                        {formatDateTimePt(ticket.issuedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Perforated QR Stub */}
                <div className="sm:w-52 p-6 bg-[#EFF8FE] dark:bg-[#101217] border-t sm:border-t-0 sm:border-l border-dashed border-[#CFE7F7] dark:border-[#242834] flex flex-col items-center justify-center gap-3 text-center">
                  <div className={`p-2 rounded-xl bg-white shadow-xs ${isUsed ? 'opacity-50 grayscale' : ''}`}>
                    <QrCodeSvg
                      value={qrPayload}
                      size={132}
                      label={`Código QR único anti-clonagem do bilhete ${ticket.code}`}
                    />
                  </div>
                  <div className="space-y-1 w-full">
                    <div className="flex items-center justify-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
                      <span className="font-mono text-xs font-bold text-[#0A0A0C] dark:text-[#F8FAFC] tracking-wider">
                        {ticket.code}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      QR único protegido (sem dados pessoais)
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopy(qrPayload)}
                      className="inline-flex items-center justify-center gap-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#FF5A00] dark:hover:text-[#89CFF0] transition-colors no-print"
                    >
                      {copiedCode === qrPayload ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
                          <span className="text-[#0284C7] dark:text-[#89CFF0]">Token copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar código QR</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Orders Payment History Table */}
      {orders.length > 0 && (
        <section className="space-y-4 no-print">
          <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-[#F8FAFC]">
            Histórico de pagamentos Multicaixa Express
          </h2>

          <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#DCEBF6] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  <th className="py-3 px-4">Pedido</th>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Método</th>
                  <th className="py-3 px-4">Referência MCX</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Montante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6F1F8] dark:divide-[#242834]">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="hover:bg-[#F5FAFE] dark:hover:bg-[#1A1D26] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums whitespace-nowrap">
                      {order.id}
                    </td>
                    <td className="py-3 px-4 text-[#475569] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {formatDateTimePt(order.paidAt || order.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-[#0A0A0C] dark:text-[#F8FAFC] whitespace-nowrap">
                      {order.method === 'mcx_express'
                        ? 'MCX Express (App)'
                        : 'Referência Multicaixa'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#475569] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {order.mcxReference}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-[#0284C7] dark:text-[#89CFF0]">
                        Autorizado
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#FF5A00] tabular-nums whitespace-nowrap">
                      {formatKz(order.totalKz)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
