import type {
  EventSalesConfig,
  TicketEvent,
  TicketTier,
  TierStockStatus,
} from '../types.ts';

export const DEFAULT_EVENT_SALES_CONFIG: EventSalesConfig = {
  limite_alerta_escassez: 10,
  scarcityUnit: 'units',
  mostrar_quantidade_exata: true,
  texto_cta_escassez: 'Restam apenas {X} bilhetes! Garanta o seu agora.',
  acao_quando_esgotado: 'WAITLIST',
  whatsappContact: '923456789',
  contactLabel: 'Falar com a produção no WhatsApp',
};

export function resolveEventSalesConfig(event?: TicketEvent | null): EventSalesConfig {
  const cfg = event?.salesConfig;
  if (!cfg) return { ...DEFAULT_EVENT_SALES_CONFIG };
  return {
    limite_alerta_escassez:
      typeof cfg.limite_alerta_escassez === 'number' && cfg.limite_alerta_escassez >= 1
        ? Math.round(cfg.limite_alerta_escassez)
        : DEFAULT_EVENT_SALES_CONFIG.limite_alerta_escassez,
    scarcityUnit: cfg.scarcityUnit === 'percent' ? 'percent' : 'units',
    mostrar_quantidade_exata: cfg.mostrar_quantidade_exata !== false,
    texto_cta_escassez:
      (cfg.texto_cta_escassez || '').trim() ||
      DEFAULT_EVENT_SALES_CONFIG.texto_cta_escassez,
    acao_quando_esgotado:
      cfg.acao_quando_esgotado === 'SOLD_OUT_ONLY' ||
      cfg.acao_quando_esgotado === 'WHATSAPP_CONTACT' ||
      cfg.acao_quando_esgotado === 'WAITLIST'
        ? cfg.acao_quando_esgotado
        : 'WAITLIST',
    whatsappContact: cfg.whatsappContact || DEFAULT_EVENT_SALES_CONFIG.whatsappContact,
    contactLabel: cfg.contactLabel || DEFAULT_EVENT_SALES_CONFIG.contactLabel,
  };
}

export interface NormalizedTierStock {
  quantidade_total: number;
  quantidade_vendida: number;
  quantidade_reservada: number;
  disponiveis: number;
  status: TierStockStatus;
}

export function getTierStock(tier: TicketTier): NormalizedTierStock {
  const total = Math.max(
    0,
    Math.round(
      typeof tier.quantidade_total === 'number' ? tier.quantidade_total : tier.capacity
    )
  );
  const sold = Math.max(
    0,
    Math.round(
      typeof tier.quantidade_vendida === 'number' ? tier.quantidade_vendida : tier.sold
    )
  );
  const reserved = Math.max(0, Math.round(tier.quantidade_reservada || 0));
  const disponiveis = Math.max(0, total - sold - reserved);

  let status: TierStockStatus;
  if (tier.status === 'PAUSADO') {
    status = 'PAUSADO';
  } else if (sold >= total || disponiveis === 0) {
    status = 'ESGOTADO';
  } else {
    status = 'ATIVO';
  }

  return {
    quantidade_total: total,
    quantidade_vendida: sold,
    quantidade_reservada: reserved,
    disponiveis,
    status,
  };
}

export function isTierInScarcity(
  stock: NormalizedTierStock,
  config: EventSalesConfig
): boolean {
  if (stock.status !== 'ATIVO' || stock.disponiveis <= 0) return false;
  if (config.scarcityUnit === 'percent') {
    if (stock.quantidade_total <= 0) return false;
    const pctRemaining = (stock.disponiveis / stock.quantidade_total) * 100;
    return pctRemaining <= config.limite_alerta_escassez;
  }
  return stock.disponiveis <= config.limite_alerta_escassez;
}

export function formatScarcityMessage(
  disponiveis: number,
  config: EventSalesConfig
): string {
  if (!config.mostrar_quantidade_exata) {
    const generic = config.texto_cta_escassez
      .replace(/\{X\}/gi, 'últimos')
      .replace(/\bapenas\s+últimos\b/gi, 'os últimos');
    if (generic !== config.texto_cta_escassez) {
      return generic;
    }
    return 'Últimos bilhetes disponíveis! Garanta já o seu lugar.';
  }

  if (/\{X\}/i.test(config.texto_cta_escassez)) {
    return config.texto_cta_escassez.replace(/\{X\}/gi, String(disponiveis));
  }
  return `${config.texto_cta_escassez} (${disponiveis} ${
    disponiveis === 1 ? 'restante' : 'restantes'
  })`;
}

export function buildSafeWhatsAppUrl(rawPhone: string | undefined, eventTitle: string): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 9) return null;
  const fullDigits = digits.startsWith('244') ? digits : `244${digits.slice(-9)}`;
  const msg = encodeURIComponent(
    `Olá! Gostaria de saber se há libertação de novos bilhetes para "${eventTitle}" na realiza.ao.`
  );
  return `https://wa.me/${fullDigits}?text=${msg}`;
}
