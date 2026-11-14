import { translateUiText } from '../i18n';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { TopicCatalogMode } from '../../shared/events';
import { CATEGORIES, type Player, type PublicState, type Settings } from '../../shared/types';
import { canAdvanceRound, GAME_LENGTHS, socket, useGameState } from '../game';
import { useGameSounds, useMuted } from '../sound';
import { RoundStage } from '../components/RoundStage';
import { ScoreTrack } from '../components/ScoreTrack';
import { TileCard } from '../components/TileCard';
import { Backdrop, Button, CATEGORY_ICONS, Centered, Logo, MODE_ACCENTS, MODE_ICONS, PlayerAvatar, PlayerName } from '../components/ui';

export function HostApp() {
  const { state, clockOffset, connected } = useGameState();
  const [error, setError] = useState<string | null>(null);
  const [muted, toggleMuted] = useMuted();
  const [canStopServer, setCanStopServer] = useState(false);
  const [serverStopped, setServerStopped] = useState(false);
  useGameSounds(state, clockOffset);

  useEffect(() => {
    if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) return;
    fetch('/api/launcher-status')
      .then((response) => response.json())
      .then((status: { launchedByApp: boolean }) => setCanStopServer(status.launchedByApp))
      .catch(() => setCanStopServer(false));
  }, []);

  useEffect(() => {
    const hello = () =>
      socket.emit('host:hello', (res) => {
        setError(res.ok ? null : res.error);
        const saved = loadSavedSettings();
        if (res.ok && saved) socket.emit('host:updateSettings', saved);
      });
    socket.on('connect', hello);
    if (socket.connected) hello();
    return () => {
      socket.off('connect', hello);
    };
  }, []);

  let content: ReactNode;
  if (serverStopped) content = <Centered><p>{translateUiText("Geobox has stopped.")}</p></Centered>;
  else if (error) content = <Centered><p className="text-coral">{translateUiText(error)}</p></Centered>;
  else if (!state) content = <Centered><Logo /></Centered>;
  else if (state.phase === 'lobby') content = <Lobby state={state} />;
  else if (state.phase === 'board') content = <BoardScreen state={state} />;
  else if (state.phase === 'round') content = <RoundScreen state={state} clockOffset={clockOffset} />;
  else if (state.phase === 'results') content = <ResultsScreen state={state} />;
  else content = <GameOverScreen state={state} />;

  return (
    <Backdrop>
      <div className="h-dvh overflow-y-auto p-8">
        <AnimatePresence mode="wait">
          <motion.div key={state?.phase ?? 'loading'} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.25 }} className="h-full">
            {content}
          </motion.div>
        </AnimatePresence>
      </div>
      {!connected && state && !serverStopped && <div className="fixed inset-x-0 top-0 z-50 bg-coral py-2 text-center font-bold text-ink">{translateUiText("Reconnecting…")}</div>}
      {!serverStopped && <div className="fixed bottom-3 right-4 z-40 flex gap-5 text-sm text-white/30">
        {state && state.phase !== 'lobby' && state.phase !== 'gameOver' && (
          <button onClick={() => window.confirm(translateUiText('Abandon this game and go back to the lobby? Scores are lost.')) && socket.emit('host:backToLobby')} className="hover:text-coral">{translateUiText("Abandon game")}</button>
        )}
        <button onClick={toggleMuted} className="hover:text-white/70">
          {muted ? translateUiText('Sound off') : translateUiText('Sound on')}
        </button>
        {canStopServer && <button className="hover:text-coral" onClick={async () => {
          if (!window.confirm(translateUiText('Stop Geobox? The current game will end for everyone.'))) return;
          try {
            const response = await fetch('/api/shutdown', { method: 'POST' });
            if (!response.ok) throw new Error('Shutdown failed');
            socket.disconnect();
            setServerStopped(true);
          } catch {
            window.alert(translateUiText('Could not stop Geobox.'));
          }
        }}>{translateUiText("Stop Geobox")}</button>}
      </div>}
    </Backdrop>
  );
}

const SETTINGS_KEY = 'geobox:settings';

