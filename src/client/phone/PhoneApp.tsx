import { translateUiText } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AVATARS, findAvatar } from '../../shared/avatars';
import type { Player, PublicState } from '../../shared/types';
import { socket, useGameState, vibrate } from '../game';
import { Avatar } from '../components/Avatar';
import { TileCard } from '../components/TileCard';
import { Backdrop, Button, Centered, Logo, PlayerName } from '../components/ui';
import { RoundControls } from './RoundControls';
import { HostControls } from './HostControls';

const IDENTITY_KEY = 'geobox.player';

interface Identity {
  playerId: string;
  secret: string;
}

function loadIdentity(): Identity | null {
  try {
    return JSON.parse(localStorage.getItem(IDENTITY_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function PhoneApp() {
  const { state, clockOffset, connected } = useGameState();
  const [identity, setIdentity] = useState<Identity | null>(loadIdentity);
  const [verified, setVerified] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const forget = () => {
    localStorage.removeItem(IDENTITY_KEY);
    setIdentity(null);
    setVerified(false);
  };

  useEffect(() => {
    if (!identity) return;
    const rejoin = () => socket.emit('player:rejoin', identity, (res) => {
      if (res.ok) setVerified(true);
      else {
        setSessionNotice('Your previous session ended. Join the new game.');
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
          notice={sessionNotice}
          state={state}
          onJoined={(id) => {
            localStorage.setItem(IDENTITY_KEY, JSON.stringify(id));
            setIdentity(id);
            setVerified(true);
            setSessionNotice(null);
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
    content = (
      <div className="flex h-dvh flex-col">
        <PlayerHeader me={me} state={state} />
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <PhoneGame state={state} me={me} clockOffset={clockOffset} />
        </div>
        {state.hostPlayerId === me.id && <HostControls state={state} />}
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

function JoinScreen({ state, onJoined, notice }: { state: PublicState; onJoined: (identity: Identity) => void; notice?: string | null }) {
  const takenAvatars = new Set(state.players.map((p) => p.avatar));
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string>(() => AVATARS.find((a) => !takenAvatars.has(a.id))?.id ?? AVATARS[0].id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = findAvatar(avatar) && !takenAvatars.has(avatar) ? findAvatar(avatar)! : (AVATARS.find((a) => !takenAvatars.has(a.id)) ?? AVATARS[0]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    socket.emit('player:join', { name, avatar: chosen.id }, (res) => {
      setBusy(false);
      if (res.ok) onJoined({ playerId: res.playerId, secret: res.secret });
      else setError(res.error);
    });
  };

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col justify-center gap-6 p-6">
      <Logo className="text-center text-5xl" />
      {notice && <p role="status" className="text-center text-white/60">{translateUiText(notice)}</p>}
      <div className="flex flex-col gap-2">
        <label className="text-xs font-bold uppercase tracking-widest text-white/50">{translateUiText("Your name")}</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={16}
          autoFocus
          placeholder={translateUiText("Name")}
          className="rounded-2xl bg-white/10 px-5 py-4 text-2xl font-bold outline-none"
          style={{ boxShadow: `inset 0 0 0 2px ${chosen.color}` }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label className="text-xs font-bold uppercase tracking-widest text-white/50">{translateUiText("Pick your animal")}</label>
        <div className="grid grid-cols-4 gap-3">
          {AVATARS.map((a) => {
            const taken = takenAvatars.has(a.id);
            const selected = a.id === chosen.id;
            return (
              <motion.button
                key={a.id}
                type="button"
                disabled={taken}
                whileTap={{ scale: 0.85 }}
                onClick={() => setAvatar(a.id)}
                animate={{ scale: selected ? 1.08 : 1, opacity: taken ? 0.2 : 1 }}
                aria-label={translateUiText(a.name)}
                className="aspect-square rounded-full"
                style={{ boxShadow: selected ? `0 0 0 3px ${a.color}` : 'none' }}
              >
                <Avatar avatar={a.id} size={64} className="h-full w-full" />
              </motion.button>
            );
          })}
        </div>
      </div>
      {error && <p className="text-center text-coral">{translateUiText(error)}</p>}
      <Button type="submit" color={chosen.color} disabled={!name.trim() || busy} className="py-5 text-2xl">{translateUiText("Join as ")}{translateUiText(chosen.name).toLowerCase()}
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
  useEffect(() => {
    vibrate(won ? [100, 60, 100, 60, 300] : 200);
  }, []);
  return (
    <Centered>
      <div className="text-4xl font-extrabold">{won ? translateUiText('You won!') : translateUiText('Game over')}</div>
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
