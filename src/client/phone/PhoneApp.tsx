import { translateUiText } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AVATARS, findAvatar, normalizeLook, PALETTE, pickFreeColor } from '../../shared/avatars';
import { PICKER_NEW_BOARD_TILES, type Player, type PublicState } from '../../shared/types';
import { playerIdentityKey, socket, useGameState } from '../game';
import { vibrate } from '../haptics';
import { TileCard } from '../components/TileCard';
import { RoundIntro } from '../components/RoundIntro';
import { Backdrop, Button, Centered, Logo, PlayerAvatar, PlayerName } from '../components/ui';
import { CharacterPicker, CharacterPreview, loadDesign, saveDesign, SurpriseButton, type Design } from './CharacterEditor';
import { RoundControls } from './RoundControls';
import { PatchNotes } from '../components/PatchNotes';
import { HostControls } from './HostControls';

interface Identity {
  playerId: string;
  secret: string;
}

function loadIdentity(lobbyCode: string): Identity | null {
  try {
    return JSON.parse(localStorage.getItem(playerIdentityKey(lobbyCode)) ?? 'null');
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
    localStorage.removeItem(playerIdentityKey(lobbyCode));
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
          keyboardFrame={keyboardFrame}
          state={state}
          onJoined={(id) => {
            localStorage.setItem(playerIdentityKey(lobbyCode), JSON.stringify(id));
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

function JoinScreen({ state, onJoined, sessionEnded, keyboardFrame }: { state: PublicState; onJoined: (identity: Identity) => void; sessionEnded: boolean; keyboardFrame: { top: number; height: number } | null }) {
  const takenColors = new Set(state.players.map((p) => p.color));
  const nameInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [design, setDesign] = useState<Design>(loadDesign);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const color = pickFreeColor(takenColors, design.color, design.avatar) ?? PALETTE[0].hex;
  const character = { ...design, color };
  const animal = findAvatar(design.avatar) ?? AVATARS[0];

  useEffect(() => saveDesign(character), [design, color]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return nameInput.current?.focus();
    setBusy(true);
    socket.emit('player:join', { name, avatar: animal.id, color, look: normalizeLook(design) }, (res) => {
      setBusy(false);
      if (res.ok) onJoined({ playerId: res.playerId, secret: res.secret });
      else setError(res.error);
    });
  };

  return (
    <form
      onSubmit={submit}
      className={`mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 ${keyboardFrame ? 'fixed inset-x-0 justify-center' : 'h-dvh'}`}
      style={keyboardFrame ?? undefined}
    >
      {!keyboardFrame && <Logo className="text-center text-3xl" />}
      <PatchNotes />
      {sessionEnded && <p role="status" className="text-center text-sm text-white/60">{translateUiText('Your previous session ended. Join the new game.')}</p>}
      <div className="flex items-center gap-4">
        <CharacterPreview design={character} size={keyboardFrame ? 72 : 116} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input
            ref={nameInput}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            autoComplete="off"
            aria-label={translateUiText('Your name')}
            placeholder={translateUiText('Your name')}
            className="w-full min-w-0 rounded-2xl bg-white/10 px-4 py-3 text-2xl font-bold outline-none placeholder:text-white/35"
            style={{ boxShadow: `inset 0 0 0 2px ${color}`, color }}
          />
          {!keyboardFrame && <SurpriseButton takenColors={takenColors} onChange={setDesign} />}
        </div>
      </div>
      {!keyboardFrame && <CharacterPicker design={character} takenColors={takenColors} onChange={setDesign} />}
      {error && <p role="alert" className="text-center text-coral">{translateUiText(error)}</p>}
      <Button type="submit" color={color} disabled={busy} className="py-3.5 text-xl">
        {name.trim() ? `${translateUiText('Join as ')}${translateUiText(animal.name).toLowerCase()}` : translateUiText('Type your name to join')}
      </Button>
    </form>
  );
}

function LobbyWait({ state, me }: { state: PublicState; me: Player }) {
  const [editing, setEditing] = useState(false);
  const [design, setDesign] = useState<Design>({ avatar: me.avatar, color: me.color, ...normalizeLook(me.look) });
  const takenColors = new Set(state.players.filter((p) => p.id !== me.id).map((p) => p.color));
  const character = takenColors.has(design.color) ? { ...design, color: me.color } : design;

  const change = (next: Design) => {
    setDesign(next);
    saveDesign(next);
    socket.emit('player:updateCharacter', { avatar: next.avatar, color: next.color, look: normalizeLook(next) }, () => {});
  };

  if (!editing) {
    return (
      <Centered>
        <CharacterPreview design={character} size={144} />
        <div className="text-3xl font-extrabold">{translateUiText("You're in")}</div>
        <p className="text-white/60">{state.hostPlayerId === me.id ? translateUiText('You are the host. Start the game when everyone is in.') : translateUiText('Waiting for the host to start the game.')}</p>
        <Button color={me.color} variant="ghost" onClick={() => setEditing(true)}>{translateUiText('Change character')}</Button>
      </Centered>
    );
  }
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col gap-3">
      <div className="flex items-center gap-4">
        <CharacterPreview design={character} size={104} />
        <div className="min-w-0 flex-1"><SurpriseButton takenColors={takenColors} onChange={change} /></div>
      </div>
      <CharacterPicker design={character} takenColors={takenColors} onChange={change} />
      <Button color={character.color} onClick={() => setEditing(false)}>{translateUiText('Done')}</Button>
    </div>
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
      return <LobbyWait state={state} me={me} />;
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
      {picking && state.board.filter((t) => !t.used).length <= PICKER_NEW_BOARD_TILES && (
        <Button variant="ghost" onClick={() => socket.emit('player:newBoard')}>{translateUiText("New board")}</Button>
      )}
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
