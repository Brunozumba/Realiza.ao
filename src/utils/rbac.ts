import type {
  PartnerCategory,
  StaffPermission,
  UserAccountStatus,
  UserRole,
} from '../types';

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = [
  'manage_events',
  'manage_campaigns',
  'manage_notifications',
  'manage_cms',
  'manage_partners',
  'manage_users',
  'view_transactions',
  'manage_resales',
  'manage_coupons',
  'manage_settings',
  'view_analytics',
  'view_audit',
];

export const PERMISSION_CATALOG: Array<{
  id: StaffPermission;
  label: string;
  description: string;
  sensitivity: 'standard' | 'elevated' | 'critical';
}> = [
  {
    id: 'manage_events',
    label: 'Eventos, Preços & Cartazes',
    description: 'Publicar eventos, editar preços/lotes, carregar flyers e destacar no palco.',
    sensitivity: 'standard',
  },
  {
    id: 'manage_campaigns',
    label: 'Anúncios, Popups, Banners & CTAs',
    description: 'Criar e gerir publicidades, flyers, popups e barras CTA em todas as telas.',
    sensitivity: 'standard',
  },
  {
    id: 'manage_notifications',
    label: 'Notificações & Comunicados',
    description: 'Enviar notificações em tempo real para todos os utilizadores ou contas específicas.',
    sensitivity: 'standard',
  },
  {
    id: 'manage_cms',
    label: 'Editor de Textos das Páginas (CMS)',
    description: 'Editar títulos, subtítulos, CTAs e textos institucionais de todas as páginas.',
    sensitivity: 'elevated',
  },
  {
    id: 'manage_partners',
    label: 'Parceiros, Empresas & Depoimentos',
    description: 'Adicionar parceiros, patrocinadores, apoios, empresas clientes e comentários.',
    sensitivity: 'standard',
  },
  {
    id: 'manage_users',
    label: 'Clientes, Suspensão & Moderação',
    description: 'Criar, editar, suspender, bloquear, banir ou remover contas de utilizadores.',
    sensitivity: 'elevated',
  },
  {
    id: 'view_transactions',
    label: 'Transações Multicaixa Express',
    description: 'Consultar livro de pagamentos EMIS e exportar relatórios CSV.',
    sensitivity: 'elevated',
  },
  {
    id: 'manage_resales',
    label: 'Revendas & Custódia SafeTicket',
    description: 'Pausar/remover anúncios de revenda e gerir libertações de custódia.',
    sensitivity: 'elevated',
  },
  {
    id: 'manage_coupons',
    label: 'Cupões Promocionais',
    description: 'Criar e remover códigos de desconto activos no checkout MCX.',
    sensitivity: 'elevated',
  },
  {
    id: 'view_analytics',
    label: 'Visitas & Tráfego do Sistema',
    description: 'Acompanhar visitas diárias, páginas mais acedidas, dispositivos e tráfego real.',
    sensitivity: 'standard',
  },
  {
    id: 'manage_settings',
    label: 'Configurações EMIS & Taxas',
    description: 'Alterar taxa SafeTicket, entidade EMIS e avisos operacionais.',
    sensitivity: 'critical',
  },
  {
    id: 'view_audit',
    label: 'Logs & Eventos de Segurança',
    description: 'Consultar o registo completo de logs, alertas de segurança e auditoria.',
    sensitivity: 'critical',
  },
];

export const STAFF_ROLE_PRESETS: Array<{
  id: string;
  label: string;
  department: string;
  permissions: StaffPermission[];
}> = [
  {
    id: 'events_ops',
    label: 'Gestor de Eventos & Bilheteira',
    department: 'Operações de Eventos',
    permissions: ['manage_events', 'manage_campaigns', 'view_analytics'],
  },
  {
    id: 'marketing_cms',
    label: 'Marketing, Anúncios & CMS',
    department: 'Marketing & Conteúdo',
    permissions: [
      'manage_campaigns',
      'manage_notifications',
      'manage_cms',
      'manage_partners',
      'manage_coupons',
      'view_analytics',
    ],
  },
  {
    id: 'support_moderation',
    label: 'Suporte & Moderação de Contas',
    department: 'Apoio ao Cliente & Segurança',
    permissions: ['manage_users', 'manage_notifications', 'manage_resales'],
  },
  {
    id: 'finance_audit',
    label: 'Financeiro, Tráfego & Auditoria',
    department: 'Financeiro & Compliance',
    permissions: ['view_transactions', 'manage_resales', 'view_analytics', 'view_audit'],
  },
];

