import { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Phone, User, X } from 'lucide-react';
import type { AuthUser } from '../types';
import { BrandMark } from './BrandMark';

interface UserAuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export function UserAuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: UserAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { name, email, phone, password }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setError(data.error || 'Não foi possível concluir a autenticação.');
        setSubmitting(false);
        return;
      }

      setPassword('');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch {
      setError('Falha de ligação ao servidor realiza.ao. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full pl-10 pr-3.5 h-11 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] rounded-2xl bg-white dark:bg-[#13161E] border border-[#E2EAF0] dark:border-[#242834] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#E8EDF2] dark:border-[#232734] flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark className="w-9 h-9 shrink-0" />
            <div>
              <h2
                id="user-auth-title"
                className="font-display text-lg font-bold tracking-tight text-[#0A0A0C] dark:text-white"
              >
                {mode === 'login' ? 'Entrar na realiza.ao' : 'Criar conta realiza.ao'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Aceda aos seus bilhetes QR, favoritos e pagamentos MCX.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar autenticação"
            className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] dark:hover:bg-[#1F2330] flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFF8FE] dark:bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#232734]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white shadow-sm'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white shadow-sm'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0A0A0C] dark:hover:text-white'
              }`}
            >
              Criar Conta
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-name"
                className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
              >
                Nome completo
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#64748B] dark:text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={3}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Ana Paula Manuel"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
            >
              Endereço de e-mail
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#64748B] dark:text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.ao"
                className={inputCls}
              />
            </div>
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-phone"
                className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
              >
                Telemóvel Multicaixa Express (Angola)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#64748B] dark:text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="923 456 789"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
            >
              Palavra-passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748B] dark:text-[#89CFF0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0A0A0C] dark:hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-[#DC2626] dark:text-[#F87171] bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#5C1D24] rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-sm font-bold transition-colors shadow-[0_6px_18px_rgba(255,90,0,0.3)]"
          >
            {submitting
              ? 'A autenticar...'
              : mode === 'login'
                ? 'Entrar no meu painel'
                : 'Criar conta e aceder ao painel'}
          </button>

          <p className="text-[11px] text-center text-[#64748B] dark:text-[#94A3B8]">
            Sessão protegida com token assinado em memória. A sua conta liga automaticamente os seus bilhetes QR e pagamentos MCX.
          </p>
        </form>
      </div>
    </div>
  );
}