function loadSavedSettings(): Partial<Settings> | null {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function useJoinInfo() {
  const [info, setInfo] = useState<{ joinUrl: string; qrSvg: string; lanFound: boolean; joinCode?: string } | null>(null);
  useEffect(() => {
    fetch('/api/join-info')
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);
  return info;
}

function Lobby({ state }: { state: PublicState }) {
  const info = useJoinInfo();
  const [startError, setStartError] = useState<string | null>(null);
  const start = () => socket.emit('host:startGame', (res) => setStartError(res.ok ? null : res.error));

  return (
    <div className="mx-auto grid h-full max-w-6xl grid-cols-[1fr_22rem] gap-8">
      <div className="flex flex-col gap-6">
        <div>
          <Logo className="text-8xl" />
          <p className="mt-2 text-xl text-white/60">{translateUiText("Geography, flags, facts and history. First to ")}{state.settings.targetScore}{translateUiText(" points wins.")}</p>
        </div>
        <div className="panel flex-1 rounded-3xl p-6">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("Players (")}{state.players.length})</h2>
          <div className="grid grid-cols-2 gap-3">
            <AnimatePresence>
              {state.players.map((p) => (
                <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: p.connected ? 1 : 0.4, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="group flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3">
                  <PlayerAvatar player={p} size={40} />
                  <span className="flex-1 truncate text-xl font-bold">{p.name}</span>
                  {state.hostPlayerId === p.id ? (
                    <span className="rounded-md bg-amber px-2 text-sm font-bold text-ink">{translateUiText("Host phone")}</span>
                  ) : p.bot ? (
                    <span className="rounded-md bg-white/10 px-2 text-sm font-bold text-white/60">{translateUiText("Bot")}</span>
                  ) : (
                    <button onClick={() => socket.emit('host:setHostPlayer', p.id)} className="text-white/30 opacity-0 transition group-hover:opacity-100 hover:text-amber">{translateUiText("Make host")}</button>
                  )}
                  <button onClick={() => socket.emit('host:removePlayer', p.id)} className="text-white/30 opacity-0 transition group-hover:opacity-100 hover:text-coral">{translateUiText("Remove")}</button>
                </motion.div>
              ))}
            </AnimatePresence>
            {state.players.length === 0 && <p className="text-white/40">{translateUiText("Scan the QR code to join.")}</p>}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Button onClick={start} disabled={state.players.length < (state.settings.debug ? 1 : 2)} className="px-10 py-4 text-2xl">{translateUiText("Start game")}</Button>
          {state.settings.debug && (
            <Button variant="ghost" onClick={() => socket.emit('host:addBot')}>{translateUiText("Add bot")}</Button>
          )}
          {startError && <span className="text-coral">{startError}</span>}
        </div>
      </div>
      <div className="flex flex-col gap-6">
        <div className="panel flex flex-col items-center gap-3 rounded-3xl p-6">
          {info ? (
            <>
              <div className="w-full overflow-hidden rounded-2xl bg-white p-2" dangerouslySetInnerHTML={{ __html: info.qrSvg }} />
              <div className="max-w-full break-all text-center font-mono text-sm text-white/70">{info.joinUrl}</div>
              {info.joinCode && <div className="text-center text-xl font-bold">{translateUiText("Join code: ")}<span className="font-mono text-amber">{info.joinCode}</span></div>}
              {!info.lanFound && <div className="text-center text-sm text-coral">{translateUiText("No network found. Connect the laptop to Wi-Fi.")}</div>}
            </>
          ) : (
            <div className="aspect-square w-full animate-pulse rounded-2xl bg-white/10" />
          )}
        </div>
        <SettingsPanel settings={state.settings} allowDebug={info !== null && !info.joinCode} />
      </div>
    </div>
  );
}

