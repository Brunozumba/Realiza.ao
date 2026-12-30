import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ScanLine, ShieldAlert } from 'lucide-react';
import type { CheckInLog, IssuedTicket } from '../types';
import { formatDateTimePt } from '../utils/format';

interface CheckInValidatorViewProps {
  tickets: IssuedTicket[];
  logs: CheckInLog[];
  onCheckIn: (
    ticketCode: string
  ) => Promise<{
    result: 'VALID' | 'ALREADY_USED' | 'INVALID';
    message: string;
    signatureVerified?: boolean;
    ticket?: IssuedTicket;
  }>;
}

export function CheckInValidatorView({
  tickets,
  logs,
  onCheckIn,
}: CheckInValidatorViewProps) {
  const [inputCode, setInputCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    result: 'VALID' | 'ALREADY_USED' | 'INVALID';
    message: string;
    signatureVerified?: boolean;
    ticket?: IssuedTicket;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputCode.trim();
    if (!cleaned) return;
    await runValidation(cleaned);
  };

  const runValidation = async (code: string) => {
    setBusy(true);
    try {
      // Allow pasting raw JSON QR payload or plain ticket code
      let extractedCode = code.trim();
      if (extractedCode.startsWith('{')) {
        try {
          const parsed = JSON.parse(extractedCode) as { code?: string };
          if (parsed.code) extractedCode = parsed.code;
        } catch {
          // treat as plain code
        }
      }
      const res = await onCheckIn(extractedCode);
      setFeedback(res);
      setInputCode('');
    } finally {
      setBusy(false);
    }
  };

  const pendingTickets = tickets.filter((t) => !t.checkedIn).slice(0, 5);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      <div className="border-b border-[#DCEBF6] dark:border-[#242834] pb-6 space-y-1">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#0A0A0C] dark:text-[#F8FAFC]">
          Validar Entrada
        </h1>
        <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
          Controlo de portaria em tempo real. Verifica a assinatura criptográfica e bloqueia reutilização de bilhetes.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Validator Input Panel */}
        <div className="lg:col-span-6 bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl p-6 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="validator-code"
                className="block text-sm font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]"
              >
                Código do bilhete ou leitura QR
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="validator-code"
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value)}
                  placeholder="Ex.: PP-8421-9A4F2C10"
                  className="flex-1 px-4 py-3 min-h-[46px] rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-[#F7FBFE] dark:bg-[#0A0A0C] font-mono text-sm text-[#0A0A0C] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#101217] focus:border-[#FF5A00]"
                />
                <button
                  type="submit"
                  disabled={busy || !inputCode.trim()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <ScanLine className="w-4 h-4" />
                  <span>{busy ? 'A verificar...' : 'Validar'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Validation Result Banner */}
          {feedback && (
            <div
              role="status"
              className={`p-5 rounded-xl border space-y-2 ${
                feedback.result === 'VALID'
                  ? 'bg-[#EFF8FE] dark:bg-[#0C2233] border-[#89CFF0] dark:border-[#89CFF0]/40 text-[#0A0A0C] dark:text-[#E0F2FE]'
                  : feedback.result === 'ALREADY_USED'
                    ? 'bg-[#FFF5EC] dark:bg-[#2A180D] border-[#FF5A00]/40 text-[#7C2D12] dark:text-[#FDBA74]'
                    : 'bg-[#FEF2F2] dark:bg-[#2A1215] border-[#FECACA] dark:border-[#F87171]/40 text-[#7F1D1D] dark:text-[#FCA5A5]'
              }`}
            >
              <div className="flex items-center gap-2 font-display text-base font-bold">
                {feedback.result === 'VALID' && (
                  <CheckCircle2 className="w-5 h-5 text-[#0284C7] dark:text-[#89CFF0]" />
                )}
                {feedback.result === 'ALREADY_USED' && (
                  <AlertTriangle className="w-5 h-5 text-[#FF5A00]" />
                )}
                {feedback.result === 'INVALID' && (
                  <ShieldAlert className="w-5 h-5 text-[#DC2626] dark:text-[#F87171]" />
                )}
                <span>
                  {feedback.result === 'VALID'
                    ? 'Acesso Autorizado'
                    : feedback.result === 'ALREADY_USED'
                      ? 'Bilhete Já Utilizado'
                      : 'Bilhete Inválido'}
                </span>
              </div>
              <p className="text-sm">{feedback.message}</p>

              {feedback.ticket && (
                <div className="pt-2 border-t border-black/10 dark:border-white/10 text-xs grid grid-cols-2 gap-2">
                  <div>
                    <span className="opacity-75 block">Evento</span>
                    <span className="font-semibold">{feedback.ticket.eventTitle}</span>
                  </div>
                  <div>
                    <span className="opacity-75 block">Lote</span>
                    <span className="font-semibold">{feedback.ticket.tierName}</span>
                  </div>
                  <div>
                    <span className="opacity-75 block">Titular</span>
                    <span className="font-semibold">{feedback.ticket.holderName}</span>
                  </div>
                  <div>
                    <span className="opacity-75 block">Assinatura servidor</span>
                    <span className="font-semibold">
                      {feedback.signatureVerified ? 'HMAC Verificada' : 'Registo local'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quick-test available tickets */}
          {pendingTickets.length > 0 && (
            <div className="pt-4 border-t border-[#E6F1F8] dark:border-[#242834] space-y-2.5">
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Bilhetes emitidos prontos para testar validação na portaria:
              </p>
              <div className="flex flex-wrap gap-2">
                {pendingTickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => runValidation(t.code)}
                    className="px-3 py-2 min-h-[36px] rounded-lg border border-[#CFE7F7] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] hover:border-[#FF5A00] font-mono text-xs font-medium text-[#0A0A0C] dark:text-[#89CFF0] transition-colors"
                  >
                    {t.code} · {t.holderName.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent Check-in Logs */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-[#F8FAFC]">
              Registo de leituras recentes
            </h2>
            <span className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
              {logs.length} {logs.length === 1 ? 'leitura' : 'leituras'}
            </span>
          </div>

          {logs.length === 0 ? (
            <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl p-10 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]">
                Sem leituras registadas
              </p>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                Introduza o código de um bilhete emitido para testar o controlo de entrada.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#DCEBF6] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Titular / Evento</th>
                    <th className="py-3 px-4">Resultado</th>
                    <th className="py-3 px-4 text-right">Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6F1F8] dark:divide-[#242834]">
                  {logs.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-[#F5FAFE] dark:hover:bg-[#1A1D26] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0A0A0C] dark:text-[#F8FAFC] whitespace-nowrap">
                        {log.ticketCode}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0A0A0C] dark:text-[#F8FAFC] text-xs">
                          {log.holderName}
                        </p>
                        <p className="text-xs text-[#475569] dark:text-[#94A3B8] truncate max-w-[200px]">
                          {log.eventTitle}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {log.result === 'VALID' && (
                          <span className="text-[#0284C7] dark:text-[#89CFF0]">Autorizado</span>
                        )}
                        {log.result === 'ALREADY_USED' && (
                          <span className="text-[#FF5A00]">Duplicado</span>
                        )}
                        {log.result === 'INVALID' && (
                          <span className="text-[#DC2626] dark:text-[#F87171]">Inválido</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {formatDateTimePt(log.scannedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
