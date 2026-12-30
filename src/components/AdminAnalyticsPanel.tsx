import { useMemo, useState } from 'react';
import {
  Eye,
  Globe,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { SystemAnalyticsSummary } from '../types';
import { formatDateTimePt } from '../utils/format';

interface AdminAnalyticsPanelProps {
  analytics?: SystemAnalyticsSummary;
  loading: boolean;
  onRefresh: () => void;
}

const DEVICE_META: Record<
  'desktop' | 'mobile' | 'tablet',
  { label: string; icon: typeof Monitor; barClass: string }
> = {
  desktop: {
    label: 'Computador',
    icon: Monitor,
    barClass: 'bg-[#0A0A0C] dark:bg-[#89CFF0]',
  },
  mobile: {
    label: 'Telemóvel',
    icon: Smartphone,
    barClass: 'bg-[#FF5A00]',
  },
  tablet: {
    label: 'Tablet',
    icon: Tablet,
    barClass: 'bg-[#0284C7]',
  },
};

export function AdminAnalyticsPanel({
  analytics,
  loading,
  onRefresh,
}: AdminAnalyticsPanelProps) {
  const [search, setSearch] = useState('');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'desktop' | 'mobile' | 'tablet'>('all');

  const data: SystemAnalyticsSummary = analytics || {
    totalVisits: 0,
    uniqueVisitors: 0,
    visitsToday: 0,
    visitsLast7Days: 0,
    topPages: [],
    dailySeries: [],
    devices: [
      { device: 'desktop', label: 'Computador', count: 0, pct: 0 },
      { device: 'mobile', label: 'Telemóvel', count: 0, pct: 0 },
      { device: 'tablet', label: 'Tablet', count: 0, pct: 0 },
    ],
    recentVisits: [],
  };

  const maxDailyVisits = useMemo(
    () => Math.max(1, ...data.dailySeries.map((d) => d.visits)),
    [data.dailySeries]
  );

  const filteredVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.recentVisits.filter((v) => {
      if (deviceFilter !== 'all' && v.deviceType !== deviceFilter) return false;
      if (!q) return true;
      return (
        v.path.toLowerCase().includes(q) ||
        v.page.toLowerCase().includes(q) ||
        (v.eventId || '').toLowerCase().includes(q) ||
        (v.referrer || '').toLowerCase().includes(q)
      );
    });
  }, [data.recentVisits, search, deviceFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Visitas & Tráfego da Plataforma
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Registo real de acessos por página, sessões únicas e tipo de dispositivo dos visitantes.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#FF5A00] whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar métricas</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Total de visitas</span>
            <Eye className="w-4 h-4 text-[#FF5A00]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
            {data.totalVisits.toLocaleString('pt-AO')}
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Visualizações acumuladas
          </p>
        </div>

        <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Visitantes únicos</span>
            <Users className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
            {data.uniqueVisitors.toLocaleString('pt-AO')}
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Sessões distintas sem PII
          </p>
        </div>

        <div className="rounded-xl border border-[#CFE7F7] dark:border-[#89CFF0]/30 bg-[#EFF8FE]/70 dark:bg-[#13161E] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#0369A1] dark:text-[#89CFF0]">
            <span>Visitas hoje</span>
            <TrendingUp className="w-4 h-4 text-[#FF5A00]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
            {data.visitsToday.toLocaleString('pt-AO')}
          </p>
          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
            Desde as 00h00 UTC
          </p>
        </div>

        <div className="rounded-xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Últimos 7 dias</span>
            <Globe className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
            {data.visitsLast7Days.toLocaleString('pt-AO')}
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Janela semanal móvel
          </p>
        </div>
      </div>

      {/* 7-Day Daily Series Chart + Device Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                Evolução Diária de Acessos (Últimos 7 Dias)
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Comparação entre visitas totais e sessões únicas por dia.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#FF5A00]" />
                Visitas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#89CFF0]" />
                Únicos
              </span>
            </div>
          </div>

          {data.dailySeries.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              Ainda sem dados de visitas registados.
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-48 pt-4">
              {data.dailySeries.map((point) => {
                const visitsHeight = Math.max(
                  6,
                  Math.round((point.visits / maxDailyVisits) * 100)
                );
                const uniqueHeight = Math.max(
                  4,
                  Math.round((point.unique / maxDailyVisits) * 100)
                );
                return (
                  <div
                    key={point.date}
                    className="flex flex-col items-center justify-end h-full gap-1.5"
                  >
                    <span className="font-mono text-[11px] font-bold text-[#0A0A0C] dark:text-white tabular-nums">
                      {point.visits}
                    </span>
                    <div className="w-full max-w-[46px] flex-1 flex items-end justify-center gap-1">
                      <div
                        title={`${point.visits} visitas em ${point.date}`}
                        style={{ height: `${visitsHeight}%` }}
                        className="flex-1 rounded-t-md bg-[#FF5A00] transition-all duration-300"
                      />
                      <div
                        title={`${point.unique} únicos em ${point.date}`}
                        style={{ height: `${uniqueHeight}%` }}
                        className="flex-1 rounded-t-md bg-[#89CFF0] dark:bg-[#0284C7] transition-all duration-300"
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Device Breakdown */}
        <div className="xl:col-span-4 rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
              Dispositivos de Acesso
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Distribuição do tráfego registado por tipo de ecrã.
            </p>
          </div>

          <div className="space-y-4">
            {data.devices.map((item) => {
              const meta = DEVICE_META[item.device] || DEVICE_META.desktop;
              const Icon = meta.icon;
              return (
                <div key={item.device} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#0A0A0C] dark:text-white">
                      <Icon className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                      {item.label || meta.label}
                    </span>
                    <span className="font-mono text-[#475569] dark:text-[#CBD5E1]">
                      {item.count} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F1F5F9] dark:bg-[#1E222E] overflow-hidden">
                    <div
                      style={{ width: `${item.pct}%` }}
                      className={`h-full rounded-full ${meta.barClass}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top Pages */}
      <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
              Páginas Mais Visitadas
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Secções e páginas com maior volume de acessos na bilheteira realiza.ao.
            </p>
          </div>
          <span className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {data.topPages.length} páginas activas
          </span>
        </div>

        {data.topPages.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">
            Ainda não foram registadas visualizações de página.
          </p>
        ) : (
          <div className="space-y-3">
            {data.topPages.map((p) => (
              <div key={p.page} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs tabular-nums">
                  <span className="font-semibold text-[#0A0A0C] dark:text-white truncate">
                    {p.label}{' '}
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      ({p.page})
                    </span>
                  </span>
                  <span className="font-mono text-[#475569] dark:text-[#89CFF0] shrink-0">
                    {p.visits} visitas ({p.sharePct}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#F1F5F9] dark:bg-[#1E222E] overflow-hidden">
                  <div
                    style={{ width: `${Math.max(4, p.sharePct)}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-[#FF5A00] to-[#89CFF0]"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Visits Stream */}
      <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E8EDF2] dark:border-[#232734] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
              Registo Recente de Visitas ({filteredVisits.length})
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Últimas navegações registadas em tempo real pelo sistema.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={deviceFilter}
              onChange={(e) =>
                setDeviceFilter(
                  e.target.value as 'all' | 'desktop' | 'mobile' | 'tablet'
                )
              }
              aria-label="Filtrar por dispositivo"
              className="h-9 px-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
            >
              <option value="all">Todos os dispositivos</option>
              <option value="desktop">Computador</option>
              <option value="mobile">Telemóvel</option>
              <option value="tablet">Tablet</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar rota ou página..."
                className="h-9 pl-8 pr-3 w-48 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
              />
            </div>
          </div>
        </div>

        {filteredVisits.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            Nenhuma visita corresponde aos filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-4">Página / Rota</th>
                  <th className="py-2.5 px-4">Secção</th>
                  <th className="py-2.5 px-4">Dispositivo</th>
                  <th className="py-2.5 px-4">Sessão</th>
                  <th className="py-2.5 px-4 text-right">Data / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                {filteredVisits.slice(0, 50).map((visit) => (
                  <tr
                    key={visit.id}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                  >
                    <td className="py-2.5 px-4 font-mono font-medium text-[#0A0A0C] dark:text-white">
                      {visit.path}
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] dark:text-[#CBD5E1]">
                      {visit.page}
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] dark:text-[#CBD5E1]">
                      {DEVICE_META[visit.deviceType]?.label || visit.deviceType}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {visit.userId ? 'Registado' : 'Visitante'} · {visit.sessionId.slice(0, 8)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {formatDateTimePt(visit.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
