import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Eye,
  EyeOff,
  Info,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  NotificationAudience,
  NotificationType,
  SystemNotification,
} from '../types';
import { formatDateTimePt } from '../utils/format';

interface AdminNotificationsPanelProps {
  adminToken: string;
  notifications: SystemNotification[];
  users: AuthUser[];
  onRefresh: () => void;
  onNotificationsChanged: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const TYPE_META: Record<
  NotificationType,
  { label: string; color: string; icon: typeof Info }
> = {
  info: {
    label: 'Informação',
    color: 'text-[#0284C7] dark:text-[#89CFF0]',
    icon: Info,
  },
  promo: {
    label: 'Promoção / CTA',
    color: 'text-[#FF5A00]',
    icon: Sparkles,
  },
  warning: {
    label: 'Aviso',
    color: 'text-[#D97706] dark:text-[#FBBF24]',
    icon: AlertTriangle,
  },
  urgent: {
    label: 'Urgente',
    color: 'text-[#DC2626] dark:text-[#F87171]',
    icon: AlertTriangle,
  },
};

const AUDIENCE_LABELS: Record<NotificationAudience, string> = {
  all: 'Todos (Visitantes & Clientes)',
  users: 'Clientes registados',
  organizers: 'Apenas Organizadores',
  specific: 'Utilizador específico',
};

export function AdminNotificationsPanel({
  adminToken,
  notifications,
  users,
  onRefresh,
  onNotificationsChanged,
  onNotice,
  onError,
}: AdminNotificationsPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationType>('info');
  const [audience, setAudience] = useState<NotificationAudience>('all');
  const [targetUserEmail, setTargetUserEmail] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setMessage('');
    setType('info');
    setAudience('all');
    setTargetUserEmail('');
    setCtaLabel('');
    setCtaUrl('');
  };

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (n: SystemNotification) => {
    setEditingId(n.id);
    setTitle(n.title);
    setMessage(n.message);
    setType(n.type);
    setAudience(n.audience);
    setTargetUserEmail(n.targetUserEmail || '');
    setCtaLabel(n.ctaLabel || '');
    setCtaUrl(n.ctaUrl || '');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (audience === 'specific' && !targetUserEmail.trim()) {
      onError('Indique o e-mail do utilizador destinatário.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        message: message.trim(),
        type,
        audience,
        targetUserEmail:
          audience === 'specific' ? targetUserEmail.trim().toLowerCase() : undefined,
        ctaLabel: ctaLabel.trim() || undefined,
        ctaUrl: ctaUrl.trim() || undefined,
      };
      const url = editingId
        ? `/api/admin/notifications/${encodeURIComponent(editingId)}`
        : '/api/admin/notifications';
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error || 'Não foi possível enviar a notificação.');
        return;
      }
      resetForm();
      setFormOpen(false);
      onNotice(
        editingId
          ? 'Notificação actualizada com sucesso.'
          : 'Notificação enviada e publicada em tempo real.'
      );
      onRefresh();
      onNotificationsChanged();
    } catch {
      onError('Falha de comunicação ao enviar notificação.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (n: SystemNotification) => {
    try {
      const res = await fetch(
        `/api/admin/notifications/${encodeURIComponent(n.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ active: !n.active }),
        }
      );
      if (!res.ok) {
        onError('Erro ao alterar estado da notificação.');
        return;
      }
      onNotice(n.active ? 'Notificação pausada.' : 'Notificação activada.');
      onRefresh();
      onNotificationsChanged();
    } catch {
      onError('Erro de ligação ao actualizar notificação.');
    }
  };

  const handleDelete = async (n: SystemNotification) => {
    try {
      const res = await fetch(
        `/api/admin/notifications/${encodeURIComponent(n.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );
      if (!res.ok) {
        onError('Não foi possível eliminar a notificação.');
        return;
      }
      onNotice('Notificação eliminada.');
      onRefresh();
      onNotificationsChanged();
    } catch {
      onError('Erro de comunicação ao eliminar notificação.');
    }
  };

  const clientUsers = users.filter(
    (u) => u.role === 'user' || u.role === 'organizer'
  );

  const inputCls =
    'w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Central de Notificações & Comunicados ({notifications.length})
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Envie alertas globais, promoções com CTA ou mensagens directas para contas específicas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : openCreate())}
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap self-start sm:self-auto"
        >
          {formOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{formOpen ? 'Fechar editor' : 'Enviar Notificação'}</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#DCEBF6] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#E8EDF2] dark:border-[#232734]">
            <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-[#FF5A00]" />
              <span>
                {editingId ? 'Editar notificação' : 'Compor nova notificação'}
              </span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#64748B] hover:text-[#FF5A00]"
              >
                Limpar
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Título da notificação
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Novos lotes libertados para o Festival Sons da Baía"
                className={inputCls}
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Mensagem
              </label>
              <textarea
                required
                minLength={5}
                maxLength={800}
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Escreva a mensagem completa que será exibida na caixa de notificações dos utilizadores..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Tipo / Prioridade
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as NotificationType)}
                className={inputCls}
              >
                <option value="info">Informação</option>
                <option value="promo">Promoção / Novidade</option>
                <option value="warning">Aviso Importante</option>
                <option value="urgent">Urgente / Segurança</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Público-alvo
              </label>
              <select
                value={audience}
                onChange={(e) =>
                  setAudience(e.target.value as NotificationAudience)
                }
                className={inputCls}
              >
                <option value="all">Todos os visitantes e clientes</option>
                <option value="users">Apenas clientes registados</option>
                <option value="organizers">Apenas organizadores</option>
                <option value="specific">Utilizador específico (por e-mail)</option>
              </select>
            </div>

            {audience === 'specific' && (
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Destinatário (seleccione ou escreva o e-mail)
                </label>
                <input
                  type="email"
                  required
                  list="realiza-notif-users"
                  value={targetUserEmail}
                  onChange={(e) => setTargetUserEmail(e.target.value)}
                  placeholder="cliente@exemplo.ao"
                  className={inputCls}
                />
                <datalist id="realiza-notif-users">
                  {clientUsers.map((u) => (
                    <option key={u.id} value={u.email}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </datalist>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Botão CTA (opcional)
              </label>
              <input
                type="text"
                maxLength={50}
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Ex.: Ver bilhetes"
                className={inputCls}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Link CTA opcional (https://...)
              </label>
              <input
                type="url"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://realiza.ao/..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(false);
              }}
              className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-xs font-bold"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'A enviar...'
                  : editingId
                    ? 'Guardar alterações'
                    : 'Enviar agora'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-10 text-center space-y-2.5">
          <Bell className="w-7 h-7 text-[#89CFF0] mx-auto" />
          <p className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
            Sem notificações enviadas ainda
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Use o botão acima para enviar comunicados aos utilizadores da plataforma.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const meta = TYPE_META[n.type] || TYPE_META.info;
            const Icon = meta.icon;
            return (
              <div
                key={n.id}
                className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold">
                    <span className={`inline-flex items-center gap-1 ${meta.color}`}>
                      <Icon className="w-3.5 h-3.5" />
                      {meta.label}
                    </span>
                    <span className="text-[#94A3B8]">·</span>
                    <span className="text-[#475569] dark:text-[#CBD5E1]">
                      {AUDIENCE_LABELS[n.audience]}
                      {n.audience === 'specific' && n.targetUserEmail
                        ? ` (${n.targetUserEmail})`
                        : ''}
                    </span>
                    <span className="text-[#94A3B8]">·</span>
                    <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                      {n.readByUserIds.length}{' '}
                      {n.readByUserIds.length === 1 ? 'leitura' : 'leituras'}
                    </span>
                    <span className="text-[#94A3B8]">·</span>
                    <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                      {formatDateTimePt(n.createdAt)}
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-[#0A0A0C] dark:text-white">
                    {n.title}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                    {n.message}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(n)}
                    className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                      n.active
                        ? 'border-[#BBF7D0] dark:border-[#166534] bg-[#F0FDF4] dark:bg-[#0D2818] text-[#15803D] dark:text-[#4ADE80]'
                        : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#64748B]'
                    }`}
                  >
                    {n.active ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Activa</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Pausada</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(n)}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00]"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#FF5A00]" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(n)}
                    aria-label={`Eliminar notificação ${n.title}`}
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
