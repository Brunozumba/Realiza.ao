import { useMemo, useState } from 'react';
import {
  Ban,
  Briefcase,
  CheckCircle2,
  KeyRound,
  Lock,
  PauseCircle,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldBan,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  StaffPermission,
  UserAccountStatus,
  UserRole,
} from '../types';
import {
  ACCOUNT_STATUS_META,
  PERMISSION_CATALOG,
  ROLE_META,
  STAFF_ROLE_PRESETS,
} from '../utils/rbac';

interface AdminUsersAccessPanelProps {
  actorRole: UserRole;
  actorId: string;
  adminToken: string;
  users: AuthUser[];
  onRefresh: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

type AccountFilterTab = 'all' | 'admins' | 'staff' | 'clients';

const STATUS_STYLE: Record<UserAccountStatus, string> = {
  ACTIVE: 'text-[#16A34A] dark:text-[#4ADE80]',
  SUSPENDED: 'text-[#D97706] dark:text-[#FBBF24]',
  BLOCKED: 'text-[#EA580C] dark:text-[#FB923C]',
  BANNED: 'text-[#DC2626] dark:text-[#F87171]',
};

export function AdminUsersAccessPanel({
  actorRole,
  actorId,
  adminToken,
  users,
  onRefresh,
  onNotice,
  onError,
}: AdminUsersAccessPanelProps) {
  const isSuperAdmin = actorRole === 'super_admin';
  const isAdminLevel = actorRole === 'super_admin' || actorRole === 'admin';

  const [tab, setTab] = useState<AccountFilterTab>('all');
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserAccountStatus>('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Create Account form state
  const [newRole, setNewRole] = useState<'user' | 'organizer' | 'staff' | 'admin'>('user');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newDepartment, setNewDepartment] = useState('');
  const [newPermissions, setNewPermissions] = useState<StaffPermission[]>([
    'manage_events',
    'manage_campaigns',
  ]);

  // Full Edit / Moderation modal for an existing user
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editStatus, setEditStatus] = useState<UserAccountStatus>('ACTIVE');
  const [editStatusReason, setEditStatusReason] = useState('');
  const [editRole, setEditRole] = useState<'user' | 'organizer' | 'staff' | 'admin'>('staff');
  const [editDepartment, setEditDepartment] = useState('');
  const [editPermissions, setEditPermissions] = useState<StaffPermission[]>([]);
  const [editResetPassword, setEditResetPassword] = useState('');

