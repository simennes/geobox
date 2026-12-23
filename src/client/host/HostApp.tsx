import { translateUiText } from '../i18n';
import confetti from 'canvas-confetti';
import { Crown, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { TopicCatalogMode } from '../../shared/events';
import { CATEGORIES, MIN_PARTY_PLAYERS, type Player, type PublicState, type Settings } from '../../shared/types';
import { canAdvanceRound, GAME_LENGTHS, getLobbyCode, loadHostToken, socket, useGameState } from '../game';
import { useGameSounds, useMuted } from '../sound';
import { RoundStage } from '../components/RoundStage';
import { RoundIntro, RoundIntroControls } from '../components/RoundIntro';
import { ScoreTrack } from '../components/ScoreTrack';
import { ModeToggles } from '../components/ModeToggles';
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
  else if (state.phase === 'intro') content = <IntroScreen state={state} />;
  else if (state.phase === 'round') content = <RoundScreen state={state} clockOffset={clockOffset} />;
  else if (state.phase === 'results') content = <ResultsScreen state={state} />;
  else content = <GameOverScreen state={state} />;

  return (
    <Backdrop>
      <div className="h-dvh overflow-y-auto p-6">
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

function saveSettings(patch: Partial<Settings>): void {
  const saved = { ...loadSavedSettings(), ...patch };
  delete saved.partyMode;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved));
}

