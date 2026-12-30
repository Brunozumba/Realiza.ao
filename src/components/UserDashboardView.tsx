import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Receipt,
  Repeat,
  ScanLine,
  ShieldCheck,
  Ticket,
  UserCog,
} from 'lucide-react';
import type {
  AuthUser,
  CheckInLog,
  IssuedTicket,
  OrderRecord,
  ResaleListing,
  SellerEscrowEntry,
  TicketEvent,
} from '../types';
import { formatDateTimePt, formatKz } from '../utils/format';
import {
  CheckInValidatorView,
  type CheckInOutcome,
} from './CheckInValidatorView';
import { EventImage } from './EventImage';
import { MyTicketsView } from './MyTicketsView';
import { OrganizerDashboardView } from './OrganizerDashboardView';
import { SellTicketView } from './SellTicketView';

export type UserDashboardTab =
  | 'overview'
  | 'tickets'
  | 'sell'
  | 'validate'
  | 'organizer'
  | 'orders'
  | 'favorites'
  | 'profile';

interface UserDashboardViewProps {
  user: AuthUser;
  userToken: string;
  initialTab?: UserDashboardTab;
  sellPreselectEventId?: string | null;
  events: TicketEvent[];
  tickets: IssuedTicket[];
  orders: OrderRecord[];
  checkInLogs: CheckInLog[];
  favoriteIds: string[];
  resaleListings: ResaleListing[];
  escrowEntries: SellerEscrowEntry[];
  onProfileUpdated: (updated: AuthUser) => void;
  onLogout: () => void;
  onExploreEvents: () => void;
  onSelectEvent: (event: TicketEvent) => void;
  onQuickBuyEvent: (event: TicketEvent) => void;
  onToggleFavorite: (eventId: string) => void;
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
  onCheckIn: (
    rawCode: string,
    expectedEventId?: string
  ) => Promise<CheckInOutcome>;
  onCreateEvent: (event: TicketEvent) => void;
  onUpdateEvent: (event: TicketEvent) => void;
}

const NAV_TABS: Array<{
  id: UserDashboardTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'tickets', label: 'Meus Bilhetes', icon: Ticket },
  { id: 'sell', label: 'Vender Bilhete', icon: Repeat },
  { id: 'validate', label: 'Validar Entrada', icon: ScanLine },
  { id: 'organizer', label: 'Organizador', icon: Briefcase },
  { id: 'orders', label: 'Pedidos MCX', icon: Receipt },
  { id: 'favorites', label: 'Favoritos', icon: Heart },
  { id: 'profile', label: 'Perfil & Segurança', icon: UserCog },
];

