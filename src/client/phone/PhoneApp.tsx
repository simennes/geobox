import { translateUiText } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AVATARS, EYEWEAR, findAvatar, HATS, normalizeLook, PALETTE, pickFreeColor } from '../../shared/avatars';
import type { Player, PublicState } from '../../shared/types';
import { socket, useGameState } from '../game';
import { vibrate } from '../haptics';
import { Avatar } from '../components/Avatar';
import { TileCard } from '../components/TileCard';
import { RoundIntro } from '../components/RoundIntro';
import { Backdrop, Button, Centered, Logo, PlayerAvatar, PlayerName } from '../components/ui';
import { RoundControls } from './RoundControls';
import { PatchNotes } from '../components/PatchNotes';
import { HostControls } from './HostControls';

const identityKey = (lobbyCode: string) => `geobox.player:${lobbyCode}`;

interface Identity {
  playerId: string;
  secret: string;
}

function loadIdentity(lobbyCode: string): Identity | null {
  try {
    return JSON.parse(localStorage.getItem(identityKey(lobbyCode)) ?? 'null');
  } catch {
    return null;
  }
}

/** Browser toolbars hide less than this; an on-screen keyboard always hides more. */
const MIN_KEYBOARD_HEIGHT = 120;

/** The part of the screen above the on-screen keyboard, or null while it is closed. Phones slide the keyboard over the page without resizing it. */
function useKeyboardFrame(): { top: number; height: number } | null {
  const [frame, setFrame] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const open = viewport.scale < 1.01 && window.innerHeight - viewport.height > MIN_KEYBOARD_HEIGHT;
      setFrame(open ? { top: viewport.offsetTop, height: viewport.height } : null);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return frame;
}

export function PhoneApp({ lobbyCode }: { lobbyCode: string }) {
  const { state, clockOffset, connected } = useGameState();
  const keyboardFrame = useKeyboardFrame();
  const [identity, setIdentity] = useState<Identity | null>(() => loadIdentity(lobbyCode));
  const [verified, setVerified] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);

  const forget = () => {
    localStorage.removeItem(identityKey(lobbyCode));
    setIdentity(null);
    setVerified(false);
  };

  useEffect(() => {
    if (!identity) return;
    const rejoin = () => socket.emit('player:rejoin', identity, (res) => {
      if (res.ok) setVerified(true);
      else {
        setSessionEnded(true);
        forget();
      }
    });
    socket.on('connect', rejoin);
    if (socket.connected) rejoin();
    return () => {
      socket.off('connect', rejoin);
    };
  }, [identity]);

  const me = identity ? state?.players.find((p) => p.id === identity.playerId) : undefined;

  // The host removed this player from the lobby.
  useEffect(() => {
    if (verified && state && !me) forget();
  }, [verified, state, me]);

  let content: ReactNode;
  if (!state) {
    content = <Centered><Logo /></Centered>;
  } else if (!identity) {
    content =
      state.phase === 'lobby' ? (
        <JoinScreen
          sessionEnded={sessionEnded}
          state={state}
          onJoined={(id) => {
            localStorage.setItem(identityKey(lobbyCode), JSON.stringify(id));
            setIdentity(id);
            setVerified(true);
            setSessionEnded(false);
          }}
        />
      ) : (
        <Centered>
          <Logo className="text-4xl" />
          <p className="text-white/60">{translateUiText("A game is in progress. You can join when the next one starts.")}</p>
        </Centered>
      );
  } else if (!me) {
    content = <Centered><p className="text-white/60">{translateUiText("Connecting…")}</p></Centered>;
  } else {
    const inRound = state.phase === 'round';
    content = (
      <div
        data-keyboard={keyboardFrame ? '' : undefined}
        className={`group/phone flex flex-col pb-[env(safe-area-inset-bottom)] ${keyboardFrame ? 'fixed inset-x-0' : 'h-dvh'}`}
        style={keyboardFrame ?? undefined}
      >
        {!inRound && <PlayerHeader me={me} state={state} />}
        <div className={`min-h-0 flex-1 ${inRound ? 'flex flex-col' : 'overflow-y-auto p-4'}`}>
          <PhoneGame state={state} me={me} clockOffset={clockOffset} />
        </div>
        {state.hostPlayerId === me.id && !keyboardFrame && <HostControls state={state} />}
      </div>
    );
  }

  return (
    <Backdrop>
      {content}
      <AnimatePresence>
        {!connected && state && (
          <motion.div initial={{ y: -60 }} animate={{ y: 0 }} exit={{ y: -60 }} className="fixed inset-x-0 top-0 z-50 bg-coral py-2 text-center text-sm font-bold text-ink">{translateUiText("Reconnecting…")}</motion.div>
        )}
      </AnimatePresence>
    </Backdrop>
  );
}