function useJoinInfo() {
  const [info, setInfo] = useState<{ code: string; joinUrl: string; qrSvg: string; lanFound: boolean; hosted: boolean } | null>(null);
  useEffect(() => {
    const code = getLobbyCode();
    fetch(`/api/lobbies/${code}/join-info`, { headers: { 'X-Host-Token': loadHostToken(code) ?? '' } })
      .then((r) => {
        if (!r.ok) throw new Error('Could not load join information');
        return r.json();
      })
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);
  return info;
}

function Lobby({ state }: { state: PublicState }) {
  const info = useJoinInfo();
  const [startError, setStartError] = useState<string | null>(null);
  const start = () => socket.emit('host:startGame', (res) => setStartError(res.ok ? null : res.error));

  const crowded = state.players.length > 7;

  return (
    <div className="mx-auto grid max-w-[100rem] gap-6 lg:h-full lg:grid-cols-[14rem_minmax(0,1fr)_38rem] xl:grid-cols-[17rem_minmax(0,1fr)_40rem] 2xl:grid-cols-[20rem_minmax(0,1fr)_40rem]">
      <div className="flex min-h-0 flex-col gap-4">
        <div>
          <Logo className="text-5xl xl:text-6xl" />
          <p className="mt-2 text-white/60">{translateUiText("Geography, flags, facts and history. First to ")}{state.settings.targetScore}{translateUiText(" points wins.")}</p>
        </div>
        <div className="panel flex flex-col items-center gap-2 rounded-3xl p-4">
          {info ? (
            <>
              <div className="w-full max-w-80 overflow-hidden rounded-2xl bg-white p-2" dangerouslySetInnerHTML={{ __html: info.qrSvg }} />
              <div className="max-w-full break-all text-center font-mono text-xs text-white/70">{info.joinUrl}</div>
              <div className="text-center font-bold">{translateUiText("Lobby code: ")}<div className="font-mono text-3xl tracking-widest text-amber">{info.code}</div></div>
              {!info.lanFound && <div className="text-center text-sm text-coral">{translateUiText("No network found. Connect the laptop to Wi-Fi.")}</div>}
            </>
          ) : (
            <div className="aspect-square w-full max-w-72 animate-pulse rounded-2xl bg-white/10" />
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-col gap-4">
        <div className="panel flex min-h-0 flex-1 flex-col rounded-3xl p-5">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("Players (")}{state.players.length})</h2>
          <div className={`grid min-h-0 content-start gap-2 overflow-y-auto ${crowded ? 'grid-cols-2' : 'grid-cols-1 2xl:grid-cols-2'}`}>
            <AnimatePresence>
              {state.players.map((p) => (
                <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: p.connected ? 1 : 0.4, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className={`flex min-w-0 items-center gap-2 rounded-xl bg-white/5 ${crowded ? 'px-2 py-1' : 'px-3 py-2'}`}>
                  <PlayerAvatar player={p} size={crowded ? 26 : 34} />
                  <span className={`min-w-0 flex-1 truncate font-bold ${crowded ? 'text-base' : 'text-xl'}`}>{p.name}</span>
                  {state.hostPlayerId === p.id ? (
                    <button onClick={() => socket.emit('host:setHostPlayer', null)} aria-label={translateUiText("Remove as host")} title={translateUiText("Remove as host")} className="shrink-0 rounded-md bg-amber p-1 text-ink hover:bg-amber/70"><Crown size={16} strokeWidth={2.5} /></button>
                  ) : p.bot ? (
                    <span className="shrink-0 rounded-md bg-white/10 px-2 text-xs font-bold text-white/60">{translateUiText("Bot")}</span>
                  ) : (
                    <button onClick={() => socket.emit('host:setHostPlayer', p.id)} aria-label={translateUiText("Make host")} title={translateUiText("Make host")} className="shrink-0 rounded-md p-1 text-white/30 hover:text-amber"><Crown size={16} strokeWidth={2.5} /></button>
                  )}
                  <button onClick={() => socket.emit('host:removePlayer', p.id)} aria-label={translateUiText("Remove")} title={translateUiText("Remove")} className="shrink-0 rounded-md p-1 text-white/30 hover:text-coral"><X size={16} strokeWidth={3} /></button>
                </motion.div>
              ))}
            </AnimatePresence>
            {state.players.length === 0 && <p className="text-white/40">{translateUiText("Scan the QR code to join.")}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={start} disabled={state.players.length < (state.settings.debug ? 1 : 2)} className="flex-1 whitespace-nowrap px-6 py-3 text-2xl">{translateUiText("Start game")}</Button>
          {state.settings.debug && (
            <Button variant="ghost" onClick={() => socket.emit('host:addBot')}>{translateUiText("Add bot")}</Button>
          )}
          {startError && <span className="w-full text-coral">{translateUiText(startError)}</span>}
        </div>
      </div>
      <SettingsPanel settings={state.settings} modes={state.modes} playerCount={state.players.length} allowDebug={info !== null && !info.hosted} />
    </div>
  );
}

function SettingsPanel({ settings, modes, playerCount, allowDebug }: { settings: Settings; modes: PublicState['modes']; playerCount: number; allowDebug: boolean }) {
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const update = (patch: Partial<Settings>) => {
    socket.emit('host:updateSettings', patch, (response) => {
      setSettingsError(response.ok ? null : response.error);
      if (!response.ok) return;
      saveSettings(patch);
    });
  };
  const [pointsText, setPointsText] = useState(settings.pointsByPlace.join(', '));
  useEffect(() => setPointsText(settings.pointsByPlace.join(', ')), [settings.pointsByPlace.join(',')]);

  return (
    <div className="panel grid min-h-0 content-start gap-x-6 gap-y-3 overflow-y-auto rounded-3xl p-5 sm:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("Settings")}</h2>
        <fieldset className="flex items-center justify-between gap-3">
          <legend className="sr-only">{translateUiText("Language / Språk")}</legend>
          <span className="text-white/80">{translateUiText("Language / Språk")}</span>
          <div className="flex rounded-lg bg-white/10 p-1">
            {([{ id: 'en', label: 'English' }, { id: 'nb', label: 'Norsk' }] as const).map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={settings.language === id} onClick={() => update({ language: id })} className={`rounded-md px-3 py-1.5 font-bold ${settings.language === id ? 'bg-teal text-ink' : 'text-white/70'}`}>
                {label}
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
          <span className="font-bold text-white/80">{translateUiText('Show round tutorials')}</span>
          <input type="checkbox" checked={settings.showTutorials} onChange={(e) => update({ showTutorials: e.target.checked })} className="h-5 w-5 accent-teal" />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className="font-bold text-white/80">{translateUiText("Party Mode")}</span>
          <input type="checkbox" checked={settings.partyMode} disabled={playerCount < MIN_PARTY_PLAYERS} onChange={(e) => update({ partyMode: e.target.checked })} className="h-5 w-5 accent-teal" />
        </label>
        <p className="text-sm text-white/50">{playerCount < MIN_PARTY_PLAYERS ? translateUiText('Available with 6 or more players.') : translateUiText('Play selected rounds together; shorter turn-based topics are left out.')}</p>
        <label className="flex items-center justify-between gap-3">
          <span className="text-white/80">{translateUiText("Points by place")}</span>
          <input
            value={pointsText}
            onChange={(e) => setPointsText(e.target.value)}
            onBlur={() => update({ pointsByPlace: pointsText.split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite) })}
            className="w-28 rounded-xl bg-white/10 px-3 py-1.5 text-right font-bold outline-none focus:ring-2 focus:ring-teal"
          />
        </label>
        {allowDebug && <label className="flex items-center justify-between gap-3">
          <span className="text-white/80">{translateUiText("Debug mode")}</span>
          <input type="checkbox" checked={settings.debug} onChange={(e) => update({ debug: e.target.checked })} className="h-5 w-5 accent-teal" />
        </label>}
        {settings.debug && <p className="text-sm text-white/50">{translateUiText("Play solo, add bots that answer at random, and pick any topic between rounds.")}</p>}
        {settingsError && <p className="text-sm text-coral">{translateUiText(settingsError)}</p>}
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-white/80">{translateUiText("Categories")}</span>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map(({ id, label }) => {
              const Icon = CATEGORY_ICONS[id];
              const on = settings.categories.includes(id);
              const toggle = () => update({ categories: on ? settings.categories.filter((c) => c !== id) : [...settings.categories, id] });
              return (
                <button
                  key={id}
                  onClick={toggle}
                  disabled={on && settings.categories.length === 1}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold ${on ? 'bg-teal text-ink' : 'bg-white/10 text-white/60'}`}
                >
                  <Icon size={16} strokeWidth={2.5} />
                  {translateUiText(label)}
                </button>
              );
            })}
          </div>
        </div>
        <ModeToggles settings={settings} modes={modes} onChange={(disabledModes) => update({ disabledModes })} />
      </div>
    </div>
  );
}

function Stepper({ label, value, step, onChange }: { label: string; value: number; step: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-white/80">{translateUiText(label)}</span>
      <div className="flex items-center gap-2">
        <button onClick={() => onChange(value - step)} className="h-8 w-8 rounded-xl bg-white/10 text-xl font-bold">−</button>
        <span className="w-10 text-center text-xl font-extrabold tabular-nums">{value}</span>
        <button onClick={() => onChange(value + step)} className="h-8 w-8 rounded-xl bg-white/10 text-xl font-bold">+</button>
      </div>
    </div>
  );
}

function ScoreBoardPanel({ state, highlight }: { state: PublicState; highlight?: string | null }) {
  return (
    <div className="panel flex min-h-0 flex-col gap-3 overflow-hidden rounded-3xl p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("First to ")}{state.settings.targetScore}</h2>
      <ScoreTrack players={state.players} targetScore={state.settings.targetScore} highlightId={highlight} />
    </div>
  );
}

function BoardScreen({ state }: { state: PublicState }) {
  const picker = state.players.find((p) => p.id === state.pickerId);
  return (
    <div className="mx-auto grid h-full max-w-7xl grid-cols-[1fr_30rem] gap-8">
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

function IntroScreen({ state }: { state: PublicState }) {
  const intro = state.intro!;
  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col">
      <RoundIntroControls intro={intro} onTutorialsDisabled={() => saveSettings({ showTutorials: false })} />
      <RoundIntro intro={intro} />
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
          </div>
          {round.doubledPlayerIds.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-amber px-2 text-sm font-extrabold text-ink">2×</span>
              {round.doubledPlayerIds.map((id) => {
                const player = state.players.find((p) => p.id === id);
                return player ? <motion.span key={id} initial={{ scale: 0 }} animate={{ scale: 1 }}><PlayerAvatar player={player} size={28} /></motion.span> : null;
              })}
            </div>
          )}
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
          </div>
          <h2 className="text-5xl font-extrabold">{translateUiText("Round results")}</h2>
        </div>
        <div className="panel flex min-h-0 flex-1 items-center justify-center rounded-3xl p-6">
          <div className="w-full max-w-4xl">
            <ScoreTrack players={state.players} targetScore={state.settings.targetScore} previousScores={previousScores} delay={result.entries.length * 0.12 + 0.3} large />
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
                <span className="block text-2xl font-extrabold text-teal">
                  {entry.doubled && <span className="mr-1 rounded-md bg-amber px-1.5 text-base text-ink">2×</span>}+{entry.points}
                </span>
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
  { place: 2, height: 11, delay: 0.9 },
  { place: 1, height: 16, delay: 1.7 },
  { place: 3, height: 7, delay: 0.2 },
];

function GameOverScreen({ state }: { state: PublicState }) {
  const winners = state.players.filter((p) => state.winnerIds.includes(p.id));
  const placeOf = (p: Player) => 1 + state.players.filter((o) => o.score > p.score).length;
  const ranked = [...state.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const crowded = ranked.length > 6;
  const podiumScale = crowded ? 0.62 : 1;
  const standingsRows = crowded ? Math.ceil(ranked.length / 2) : ranked.length;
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
    <div className="flex min-h-full flex-col items-center justify-center gap-5 text-center">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }} className="text-xl font-bold uppercase tracking-widest text-amber">
        {winners.length > 1 ? translateUiText('Shared victory') : translateUiText('Winner')}
      </motion.div>
      <div className="flex items-end gap-4">
        {PODIUM.map(({ place, height, delay }) => {
          const players = state.players.filter((p) => placeOf(p) === place);
          if (players.length === 0) return null;
          return (
            <div key={place} className="flex w-64 flex-col items-center gap-2">
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delay + 0.4 }} className="flex max-w-full flex-col items-center">
                <div className="flex -space-x-3">
                  {players.map((p) => (
                    <div key={p.id} className="rounded-full p-1" style={{ background: p.color, boxShadow: place === 1 ? '0 0 28px 6px rgba(246,211,74,0.5)' : undefined }}>
                      <PlayerAvatar player={p} size={place === 1 ? 84 * Math.max(0.8, podiumScale) : 60 * Math.max(0.8, podiumScale)} />
                    </div>
                  ))}
                </div>
                {players.map((p) => (
                  <div key={p.id} className={`max-w-full truncate text-center font-extrabold ${place === 1 ? 'text-4xl' : 'text-2xl'}`} style={{ color: p.color }}>
                    {p.name}
                  </div>
                ))}
                <div className="text-lg font-bold text-white/60 tabular-nums">{players[0].score}{translateUiText(" points")}</div>
              </motion.div>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${height * podiumScale}rem` }}
                transition={{ delay, type: 'spring', bounce: 0.3, duration: 0.8 }}
                className="panel flex w-full items-start justify-center overflow-hidden rounded-t-2xl pt-3"
                style={{ background: place === 1 ? 'rgba(251,191,36,0.25)' : undefined }}
              >
                <span className={`font-extrabold ${crowded ? 'text-5xl' : 'text-6xl'} ${place === 1 ? 'text-amber' : 'text-white/50'}`}>{place}</span>
              </motion.div>
            </div>
          );
        })}
      </div>
      <div className="flex w-full max-w-6xl items-start justify-center gap-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.4 }} className="panel flex flex-col gap-2 rounded-3xl p-4 text-left">
          <div className="px-1 text-xs font-bold uppercase tracking-widest text-white/50">{translateUiText('Final standings')}</div>
          <ol className={`grid grid-flow-col gap-x-4 gap-y-1.5 ${crowded ? 'grid-cols-2' : 'grid-cols-1'}`} style={{ gridTemplateRows: `repeat(${standingsRows}, auto)` }}>
            {ranked.map((p, i) => {
              const place = placeOf(p);
              const shared = ranked.some((o) => o.id !== p.id && placeOf(o) === place);
              return (
                <motion.li
                  key={p.id}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 2.5 + i * 0.06 }}
                  className="flex w-80 items-center gap-3 rounded-2xl px-3 py-1.5"
                  style={{ background: place === 1 ? 'rgba(251,191,36,0.16)' : 'rgba(255,255,255,0.05)' }}
                >
                  <span className={`w-10 shrink-0 text-xl font-extrabold tabular-nums ${place === 1 ? 'text-amber' : place <= 3 ? 'text-white/80' : 'text-white/45'}`}>
                    {shared ? '=' : ''}{place}.
                  </span>
                  <PlayerAvatar player={p} size={34} />
                  <span className="min-w-0 flex-1 truncate text-xl font-extrabold" style={{ color: p.color }}>{p.name}</span>
                  <span className="text-xl font-extrabold tabular-nums">{p.score}</span>
                </motion.li>
              );
            })}
          </ol>
        </motion.div>
        {state.awards.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3 }} className={`grid gap-2 text-left ${state.awards.length > 3 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {state.awards.map((award) => (
              <div key={award.title} className="panel flex w-72 flex-col gap-0.5 rounded-2xl px-4 py-2.5">
                <div className="text-xs font-bold uppercase tracking-widest text-amber">{award.title}</div>
                <PlayerName player={state.players.find((p) => p.id === award.playerId)} className="text-lg" />
                <div className="text-sm text-white/60">{award.detail}</div>
              </div>
            ))}
          </motion.div>
        )}
      </div>
      <div className="flex gap-3">
        <Button onClick={() => socket.emit('host:playAgain')}>{translateUiText("Play again")}</Button>
        <Button variant="ghost" onClick={() => socket.emit('host:backToLobby')}>{translateUiText("Back to lobby")}</Button>
      </div>
    </div>
  );
}