export function UserDashboardView({
  user,
  userToken,
  initialTab = 'overview',
  sellPreselectEventId = null,
  events,
  tickets,
  orders,
  checkInLogs,
  favoriteIds,
  resaleListings,
  escrowEntries,
  onProfileUpdated,
  onLogout,
  onExploreEvents,
  onSelectEvent,
  onQuickBuyEvent,
  onToggleFavorite,
  onPublishListing,
  onUpdateListing,
  onToggleListingStatus,
  onRemoveListing,
  onReleaseEscrow,
  onWithdrawEscrow,
  onCheckIn,
  onCreateEvent,
  onUpdateEvent,
}: UserDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<UserDashboardTab>(initialTab);
  const [scannerEventId, setScannerEventId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Profile editor state
  const [nameInput, setNameInput] = useState(user.name);
  const [phoneInput, setPhoneInput] = useState(user.phone);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const favoriteEvents = useMemo(
    () => events.filter((e) => favoriteIds.includes(e.id)),
    [events, favoriteIds]
  );

  const stats = useMemo(() => {
    const activeTickets = tickets.filter((t) => !t.checkedIn).length;
    const totalSpentKz = orders.reduce((sum, o) => sum + o.totalKz, 0);
    const availableEscrowKz = escrowEntries
      .filter((e) => e.status === 'RELEASED')
      .reduce((sum, e) => sum + e.netPayoutKz, 0);
    const pendingEscrowKz = escrowEntries
      .filter((e) => e.status === 'IN_ESCROW')
      .reduce((sum, e) => sum + e.netPayoutKz, 0);
    return {
      activeTickets,
      totalSpentKz,
      availableEscrowKz,
      pendingEscrowKz,
    };
  }, [tickets, orders, escrowEntries]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage(null);
    setSavingProfile(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          name: nameInput,
          phone: phoneInput,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setProfileMessage({
          type: 'error',
          text: data.error || 'Não foi possível actualizar o perfil.',
        });
      } else {
        onProfileUpdated(data.user);
        setCurrentPassword('');
        setNewPassword('');
        setProfileMessage({
          type: 'success',
          text: 'Dados de conta actualizados com segurança.',
        });
      }
    } catch {
      setProfileMessage({
        type: 'error',
        text: 'Erro de ligação ao servidor realiza.ao.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const activeLabel =
    NAV_TABS.find((t) => t.id === activeTab)?.label || 'Visão Geral';

  const inputCls =
    'w-full px-3.5 h-11 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Contextual Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8EDF2] dark:border-[#232734]">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#0A0A0C] dark:bg-[#FF5A00] text-white font-display text-lg font-bold flex items-center justify-center shrink-0">
            {initials || 'U'}
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B] dark:text-[#89CFF0]">
              realiza.ao / Painel do Utilizador / {activeLabel}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A0A0C] dark:text-white">
              Olá, {user.name.split(' ')[0]}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('sell')}
            className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <span>Vender Bilhete</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00] hover:text-[#FF5A00] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Workspace Layout: Sidebar + Main Viewport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 pt-6">
        {/* Sidebar Navigation (includes all user & creator tools moved from top menu) */}
        <aside className="lg:col-span-3 space-y-4">
          <nav
            aria-label="Ferramentas do painel do utilizador"
            className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0"
          >
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2.5 px-3.5 h-10 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white font-semibold'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#EFF8FE] dark:hover:bg-[#161922] hover:text-[#0A0A0C] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Account Summary Card */}
          <div className="hidden lg:block rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-4 space-y-2 text-xs">
            <p className="font-semibold text-[#0A0A0C] dark:text-white">
              Conta verificada realiza.ao
            </p>
            <p className="text-[#64748B] dark:text-[#94A3B8] truncate">{user.email}</p>
            <p className="font-mono text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
              {user.phone}
            </p>
            <div className="pt-2 border-t border-[#E8EDF2] dark:border-[#232734] flex items-center gap-1.5 text-[#475569] dark:text-[#94A3B8]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FF5A00] shrink-0" />
              <span>SafeTicket + Multicaixa Express</span>
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="lg:col-span-9 space-y-6 min-w-0">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Bilhetes activos (QR)
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                    {stats.activeTickets}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {tickets.length} emitidos no total
                  </p>
                </div>

                <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Total em compras MCX
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
                    {formatKz(stats.totalSpentKz)}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Eventos favoritos
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                    {favoriteEvents.length}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Guardados para compra rápida
                  </p>
                </div>

                <div className="rounded-xl border border-[#CFE7F7] dark:border-[#89CFF0]/30 bg-[#EFF8FE] dark:bg-[#13161E] p-4 space-y-1">
                  <p className="text-xs text-[#0369A1] dark:text-[#89CFF0]">
                    Saldo SafeTicket
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                    {formatKz(stats.availableEscrowKz + stats.pendingEscrowKz)}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                    {formatKz(stats.availableEscrowKz)} disponível p/ saque
                  </p>
                </div>
              </div>

              {/* Quick Tool Shortcuts (all moved menu functions accessible in 1 click) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {[
                  {
                    id: 'tickets' as const,
                    icon: Ticket,
                    title: 'Meus Bilhetes',
                    desc: 'Carteira QR e comprovativos',
                  },
                  {
                    id: 'sell' as const,
                    icon: Repeat,
                    title: 'Vender Bilhete',
                    desc: 'Revenda SafeTicket & repasse',
                  },
                  {
                    id: 'validate' as const,
                    icon: ScanLine,
                    title: 'Validar Entrada',
                    desc: 'Controlo QR na portaria',
                  },
                  {
                    id: 'organizer' as const,
                    icon: Briefcase,
                    title: 'Organizador',
                    desc: 'Publicar eventos e lotações',
                  },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setActiveTab(tool.id)}
                      className="group text-left rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] hover:border-[#FF5A00] dark:hover:border-[#89CFF0] p-4 space-y-2 transition-colors"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#EFF8FE] dark:bg-[#0A0A0C] flex items-center justify-center text-[#FF5A00]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white group-hover:text-[#FF5A00]">
                          {tool.title}
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {tool.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Recent Tickets Preview */}
              <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
                    Bilhetes recentes na carteira
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tickets')}
                    className="text-xs font-semibold text-[#FF5A00] hover:underline"
                  >
                    Ver carteira QR completa
                  </button>
                </div>

                {tickets.length === 0 ? (
                  <div className="py-5 text-center space-y-2">
                    <p className="text-sm font-medium text-[#0A0A0C] dark:text-white">
                      Ainda não tem bilhetes emitidos nesta conta.
                    </p>
                    <button
                      type="button"
                      onClick={onExploreEvents}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A00] hover:underline"
                    >
                      <span>Explorar eventos disponíveis</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                    {tickets.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0A0A0C] dark:text-white truncate">
                            {t.eventTitle}
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                            {t.tierName} · {t.eventDate} · {t.eventCity}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-xs text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
                            {t.code}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              t.checkedIn
                                ? 'text-[#64748B]'
                                : 'text-[#16A34A] dark:text-[#4ADE80]'
                            }`}
                          >
                            {t.checkedIn ? 'Utilizado' : 'Válido'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. MEUS BILHETES (Full QR Wallet embedded inside User Dashboard) */}
          {activeTab === 'tickets' && (
            <div className="-mx-4 sm:-mx-6 lg:mx-0">
              <MyTicketsView
                tickets={tickets}
                orders={orders}
                events={events}
                onExploreEvents={onExploreEvents}
              />
            </div>
          )}

          {/* 3. VENDER BILHETE (Full SafeTicket Resale & Escrow embedded inside User Dashboard) */}
          {activeTab === 'sell' && (
            <div className="-mx-4 sm:-mx-6 lg:mx-0">
              <SellTicketView
                events={events}
                initialEventId={sellPreselectEventId}
                resaleListings={resaleListings}
                escrowEntries={escrowEntries}
                onPublishListing={onPublishListing}
                onUpdateListing={onUpdateListing}
                onToggleListingStatus={onToggleListingStatus}
                onRemoveListing={onRemoveListing}
                onReleaseEscrow={onReleaseEscrow}
                onWithdrawEscrow={onWithdrawEscrow}
                onOpenEvent={onSelectEvent}
              />
            </div>
          )}

          {/* 4. VALIDAR ENTRADA (Full Portaria QR Validator embedded inside User Dashboard) */}
          {activeTab === 'validate' && (
            <div className="-mx-4 sm:-mx-6 lg:mx-0">
              <CheckInValidatorView
                events={events}
                tickets={tickets}
                logs={checkInLogs}
                currentUser={user}
                authToken={userToken}
                initialEventId={scannerEventId}
                onCheckIn={onCheckIn}
                onOpenOrganizer={() => setActiveTab('organizer')}
              />
            </div>
          )}

          {/* 5. ORGANIZADOR (Full Organizer Dashboard embedded inside User Dashboard) */}
          {activeTab === 'organizer' && (
            <div className="-mx-4 sm:-mx-6 lg:mx-0">
              <OrganizerDashboardView
                events={events}
                orders={orders}
                tickets={tickets}
                currentUser={user}
                authToken={userToken}
                onCreateEvent={onCreateEvent}
                onUpdateEvent={onUpdateEvent}
                onSelectEvent={onSelectEvent}
                onOpenScanner={(eventId) => {
                  setScannerEventId(eventId);
                  setActiveTab('validate');
                }}
              />
            </div>
          )}

          {/* 6. ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                  Histórico de Pedidos Multicaixa Express
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Todas as liquidações confirmadas via EMIS MCX Express e Referência.
                </p>
              </div>

              {orders.length === 0 ? (
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                  Ainda não existem pedidos registados nesta sessão.
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        <th className="py-3 px-4">Pedido</th>
                        <th className="py-3 px-4">Ref. MCX</th>
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                      {orders.map((order) => (
                        <tr
                          key={order.id}
                          className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0A0A0C] dark:text-white tabular-nums">
                            {order.id}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            {order.mcxReference}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap tabular-nums">
                            {formatDateTimePt(order.paidAt || order.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-bold text-[#0A0A0C] dark:text-white tabular-nums whitespace-nowrap">
                            {formatKz(order.totalKz)}
                          </td>
                          <td className="py-3 px-4 text-right text-xs font-semibold text-[#16A34A] dark:text-[#4ADE80] whitespace-nowrap">
                            Liquidado
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 7. FAVORITES */}
          {activeTab === 'favorites' && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                Eventos Guardados ({favoriteEvents.length})
              </h2>

              {favoriteEvents.length === 0 ? (
                <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                  Toque no coração em qualquer evento para o guardar aqui.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {favoriteEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-20 h-16 rounded-xl overflow-hidden bg-[#0A0A0C] shrink-0">
                          <EventImage
                            src={evt.imageUrl}
                            alt={evt.title}
                            title={evt.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => onSelectEvent(evt)}
                            className="text-left font-display text-sm font-bold text-[#0A0A0C] dark:text-white hover:text-[#FF5A00] line-clamp-1"
                          >
                            {evt.title}
                          </button>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-[#FF5A00] shrink-0" />
                            <span>
                              {evt.venue} · {evt.city}
                            </span>
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#0284C7] dark:text-[#89CFF0] shrink-0" />
                            <span>{evt.dateLabel}</span>
                          </p>
                        </div>
                      </div>
                      <div className="pt-2.5 border-t border-dashed border-[#DDE5EC] dark:border-[#282D3B] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(evt.id)}
                          className="text-xs font-medium text-[#64748B] hover:text-[#DC2626]"
                        >
                          Remover favorito
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickBuyEvent(evt)}
                          className="px-3.5 h-8 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-semibold"
                        >
                          Comprar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 8. PROFILE & SECURITY */}
          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-6 space-y-5"
            >
              <div className="border-b border-[#E8EDF2] dark:border-[#232734] pb-3.5">
                <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                  Dados Pessoais e Segurança
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Actualize o seu contacto Multicaixa Express ou altere a palavra-passe da conta.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="prof-name"
                    className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Nome completo
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    minLength={3}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="prof-phone"
                    className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Telemóvel Multicaixa Express
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="prof-email"
                    className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    E-mail da conta
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    disabled
                    value={user.email}
                    className={`${inputCls} opacity-70 cursor-not-allowed`}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#E8EDF2] dark:border-[#232734] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="prof-curr-pass"
                    className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Palavra-passe actual (opcional)
                  </label>
                  <input
                    id="prof-curr-pass"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Para alterar a senha"
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="prof-new-pass"
                    className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Nova palavra-passe (mín. 8 caracteres)
                  </label>
                  <input
                    id="prof-new-pass"
                    type="password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Deixe vazio para manter"
                    className={inputCls}
                  />
                </div>
              </div>

              {profileMessage && (
                <div
                  role="status"
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                    profileMessage.type === 'success'
                      ? 'bg-[#F0FDF4] dark:bg-[#0D2818] text-[#15803D] dark:text-[#4ADE80] border border-[#BBF7D0] dark:border-[#166534]'
                      : 'bg-[#FEF2F2] dark:bg-[#2A1215] text-[#DC2626] dark:text-[#F87171] border border-[#FECACA] dark:border-[#5C1D24]'
                  }`}
                >
                  {profileMessage.type === 'success' && (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{profileMessage.text}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {savingProfile ? 'A guardar...' : 'Guardar alterações'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
