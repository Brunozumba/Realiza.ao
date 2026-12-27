import { Minus, Plus, ShieldCheck, ShoppingCart, Trash2, X } from 'lucide-react';
import type { CartItem } from '../types';
import { formatKz } from '../utils/format';
import { EventImage } from './EventImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (
    eventId: string,
    tierId: string,
    delta: number,
    resaleListingId?: string
  ) => void;
  onRemoveItem: (
    eventId: string,
    tierId: string,
    resaleListingId?: string
  ) => void;
  onProceedToCheckout: () => void;
}

const SERVICE_FEE_RATE = 0.05;

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotalKz = items.reduce(
    (sum, item) => sum + item.unitPriceKz * item.quantity,
    0
  );
  const serviceFeeKz = Math.round(subtotalKz * SERVICE_FEE_RATE);
  const totalKz = subtotalKz + serviceFeeKz;
  const totalTickets = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <button
        type="button"
        aria-label="Fechar carrinho"
        onClick={onClose}
        className="flex-1 cursor-default"
      />

      <div className="w-full max-w-md bg-white dark:bg-[#111318] h-full border-l border-[#E2EAF0] dark:border-[#242834] flex flex-col text-[#0A0A0C] dark:text-white">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E2EAF0] dark:border-[#242834] flex items-center justify-between gap-4">
          <div>
            <h2
              id="cart-drawer-title"
              className="font-display text-xl font-bold text-[#0A0A0C] dark:text-white"
            >
              Carrinho de bilhetes
            </h2>
            <p className="text-xs text-[#525866] dark:text-[#94A3B8] tabular-nums">
              {totalTickets}{' '}
              {totalTickets === 1 ? 'bilhete seleccionado' : 'bilhetes seleccionados'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#525866] dark:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#1C1F28] hover:text-[#0A0A0C] dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <ShoppingCart
                className="w-8 h-8 text-[#89CFF0]"
                strokeWidth={1.5}
              />
              <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-white">
                O seu carrinho está vazio
              </p>
              <p className="text-sm text-[#525866] dark:text-[#94A3B8] max-w-[28ch]">
                Escolha anúncios de fãs verificados ou lotes oficiais para pagar com protecção SafeTicket e Multicaixa Express.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2EAF0] dark:divide-[#242834]">
              {items.map((item) => (
                <li
                  key={`${item.eventId}-${item.tierId}-${item.resaleListingId || 'official'}`}
                  className="py-4 first:pt-0 flex gap-4"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#EFF8FE] dark:bg-[#1C1F28] shrink-0">
                    <EventImage
                      src={item.eventImageUrl}
                      alt={item.eventTitle}
                      title={item.eventTitle}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0A0A0C] dark:text-white truncate">
                          {item.eventTitle}
                        </p>
                        <p className="text-xs text-[#525866] dark:text-[#94A3B8] truncate">
                          {item.tierName}
                        </p>
                        {item.source === 'resale' && item.sellerName ? (
                          <p className="text-xs text-[#0284C7] dark:text-[#89CFF0] truncate">
                            De fã para fã · {item.sellerName}
                          </p>
                        ) : (
                          <p className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
                            {item.eventDate}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveItem(
                            item.eventId,
                            item.tierId,
                            item.resaleListingId
                          )
                        }
                        aria-label={`Remover ${item.tierName}`}
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex items-center border border-[#CFE7F7] dark:border-[#2A2E38] rounded-full bg-white dark:bg-[#0A0A0C]">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.eventId,
                              item.tierId,
                              -1,
                              item.resaleListingId
                            )
                          }
                          aria-label="Diminuir quantidade"
                          className="w-8 h-8 flex items-center justify-center text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] rounded-l-full"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.eventId,
                              item.tierId,
                              1,
                              item.resaleListingId
                            )
                          }
                          aria-label="Aumentar quantidade"
                          className="w-8 h-8 flex items-center justify-center text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#1E222D] rounded-r-full"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="font-mono text-sm font-semibold text-[#0A0A0C] dark:text-[#89CFF0] tabular-nums">
                        {formatKz(item.unitPriceKz * item.quantity)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E2EAF0] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#0A0A0C] space-y-4">
            <div className="flex items-center gap-2 text-xs text-[#0284C7] dark:text-[#89CFF0] font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Compra protegida pela Garantia SafeTicket</span>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#525866] dark:text-[#94A3B8]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatKz(subtotalKz)}</span>
              </div>
              <div className="flex justify-between text-[#525866] dark:text-[#94A3B8]">
                <span>Taxa SafeTicket e emissão (5%)</span>
                <span className="font-mono tabular-nums">
                  {formatKz(serviceFeeKz)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#CFE7F7] dark:border-[#242834] text-base font-bold text-[#0A0A0C] dark:text-white">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatKz(totalKz)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3.5 px-4 min-h-[48px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] focus-visible:ring-offset-2"
            >
              Continuar para Multicaixa Express
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
