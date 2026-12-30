import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Info,
  Menu,
  Moon,
  ShoppingCart,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { AuthUser, SystemNotification } from '../types';
import { formatDateTimePt } from '../utils/format';
import { BrandMark } from './BrandMark';

export type AppSection =
  | 'eventos'
  | 'agenda'
  | 'ofertas'
  | 'como-funciona'
  | 'conta'
  | 'admin';

interface NavbarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  cartCount: number;
  onOpenCart: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  currentUser: AuthUser | null;
  onOpenUserAuth: () => void;
  notifications: SystemNotification[];
  onMarkNotificationRead: (id: string) => void;
}

// Public menu items visible and accessible to every visitor (zero admin links)
const PUBLIC_NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'eventos', label: 'Eventos' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'ofertas', label: 'Ofertas' },
  { id: 'como-funciona', label: 'Como Funciona' },
];

function getSafeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

export function Navbar({
  activeSection,
  onNavigate,
  cartCount,
  onOpenCart,
  theme,
  onToggleTheme,
  currentUser,
  onOpenUserAuth,
  notifications,
  onMarkNotificationRead,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [localReadIds, setLocalReadIds] = useState<string[]>([]);

  const handleNavClick = (section: AppSection) => {
    onNavigate(section);
    setMobileOpen(false);
    setNotifOpen(false);
  };

  const firstName = currentUser ? currentUser.name.split(' ')[0] : '';

  const isRead = (n: SystemNotification) =>
    localReadIds.includes(n.id) ||
    (currentUser ? n.readByUserIds.includes(currentUser.id) : false);

  const unreadCount = notifications.filter((n) => !isRead(n)).length;

  const handleMarkRead = (n: SystemNotification) => {
    if (!localReadIds.includes(n.id)) {
      setLocalReadIds((prev) => [...prev, n.id]);
    }
    onMarkNotificationRead(n.id);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0A0A0C]/95 backdrop-blur-md border-b border-[#EBEBEB] dark:border-[#24262D] no-print transition-colors duration-150">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark realiza.ao */}
        <button
          type="button"
          onClick={() => handleNavClick('eventos')}
          className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-[#FF5A00] hover:text-[#E04E00] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] rounded-sm"
        >
          <BrandMark className="w-7 h-7 shrink-0" />
          <span>
            realiza<span className="text-[#0A0A0C] dark:text-[#89CFF0]">.ao</span>
          </span>
        </button>

        {/* Zone 2: Clean public visitor navigation links */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7 text-[13px] font-medium"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative h-14 inline-flex items-center transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] rounded-sm ${
                  isActive
                    ? 'text-[#0A0A0C] dark:text-white font-semibold'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:text-[#0A0A0C] dark:hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#FF5A00]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme + Notifications + User Panel/Login + Carrinho */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'
            }
            title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#D4E6F1] dark:border-[#2A2D36] bg-[#EFF8FE] dark:bg-[#16181F] text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#89CFF0] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={2} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={2} />
            )}
          </button>

          {/* Notifications Bell */}
          {(notifications.length > 0 || currentUser) && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notificações realiza.ao"
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#D4E6F1] dark:border-[#2A2D36] bg-white dark:bg-[#16181F] text-[#0A0A0C] dark:text-white hover:border-[#FF5A00] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF5A00] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Caixa de notificações"
                  className="absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E2EAF0] dark:border-[#242834] bg-white dark:bg-[#13161E] shadow-2xl overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-[#E8EDF2] dark:border-[#232734] flex items-center justify-between gap-2">
                    <p className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                      Notificações ({notifications.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Fechar notificações"
                      className="w-7 h-7 rounded-full hover:bg-[#F1F5F9] dark:hover:bg-[#1E222E] flex items-center justify-center text-[#64748B]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Sem novas notificações neste momento.
                    </div>
                  ) : (
                    <div className="max-h-[360px] overflow-y-auto divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                      {notifications.map((n) => {
                        const read = isRead(n);
                        const safeCta = getSafeExternalUrl(n.ctaUrl);
                        return (
                          <div
                            key={n.id}
                            className={`p-3.5 space-y-1.5 transition-colors ${
                              read
                                ? 'bg-white dark:bg-[#13161E]'
                                : 'bg-[#EFF8FE]/55 dark:bg-[#181D2B]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                                {n.type === 'urgent' || n.type === 'warning' ? (
                                  <AlertTriangle
                                    className={`w-3.5 h-3.5 ${
                                      n.type === 'urgent'
                                        ? 'text-[#DC2626]'
                                        : 'text-[#D97706]'
                                    }`}
                                  />
                                ) : n.type === 'promo' ? (
                                  <Sparkles className="w-3.5 h-3.5 text-[#FF5A00]" />
                                ) : (
                                  <Info className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
                                )}
                                <span className="text-[#0A0A0C] dark:text-white">
                                  {n.title}
                                </span>
                              </div>
                              {!read && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkRead(n)}
                                  title="Marcar como lida"
                                  className="text-[10px] font-semibold text-[#0284C7] dark:text-[#89CFF0] hover:underline inline-flex items-center gap-0.5 shrink-0"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Lida</span>
                                </button>
                              )}
                            </div>

                            <p className="text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                              {n.message}
                            </p>

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                                {formatDateTimePt(n.createdAt)}
                              </span>
                              {n.ctaLabel && safeCta && (
                                <a
                                  href={safeCta}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => handleMarkRead(n)}
                                  className="text-[11px] font-bold text-[#FF5A00] hover:underline"
                                >
                                  {n.ctaLabel}
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (currentUser) {
                handleNavClick('conta');
              } else {
                onOpenUserAuth();
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full border text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] ${
              activeSection === 'conta'
                ? 'border-[#0A0A0C] dark:border-[#89CFF0] bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C]'
                : 'border-[#D4E6F1] dark:border-[#2A2D36] bg-white dark:bg-[#16181F] text-[#0A0A0C] dark:text-white hover:border-[#0A0A0C] dark:hover:border-[#89CFF0]'
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0 text-[#FF5A00]" strokeWidth={2.2} />
            <span className="max-w-[100px] truncate">
              {currentUser ? firstName : 'Entrar'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-[#FF5A00] text-white text-xs font-semibold hover:bg-[#E04E00] transition-colors duration-150 whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0A0A0C]"
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
            <span className="tabular-nums">
              {cartCount > 0 ? `Carrinho (${cartCount})` : 'Carrinho'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#D4E6F1] dark:border-[#2A2D36] bg-white dark:bg-[#16181F] text-[#0A0A0C] dark:text-white hover:bg-[#EFF8FE] dark:hover:bg-[#1F222B] transition-colors duration-150"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileOpen && (
        <nav
          aria-label="Navegação móvel"
          className="md:hidden border-t border-[#E2EAF0] dark:border-[#24262D] bg-white dark:bg-[#0A0A0C] px-4 py-3 flex flex-col gap-1"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#EFF8FE] dark:bg-[#16181F] text-[#0A0A0C] dark:text-white font-semibold'
                    : 'text-[#525866] dark:text-[#9CA3AF] hover:bg-[#F5F9FC] dark:hover:bg-[#16181F]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              if (currentUser) {
                handleNavClick('conta');
              } else {
                onOpenUserAuth();
              }
            }}
            className="w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold text-[#FF5A00] hover:bg-[#EFF8FE] dark:hover:bg-[#16181F]"
          >
            {currentUser ? `Meu Painel (${currentUser.name})` : 'Entrar / Criar Conta'}
          </button>
        </nav>
      )}
    </header>
  );
}