function SettingsPanel({ settings, allowDebug }: { settings: Settings; allowDebug: boolean }) {
  const update = (patch: Partial<Settings>) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSavedSettings(), ...patch }));
    socket.emit('host:updateSettings', patch);
  };
  const [pointsText, setPointsText] = useState(settings.pointsByPlace.join(', '));
  useEffect(() => setPointsText(settings.pointsByPlace.join(', ')), [settings.pointsByPlace.join(',')]);

  return (
    <div className="panel flex flex-col gap-3 rounded-3xl p-6">
      <h2 className="text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("Settings")}</h2>
      <fieldset className="flex items-center justify-between gap-3">
        <legend className="sr-only">{translateUiText("Language / Språk")}</legend>
        <span className="text-white/80">{translateUiText("Language / Språk")}</span>
        <div className="flex rounded-lg bg-white/10 p-1">
          {([{ id: 'en', label: 'English' }, { id: 'nb', label: 'Norsk' }] as const).map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={settings.language === id} onClick={() => update({ language: id })} className={`rounded-md px-3 py-1.5 font-bold ${settings.language === id ? 'bg-teal text-ink' : 'text-white/70'}`}>
              {translateUiText(label)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        {GAME_LENGTHS.map(({ label, targetScore }) => (
          <button
            key={label}
            onClick={() => update({ targetScore })}
            className={`flex-1 rounded-xl py-2 font-bold ${settings.targetScore === targetScore ? 'bg-teal text-ink' : 'bg-white/10 text-white/80'}`}
          >
            {translateUiText(label)}
          </button>
        ))}
      </div>
      <Stepper label="Points to win" value={settings.targetScore} step={5} onChange={(v) => update({ targetScore: v })} />
      <Stepper label="Seconds per turn" value={settings.turnSeconds} step={5} onChange={(v) => update({ turnSeconds: v })} />
      <label className="flex items-center justify-between gap-3">
        <span className="text-white/80">{translateUiText("Points by place")}</span>
        <input
          value={pointsText}
          onChange={(e) => setPointsText(e.target.value)}
          onBlur={() => update({ pointsByPlace: pointsText.split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite) })}
          className="w-32 rounded-xl bg-white/10 px-3 py-2 text-right font-bold outline-none focus:ring-2 focus:ring-teal"
        />
      </label>
      <div className="flex flex-col gap-2">
        <span className="text-white/80">{translateUiText("Categories")}</span>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(({ id, label }) => {
            const Icon = CATEGORY_ICONS[id];
            const on = settings.categories.includes(id);
            const toggle = () => update({ categories: on ? settings.categories.filter((c) => c !== id) : [...settings.categories, id] });
            return (
              <button
                key={id}
                onClick={toggle}
                disabled={on && settings.categories.length === 1}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${on ? 'bg-teal text-ink' : 'bg-white/10 text-white/60'}`}
              >
                <Icon size={16} strokeWidth={2.5} />
                {translateUiText(label)}
              </button>
            );
          })}
        </div>
      </div>
      {allowDebug && <label className="flex items-center justify-between gap-3">
        <span className="text-white/80">{translateUiText("Debug mode")}</span>
        <input type="checkbox" checked={settings.debug} onChange={(e) => update({ debug: e.target.checked })} className="h-5 w-5 accent-teal" />
      </label>}
      {settings.debug && <p className="text-sm text-white/50">{translateUiText("Play solo, add bots that answer at random, and pick any topic between rounds.")}</p>}
    </div>
  );
}

function Stepper({ label, value, step, onChange }: { label: string; value: number; step: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-white/80">{translateUiText(label)}</span>
      <div className="flex items-center gap-2">
        <button onClick={() => onChange(value - step)} className="h-9 w-9 rounded-xl bg-white/10 text-xl font-bold">−</button>
        <span className="w-10 text-center text-xl font-extrabold tabular-nums">{value}</span>
        <button onClick={() => onChange(value + step)} className="h-9 w-9 rounded-xl bg-white/10 text-xl font-bold">+</button>
      </div>
    </div>
  );
}

function ScoreBoardPanel({ state, highlight }: { state: PublicState; highlight?: string | null }) {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  return (
    <div className="panel flex min-h-0 flex-col gap-4 rounded-3xl p-5">
      <h2 className="text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("First to ")}{state.settings.targetScore}</h2>
      <ScoreTrack players={state.players} targetScore={state.settings.targetScore} maxColumns={6} />
      <div className="flex flex-wrap gap-2">
        {sorted.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-2 rounded-full bg-white/5 py-1 pl-1 pr-3"
            style={{ opacity: p.connected ? 1 : 0.4, boxShadow: highlight === p.id ? `0 0 0 2px ${p.color}` : undefined }}
          >
            <PlayerAvatar player={p} size={22} />
            <span className="max-w-28 truncate text-sm font-bold">{p.name}</span>
            <span className="text-sm font-extrabold tabular-nums">{p.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BoardScreen({ state }: { state: PublicState }) {
  const picker = state.players.find((p) => p.id === state.pickerId);
  return (
    <div className="mx-auto grid h-full max-w-7xl grid-cols-[1fr_26rem] gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex items-end justify-between">
          <div>
            <Logo className="text-4xl" />
            <h2 className="mt-2 flex items-center gap-3 text-4xl font-extrabold">
              <PlayerName player={picker} /> <span className="text-white/70">{translateUiText("picks a tile")}</span>
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {state.settings.debug && <TopicPicker />}
            <Button variant="ghost" onClick={() => socket.emit('host:newBoard')}>{translateUiText("New board")}</Button>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-4">
          {state.board.map((tile, i) => (
            <TileCard key={tile.id} tile={tile} index={i} onPick={() => socket.emit('host:pickTile', tile.id)} />
          ))}
        </div>
      </div>
      <ScoreBoardPanel state={state} highlight={state.pickerId} />
    </div>
  );
}

function TopicPicker() {
  const [modes, setModes] = useState<TopicCatalogMode[]>([]);
  const [modeId, setModeId] = useState('');
  const [topicId, setTopicId] = useState('');
  useEffect(() => {
    socket.emit('host:listTopics', (res) => {
      if (!res.ok) return;
      setModes(res.modes);
      setModeId(res.modes[0]?.id ?? '');
      setTopicId(res.modes[0]?.topics[0]?.id ?? '');
    });
  }, []);
  const mode = modes.find((m) => m.id === modeId);
  const selectClass = 'rounded-xl bg-white/10 px-3 py-2 font-bold outline-none [&>option]:bg-ink';
  return (
    <div className="flex items-center gap-2">
      <select
        value={modeId}
        onChange={(e) => {
          setModeId(e.target.value);
          setTopicId(modes.find((m) => m.id === e.target.value)?.topics[0]?.id ?? '');
        }}
        className={selectClass}
      >
        {modes.map((m) => (
          <option key={m.id} value={m.id}>{translateUiText(m.name)}</option>
        ))}
      </select>
      <select value={topicId} onChange={(e) => setTopicId(e.target.value)} className={`${selectClass} max-w-64`}>
        {mode?.topics.map((t) => (
          <option key={t.id} value={t.id}>{translateUiText(t.title)}</option>
        ))}
      </select>
      <Button disabled={!topicId} onClick={() => socket.emit('host:playTopic', { modeId, topicId })}>{translateUiText("Play")}</Button>
    </div>
  );
}

function RoundScreen({ state, clockOffset }: { state: PublicState; clockOffset: number }) {
  const round = state.round!;
  const accent = MODE_ACCENTS[round.modeId];
  const ModeIcon = MODE_ICONS[round.modeId];
  const canAdvance = canAdvanceRound(round.view);
  useEffect(() => {
    if (!canAdvance) return;
    const onKey = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && socket.emit('host:next');
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAdvance]);
  return (
    <div className="mx-auto flex h-full max-w-7xl flex-col gap-4">
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest" style={{ color: accent }}>
            <ModeIcon size={18} strokeWidth={2.5} />
            {round.modeName} · {round.topicTitle}
            {round.double && <span className="rounded-md bg-amber px-2 text-ink">{translateUiText("Double points")}</span>}
          </div>
          <p className="text-white/60">{round.description}</p>
        </div>
        <div className="flex gap-2">
          {canAdvance && <Button onClick={() => socket.emit('host:next')}>{translateUiText("Next")}</Button>}
          <Button variant="ghost" onClick={() => socket.emit('host:endRound')}>{translateUiText("End round")}</Button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <RoundStage round={round} players={state.players} clockOffset={clockOffset} turnMs={round.turnSeconds * 1000} />
      </div>
    </div>
  );
}

const PLACE_LABELS = ['1st', '2nd', '3rd'];
const placeLabel = (place: number) => PLACE_LABELS[place - 1] ?? `${place}th`;

function ResultsScreen({ state }: { state: PublicState }) {
  const result = state.lastResult!;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Enter' && socket.emit('host:continue');
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const previousScores = Object.fromEntries(state.players.map((p) => [p.id, p.score - (result.entries.find((e) => e.playerId === p.id)?.points ?? 0)]));

  return (
    <div className="mx-auto grid h-full max-w-7xl grid-cols-[1fr_24rem] gap-8">
      <div className="flex min-h-0 flex-col gap-5">
        <div>
          <div className="text-sm font-bold uppercase tracking-widest text-teal">
            {result.modeName} · {result.topicTitle}
            {result.double && <span className="ml-2 rounded-md bg-amber px-2 text-ink">{translateUiText("Double points")}</span>}
          </div>
          <h2 className="text-5xl font-extrabold">{translateUiText("Round results")}</h2>
        </div>
        <div className="panel flex min-h-0 flex-1 items-center justify-center rounded-3xl p-6">
          <div className="w-full max-w-4xl">
            <ScoreTrack players={state.players} targetScore={state.settings.targetScore} previousScores={previousScores} delay={result.entries.length * 0.12 + 0.3} />
          </div>
        </div>
        <div>
          <Button onClick={() => socket.emit('host:continue')} className="px-10 py-4 text-2xl">
            {state.winnerIds.length > 0 ? translateUiText('Show the winner') : translateUiText('Continue')}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {result.entries.map((entry, i) => {
          const player = state.players.find((p) => p.id === entry.playerId);
          return (
            <motion.div key={entry.playerId} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="panel flex items-center gap-3 rounded-2xl px-4 py-3">
              <span className={`w-9 text-xl font-extrabold ${entry.place === 1 ? 'text-amber' : 'text-white/50'}`}>{placeLabel(entry.place)}</span>
              <div className="min-w-0 flex-1">
                <PlayerName player={player} className="text-xl" />
                <div className="text-sm text-white/50">
                  {entry.metric} {result.metricLabel}
                </div>
              </div>
              <span className="text-right">
                <span className="block text-2xl font-extrabold text-teal">+{entry.points}</span>
                <span className="block text-sm text-white/50 tabular-nums">{player?.score}{translateUiText(" total")}</span>
              </span>
            </motion.div>
          );
        })}
        {result.missed.length > 0 && (
          <div className="panel rounded-2xl p-4">
            <div className="mb-2 text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("Nobody got")}</div>
            <p className="text-white/80">{result.missed.join(' · ')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const PODIUM = [
  { place: 2, height: '11rem', delay: 0.9 },
  { place: 1, height: '16rem', delay: 1.7 },
  { place: 3, height: '7rem', delay: 0.2 },
];

function GameOverScreen({ state }: { state: PublicState }) {
  const winners = state.players.filter((p) => state.winnerIds.includes(p.id));
  const placeOf = (p: Player) => 1 + state.players.filter((o) => o.score > p.score).length;
  const others = state.players.filter((p) => placeOf(p) > 3).sort((a, b) => b.score - a.score);
  useEffect(() => {
    const colors = winners.map((w) => w.color);
    let end = 0;
    const frame = () => {
      confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0 }, colors });
      confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1 }, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    const timer = setTimeout(() => {
      end = Date.now() + 2500;
      frame();
    }, 2100);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Centered>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }} className="mb-8 text-xl font-bold uppercase tracking-widest text-amber">
        {winners.length > 1 ? translateUiText('Shared victory') : translateUiText('Winner')}
      </motion.div>
      <div className="flex items-end gap-4">
        {PODIUM.map(({ place, height, delay }) => {
          const players = state.players.filter((p) => placeOf(p) === place);
          if (players.length === 0) return null;
          return (
            <div key={place} className="flex w-64 flex-col items-center gap-3">
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delay + 0.4 }} className="flex flex-col items-center">
                {players.map((p) => (
                  <div key={p.id} className={`truncate text-center font-extrabold ${place === 1 ? 'text-5xl' : 'text-3xl'}`} style={{ color: p.color }}>
                    {p.name}
                  </div>
                ))}
                <div className="text-xl font-bold text-white/60 tabular-nums">{players[0].score}{translateUiText(" points")}</div>
              </motion.div>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height }}
                transition={{ delay, type: 'spring', bounce: 0.3, duration: 0.8 }}
                className="panel flex w-full items-start justify-center overflow-hidden rounded-t-2xl pt-4"
                style={{ background: place === 1 ? 'rgba(251,191,36,0.25)' : undefined }}
              >
                <span className={`text-6xl font-extrabold ${place === 1 ? 'text-amber' : 'text-white/50'}`}>{place}</span>
              </motion.div>
            </div>
          );
        })}
      </div>
      {others.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.4 }} className="mt-6 flex flex-col gap-2">
          {others.map((p) => (
            <div key={p.id} className="panel flex min-w-80 items-center justify-between gap-6 rounded-xl px-5 py-2">
              <span className="w-10 font-bold text-white/50">{placeOf(p)}.</span>
              <PlayerName player={p} className="flex-1" />
              <span className="font-extrabold tabular-nums">{p.score}</span>
            </div>
          ))}
        </motion.div>
      )}
      {state.awards.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3 }} className="mt-8 grid max-w-5xl grid-cols-2 gap-3">
          {state.awards.map((award) => (
            <div key={award.title} className="panel flex flex-col gap-1 rounded-2xl px-5 py-3">
              <div className="text-xs font-bold uppercase tracking-widest text-amber">{award.title}</div>
              <PlayerName player={state.players.find((p) => p.id === award.playerId)} className="text-xl" />
              <div className="text-sm text-white/60">{award.detail}</div>
            </div>
          ))}
        </motion.div>
      )}
      <div className="mt-6 flex gap-3">
        <Button onClick={() => socket.emit('host:playAgain')}>{translateUiText("Play again")}</Button>
        <Button variant="ghost" onClick={() => socket.emit('host:backToLobby')}>{translateUiText("Back to lobby")}</Button>
      </div>
    </Centered>
  );
}
