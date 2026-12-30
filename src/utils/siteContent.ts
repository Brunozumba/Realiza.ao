import type { SiteContentMap } from '../types.ts';

export interface SiteContentFieldMeta {
  key: string;
  page: 'home' | 'agenda' | 'ofertas' | 'como-funciona' | 'global';
  pageLabel: string;
  label: string;
  multiline?: boolean;
  defaultValue: string;
}

export const SITE_CONTENT_FIELDS: SiteContentFieldMeta[] = [
  // Global / Header / Footer
  {
    key: 'global_announcement_text',
    page: 'global',
    pageLabel: 'Global & Rodapé',
    label: 'Texto da barra de anúncio global (deixe vazio para ocultar)',
    defaultValue: '',
  },
  {
    key: 'global_announcement_cta',
    page: 'global',
    pageLabel: 'Global & Rodapé',
    label: 'Texto do botão CTA na barra global',
    defaultValue: 'Explorar eventos',
  },
  {
    key: 'footer_copyright',
    page: 'global',
    pageLabel: 'Global & Rodapé',
    label: 'Texto de direitos de autor no rodapé',
    defaultValue: '© 2026 realiza.ao Bilheteira Digital',
  },
  {
    key: 'footer_payment_note',
    page: 'global',
    pageLabel: 'Global & Rodapé',
    label: 'Nota de pagamentos no rodapé',
    defaultValue: 'Pagamentos Multicaixa Express (EMIS)',
  },

  // Página Inicial (Storefront)
  {
    key: 'home_search_placeholder',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Placeholder da barra de pesquisa principal',
    defaultValue: 'Concertos, festivais, Girabola, teatro, conferências...',
  },
  {
    key: 'home_events_title',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Título da secção principal de eventos',
    defaultValue: 'Eventos em cartaz em Angola',
  },
  {
    key: 'home_events_subtitle',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Subtítulo da secção principal de eventos',
    defaultValue:
      'Bilheteira oficial com QR Code anti-clonagem e pagamento instantâneo Multicaixa Express.',
  },
  {
    key: 'home_deals_title',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Título da secção de ofertas SafeTicket',
    defaultValue: 'Oportunidades verificadas abaixo do valor oficial',
  },
  {
    key: 'home_cta_title',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Título do bloco CTA de revenda / organização',
    defaultValue: 'Tem um bilhete que não vai usar ou quer vender para o seu evento?',
  },
  {
    key: 'home_cta_subtitle',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Descrição do bloco CTA na página inicial',
    multiline: true,
    defaultValue:
      'Publique bilhetes com Garantia SafeTicket e pagamento protegido em custódia ou crie a bilheteira digital completa do seu espectáculo.',
  },
  {
    key: 'home_cta_button',
    page: 'home',
    pageLabel: 'Página Inicial',
    label: 'Texto do botão CTA na página inicial',
    defaultValue: 'Vender ou criar bilhetes',
  },

  // Agenda
  {
    key: 'agenda_title',
    page: 'agenda',
    pageLabel: 'Página Agenda',
    label: 'Título principal da página Agenda',
    defaultValue: 'Agenda de Eventos em Angola',
  },
  {
    key: 'agenda_subtitle',
    page: 'agenda',
    pageLabel: 'Página Agenda',
    label: 'Subtítulo da página Agenda',
    multiline: true,
    defaultValue:
      'Filtre por cidade e categoria para planear concertos, festivais, jogos e conferências nos próximos meses.',
  },

  // Ofertas
  {
    key: 'ofertas_title',
    page: 'ofertas',
    pageLabel: 'Página Ofertas',
    label: 'Título principal da página Ofertas',
    defaultValue: 'Ofertas & Revenda Verificada SafeTicket',
  },
  {
    key: 'ofertas_subtitle',
    page: 'ofertas',
    pageLabel: 'Página Ofertas',
    label: 'Subtítulo da página Ofertas',
    multiline: true,
    defaultValue:
      'Bilhetes verificados com novo QR Code criptográfico, transferência instantânea e custódia protegida até ao dia do evento.',
  },
  {
    key: 'ofertas_cta_button',
    page: 'ofertas',
    pageLabel: 'Página Ofertas',
    label: 'Texto do botão CTA da página Ofertas',
    defaultValue: 'Anunciar meu bilhete',
  },

  // Como Funciona
  {
    key: 'how_title',
    page: 'como-funciona',
    pageLabel: 'Página Como Funciona',
    label: 'Título principal da página Como Funciona',
    defaultValue: 'Bilheteira digital segura, do pagamento à portaria',
  },
  {
    key: 'how_subtitle',
    page: 'como-funciona',
    pageLabel: 'Página Como Funciona',
    label: 'Subtítulo da página Como Funciona',
    multiline: true,
    defaultValue:
      'A realiza.ao protege compradores, revendedores e produtores com Multicaixa Express, custódia SafeTicket e validação QR anti-clonagem.',
  },
  {
    key: 'how_cta_button',
    page: 'como-funciona',
    pageLabel: 'Página Como Funciona',
    label: 'Botão principal da página Como Funciona',
    defaultValue: 'Explorar eventos disponíveis',
  },
];

export const DEFAULT_SITE_CONTENT: SiteContentMap = SITE_CONTENT_FIELDS.reduce(
  (acc, field) => {
    acc[field.key] = field.defaultValue;
    return acc;
  },
  {} as SiteContentMap
);

export const VALID_SITE_CONTENT_KEYS = new Set(
  SITE_CONTENT_FIELDS.map((f) => f.key)
);

export function getSiteText(
  content: SiteContentMap | undefined,
  key: string,
  fallback?: string
): string {
  const val = content?.[key];
  if (typeof val === 'string') return val;
  if (fallback !== undefined) return fallback;
  return DEFAULT_SITE_CONTENT[key] ?? '';
}