export const ACCOUNT_STATUS_META: Record<
  UserAccountStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'critical'; description: string }
> = {
  ACTIVE: {
    label: 'Activo',
    tone: 'success',
    description: 'Acesso normal autorizado à plataforma.',
  },
  SUSPENDED: {
    label: 'Suspenso',
    tone: 'warning',
    description: 'Acesso temporariamente suspenso até reactivação.',
  },
  BLOCKED: {
    label: 'Bloqueado',
    tone: 'danger',
    description: 'Conta bloqueada preventivamente por segurança.',
  },
  BANNED: {
    label: 'Banido',
    tone: 'critical',
    description: 'Conta banida permanentemente de toda a plataforma.',
  },
};

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    level: number;
    description: string;
  }
> = {
  user: {
    label: 'Cliente Normal',
    shortLabel: 'Cliente',
    level: 0,
    description: 'Compra bilhetes, acede a QR Codes e revende via SafeTicket.',
  },
  organizer: {
    label: 'Organizador de Eventos',
    shortLabel: 'Organizador',
    level: 1,
    description: 'Cria os seus eventos, ajusta lotes e valida entradas na portaria.',
  },
  staff: {
    label: 'Funcionário do Sistema',
    shortLabel: 'Funcionário',
    level: 2,
    description: 'Painel operacional próprio com acesso estrito às permissões atribuídas.',
  },
  admin: {
    label: 'Administrador do Sistema',
    shortLabel: 'Admin',
    level: 3,
    description: 'Gestão ampla da plataforma, equipa operacional e clientes.',
  },
  super_admin: {
    label: 'Administrador Master',
    shortLabel: 'Master',
    level: 4,
    description: 'Controlo total, criação de administradores e políticas críticas.',
  },
};

export const PARTNER_CATEGORY_META: Record<
  PartnerCategory,
  { label: string; plural: string; badge: string }
> = {
  partner: {
    label: 'Parceiro Oficial',
    plural: 'Parceiros',
    badge: 'Parceiro',
  },
  sponsor: {
    label: 'Patrocinador',
    plural: 'Patrocinadores',
    badge: 'Patrocinador',
  },
  supporter: {
    label: 'Apoio Institucional',
    plural: 'Apoios',
    badge: 'Apoio',
  },
  client_company: {
    label: 'Empresa Cliente',
    plural: 'Empresas que usam a realiza.ao',
    badge: 'Usa realiza.ao',
  },
};

export function sanitizePermissionsList(raw: unknown): StaffPermission[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(ALL_STAFF_PERMISSIONS);
  const unique = new Set<StaffPermission>();
  for (const item of raw) {
    if (typeof item === 'string' && allowed.has(item)) {
      unique.add(item as StaffPermission);
    }
  }
  return Array.from(unique);
}

export function getEffectivePermissions(
  role: UserRole,
  explicit?: StaffPermission[]
): StaffPermission[] {
  if (role === 'super_admin' || role === 'admin') {
    return [...ALL_STAFF_PERMISSIONS];
  }
  if (role === 'staff') {
    return sanitizePermissionsList(explicit || []);
  }
  return [];
}

export function hasAdminPanelAccess(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'staff';
}

export function hasPermission(
  role: UserRole,
  explicitPermissions: StaffPermission[] | undefined,
  required: StaffPermission
): boolean {
  if (role === 'super_admin' || role === 'admin') return true;
  if (role !== 'staff') return false;
  return (explicitPermissions || []).includes(required);
}
