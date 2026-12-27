import type { PromoCampaign } from '../types';

export const INITIAL_PROMO_CAMPAIGNS: PromoCampaign[] = [
  {
    id: 'cmp-user-panel-banner',
    title: 'Use o cupão BUYTICKET10 e ganhe 10% OFF nos próximos eventos em Luanda',
    subtitle: 'Válido para pagamentos instantâneos via Multicaixa Express e revenda SafeTicket.',
    ctaLabel: 'Ver Festival Baía',
    targetEventId: 'evt-sons-da-baia',
    imageUrl: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
    kind: 'banner',
    targetScreen: 'user_dashboard',
    behavior: 'stretch',
    accentTone: 'dark',
    autoHideSeconds: 0,
    active: true,
    createdAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'cmp-home-popup-demo',
    title: 'Novos lotes VIP libertados para o Festival Sons da Baía',
    subtitle: 'Active esta campanha no Painel Admin para exibir o popup promocional na tela inicial.',
    ctaLabel: 'Explorar bilhetes',
    targetEventId: 'evt-sons-da-baia',
    imageUrl: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
    kind: 'popup',
    targetScreen: 'home',
    behavior: 'zoom',
    accentTone: 'orange',
    autoHideSeconds: 0,
    active: false,
    createdAt: '2026-12-21T12:00:00.000Z',
  },
];