const LOOK_KEY = 'geobox.look';

interface Design {
  avatar: string;
  color: string;
  hat: string;
  eyes: string;
}

function loadDesign(): Partial<Design> {
  try {
    return JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

type DesignTab = 'animal' | 'color' | 'hat' | 'eyes';
const DESIGN_TABS: { id: DesignTab; label: string }[] = [
  { id: 'animal', label: 'Animal' },
  { id: 'color', label: 'Colour' },
  { id: 'hat', label: 'Hat' },
  { id: 'eyes', label: 'Glasses' },
];

const randomItem = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

function JoinScreen({ state, onJoined, sessionEnded }: { state: PublicState; onJoined: (identity: Identity) => void; sessionEnded: boolean }) {
  const takenColors = new Set(state.players.map((p) => p.color));
  const [name, setName] = useState('');
  const [design, setDesign] = useState<Design>(() => {
    const saved = loadDesign();
    const avatar = findAvatar(saved.avatar ?? '')?.id ?? randomItem(AVATARS).id;
    const look = normalizeLook(saved);
    return { avatar, color: saved.color ?? '', ...look };
  });
  const [tab, setTab] = useState<DesignTab>('animal');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const animal = findAvatar(design.avatar) ?? AVATARS[0];
  const color = pickFreeColor(takenColors, design.color, animal.id) ?? animal.color;
  const look = normalizeLook(design);
  const update = (patch: Partial<Design>) => setDesign((d) => ({ ...d, ...patch }));

  useEffect(() => {
    localStorage.setItem(LOOK_KEY, JSON.stringify({ ...design, color }));
  }, [design, color]);

  const surprise = () => {
    const freeColors = PALETTE.filter((c) => !takenColors.has(c.hex));
    update({ avatar: randomItem(AVATARS).id, color: randomItem(freeColors.length ? freeColors : PALETTE).hex, hat: randomItem(HATS).id, eyes: randomItem(EYEWEAR).id });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    socket.emit('player:join', { name, avatar: animal.id, color, look }, (res) => {
      setBusy(false);
      if (res.ok) onJoined({ playerId: res.playerId, secret: res.secret });
      else setError(res.error);
    });
  };

  const option = (key: string, selected: boolean, label: string, onClick: () => void, child: ReactNode, disabled = false, ring = color) => (
    <motion.button
      key={key}
      type="button"
      disabled={disabled}
      whileTap={{ scale: 0.85 }}
      onClick={onClick}
      animate={{ scale: selected ? 1.08 : 1, opacity: disabled ? 0.18 : 1 }}
      aria-label={translateUiText(label)}
      aria-pressed={selected}
      className="aspect-square rounded-full"
      style={{ boxShadow: selected ? `0 0 0 3px ${ring}` : 'none' }}
    >
      {child}
    </motion.button>
  );

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col justify-center gap-4 px-5 py-5">
      <Logo className="text-center text-4xl" />
      <PatchNotes />
      {sessionEnded && <p role="status" className="text-center text-white/60">{translateUiText('Your previous session ended. Join the new game.')}</p>}
      <div className="flex items-center gap-4">
        <motion.div key={`${animal.id}-${look.hat}-${look.eyes}`} initial={{ scale: 0.8, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', bounce: 0.6 }} className="relative shrink-0">
          <Avatar avatar={animal.id} color={color} look={look} size={104} />
          <button type="button" onClick={surprise} aria-label={translateUiText('Surprise me')} className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-lg shadow-lg backdrop-blur">
            🎲
          </button>
        </motion.div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="player-name" className="text-xs font-bold uppercase tracking-widest text-white/50">{translateUiText("Your name")}</label>
          <input
            id="player-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            autoFocus
            placeholder={translateUiText("Name")}
            className="w-full min-w-0 rounded-2xl bg-white/10 px-4 py-3 text-2xl font-bold outline-none"
            style={{ boxShadow: `inset 0 0 0 2px ${color}`, color }}
          />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-4 gap-1 rounded-2xl bg-white/5 p-1" role="tablist">
          {DESIGN_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-xl py-2 text-sm font-bold ${tab === t.id ? 'bg-white/15 text-white' : 'text-white/50'}`}
            >
              {translateUiText(t.label)}
            </button>
          ))}
        </div>
        <div className="grid min-h-[8.5rem] grid-cols-5 content-start gap-2.5">
          {tab === 'animal' &&
            AVATARS.map((a) => option(a.id, a.id === animal.id, a.name, () => update({ avatar: a.id }), <Avatar avatar={a.id} color={color} look={look} size={64} className="h-full w-full" />))}
          {tab === 'color' && (
            <div className="col-span-5 grid grid-cols-8 gap-2.5">
              {PALETTE.map((c) => {
                const taken = takenColors.has(c.hex);
                return option(c.id, c.hex === color, c.name, () => update({ color: c.hex }), <span className="block h-full w-full rounded-full" style={{ background: c.hex }} />, taken, '#fffaf3');
              })}
            </div>
          )}
          {tab === 'hat' && HATS.map((h) => option(h.id, h.id === look.hat, h.name, () => update({ hat: h.id }), <Avatar avatar={animal.id} color={color} look={{ ...look, hat: h.id }} size={64} className="h-full w-full" />))}
          {tab === 'eyes' && EYEWEAR.map((g) => option(g.id, g.id === look.eyes, g.name, () => update({ eyes: g.id }), <Avatar avatar={animal.id} color={color} look={{ ...look, eyes: g.id }} size={64} className="h-full w-full" />))}
        </div>
      </div>
      {error && <p className="text-center text-coral">{translateUiText(error)}</p>}
      <Button type="submit" color={color} disabled={!name.trim() || busy} className="py-4 text-2xl">{translateUiText("Join as ")}{translateUiText(animal.name).toLowerCase()}
      </Button>
    </form>
  );
}

function PlayerHeader({ me, state }: { me: Player; state: PublicState }) {
  return (
    <div className="panel flex items-center gap-3 rounded-none border-x-0 border-t-0 px-5 py-3">
      <PlayerName player={me} className="min-w-0 flex-1 truncate text-lg" />
      {state.phase !== 'lobby' && (
        <motion.div key={me.score} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="font-extrabold tabular-nums">
          {me.score}
          <span className="text-white/40"> / {state.settings.targetScore}</span>
        </motion.div>
      )}
    </div>
  );
}

function PhoneGame({ state, me, clockOffset }: { state: PublicState; me: Player; clockOffset: number }) {
  switch (state.phase) {
    case 'lobby':
      return (
        <Centered>
          <div className="text-3xl font-extrabold">{translateUiText("You're in")}</div>
          <p className="text-white/60">{state.hostPlayerId === me.id ? translateUiText('You are the host. Start the game when everyone is in.') : translateUiText('Waiting for the host to start the game.')}</p>
        </Centered>
      );
    case 'board':
      return <BoardPicker state={state} me={me} />;
    case 'intro':
      return <RoundIntro intro={state.intro!} compact />;
    case 'round':
      return <RoundControls state={state} me={me} clockOffset={clockOffset} />;
    case 'results':
      return <RoundResultCard state={state} me={me} />;
    case 'gameOver':
      return <GameOverCard state={state} me={me} />;
  }
}

function GameOverCard({ state, me }: { state: PublicState; me: Player }) {
  const won = state.winnerIds.includes(me.id);
  const place = 1 + state.players.filter((p) => p.score > me.score).length;
  useEffect(() => {
    vibrate(won ? [100, 60, 100, 60, 300] : 200);
  }, []);
  return (
    <Centered>
      <PlayerAvatar player={me} size={96} />
      <div className="text-4xl font-extrabold">{won ? translateUiText('You won!') : translateUiText('Game over')}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText('Your place')}</span>
        <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} className={`text-6xl font-extrabold tabular-nums ${place === 1 ? 'text-amber' : 'text-teal'}`}>
          {place}.
        </motion.span>
        <span className="text-white/50">/ {state.players.length}</span>
      </div>
      <p className="text-white/60">{translateUiText("Final score: ")}{me.score}</p>
    </Centered>
  );
}

function BoardPicker({ state, me }: { state: PublicState; me: Player }) {
  const picking = state.pickerId === me.id;
  const picker = state.players.find((p) => p.id === state.pickerId);
  useEffect(() => {
    if (picking) vibrate([80, 60, 80]);
  }, [picking]);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-center text-2xl font-extrabold">{picking ? translateUiText('Your pick') : <><PlayerName player={picker} />{translateUiText(" is picking")}</>}</h2>
      <div className="grid grid-cols-3 gap-2">
        {state.board.map((tile, i) => (
          <TileCard key={tile.id} tile={tile} index={i} compact onPick={picking ? () => socket.emit('player:pickTile', tile.id) : undefined} />
        ))}
      </div>
    </div>
  );
}

function RoundResultCard({ state, me }: { state: PublicState; me: Player }) {
  const entry = state.lastResult?.entries.find((e) => e.playerId === me.id);
  return (
    <Centered>
      {entry ? (
        <>
          <div className="text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText("Place ")}{entry.place}</div>
          <motion.div initial={{ scale: 0.4 }} animate={{ scale: 1 }} className="text-7xl font-extrabold text-teal">
            +{entry.points}
          </motion.div>
          <p className="text-white/60">
            {entry.metric} {state.lastResult!.metricLabel}
          </p>
        </>
      ) : (
        <p className="text-white/60">{translateUiText("You sat this round out.")}</p>
      )}
    </Centered>
  );
}
