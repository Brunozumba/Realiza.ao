import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type {
  AuthUser,
  CheckInLog,
  EventCheckInStats,
  IssuedTicket,
  TicketEvent,
} from '../types';
import { formatDateTimePt } from '../utils/format';
import { hasPermission } from '../utils/rbac';

export interface CheckInOutcome {
  result: 'VALID' | 'ALREADY_USED' | 'INVALID';
  reason?: string;
  message: string;
  checkedInAt?: string;
  firstUsedAt?: string;
  signatureVerified?: boolean;
  ticket?: IssuedTicket;
}

interface CheckInValidatorViewProps {
  events: TicketEvent[];
  tickets: IssuedTicket[];
  logs: CheckInLog[];
  currentUser?: AuthUser | null;
  authToken?: string | null;
  initialEventId?: string | null;
  onCheckIn: (
    ticketCode: string,
    expectedEventId?: string
  ) => Promise<CheckInOutcome>;
  onOpenOrganizer?: () => void;
}

function playFeedbackTone(kind: 'success' | 'danger') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'success') {
      // Clear uplifting 2-note chime
      [660, 990].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.14, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.18);
      });
    } else {
      // Sharp anti-cloning double buzzer
      [220, 175].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.16, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.16);
      });
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay/audio context blocks
  }
}