  const counts = useMemo(() => {
    let admins = 0;
    let staff = 0;
    let clients = 0;
    let restricted = 0;
    for (const u of users) {
      if (u.role === 'admin' || u.role === 'super_admin') admins += 1;
      else if (u.role === 'staff') staff += 1;
      else clients += 1;
      if (u.status !== 'ACTIVE') restricted += 1;
    }
    return { all: users.length, admins, staff, clients, restricted };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (tab === 'admins' && u.role !== 'admin' && u.role !== 'super_admin') return false;
      if (tab === 'staff' && u.role !== 'staff') return false;
      if (tab === 'clients' && u.role !== 'user' && u.role !== 'organizer') return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
      );
    });
  }, [users, tab, statusFilter, search]);

  const toggleNewPerm = (perm: StaffPermission) => {
    setNewPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const toggleEditPerm = (perm: StaffPermission) => {
    setEditPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newRole === 'staff' && newPermissions.length === 0) {
      onError('Seleccione pelo menos uma permissão operacional para o funcionário.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          phone: newPhone.trim(),
          password: newPassword,
          role: newRole,
          department:
            newRole === 'staff' || newRole === 'admin' ? newDepartment.trim() : undefined,
          permissions: newRole === 'staff' ? newPermissions : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; user?: AuthUser };
      if (!res.ok) {
        onError(data.error || 'Não foi possível criar a conta.');
        return;
      }
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setNewDepartment('');
      setCreateOpen(false);
      onNotice(
        `Conta ${ROLE_META[newRole].label} criada para ${data.user?.email || newEmail}.`
      );
      onRefresh();
    } catch {
      onError('Falha de comunicação ao criar conta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickModeration = async (
    u: AuthUser,
    nextStatus: UserAccountStatus,
    defaultReason?: string
  ) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: nextStatus,
          statusReason: nextStatus === 'ACTIVE' ? '' : defaultReason || u.statusReason || '',
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error || 'Operação bloqueada pelas regras de acesso.');
        return;
      }
      const label = ACCOUNT_STATUS_META[nextStatus]?.label || nextStatus;
      onNotice(`Conta ${u.email} actualizada para: ${label}.`);
      onRefresh();
    } catch {
      onError('Falha ao actualizar estado da conta.');
    }
  };

  const handleDeleteUser = async (u: AuthUser) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error || 'Não tem permissão para remover esta conta.');
        return;
      }
      onNotice(`Conta ${u.email} eliminada permanentemente.`);
      onRefresh();
    } catch {
      onError('Falha ao eliminar conta.');
    }
  };

  const openEditModal = (u: AuthUser) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditPhone(u.phone);
    setEditStatus(u.status || 'ACTIVE');
    setEditStatusReason(u.statusReason || '');
    setEditRole(
      u.role === 'admin' || u.role === 'staff' || u.role === 'organizer'
        ? u.role
        : 'user'
    );
    setEditDepartment(u.department || '');
    setEditPermissions(u.permissions ? [...u.permissions] : []);
    setEditResetPassword('');
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (editRole === 'staff' && editPermissions.length === 0) {
      onError('Um funcionário precisa de pelo menos 1 permissão activa.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(editingUser.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            name: editName.trim(),
            phone: editPhone.trim(),
            status: editStatus,
            statusReason:
              editStatus === 'ACTIVE' ? '' : editStatusReason.trim() || undefined,
            role: editRole,
            department:
              editRole === 'staff' || editRole === 'admin'
                ? editDepartment.trim()
                : '',
            permissions: editRole === 'staff' ? editPermissions : undefined,
            resetPassword: editResetPassword.trim() || undefined,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error || 'Alteração bloqueada pela política de segurança.');
        return;
      }
      setEditingUser(null);
      onNotice(`Conta, estado e permissões de ${editName.trim()} actualizados.`);
      onRefresh();
    } catch {
      onError('Erro de ligação ao actualizar conta.');
    } finally {
      setSubmitting(false);
    }
  };

  const canManageTarget = (target: AuthUser): boolean => {
    if (target.id === actorId) return false;
    if (target.role === 'super_admin') return false;
    if (target.role === 'admin') return isSuperAdmin;
    if (target.role === 'staff') return isAdminLevel;
    return true;
  };

  const inputCls =
    'w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Utilizadores, Equipa & Moderação ({counts.all})
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Crie contas, atribua permissões por funcionário e aplique acções imediatas: editar, suspender, bloquear, banir ou eliminar.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          {createOpen ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
          <span>{createOpen ? 'Fechar formulário' : 'Adicionar Conta / Equipa'}</span>
        </button>
      </div>

      {/* Strict Access Hierarchy Policy Strip */}
      <div className="rounded-2xl border border-[#CFE7F7] dark:border-[#232734] bg-[#EFF8FE]/70 dark:bg-[#11131B] p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#FF5A00] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#0A0A0C] dark:text-white">
              Separação Estrita de Acessos
            </p>
            <p className="text-[#475569] dark:text-[#94A3B8]">
              Utilizadores normais nunca vêem nem acedem à consola administrativa. Apenas o Master cria Administradores.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#0A0A0C] dark:text-white">
              Bloqueio Imediato no Servidor
            </p>
            <p className="text-[#475569] dark:text-[#94A3B8]">
              Contas suspensas, bloqueadas ou banidas são barradas instantaneamente em qualquer pedido autenticado.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <Briefcase className="w-4 h-4 text-[#FF5A00] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#0A0A0C] dark:text-white">
              Funcionários com Painel Próprio
            </p>
            <p className="text-[#475569] dark:text-[#94A3B8]">
              Defina exactamente quais os módulos ({PERMISSION_CATALOG.length} disponíveis) que cada funcionário pode operar.
            </p>
          </div>
        </div>
      </div>

      {/* Create User / Staff / Admin Form */}
      {createOpen && (
        <form
          onSubmit={handleCreateAccount}
          className="rounded-2xl border border-[#DCEBF6] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#FF5A00]" />
              <span>Criar Nova Conta com Nível de Acesso</span>
            </h3>
            <span className="text-[11px] font-mono text-[#0284C7] dark:text-[#89CFF0]">
              Seu nível: {ROLE_META[actorRole].label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            {(
              [
                { id: 'user', allowed: true },
                { id: 'organizer', allowed: true },
                { id: 'staff', allowed: isAdminLevel },
                { id: 'admin', allowed: isSuperAdmin },
              ] as const
            ).map((opt) => {
              const meta = ROLE_META[opt.id];
              const selected = newRole === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!opt.allowed}
                  onClick={() => setNewRole(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    selected
                      ? 'border-[#FF5A00] bg-[#FF5A00]/8 dark:bg-[#FF5A00]/15'
                      : 'border-[#E2E8F0] dark:border-[#2A2E38] bg-[#F8FAFC] dark:bg-[#0A0A0C]'
                  } ${!opt.allowed ? 'opacity-45 cursor-not-allowed' : 'hover:border-[#FF5A00]'}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#0A0A0C] dark:text-white">
                      {meta.shortLabel}
                    </span>
                    <span className="font-mono text-[10px] text-[#0284C7] dark:text-[#89CFF0]">
                      Nível {meta.level}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                    {opt.allowed
                      ? meta.description
                      : opt.id === 'admin'
                        ? 'Exclusivo do Administrador Master.'
                        : 'Restrito a Administradores.'}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Nome completo
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Mariana Lopes"
                className={inputCls}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                E-mail de acesso
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nome@realiza.ao"
                className={inputCls}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Telemóvel Angola (9 dígitos)
              </label>
              <input
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="923 456 789"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Palavra-passe inicial (mín. 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className={inputCls}
              />
            </div>

            {(newRole === 'staff' || newRole === 'admin') && (
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Departamento / Área funcional
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  placeholder={
                    newRole === 'admin'
                      ? 'Ex.: Administração Executiva'
                      : 'Ex.: Operações de Bilheteira, Marketing, Suporte'
                  }
                  className={inputCls}
                />
              </div>
            )}
          </div>

          {newRole === 'staff' && (
            <div className="rounded-xl border border-[#E2EAF0] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#0C0E14] p-4 space-y-3">
              <div>
                <p className="text-xs font-bold text-[#0A0A0C] dark:text-white">
                  Permissões do Painel do Funcionário ({newPermissions.length} seleccionadas)
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Escolha um perfil pronto ou marque exactamente os módulos que este funcionário pode gerir.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {STAFF_ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setNewPermissions([...preset.permissions]);
                      setNewDepartment(preset.department);
                    }}
                    className="px-2.5 h-7 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-[11px] font-semibold text-[#0284C7] dark:text-[#89CFF0] hover:border-[#FF5A00]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PERMISSION_CATALOG.map((perm) => {
                  const checked = newPermissions.includes(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#FF5A00] bg-white dark:bg-[#13161E]'
                          : 'border-[#E2E8F0] dark:border-[#232734] bg-white/60 dark:bg-[#11131B]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNewPerm(perm.id)}
                        className="accent-[#FF5A00] mt-0.5 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0A0A0C] dark:text-white leading-tight">
                          {perm.label}
                        </p>
                        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-snug">
                          {perm.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-xs font-bold"
            >
              {submitting ? 'A registar...' : `Criar conta (${ROLE_META[newRole].shortLabel})`}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs + Status Filter + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Todos (${counts.all})` },
              ...(isAdminLevel
                ? [
                    { id: 'admins' as const, label: `Admins (${counts.admins})` },
                    { id: 'staff' as const, label: `Funcionários (${counts.staff})` },
                  ]
                : []),
              { id: 'clients', label: `Clientes & Org. (${counts.clients})` },
            ] as Array<{ id: AccountFilterTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 h-8 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C] border-transparent'
                  : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | UserAccountStatus)
            }
            aria-label="Filtrar por estado da conta"
            className="h-9 px-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
          >
            <option value="ALL">Todos estados ({counts.restricted} restritas)</option>
            <option value="ACTIVE">Activas</option>
            <option value="SUSPENDED">Suspensas</option>
            <option value="BLOCKED">Bloqueadas</option>
            <option value="BANNED">Banidas</option>
          </select>

          <div className="relative sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar nome, e-mail, área..."
              className="h-9 w-full pl-8 pr-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
            />
          </div>
        </div>
      </div>

      {/* Accounts Table */}
      {filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
          Nenhuma conta encontrada neste filtro.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#101218] text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-3 px-4">Utilizador / Equipa</th>
                <th className="py-3 px-4">Nível de Acesso</th>
                <th className="py-3 px-4">Permissões / Área</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Moderação & CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EDF2] dark:divide-[#232734]">
              {filteredUsers.map((u) => {
                const editable = canManageTarget(u);
                const roleMeta = ROLE_META[u.role] || ROLE_META.user;
                const permCount = u.permissions?.length || 0;
                const statusMeta =
                  ACCOUNT_STATUS_META[u.status] || ACCOUNT_STATUS_META.ACTIVE;

                return (
                  <tr
                    key={u.id}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#181C26]"
                  >
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0A0A0C] dark:text-white">
                        {u.name}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {u.email} · <span className="font-mono">{u.phone}</span>
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          u.role === 'admin' || u.role === 'super_admin'
                            ? 'text-[#FF5A00]'
                            : u.role === 'staff'
                              ? 'text-[#0284C7] dark:text-[#89CFF0]'
                              : 'text-[#0A0A0C] dark:text-white'
                        }`}
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>{roleMeta.shortLabel}</span>
                        <span className="font-mono text-[10px] opacity-70">
                          (L{roleMeta.level})
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] dark:text-[#CBD5E1]">
                      {u.role === 'admin' || u.role === 'super_admin' ? (
                        <span>{u.department || 'Administração'} · Acesso total</span>
                      ) : u.role === 'staff' ? (
                        <div className="space-y-0.5">
                          <p className="font-medium text-[#0A0A0C] dark:text-white">
                            {u.department || 'Operações'} · {permCount}{' '}
                            {permCount === 1 ? 'módulo' : 'módulos'}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] max-w-[230px] truncate">
                            {(u.permissions || [])
                              .map(
                                (pid) =>
                                  PERMISSION_CATALOG.find((c) => c.id === pid)?.label || pid
                              )
                              .join(', ')}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          Área pública & Painel do Cliente
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <p className={`font-bold ${STATUS_STYLE[u.status] || STATUS_STYLE.ACTIVE}`}>
                        {statusMeta.label}
                      </p>
                      {u.status !== 'ACTIVE' && u.statusReason && (
                        <p
                          title={u.statusReason}
                          className="text-[10px] text-[#64748B] dark:text-[#94A3B8] max-w-[140px] truncate"
                        >
                          {u.statusReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {editable ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00]"
                            title="Editar dados, estado e permissões"
                          >
                            <Pencil className="w-3 h-3 text-[#FF5A00]" />
                            <span>Editar</span>
                          </button>

                          {u.status !== 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() => handleQuickModeration(u, 'ACTIVE')}
                              title="Reactivar conta"
                              className="inline-flex items-center gap-1 px-2 h-7 rounded-lg border border-[#BBF7D0] dark:border-[#166534] bg-[#F0FDF4] dark:bg-[#0D2818] text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Activar</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickModeration(
                                    u,
                                    'SUSPENDED',
                                    'Suspensão preventiva pela administração.'
                                  )
                                }
                                title="Suspender conta"
                                className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#D97706] hover:border-[#D97706]"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickModeration(
                                    u,
                                    'BLOCKED',
                                    'Conta bloqueada por segurança.'
                                  )
                                }
                                title="Bloquear conta"
                                className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#EA580C] hover:border-[#EA580C]"
                              >
                                <ShieldBan className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickModeration(
                                    u,
                                    'BANNED',
                                    'Banimento permanente por violação de termos.'
                                  )
                                }
                                title="Banir conta"
                                className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#DC2626] hover:border-[#DC2626]"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            aria-label={`Eliminar ${u.name}`}
                            title="Eliminar conta"
                            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                          <Lock className="w-3 h-3" />
                          <span>Protegido</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Full CRUD + Account Moderation + Staff Permissions + Password Reset */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[3px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingUser(null);
          }}
        >
          <form
            onSubmit={handleSaveEditUser}
            className="w-full max-w-[680px] max-h-[90vh] overflow-y-auto rounded-2xl border border-[#DCEBF6] dark:border-[#282D3A] bg-white dark:bg-[#13161E] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono font-semibold text-[#0284C7] dark:text-[#89CFF0]">
                  EDITAR CONTA, MODERAÇÃO & PERMISSÕES
                </p>
                <h3 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
                  {editingUser.name}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] dark:hover:bg-[#1E222E] flex items-center justify-center text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Nome completo
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Telemóvel Angola
                </label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Estado da conta
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as UserAccountStatus)
                  }
                  className={inputCls}
                >
                  <option value="ACTIVE">Activa (Acesso normal)</option>
                  <option value="SUSPENDED">Suspensa (Temporariamente)</option>
                  <option value="BLOCKED">Bloqueada (Segurança)</option>
                  <option value="BANNED">Banida (Permanente)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Nível de acesso
                </label>
                <select
                  value={editRole}
                  onChange={(e) =>
                    setEditRole(
                      e.target.value as 'user' | 'organizer' | 'staff' | 'admin'
                    )
                  }
                  className={inputCls}
                >
                  <option value="user">Cliente Normal (L0)</option>
                  <option value="organizer">Organizador (L1)</option>
                  {isAdminLevel && (
                    <option value="staff">Funcionário do Sistema (L2)</option>
                  )}
                  {isSuperAdmin && (
                    <option value="admin">Administrador do Sistema (L3)</option>
                  )}
                </select>
              </div>

              {editStatus !== 'ACTIVE' && (
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Motivo da suspensão / bloqueio / banimento (exibido ao tentar entrar)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={editStatusReason}
                    onChange={(e) => setEditStatusReason(e.target.value)}
                    placeholder="Ex.: Actividade suspeita na revenda de bilhetes"
                    className={inputCls}
                  />
                </div>
              )}

              {(editRole === 'staff' || editRole === 'admin') && (
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Departamento / Cargo
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    placeholder="Ex.: Operações de Eventos"
                    className={inputCls}
                  />
                </div>
              )}
            </div>

            {editRole === 'staff' && (
              <div className="rounded-xl border border-[#E2EAF0] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#0A0A0C] p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#0A0A0C] dark:text-white">
                  Módulos permitidos no Painel do Funcionário ({editPermissions.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_CATALOG.map((perm) => {
                    const checked = editPermissions.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer text-xs ${
                          checked
                            ? 'border-[#FF5A00] bg-white dark:bg-[#13161E]'
                            : 'border-[#E2E8F0] dark:border-[#232734]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEditPerm(perm.id)}
                          className="accent-[#FF5A00] mt-0.5 shrink-0"
                        />
                        <span className="font-semibold text-[#0A0A0C] dark:text-white">
                          {perm.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#FF5A00]" />
                <span>Redefinir palavra-passe (opcional, mín. 8 caracteres)</span>
              </label>
              <input
                type="password"
                minLength={8}
                maxLength={128}
                value={editResetPassword}
                onChange={(e) => setEditResetPassword(e.target.value)}
                placeholder="Deixe vazio para manter a senha actual"
                className={inputCls}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-xs font-bold"
              >
                {submitting ? 'A guardar...' : 'Guardar alterações'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
