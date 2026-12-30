import { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  AdminAuditEntry,
  AuditCategory,
  AuditSeverity,
  CheckInLog,
} from '../types';
import { formatDateTimePt } from '../utils/format';

interface AdminSystemLogsPanelProps {
  auditLogs: AdminAuditEntry[];
  checkInLogs: CheckInLog[];
  loading: boolean;
  onRefresh: () => void;
}

const SEVERITY_META: Record<AuditSeverity, { label: string; color: string }> = {
  info: { label: 'Info', color: 'text-[#0284C7] dark:text-[#89CFF0]' },
  warning: { label: 'Aviso', color: 'text-[#D97706] dark:text-[#FBBF24]' },
  security: { label: 'Segurança', color: 'text-[#FF5A00]' },
  error: { label: 'Erro', color: 'text-[#DC2626] dark:text-[#F87171]' },
};

const CATEGORY_LABELS: Record<AuditCategory, string> = {
  auth: 'Autenticação',
  users: 'Utilizadores',
  events: 'Eventos',
  payments: 'Pagamentos',
  cms: 'Textos CMS',
  notifications: 'Notificações',
  campaigns: 'Campanhas',
  security: 'Segurança',
  system: 'Sistema',
};

export function AdminSystemLogsPanel({
  auditLogs,
  checkInLogs,
  loading,
  onRefresh,
}: AdminSystemLogsPanelProps) {
  const [tab, setTab] = useState<'audit' | 'checkin'>('audit');
  const [severity, setSeverity] = useState<'ALL' | AuditSeverity>('ALL');
  const [category, setCategory] = useState<'ALL' | AuditCategory>('ALL');
  const [search, setSearch] = useState('');

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const sev = log.severity || 'info';
      const cat = log.category || 'system';
      if (severity !== 'ALL' && sev !== severity) return false;
      if (category !== 'ALL' && cat !== category) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, severity, category, search]);

  const filteredCheckins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return checkInLogs.filter((c) => {
      if (!q) return true;
      return (
        c.ticketCode.toLowerCase().includes(q) ||
        c.holderName.toLowerCase().includes(q) ||
        c.eventTitle.toLowerCase().includes(q) ||
        c.result.toLowerCase().includes(q)
      );
    });
  }, [checkInLogs, search]);

  const handleExportCsv = () => {
    const headers = [
      'Data_Hora',
      'Severidade',
      'Categoria',
      'Accao',
      'Alvo',
      'Operador',
    ];
    const rows = filteredAudit.map((l) => [
      l.createdAt,
      l.severity || 'info',
      l.category || 'system',
      l.action,
      l.target,
      l.actorEmail,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `realiza-ao-system-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Logs & Eventos de Segurança do Sistema
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Trilha completa de auditoria administrativa, tentativas bloqueadas de acesso e validações QR na portaria.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#FF5A00] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#89CFF0] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#89CFF0]" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-semibold whitespace-nowrap ${
              tab === 'audit'
                ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white'
                : 'border border-[#E2E8F0] dark:border-[#232734] bg-white dark:bg-[#13161E] text-[#475569] dark:text-[#CBD5E1]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Auditoria & Segurança ({auditLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('checkin')}
            className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-semibold whitespace-nowrap ${
              tab === 'checkin'
                ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white'
                : 'border border-[#E2E8F0] dark:border-[#232734] bg-white dark:bg-[#13161E] text-[#475569] dark:text-[#CBD5E1]'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Portaria / Check-in ({checkInLogs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'audit' && (
            <>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'ALL' | AuditSeverity)}
                aria-label="Filtrar por severidade"
                className="h-9 px-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
              >
                <option value="ALL">Todas severidades</option>
                <option value="security">Segurança</option>
                <option value="warning">Aviso</option>
                <option value="error">Erro</option>
                <option value="info">Info</option>
              </select>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'ALL' | AuditCategory)}
                aria-label="Filtrar por categoria"
                className="h-9 px-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
              >
                <option value="ALL">Todas categorias</option>
                {(Object.keys(CATEGORY_LABELS) as AuditCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar acção, operador, alvo..."
              className="h-9 pl-8 pr-3 w-56 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
            />
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      {tab === 'audit' ? (
        filteredAudit.length === 0 ? (
          <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-10 text-center space-y-2">
            <Activity className="w-7 h-7 text-[#89CFF0] mx-auto" />
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Nenhum registo de auditoria corresponde aos filtros escolhidos.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-3 px-4">Severidade · Cat.</th>
                  <th className="py-3 px-4">Evento / Acção</th>
                  <th className="py-3 px-4">Alvo & Detalhes</th>
                  <th className="py-3 px-4">Operador</th>
                  <th className="py-3 px-4 text-right">Data / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
                {filteredAudit.map((log) => {
                  const sevMeta =
                    SEVERITY_META[log.severity || 'info'] || SEVERITY_META.info;
                  const catLabel =
                    CATEGORY_LABELS[log.category || 'system'] || 'Sistema';
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`font-bold ${sevMeta.color}`}>
                          {sevMeta.label}
                        </span>
                        <span className="text-[#94A3B8] mx-1">·</span>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          {catLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#0A0A0C] dark:text-white whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-3 px-4 max-w-[360px]">
                        <p className="font-medium text-[#0A0A0C] dark:text-white truncate" title={log.target}>
                          {log.target}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap">
                        {log.actorEmail}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {formatDateTimePt(log.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : filteredCheckins.length === 0 ? (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          Nenhuma leitura de bilhete QR registada nesta sessão.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-3 px-4">Resultado</th>
                <th className="py-3 px-4">Código QR</th>
                <th className="py-3 px-4">Titular · Evento</th>
                <th className="py-3 px-4">Nota</th>
                <th className="py-3 px-4 text-right">Leitura</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
              {filteredCheckins.map((c) => (
                <tr
                  key={c.id}
                  className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                >
                  <td className="py-3 px-4 font-bold whitespace-nowrap">
                    <span
                      className={
                        c.result === 'VALID'
                          ? 'text-[#16A34A] dark:text-[#4ADE80]'
                          : c.result === 'ALREADY_USED'
                            ? 'text-[#D97706] dark:text-[#FBBF24]'
                            : 'text-[#DC2626] dark:text-[#F87171]'
                      }
                    >
                      {c.result === 'VALID'
                        ? 'AUTORIZADO'
                        : c.result === 'ALREADY_USED'
                          ? 'CLONADO / USADO'
                          : 'INVÁLIDO'}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#0A0A0C] dark:text-white whitespace-nowrap">
                    {c.ticketCode}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0A0A0C] dark:text-white">
                      {c.holderName}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {c.eventTitle} · {c.tierName}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-[#475569] dark:text-[#CBD5E1] max-w-[260px] truncate">
                    {c.note}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                    {formatDateTimePt(c.scannedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
