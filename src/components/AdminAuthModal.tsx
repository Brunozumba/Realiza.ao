import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import type { AuthUser } from '../types';
import { BrandMark } from './BrandMark';

interface AdminAuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, admin: AuthUser) => void;
}

interface AdminStatusResponse {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  adminEmailHint: string;
}

export function AdminAuthModal({
  open,
  onClose,
  onAuthenticated,
}: AdminAuthModalProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [adminMode, setAdminMode] = useState<'env' | 'claimed' | 'unclaimed'>('claimed');
  const [name, setName] = useState('Administrador Master');
  const [email, setEmail] = useState('admin@realiza.ao');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setStatusLoading(true);
    setError(null);
    setPassword('');
    setConfirmPassword('');

    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: AdminStatusResponse) => {
        if (!active) return;
        setAdminMode(data.mode || 'claimed');
        if (data.adminEmailHint) {
          setEmail(data.adminEmailHint);
        }
      })
      .catch(() => {
        if (!active) return;
        setAdminMode('claimed');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const isFirstRunSetup = adminMode === 'unclaimed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isFirstRunSetup && password !== confirmPassword) {
      setError('A confirmação da palavra-passe não coincide.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isFirstRunSetup ? '/api/admin/claim' : '/api/admin/login';
      const payload = isFirstRunSetup
        ? { name, email, password }
        : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        token?: string;
        admin?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.token || !data.admin) {
        setError(data.error || 'Falha na autenticação administrativa.');
        setSubmitting(false);
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.admin);
      onClose();
    } catch {
      setError('Não foi possível contactar o servidor administrativo.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full pl-10 pr-3.5 h-11 rounded-xl border border-[#282D3A] bg-[#0A0A0C] text-sm text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A00] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[4px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] rounded-2xl bg-[#11131B] border border-white/15 text-white shadow-[0_24px_70px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Top Accent Header */}
        <div className="px-6 pt-6 pb-4 border-b border-white/10 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark className="w-10 h-10 shrink-0" />
            <div>
              <p className="text-[11px] font-mono font-semibold text-[#89CFF0]">
                realiza.ao · ACESSO ADMIN & EQUIPA
              </p>
              <h2
                id="admin-auth-title"
                className="font-display text-lg font-bold tracking-tight text-white"
              >
                {isFirstRunSetup
                  ? 'Configurar Administrador Master'
                  : 'Login Administrativo & Funcionários'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar login administrativo"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {statusLoading ? (
          <div className="p-8 text-center text-xs text-white/70">
            A verificar estado de segurança do servidor...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {isFirstRunSetup && (
              <div className="rounded-xl bg-[#0A0A0C] border border-[#89CFF0]/30 p-3.5 text-xs text-[#CBD5E1] space-y-1">
                <p className="font-semibold text-[#89CFF0] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>Configuração inicial única</span>
                </p>
                <p className="leading-relaxed">
                  Defina agora o e-mail e a palavra-passe do Administrador Master. Após esta configuração, o registo inicial fica bloqueado no servidor.
                </p>
              </div>
            )}

            {isFirstRunSetup && (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-name"
                  className="block text-xs font-semibold text-[#CBD5E1]"
                >
                  Nome do administrador
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-name"
                    type="text"
                    required
                    minLength={3}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                E-mail administrativo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@realiza.ao"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                {isFirstRunSetup
                  ? 'Definir palavra-passe Master (mín. 8 caracteres)'
                  : 'Palavra-passe administrativa'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#FF5A00] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={`${inputCls} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {isFirstRunSetup && (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password-confirm"
                  className="block text-xs font-semibold text-[#CBD5E1]"
                >
                  Confirmar palavra-passe Master
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a palavra-passe"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-xs font-medium text-[#FCA5A5] bg-[#2A1215] border border-[#7F1D1D] rounded-xl px-3.5 py-2.5"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-sm font-bold transition-colors shadow-[0_8px_24px_rgba(255,90,0,0.4)]"
            >
              {submitting
                ? 'A validar credenciais...'
                : isFirstRunSetup
                  ? 'Activar acesso Master e entrar'
                  : 'Entrar no Painel Admin'}
            </button>

            <p className="text-[11px] text-white/50 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#89CFF0]" />
              <span>Verificação criptográfica no servidor realiza.ao</span>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
