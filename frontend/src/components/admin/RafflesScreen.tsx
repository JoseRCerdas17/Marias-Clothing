'use client';

import { CSSProperties, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

interface RaffleEntry {
  id: number;
  raffle_id: number;
  handle: string;
  result: "ganador" | "suplente" | "descartado" | null;
  position: number | null;
  created_at: string;
  is_duplicate?: boolean;
}

interface Raffle {
  id: number;
  title: string;
  prize: string;
  status: "borrador" | "sorteado";
  winners_count: number;
  substitutes_count: number;
  notes: string | null;
  created_at: string;
  drawn_at: string | null;
  participants_count: number;
}

interface RaffleDetail extends Raffle {
  entries: RaffleEntry[];
}

interface BulkResult {
  added: number;
  duplicates: number;
  invalid_lines: string[];
}

function formatDateTime(value: string | null) {
  if (!value) return "Sin fecha";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("es-CR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function sortedByPosition(entries: RaffleEntry[]) {
  return [...entries].sort((a, b) => {
    const positionA = a.position ?? Number.MAX_SAFE_INTEGER;
    const positionB = b.position ?? Number.MAX_SAFE_INTEGER;
    if (positionA !== positionB) return positionA - positionB;
    return a.id - b.id;
  });
}

const CONFETTI_COLORS = ["#A8326F", "#F8C3E2", "#141210", "#8A7F6B", "#F8C3E2"];

function DrawAnimation({ detail, onDone }: { detail: RaffleDetail; onDone: () => void }) {
  const winners = useMemo(() => sortedByPosition(detail.entries.filter((entry) => entry.result === "ganador")), [detail.entries]);
  const participants = useMemo(() => detail.entries.map((entry) => entry.handle), [detail.entries]);
  const [winnerIndex, setWinnerIndex] = useState(0);
  const [phase, setPhase] = useState<"giro" | "suspenso" | "revelado">("giro");
  const [landed, setLanded] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const onDoneRef = useRef(onDone);
  const currentWinner = winners[winnerIndex];

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  // Sonidos sintetizados con WebAudio (sin archivos ni dependencias): tics de
  // ruleta que se frenan, pulso de suspenso y fanfarria al revelar.
  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (mutedRef.current) return null;
    try {
      if (!audioContextRef.current) {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return null;
        audioContextRef.current = new AudioCtor();
      }
      const context = audioContextRef.current;
      if (context.state === "suspended") void context.resume();
      return context;
    } catch {
      return null;
    }
  }, []);

  const playTone = useCallback((frequency: number, offsetSeconds: number, durationSeconds: number, type: OscillatorType, volume: number) => {
    const context = ensureAudioContext();
    // Si el navegador aún no desbloqueó el audio, no encolamos sonidos: así no
    // suenan tarde ni en ráfaga cuando por fin se activa.
    if (!context || mutedRef.current || context.state !== "running") return;
    const startAt = context.currentTime + offsetSeconds;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSeconds);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + durationSeconds + 0.05);
  }, [ensureAudioContext]);

  const playTick = useCallback(() => playTone(950, 0, 0.045, "square", 0.03), [playTone]);
  const playSuspensePulse = useCallback(() => {
    playTone(98, 0, 0.3, "sine", 0.16);
    playTone(98, 0.38, 0.3, "sine", 0.16);
  }, [playTone]);
  const playFanfare = useCallback(() => {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      playTone(frequency, index * 0.11, 0.4, "triangle", 0.12);
    });
    playTone(1318.5, 0.46, 0.55, "triangle", 0.08);
  }, [playTone]);

  const finish = useCallback(() => onDoneRef.current(), []);

  // Ritmo pensado para grabar/transmitir: giro largo y pausa de suspenso. El
  // revelado se queda fijo hasta que la persona toca "Siguiente ganadora".
  // Con muchas ganadoras se acorta un poco para no alargarlo eternamente.
  const rollMs = winners.length > 3 ? 2600 : 3800;
  const suspenseMs = rollMs + (winners.length > 3 ? 800 : 1400);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    if (winners.length === 0) {
      finish();
      return;
    }
    ensureAudioContext();

    // Tics en tiempos absolutos, frenando igual que la ruleta visual. El
    // primer tic suena ya (t=0) y todos se cancelan en el instante exacto en
    // que la ruleta se detiene (rollMs): no queda sonido de cola.
    const tickTimes: number[] = [];
    let tickAt = 0;
    let tickDelay = 35;
    while (tickAt < rollMs) {
      tickTimes.push(tickAt);
      tickAt += tickDelay;
      tickDelay *= 1.12;
    }
    const tickTimers = tickTimes.map((at) => window.setTimeout(playTick, at));
    const stopTicks = () => tickTimers.forEach((timer) => window.clearTimeout(timer));

    const timers = [
      window.setTimeout(() => {
        stopTicks();
        setPhase("suspenso");
        playSuspensePulse();
      }, rollMs),
      window.setTimeout(() => setPhase("revelado"), suspenseMs),
      window.setTimeout(() => {
        setLanded(true);
        playFanfare();
      }, suspenseMs + 800),
    ];

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      stopTicks();
    };
  }, [ensureAudioContext, finish, playFanfare, playSuspensePulse, playTick, winnerIndex, winners.length, rollMs, suspenseMs]);

  function handleNextWinner() {
    playTone(660, 0, 0.09, "triangle", 0.07);
    if (winnerIndex + 1 < winners.length) {
      setPhase("giro");
      setLanded(false);
      setWinnerIndex(winnerIndex + 1);
    } else {
      finish();
    }
  }

  function handleToggleMute() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;
    if (!nextMuted) ensureAudioContext();
  }

  if (!currentWinner) return null;

  const rotated = participants.length
    ? [...participants.slice(winnerIndex * 3), ...participants.slice(0, winnerIndex * 3)]
    : [];
  const others = rotated.filter((handle) => handle !== currentWinner.handle).slice(0, 23);
  const visualNames = others.length ? [...others, currentWinner.handle] : ["···", currentWinner.handle];
  const rowHeight = 72;
  const distance = -((visualNames.length - 1) * rowHeight);
  // La ruleta se detiene UNA fila antes de la ganadora: ella queda justo fuera
  // de la pantalla. Recién en el revelado da el último paso hasta su nombre.
  const preFinalDistance = distance + rowHeight;
  const confetti = Array.from({ length: 28 }, (_, index) => ({
    left: (index * 37 + winnerIndex * 13) % 100,
    delay: ((index * 53) % 700) / 1000,
    drift: ((index * 29) % 81) - 40,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    wide: index % 3 === 0,
  }));

  return (
    <div onPointerDown={ensureAudioContext} className="fixed inset-0 z-[120] flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-cream px-5 py-8 text-center">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-accent/15 blur-[110px] animate-pulse" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 gradient-mesh opacity-80" />

      {landed && (
        <div key={`confetti-${winnerIndex}`} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {confetti.map((piece, index) => (
            <span
              key={index}
              className="animate-confetti-fall absolute top-0 block rounded-[2px]"
              style={{
                left: `${piece.left}%`,
                width: piece.wide ? 10 : 7,
                height: piece.wide ? 7 : 13,
                backgroundColor: piece.color,
                animationDelay: `${piece.delay}s`,
                "--confetti-drift": `${piece.drift}px`,
              } as CSSProperties}
            />
          ))}
        </div>
      )}

      <div className="relative z-10 flex w-full max-w-[560px] flex-col items-center">
        <p className="text-[11px] uppercase tracking-[0.28em] text-accent-dark">✦ Sorteo en vivo ✦</p>
        <h2 className="mt-3 max-w-full break-words text-[38px] tracking-[-1.16px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>
          {detail.title}
        </h2>
        <p className="mt-2 max-w-full break-words text-[15px] text-smoke">{detail.prize}</p>

        <div className="mt-6 flex items-center gap-2" aria-label={`Ganador ${winnerIndex + 1} de ${winners.length}`}>
          {winners.map((winner, index) => (
            <span
              key={winner.id}
              className={`h-2.5 rounded-full transition-all duration-500 ${index < winnerIndex || (index === winnerIndex && landed) ? "w-8 bg-accent-dark" : index === winnerIndex ? "w-8 bg-accent-dark/60" : "w-2.5 bg-line"}`}
            />
          ))}
        </div>
        <p className="mt-3 text-[12px] uppercase tracking-[0.18em] text-iron-gray">
          Ganador {winnerIndex + 1} de {winners.length} · {participants.length} participantes
        </p>

        <div
          className={`relative mt-5 h-[72px] w-full max-w-[520px] overflow-hidden rounded-3xl border bg-surface transition-colors duration-500 ${phase === "revelado" ? "border-accent-dark shadow-[0_0_60px_rgba(168,50,111,0.35)]" : "border-line"}`}
          aria-label={`Sorteando ganador ${winnerIndex + 1}`}
        >
          <div
            key={`${currentWinner.id}-${winnerIndex}`}
            className={phase === "revelado" ? "animate-raffle-step" : "animate-raffle-roll"}
            style={
              phase === "revelado"
                ? ({ "--raffle-from": `${preFinalDistance}px`, "--raffle-distance": `${distance}px` } as CSSProperties)
                : ({ "--raffle-distance": `${preFinalDistance}px`, animationDuration: `${rollMs}ms` } as CSSProperties)
            }
          >
            {visualNames.map((handle, index) => (
              <div
                key={`${handle}-${index}`}
                className={`flex h-[72px] items-center justify-center px-4 text-[26px] ${index === visualNames.length - 1 ? "font-semibold text-accent-dark" : "text-ink"}`}
              >
                <span className="min-w-0 break-all">@{handle}</span>
              </div>
            ))}
          </div>

        </div>

        <div className="mt-6 flex min-h-[92px] flex-col items-center justify-center" aria-live="polite">
          {phase === "giro" && (
            <p className="animate-pulse text-[15px] text-smoke">La ruleta de nombres va girando entre las {participants.length} participantes…</p>
          )}
          {phase === "suspenso" && (
            <p className="animate-pulse text-[20px] text-accent-dark" style={{ fontFamily: "var(--font-cormorant)" }}>¿Quién será? Está a un solo paso…</p>
          )}
          {phase === "revelado" && !landed && (
            <p className="animate-pulse text-[20px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>¡Y la ganadora es…!</p>
          )}
          {landed && (
            <div key={`reveal-${winnerIndex}`} className="animate-raffle-pop">
              <p className="text-[13px] uppercase tracking-[0.28em] text-accent-dark">¡Felicitaciones!</p>
              <p className="mt-1 max-w-full break-all text-[34px] font-semibold leading-tight text-ink">@{currentWinner.handle}</p>
            </div>
          )}
        </div>

        {landed && (
          <button
            type="button"
            onClick={handleNextWinner}
            className="animate-raffle-pop mt-1 min-h-12 rounded-full bg-gold-accent px-8 py-3.5 text-[15px] font-semibold text-ink shadow-[0_12px_40px_rgba(168,50,111,0.35)] transition-all hover:bg-surface active:scale-[0.98]"
          >
            {winnerIndex + 1 < winners.length ? "Siguiente ganadora →" : "Ver resultado final"}
          </button>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={!muted}
            className="min-h-11 rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/60 hover:text-accent-dark"
          >
            {muted ? "Silenciado 🔇" : "Sonido activado 🔊"}
          </button>
          <button
            type="button"
            onClick={finish}
            className="min-h-11 rounded-full border border-line px-6 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/60 hover:text-accent-dark"
          >
            Saltar animación
          </button>
        </div>
      </div>
    </div>
  );
}

export default function RafflesScreen({ apiUrl, token, onUnauthorized, onBack }: { apiUrl: string; token: string; onUnauthorized: () => void; onBack: () => void }) {
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [detail, setDetail] = useState<RaffleDetail | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ title: "", prize: "", winners_count: "1", substitutes_count: "0", notes: "" });
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState<BulkResult | null>(null);
  const [singleHandle, setSingleHandle] = useState("");
  const [search, setSearch] = useState("");
  const [confirmDraw, setConfirmDraw] = useState(false);
  const [animatingDetail, setAnimatingDetail] = useState<RaffleDetail | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function request<T>(path: string, options: RequestInit = {}) {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers },
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401) {
      onUnauthorized();
      throw new Error("La sesión administrativa ya no es válida");
    }
    if (!response.ok) {
      const message = data?.detail;
      throw new Error(typeof message === "string" && message.trim() ? message : "No se pudo completar la solicitud. Inténtalo de nuevo.");
    }
    return data as T;
  }

  async function loadRaffles() {
    setLoading("load");
    setError(null);
    try {
      const data = await request<Raffle[]>("/admin/raffles");
      setRaffles(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudieron cargar los sorteos");
    } finally {
      setLoading(null);
    }
  }

  async function loadDetail(raffleId: number) {
    setLoading("detail");
    setError(null);
    try {
      const data = await request<RaffleDetail>(`/admin/raffles/${raffleId}`);
      setDetail(data);
      return data;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo cargar el sorteo");
      return null;
    } finally {
      setLoading(null);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRaffles(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const winners = useMemo(() => (detail ? sortedByPosition(detail.entries.filter((entry) => entry.result === "ganador")) : []), [detail]);
  const substitutes = useMemo(() => (detail ? sortedByPosition(detail.entries.filter((entry) => entry.result === "suplente")) : []), [detail]);
  const discarded = useMemo(() => (detail ? detail.entries.filter((entry) => entry.result === "descartado") : []), [detail]);
  const filteredEntries = useMemo(() => {
    if (!detail) return [];
    const query = search.trim().toLowerCase();
    const entries = [...detail.entries].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
    return query ? entries.filter((entry) => entry.handle.toLowerCase().includes(query)) : entries;
  }, [detail, search]);

  const needsMoreParticipants = detail ? Math.max(0, detail.winners_count - detail.participants_count) : 0;
  const canDraw = Boolean(detail && detail.status === "borrador" && needsMoreParticipants === 0);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const winnersCount = Number(createForm.winners_count);
    const substitutesCount = Number(createForm.substitutes_count);
    if (!createForm.title.trim()) {
      setError("El título del sorteo es obligatorio");
      return;
    }
    if (!createForm.prize.trim()) {
      setError("El premio del sorteo es obligatorio");
      return;
    }
    if (!Number.isInteger(winnersCount) || winnersCount < 1) {
      setError("La cantidad de ganadores debe ser un número entero mayor o igual que 1");
      return;
    }
    if (!Number.isInteger(substitutesCount) || substitutesCount < 0) {
      setError("La cantidad de suplentes debe ser un número entero mayor o igual que 0");
      return;
    }
    setLoading("create");
    setError(null);
    setSuccess(null);
    try {
      const created = await request<RaffleDetail>("/admin/raffles", {
        method: "POST",
        body: JSON.stringify({
          title: createForm.title.trim(),
          prize: createForm.prize.trim(),
          winners_count: winnersCount,
          substitutes_count: substitutesCount,
          notes: createForm.notes.trim() || null,
        }),
      });
      setCreateForm({ title: "", prize: "", winners_count: "1", substitutes_count: "0", notes: "" });
      setShowCreate(false);
      setDetail(created);
      setSearch("");
      setBulkResult(null);
      setBulkText("");
      setSuccess("Sorteo creado correctamente");
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo crear el sorteo");
    } finally {
      setLoading(null);
    }
  }

  async function handleBulk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    if (!bulkText.trim()) {
      setError("Pega al menos un usuario para agregar");
      return;
    }
    setLoading("bulk");
    setError(null);
    setSuccess(null);
    try {
      const result = await request<BulkResult>(`/admin/raffles/${detail.id}/entries/bulk`, {
        method: "POST",
        body: JSON.stringify({ text: bulkText }),
      });
      setBulkResult(result);
      await loadDetail(detail.id);
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudieron agregar los usuarios");
    } finally {
      setLoading(null);
    }
  }

  async function handleSingle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    if (!singleHandle.trim()) {
      setError("Escribe un usuario de Instagram para agregarlo");
      return;
    }
    setLoading("single");
    setError(null);
    setSuccess(null);
    try {
      const result = await request<RaffleEntry>(`/admin/raffles/${detail.id}/entries`, {
        method: "POST",
        body: JSON.stringify({ handle: singleHandle.trim() }),
      });
      setSuccess(result.is_duplicate ? `@${result.handle} ya estaba en la lista` : `@${result.handle} agregado correctamente`);
      setSingleHandle("");
      await loadDetail(detail.id);
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo agregar el usuario");
    } finally {
      setLoading(null);
    }
  }

  async function handleDeleteEntry(entry: RaffleEntry) {
    if (!detail) return;
    if (!window.confirm(`¿Eliminar a @${entry.handle} de la lista? Esta acción no se puede deshacer.`)) return;
    setLoading(`delete-${entry.id}`);
    setError(null);
    setSuccess(null);
    try {
      await request(`/admin/raffles/${detail.id}/entries/${entry.id}`, { method: "DELETE" });
      setSuccess(`@${entry.handle} eliminado de la lista`);
      await loadDetail(detail.id);
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo eliminar el participante");
    } finally {
      setLoading(null);
    }
  }

  async function handleDraw() {
    if (!detail) return;
    setLoading("draw");
    setError(null);
    setSuccess(null);
    try {
      const drawn = await request<RaffleDetail>(`/admin/raffles/${detail.id}/draw`, { method: "POST" });
      setDetail(drawn);
      setConfirmDraw(false);
      setCopied(false);
      setAnimatingDetail(drawn);
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo realizar el sorteo");
    } finally {
      setLoading(null);
    }
  }

  async function handleDiscard(entry: RaffleEntry) {
    if (!detail) return;
    if (!window.confirm(`¿Descartar a @${entry.handle} como ganador? Esta acción no se puede deshacer y se promoverá al siguiente suplente.`)) return;
    const nextSubstitute = substitutes[0];
    setLoading(`discard-${entry.id}`);
    setError(null);
    setSuccess(null);
    try {
      const updated = await request<RaffleDetail>(`/admin/raffles/${detail.id}/entries/${entry.id}/discard`, { method: "POST" });
      setDetail(updated);
      setCopied(false);
      setSuccess(nextSubstitute ? `@${entry.handle} descartado. @${nextSubstitute.handle} es ahora ganador.` : `@${entry.handle} descartado correctamente`);
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo descartar al ganador");
    } finally {
      setLoading(null);
    }
  }

  async function handleDeleteRaffle(raffle: Raffle) {
    if (!window.confirm(`¿Eliminar el sorteo “${raffle.title}”? Se borrará también la lista de participantes${raffle.status === "sorteado" ? " y el resultado" : ""}. Esta acción no se puede deshacer.`)) return;
    setLoading(`delete-raffle-${raffle.id}`);
    setError(null);
    setSuccess(null);
    try {
      await request(`/admin/raffles/${raffle.id}`, { method: "DELETE" });
      if (detail?.id === raffle.id) backToList();
      setSuccess("Sorteo eliminado correctamente");
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo eliminar el sorteo");
    } finally {
      setLoading(null);
    }
  }

  async function handleRedraw() {
    if (!detail) return;
    if (!window.confirm("¿Volver a sortear este sorteo? Se borrará el resultado anterior (ganadoras y suplentes) y el sorteo volverá a borrador para que puedas revisar la lista y sortear de nuevo. Esta acción no se puede deshacer.")) return;
    setLoading("redraw");
    setError(null);
    setSuccess(null);
    try {
      const reset = await request<RaffleDetail>(`/admin/raffles/${detail.id}/redraw`, { method: "POST" });
      setDetail(reset);
      setCopied(false);
      setConfirmDraw(false);
      setSuccess("Sorteo reiniciado: quedó en borrador. Revisa la lista y vuelve a sortear cuando quieras.");
      await loadRaffles();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo reiniciar el sorteo");
    } finally {
      setLoading(null);
    }
  }

  async function handleCopyWinners() {
    if (!detail) return;
    const text = winners.map((entry) => `@${entry.handle}`).join("\n");
    setError(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setSuccess("Ganadores copiados al portapapeles");
    } catch {
      setError("No se pudo copiar la lista. Copia los nombres manualmente.");
    }
  }

  function openRaffle(raffle: Raffle) {
    setDetail(null);
    setSearch("");
    setBulkResult(null);
    setBulkText("");
    setSingleHandle("");
    setConfirmDraw(false);
    setCopied(false);
    setError(null);
    setSuccess(null);
    void loadDetail(raffle.id);
  }

  function backToList() {
    setDetail(null);
    setSearch("");
    setBulkResult(null);
    setBulkText("");
    setSingleHandle("");
    setConfirmDraw(false);
    setCopied(false);
    setAnimatingDetail(null);
  }

  if (animatingDetail) {
    return <DrawAnimation detail={animatingDetail} onDone={() => setAnimatingDetail(null)} />;
  }

  if (detail) {
    const isDrawn = detail.status === "sorteado";
    return (
      <section className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={backToList} disabled={loading !== null} className="min-h-11 rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50">
            ← Volver a sorteos
          </button>
          <span className={`rounded-full px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] ${isDrawn ? "bg-gold-accent/15 text-accent-dark" : "bg-line/10 text-smoke"}`}>
            {isDrawn ? "Sorteado" : "Borrador"}
          </span>
        </div>

        <header className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Sorteo</p>
          <h2 className="mt-2 break-words text-[38px] tracking-[-1.16px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>{detail.title}</h2>
          <p className="mt-2 break-words text-[15px] text-smoke">{detail.prize}</p>
          <p className="mt-2 text-[13px] text-iron-gray">
            Creado el {formatDateTime(detail.created_at)}
            {detail.drawn_at ? ` · Sorteado el ${formatDateTime(detail.drawn_at)}` : ""}
          </p>
          {detail.notes && <p className="mt-2 break-words text-[13px] text-smoke">Nota: {detail.notes}</p>}
        </header>

        {error && <div role="alert" className="rounded-2xl border border-red-500/50 bg-red-400/5 px-5 py-4 text-[14px] text-red-700">{error}</div>}
        {success && <div className="rounded-2xl border border-accent-dark/50 bg-gold-accent/5 px-5 py-4 text-[14px] text-accent-dark">{success}</div>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="glass min-w-0 rounded-2xl p-5">
            <p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Participantes</p>
            <p className="mt-2 text-[26px] text-ink">{detail.participants_count}</p>
          </div>
          <div className="glass min-w-0 rounded-2xl p-5">
            <p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Ganadores</p>
            <p className="mt-2 text-[26px] text-accent-dark">{detail.winners_count}</p>
          </div>
          <div className="glass min-w-0 rounded-2xl p-5">
            <p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Suplentes</p>
            <p className="mt-2 text-[26px] text-ink">{detail.substitutes_count}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {isDrawn && (
            <>
              <button type="button" onClick={() => setAnimatingDetail(detail)} className="min-h-11 rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark">
                ▶ Ver animación otra vez
              </button>
              <button type="button" onClick={() => void handleRedraw()} disabled={loading === "redraw"} className="min-h-11 rounded-full border border-accent-dark/50 px-5 py-3 text-[13px] text-accent-dark transition-colors hover:bg-gold-accent hover:text-ink disabled:opacity-50">
                {loading === "redraw" ? "Reiniciando..." : "Volver a sortear"}
              </button>
            </>
          )}
          <button type="button" onClick={() => void handleDeleteRaffle(detail)} disabled={loading === `delete-raffle-${detail.id}`} className="min-h-11 rounded-full border border-red-500/30 px-5 py-3 text-[13px] text-red-700 transition-colors hover:border-red-300/70 hover:text-red-800 disabled:opacity-50">
            {loading === `delete-raffle-${detail.id}` ? "Eliminando..." : "Eliminar sorteo"}
          </button>
        </div>

        {loading === "detail" && !detail.entries.length && detail.participants_count === 0 ? (
          <p className="py-8 text-center text-[14px] text-iron-gray">Cargando sorteo...</p>
        ) : isDrawn ? (
          <div className="space-y-6 pb-4">
            <div className="glass min-w-0 rounded-3xl p-5 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[25px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Ganadores</h3>
                <button type="button" onClick={() => void handleCopyWinners()} disabled={winners.length === 0} className="min-h-11 rounded-full bg-accent px-5 py-3 text-[13px] text-ink transition-colors hover:bg-gold-accent hover:text-ink disabled:opacity-50">
                  {copied ? "Copiado" : "Copiar ganadores"}
                </button>
              </div>
              <div className="mt-5 space-y-3">
                {winners.length ? winners.map((entry) => (
                  <article key={entry.id} className="min-w-0 rounded-2xl border border-accent-dark/30 bg-gold-accent/5 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-gold-accent px-2.5 py-1 text-[11px] font-semibold text-ink">#{entry.position ?? "—"}</span>
                      <span className="min-w-0 break-all text-[16px] text-ink">@{entry.handle}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={`https://instagram.com/${entry.handle}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-line px-4 py-2 text-[12px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark">
                        Abrir perfil
                      </a>
                      <button type="button" onClick={() => void handleDiscard(entry)} disabled={loading === `discard-${entry.id}`} className="min-h-11 rounded-full border border-red-500/30 px-4 py-2 text-[12px] text-red-700 transition-colors hover:border-red-300/70 hover:text-red-800 disabled:opacity-50">
                        {loading === `discard-${entry.id}` ? "Descartando..." : "Descartar"}
                      </button>
                    </div>
                  </article>
                )) : <p className="text-[14px] text-iron-gray">Todavía no hay ganadores registrados.</p>}
              </div>
            </div>

            <div className="glass min-w-0 rounded-3xl p-5 md:p-7">
              <h3 className="text-[25px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Suplentes</h3>
              <div className="mt-5 space-y-3">
                {substitutes.length ? substitutes.map((entry) => (
                  <article key={entry.id} className="min-w-0 rounded-2xl border border-line bg-surface/70 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-line/10 px-2.5 py-1 text-[11px] text-smoke">#{entry.position ?? "—"}</span>
                      <span className="min-w-0 break-all text-[16px] text-ink">@{entry.handle}</span>
                    </div>
                    <a href={`https://instagram.com/${entry.handle}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-full border border-line px-4 py-2 text-[12px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark">
                      Abrir perfil
                    </a>
                  </article>
                )) : <p className="text-[14px] text-iron-gray">No quedaron suplentes en este sorteo.</p>}
              </div>
            </div>

            {discarded.length > 0 && (
              <div className="glass min-w-0 rounded-3xl p-5 opacity-70 md:p-7">
                <h3 className="text-[25px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Descartados</h3>
                <div className="mt-4 space-y-2">
                  {discarded.map((entry) => (
                    <p key={entry.id} className="min-w-0 break-all text-[14px] text-iron-gray line-through">@{entry.handle}</p>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6 pb-4">
            <form onSubmit={handleBulk} className="glass min-w-0 rounded-3xl p-5 md:p-7">
              <label htmlFor="raffle-bulk-text" className="block text-[20px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>
                Pega aquí los usuarios (uno por línea)
              </label>
              <p className="mt-1 text-[12px] text-iron-gray">También acepta comas o punto y coma. Puedes pegar enlaces de perfil de Instagram.</p>
              <textarea
                id="raffle-bulk-text"
                className="admin-input mt-4 min-h-[160px] w-full"
                value={bulkText}
                onChange={(event) => setBulkText(event.target.value)}
                placeholder={"@usuario\ninstagram.com/otro.usuario\ntercero_us"}
              />
              <button type="submit" disabled={loading === "bulk"} className="mt-4 min-h-12 w-full rounded-full bg-accent px-7 py-3.5 text-[14px] font-medium text-ink transition-all hover:bg-gold-accent hover:text-ink disabled:opacity-50 sm:w-auto">
                {loading === "bulk" ? "Agregando..." : "Agregar"}
              </button>
              {bulkResult && (
                <div className="mt-4 rounded-2xl border border-line bg-line/30 p-4 text-[13px] leading-relaxed text-smoke" role="status">
                  <p><span className="text-accent-dark">Agregados:</span> {bulkResult.added} · <span className="text-ink">Repetidos:</span> {bulkResult.duplicates} · <span className="text-red-700">Líneas no válidas:</span> {bulkResult.invalid_lines.length}</p>
                  {bulkResult.invalid_lines.length > 0 && (
                    <div className="mt-2">
                      <p className="text-red-700">Revisa estas líneas:</p>
                      <ul className="mt-1 space-y-1">
                        {bulkResult.invalid_lines.map((line, index) => (
                          <li key={`${line}-${index}`} className="min-w-0 break-all text-red-800">“{line}”</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </form>

            <form onSubmit={handleSingle} className="glass min-w-0 rounded-3xl p-5 md:p-7">
              <label htmlFor="raffle-single-handle" className="block text-[20px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>
                Agregar un solo usuario
              </label>
              <div className="mt-4 flex min-w-0 flex-col gap-3 sm:flex-row">
                <input
                  id="raffle-single-handle"
                  className="admin-input min-w-0 flex-1"
                  value={singleHandle}
                  onChange={(event) => setSingleHandle(event.target.value)}
                  placeholder="@usuario o enlace de Instagram"
                  autoCapitalize="none"
                  autoCorrect="off"
                />
                <button type="submit" disabled={loading === "single"} className="min-h-11 shrink-0 rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50">
                  {loading === "single" ? "Agregando..." : "Agregar usuario"}
                </button>
              </div>
            </form>

            <div className="glass min-w-0 rounded-3xl p-5 md:p-7">
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="text-[25px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Participantes</h3>
                  <p className="mt-1 text-[12px] text-iron-gray">Mostrando {filteredEntries.length} de {detail.participants_count}</p>
                </div>
                <input
                  className="admin-input w-full"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar participante"
                  aria-label="Buscar participante"
                />
              </div>

              <div className="mt-5 space-y-3 md:hidden">
                {filteredEntries.length ? filteredEntries.map((entry) => (
                  <article key={entry.id} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-line bg-surface/70 p-4">
                    <span className="min-w-0 break-all text-[15px] text-ink">@{entry.handle}</span>
                    <button type="button" onClick={() => void handleDeleteEntry(entry)} disabled={loading === `delete-${entry.id}`} aria-label={`Eliminar a ${entry.handle}`} className="min-h-11 min-w-11 shrink-0 rounded-full border border-red-500/30 px-3 py-2 text-[12px] text-red-700 transition-colors hover:border-red-300/70 hover:text-red-800 disabled:opacity-50">
                      {loading === `delete-${entry.id}` ? "..." : "Eliminar"}
                    </button>
                  </article>
                )) : <p className="py-6 text-center text-[14px] text-iron-gray">{detail.participants_count ? "No se encontraron participantes con esa búsqueda." : "Todavía no hay participantes. Pega la lista arriba para empezar."}</p>}
              </div>

              <div className="mt-5 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-[13px]">
                  <thead className="text-iron-gray">
                    <tr><th className="pb-3">Usuario</th><th className="pb-3 text-right">Acciones</th></tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id} className="border-t border-line">
                        <td className="max-w-[420px] break-all py-4 text-ink">@{entry.handle}</td>
                        <td className="py-4 text-right">
                          <button type="button" onClick={() => void handleDeleteEntry(entry)} disabled={loading === `delete-${entry.id}`} aria-label={`Eliminar a ${entry.handle}`} className="min-h-11 rounded-full border border-red-500/30 px-4 py-2 text-[12px] text-red-700 transition-colors hover:border-red-300/70 hover:text-red-800 disabled:opacity-50">
                            {loading === `delete-${entry.id}` ? "Eliminando..." : "Eliminar"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredEntries.length === 0 && <p className="py-6 text-center text-[14px] text-iron-gray">{detail.participants_count ? "No se encontraron participantes con esa búsqueda." : "Todavía no hay participantes. Pega la lista arriba para empezar."}</p>}
              </div>
            </div>

            {confirmDraw && (
              <div role="alertdialog" aria-label="Confirmar sorteo" className="rounded-3xl border border-accent-dark/50 bg-gold-accent/5 p-5 md:p-7">
                <h3 className="text-[22px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>¿Realizar el sorteo ahora?</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-smoke">
                  Se elegirán {detail.winners_count} {detail.winners_count === 1 ? "ganador" : "ganadores"}
                  {detail.substitutes_count > 0 ? ` y hasta ${detail.substitutes_count} ${detail.substitutes_count === 1 ? "suplente" : "suplentes"}` : ""} entre {detail.participants_count} participantes.
                  Esta acción no se puede deshacer.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void handleDraw()} disabled={loading === "draw"} className="min-h-11 rounded-full bg-accent px-6 py-3 text-[13px] font-medium text-ink transition-colors hover:bg-gold-accent hover:text-ink disabled:opacity-50">
                    {loading === "draw" ? "Sorteando..." : "Confirmar sorteo"}
                  </button>
                  <button type="button" onClick={() => setConfirmDraw(false)} disabled={loading === "draw"} className="min-h-11 rounded-full border border-line px-6 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50">
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 rounded-3xl border border-line bg-carbon-canvas/95 p-4 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-0">
              <button type="button" onClick={() => setConfirmDraw(true)} disabled={!canDraw || confirmDraw} className="min-h-12 w-full rounded-full bg-gold-accent px-7 py-3.5 text-[15px] font-semibold text-ink transition-all hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40 md:w-auto">
                Sortear
              </button>
              <p className="mt-3 text-[12px] leading-relaxed text-iron-gray" role="status">
                {needsMoreParticipants > 0
                  ? `Faltan ${needsMoreParticipants} ${needsMoreParticipants === 1 ? "participante" : "participantes"} más: el sorteo necesita al menos ${detail.winners_count} ${detail.winners_count === 1 ? "ganador" : "ganadores"}.`
                  : `Listo para sortear: ${detail.winners_count} ${detail.winners_count === 1 ? "ganador" : "ganadores"}${detail.substitutes_count > 0 ? ` y hasta ${detail.substitutes_count} ${detail.substitutes_count === 1 ? "suplente" : "suplentes"}` : ""}.`}
              </p>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="min-w-0 space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="mb-3 min-h-11 rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark">
            ← Más
          </button>
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Instagram</p>
          <h2 className="mt-2 text-[38px] tracking-[-1.16px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Sorteos</h2>
          <p className="mt-2 max-w-[560px] text-[14px] leading-relaxed text-iron-gray">Crea un sorteo, pega la lista de participantes verificados y elige a las personas ganadoras al azar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void loadRaffles()} disabled={loading === "load"} className="min-h-11 rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50">
            {loading === "load" ? "Cargando..." : "Actualizar"}
          </button>
          <button type="button" onClick={() => setShowCreate((current) => !current)} className="min-h-11 rounded-full bg-accent px-5 py-3 text-[13px] font-medium text-ink transition-colors hover:bg-gold-accent hover:text-ink">
            Nuevo sorteo
          </button>
        </div>
      </header>

      {error && <div role="alert" className="rounded-2xl border border-red-500/50 bg-red-400/5 px-5 py-4 text-[14px] text-red-700">{error}</div>}
      {success && <div className="rounded-2xl border border-accent-dark/50 bg-gold-accent/5 px-5 py-4 text-[14px] text-accent-dark">{success}</div>}

      {showCreate && (
        <form onSubmit={handleCreate} className="glass min-w-0 rounded-3xl p-5 md:p-7">
          <h3 className="text-[25px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Nuevo sorteo</h3>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">
              Título *
              <input className="admin-input mt-2 w-full" value={createForm.title} onChange={(event) => setCreateForm({ ...createForm, title: event.target.value })} placeholder="Ej.: Sorteo de Navidad" required />
            </label>
            <label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">
              Premio *
              <input className="admin-input mt-2 w-full" value={createForm.prize} onChange={(event) => setCreateForm({ ...createForm, prize: event.target.value })} placeholder="Ej.: Blusa floral" required />
            </label>
            <label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">
              Cantidad de ganadores
              <input className="admin-input mt-2 w-full" type="number" min="1" step="1" inputMode="numeric" value={createForm.winners_count} onChange={(event) => setCreateForm({ ...createForm, winners_count: event.target.value })} required />
            </label>
            <label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">
              Cantidad de suplentes
              <input className="admin-input mt-2 w-full" type="number" min="0" step="1" inputMode="numeric" value={createForm.substitutes_count} onChange={(event) => setCreateForm({ ...createForm, substitutes_count: event.target.value })} required />
            </label>
            <label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray md:col-span-2">
              Notas (opcional)
              <textarea className="admin-input mt-2 min-h-[80px] w-full" value={createForm.notes} onChange={(event) => setCreateForm({ ...createForm, notes: event.target.value })} placeholder="Notas internas del sorteo" />
            </label>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" disabled={loading === "create"} className="min-h-11 rounded-full bg-accent px-6 py-3 text-[13px] font-medium text-ink transition-colors hover:bg-gold-accent hover:text-ink disabled:opacity-50">
              {loading === "create" ? "Creando..." : "Crear sorteo"}
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="min-h-11 rounded-full border border-line px-6 py-3 text-[13px] text-smoke transition-colors hover:border-accent-dark/50 hover:text-accent-dark">
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {loading === "load" && raffles.length === 0 ? (
          <p className="py-8 text-center text-[14px] text-iron-gray">Cargando sorteos...</p>
        ) : raffles.length === 0 ? (
          <div className="glass rounded-3xl p-8 text-center text-[14px] text-iron-gray">Todavía no hay sorteos. Crea el primero con “Nuevo sorteo”.</div>
        ) : (
          raffles.map((raffle) => (
            <article key={raffle.id} className="glass min-w-0 rounded-3xl p-5 transition-all hover:border-line hover:bg-surface/[0.045]">
              <button
                type="button"
                onClick={() => openRaffle(raffle)}
                className="block min-h-11 w-full min-w-0 text-left"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words text-[20px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>{raffle.title}</span>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] uppercase tracking-[0.15em] ${raffle.status === "sorteado" ? "bg-gold-accent/15 text-accent-dark" : "bg-line/10 text-smoke"}`}>
                    {raffle.status === "sorteado" ? "Sorteado" : "Borrador"}
                  </span>
                </div>
                <p className="mt-2 break-words text-[14px] text-smoke">{raffle.prize}</p>
                <p className="mt-2 text-[12px] text-iron-gray">
                  {raffle.status === "sorteado" && raffle.drawn_at ? `Sorteado el ${formatDateTime(raffle.drawn_at)}` : `Creado el ${formatDateTime(raffle.created_at)}`}
                  {" · "}{raffle.participants_count} {raffle.participants_count === 1 ? "participante" : "participantes"}
                  {" · "}{raffle.winners_count} {raffle.winners_count === 1 ? "ganador" : "ganadores"}
                  {raffle.substitutes_count > 0 ? ` · ${raffle.substitutes_count} ${raffle.substitutes_count === 1 ? "suplente" : "suplentes"}` : ""}
                </p>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteRaffle(raffle)}
                disabled={loading === `delete-raffle-${raffle.id}`}
                aria-label={`Eliminar el sorteo ${raffle.title}`}
                className="mt-3 min-h-11 rounded-full border border-red-500/30 px-4 py-2 text-[12px] text-red-700 transition-colors hover:border-red-300/70 hover:text-red-800 disabled:opacity-50"
              >
                {loading === `delete-raffle-${raffle.id}` ? "Eliminando..." : "Eliminar sorteo"}
              </button>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
