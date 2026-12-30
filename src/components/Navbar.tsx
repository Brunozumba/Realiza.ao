import { useState } from 'react';
import { Menu, Moon, ShoppingCart, Sun, User, X } from 'lucide-react';
import type { AuthUser } from '../types';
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
}

// Public menu items visible and accessible to every visitor
const PUBLIC_NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'eventos', label: 'Eventos' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'ofertas', label: 'Ofertas' },
  { id: 'como-funciona', label: 'Como Funciona' },
];

export function Navbar({
  activeSection,
  onNavigate,
  cartCount,
  onOpenCart,
  theme,
  onToggleTheme,
  currentUser,
  onOpenUserAuth,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (section: AppSection) => {
    onNavigate(section);
    setMobileOpen(false);
  };

  const firstName = currentUser ? currentUser.name.split(' ')[0] : '';

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0A0A0C]/95 backdrop-blur-md border-b border-[#EBEBEB] dark:border-[#24262D] no-print transition-colors duration-150">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark realiza.ao with geometric system icon */}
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

        {/* Zone 3: Theme + User Panel/Login + Carrinho */}
        <div className="flex items-center gap-2 shrink-0">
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