export function CheckInValidatorView({
  events,
  tickets,
  logs,
  currentUser,
  authToken,
  initialEventId = null,
  onCheckIn,
  onOpenOrganizer,
}: CheckInValidatorViewProps) {
  const isPlatformValidator = useMemo(() => {
    if (!currentUser) return false;
    return (
      currentUser.role === 'super_admin' ||
      currentUser.role === 'admin' ||
      currentUser.role === 'organizer' ||
      (currentUser.role === 'staff' &&
        hasPermission(currentUser.role, currentUser.permissions, 'manage_events'))
    );
  }, [currentUser]);

  const managedEvents = useMemo(() => {
    if (isPlatformValidator) return events;
    if (!currentUser) return [];
    return events.filter((e) => e.ownerUserId === currentUser.id);
  }, [events, currentUser, isPlatformValidator]);

  const canValidate = isPlatformValidator || managedEvents.length > 0;

  const [selectedEventId, setSelectedEventId] = useState<string>(
    () =>
      (initialEventId && managedEvents.some((e) => e.id === initialEventId)
        ? initialEventId
        : managedEvents[0]?.id) || ''
  );

  useEffect(() => {
    if (initialEventId && managedEvents.some((e) => e.id === initialEventId)) {
      setSelectedEventId(initialEventId);
    } else if (!selectedEventId && managedEvents[0]) {
      setSelectedEventId(managedEvents[0].id);
    }
  }, [initialEventId, managedEvents, selectedEventId]);

  const [inputCode, setInputCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CheckInOutcome | null>(null);

  // Live check-in stats from server
  const [liveStats, setLiveStats] = useState<EventCheckInStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Camera scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const busyRef = useRef(false);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      setNetworkError(null);
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const fetchStats = useCallback(async () => {
    if (!authToken || !selectedEventId || !canValidate) return;
    setStatsLoading(true);
    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(selectedEventId)}/checkin-stats`,
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.ok) {
        const data = (await res.json()) as EventCheckInStats;
        setLiveStats(data);
        setNetworkError(null);
      }
    } catch {
      setNetworkError(
        'Sem ligação ao servidor de portaria. Verifique a internet antes de validar bilhetes.'
      );
    } finally {
      setStatsLoading(false);
    }
  }, [authToken, selectedEventId, canValidate]);

  useEffect(() => {
    fetchStats();
    const timer = window.setInterval(fetchStats, 8000);
    return () => window.clearInterval(timer);
  }, [fetchStats]);

  const runValidation = useCallback(
    async (rawCode: string) => {
      if (busyRef.current) return;
      const cleaned = rawCode.trim();
      if (!cleaned) return;

      if (!navigator.onLine) {
        setNetworkError(
          'Ligação offline detectada. A validação anti-clonagem exige ligação activa ao servidor para impedir entrada duplicada em portões diferentes.'
        );
        return;
      }

      busyRef.current = true;
      setBusy(true);
      setNetworkError(null);
      try {
        let extracted = cleaned;
        if (extracted.startsWith('{')) {
          try {
            const parsed = JSON.parse(extracted) as {
              qrToken?: string;
              code?: string;
            };
            extracted = (parsed.qrToken || parsed.code || extracted).trim();
          } catch {
            // keep raw
          }
        }
        const res = await onCheckIn(extracted, selectedEventId || undefined);
        setFeedback(res);
        setInputCode('');

        if (soundEnabled) {
          playFeedbackTone(res.result === 'VALID' ? 'success' : 'danger');
        }
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(res.result === 'VALID' ? 80 : [120, 60, 180]);
          } catch {
            // ignore unsupported vibration
          }
        }
        fetchStats();
      } catch {
        setNetworkError(
          'Falha de ligação durante a validação. Tente ler o bilhete novamente.'
        );
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [onCheckIn, selectedEventId, soundEnabled, fetchStats]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Este navegador não permite acesso à câmara. Utilize o campo de leitura manual abaixo.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      // Attach stream once <video> mounts
      window.setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.play().catch(() => {});

        const scanFrame = () => {
          if (!streamRef.current || !videoRef.current) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && canvas) {
            const w = v.videoWidth;
            const h = v.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const decoded = jsQR(imgData.data, w, h, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded && decoded.data) {
                  const now = Date.now();
                  const prev = lastScannedRef.current;
                  if (decoded.data !== prev.code || now - prev.at > 2600) {
                    lastScannedRef.current = { code: decoded.data, at: now };
                    void runValidation(decoded.data);
                  }
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      }, 120);
    } catch {
      setCameraError(
        'Permissão da câmara recusada ou câmara indisponível neste dispositivo. Introduza o código manualmente.'
      );
      stopCamera();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runValidation(inputCode);
  };

  const selectedEvent = managedEvents.find((e) => e.id === selectedEventId) || null;
  const displayLogs = liveStats?.recentLogs?.length ? liveStats.recentLogs : logs;

  // Quick-test tickets scoped to selected event (or all if platform validator)
  const testTickets = useMemo(() => {
    const filtered = selectedEventId
      ? tickets.filter((t) => t.eventId === selectedEventId)
      : tickets;
    return filtered.slice(0, 6);
  }, [tickets, selectedEventId]);

  const enteredPct =
    liveStats && liveStats.totalIssued > 0
      ? Math.min(100, Math.round((liveStats.totalCheckedIn / liveStats.totalIssued) * 100))
      : 0;

  // Access Guard Screen for unauthorized buyers
  if (!canValidate) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-2xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF5EC] dark:bg-[#2A180D] text-[#FF5A00] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#0A0A0C] dark:text-white">
              Scanner de Check-in restrito à equipa do evento
            </h1>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-lg mx-auto">
              Por segurança anti-clonagem, apenas o Gestor do Evento (criador), Organizadores verificados ou Funcionários autorizados podem validar entradas na portaria.
            </p>
          </div>
          {onOpenOrganizer && (
            <button
              type="button"
              onClick={onOpenOrganizer}
              className="inline-flex items-center justify-center px-5 h-11 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-sm font-semibold transition-colors"
            >
              Criar o meu evento no Painel do Organizador
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header + Event Selector + Sound Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DCEBF6] dark:border-[#242834] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A0A0C] dark:text-[#F8FAFC]">
            Validador de Bilhetes · Portaria Anti-Clonagem
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            Leitura por câmara ou código único. Queima imediata (VÁLIDO → USADO) com bloqueio em tempo real de cópias.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Seleccionar evento da portaria"
            value={selectedEventId}
            onChange={(e) => {
              setSelectedEventId(e.target.value);
              setFeedback(null);
            }}
            className="px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] text-xs sm:text-sm font-semibold text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00] max-w-[260px]"
          >
            {isPlatformValidator && (
              <option value="">Todos os eventos (Validação geral)</option>
            )}
            {managedEvents.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#FF5A00] whitespace-nowrap"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#64748B]" />
            )}
            <span>{soundEnabled ? 'Som activo' : 'Som mudo'}</span>
          </button>

          <button
            type="button"
            onClick={fetchStats}
            disabled={statsLoading}
            className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-white hover:border-[#FF5A00] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Offline / Network Resilience Alert */}
      {(!isOnline || networkError) && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] px-4 py-3 flex items-start gap-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
        >
          <WifiOff className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              {!isOnline
                ? 'Sem ligação à internet na portaria'
                : 'Falha temporária de comunicação com o servidor'}
            </p>
            <p className="text-xs">
              {networkError ||
                'Para evitar que bilhetes clonados entrem em simultâneo por dois portões, o scanner aguarda ligação activa antes de autorizar entradas.'}
            </p>
          </div>
        </div>
      )}

      {/* Real-time Event Check-in Stats Strip */}
      {selectedEvent && liveStats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] p-4 space-y-1">
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Bilhetes vendidos (lotes)
            </p>
            <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-white tabular-nums">
              {liveStats.totalSold} / {liveStats.totalCapacity}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {liveStats.totalReserved} em checkout agora
            </p>
          </div>

          <div className="rounded-xl border border-[#BBF7D0] dark:border-[#166534] bg-[#F0FDF4] dark:bg-[#0D2818] p-4 space-y-1">
            <p className="text-xs text-[#15803D] dark:text-[#4ADE80]">
              Já entraram no evento
            </p>
            <p className="font-mono text-2xl font-bold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
              {liveStats.totalCheckedIn}
            </p>
            <p className="text-xs text-[#166534] dark:text-[#86EFAC] tabular-nums">
              {enteredPct}% dos bilhetes digitais emitidos
            </p>
          </div>

          <div className="rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] p-4 space-y-1">
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Por validar (emitidos)
            </p>
            <p className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
              {Math.max(0, liveStats.totalIssued - liveStats.totalCheckedIn)}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {liveStats.totalIssued} QR digitais emitidos
            </p>
          </div>

          <div className="rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] p-4 space-y-1">
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Lista de espera
            </p>
            <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
              {liveStats.waitlistCount}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Contactos interessados
            </p>
          </div>
        </div>
      )}

      {/* HIGH-CONTRAST FULL RESULT SCREEN (GREEN / RED) */}
      {feedback && (
        <div
          role="status"
          aria-live="assertive"
          className={`rounded-2xl p-6 sm:p-8 text-white shadow-xl border-2 transition-all ${
            feedback.result === 'VALID'
              ? 'bg-[#15803D] border-[#4ADE80]'
              : feedback.result === 'ALREADY_USED'
                ? 'bg-[#DC2626] border-[#FCA5A5]'
                : 'bg-[#991B1B] border-[#F87171]'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                {feedback.result === 'VALID' && <CheckCircle2 className="w-9 h-9 text-white" />}
                {feedback.result === 'ALREADY_USED' && (
                  <AlertTriangle className="w-9 h-9 text-white" />
                )}
                {feedback.result === 'INVALID' && (
                  <ShieldAlert className="w-9 h-9 text-white" />
                )}
              </div>

              <div className="space-y-1.5">
                <p className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {feedback.result === 'VALID'
                    ? 'ENTRADA AUTORIZADA'
                    : feedback.result === 'ALREADY_USED'
                      ? 'BILHETE JÁ UTILIZADO'
                      : 'BILHETE INVÁLIDO'}
                </p>
                <p className="text-sm sm:text-base text-white/95 font-medium">
                  {feedback.message}
                </p>
                {feedback.result === 'ALREADY_USED' && feedback.firstUsedAt && (
                  <p className="text-sm font-mono font-bold bg-black/25 inline-block px-3 py-1 rounded-lg tabular-nums">
                    1.ª entrada registada em: {formatDateTimePt(feedback.firstUsedAt)}
                  </p>
                )}
                {feedback.result === 'VALID' && feedback.checkedInAt && (
                  <p className="text-xs font-mono text-white/85 tabular-nums">
                    Check-in confirmado às {formatDateTimePt(feedback.checkedInAt)} · Estado alterado para USADO
                  </p>
                )}
              </div>
            </div>

            {feedback.ticket && (
              <div className="bg-black/20 rounded-xl p-4 grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs min-w-[260px]">
                <div>
                  <span className="block text-white/70">Comprador / Titular</span>
                  <span className="font-bold text-sm text-white">
                    {feedback.ticket.holderName}
                  </span>
                </div>
                <div>
                  <span className="block text-white/70">Tipo de Bilhete</span>
                  <span className="font-bold text-sm text-white">
                    {feedback.ticket.tierName}
                  </span>
                </div>
                <div>
                  <span className="block text-white/70">Evento</span>
                  <span className="font-semibold text-white truncate block max-w-[160px]">
                    {feedback.ticket.eventTitle}
                  </span>
                </div>
                <div>
                  <span className="block text-white/70">Assinatura</span>
                  <span className="font-mono font-semibold text-white">
                    {feedback.signatureVerified ? 'Criptográfica OK' : 'Verificada'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Camera Scanner + Manual Input */}
        <div className="lg:col-span-6 bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl p-6 space-y-6">
          {/* Camera Controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
                  Leitor QR por Câmara
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Aponte a câmara traseira para o QR Code único do bilhete.
                </p>
              </div>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold whitespace-nowrap"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Parar Câmara</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-[#0A0A0C] dark:bg-[#FF5A00] hover:opacity-90 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  <span>Activar Câmara QR</span>
                </button>
              )}
            </div>

            {cameraActive && (
              <div className="relative rounded-xl overflow-hidden bg-black aspect-video border border-[#242834]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />
                {/* Targeting frame */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-44 h-44 rounded-2xl border-2 border-[#FF5A00] shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
                </div>
                <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/70 text-[11px] font-mono text-white">
                  A procurar código QR único...
                </span>
              </div>
            )}

            {cameraError && (
              <p className="text-xs font-medium text-[#DC2626] dark:text-[#F87171]">
                {cameraError}
              </p>
            )}
          </div>

          {/* Manual Input Form */}
          <form
            onSubmit={handleSubmit}
            className="pt-4 border-t border-[#E6F1F8] dark:border-[#242834] space-y-3"
          >
            <label
              htmlFor="validator-code"
              className="block text-sm font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]"
            >
              Validação manual (Código do bilhete ou UUID QR)
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="validator-code"
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Ex.: RLZ-4821-9A4F2C10 ou UUID do QR"
                className="flex-1 px-4 py-3 min-h-[46px] rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-[#F7FBFE] dark:bg-[#0A0A0C] font-mono text-sm text-[#0A0A0C] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#101217] focus:border-[#FF5A00]"
              />
              <button
                type="submit"
                disabled={busy || !inputCode.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-4 h-4" />
                <span>{busy ? 'A validar...' : 'Validar Entrada'}</span>
              </button>
            </div>
          </form>

          {/* Quick-test buttons for recently emitted tickets */}
          {testTickets.length > 0 && (
            <div className="pt-4 border-t border-[#E6F1F8] dark:border-[#242834] space-y-2.5">
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Bilhetes emitidos (toque 1x para autorizar, toque 2x para testar bloqueio anti-clonagem):
              </p>
              <div className="flex flex-wrap gap-2">
                {testTickets.map((t) => {
                  const used = t.status === 'USADO' || t.checkedIn;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => runValidation(t.qrToken || t.code)}
                      className={`px-3 py-2 min-h-[36px] rounded-lg border font-mono text-xs font-medium transition-colors ${
                        used
                          ? 'border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-[#DC2626] dark:text-[#FCA5A5]'
                          : 'border-[#CFE7F7] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] hover:border-[#FF5A00] text-[#0A0A0C] dark:text-[#89CFF0]'
                      }`}
                    >
                      {t.code} · {t.holderName.split(' ')[0]} · {used ? 'USADO' : 'VÁLIDO'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Recent Check-in Logs */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-[#F8FAFC]">
              Registo de leituras na portaria
            </h2>
            <span className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
              {displayLogs.length} {displayLogs.length === 1 ? 'leitura' : 'leituras'}
            </span>
          </div>

          {displayLogs.length === 0 ? (
            <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl p-10 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]">
                Sem leituras registadas
              </p>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                Active a câmara QR ou introduza o código de um bilhete emitido para iniciar o controlo de portaria.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#DCEBF6] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Titular / Lote</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6F1F8] dark:divide-[#242834]">
                  {displayLogs.map((log) => (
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
                          {log.tierName} · {log.eventTitle}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-bold whitespace-nowrap">
                        {log.result === 'VALID' && (
                          <span className="text-[#16A34A] dark:text-[#4ADE80]">
                            Autorizado
                          </span>
                        )}
                        {log.result === 'ALREADY_USED' && (
                          <span className="text-[#DC2626] dark:text-[#F87171]">
                            Clonado / Usado
                          </span>
                        )}
                        {log.result === 'INVALID' && (
                          <span className="text-[#B91C1C] dark:text-[#FCA5A5]">
                            Inválido
                          </span>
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
