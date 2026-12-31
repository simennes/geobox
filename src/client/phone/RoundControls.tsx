import { translateUiText } from '../i18n';
import { ArrowDown, ArrowUp, CircleAlert, Delete, GripVertical } from 'lucide-react';
import { motion, Reorder } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { MapViewport } from '../../shared/events';
import { suggestAnswers } from '../../shared/answers';
import type {
  ClosestView,
  GridView,
  MapPinView,
  MapView,
  NameItView,
  PartyGridView,
  PartyRankingView,
  PartyStatusView,
  PickView,
  Player,
  PublicState,
  QuizView,
  RankingView,
  RoundView,
  TurnView,
  TypedAnswerView,
} from '../../shared/types';
import { formatNumber } from '../../shared/format';
import { findDeadline, sendAction, socket, useLastSeconds, useRemainingMs } from '../game';
import { HAPTICS, vibrate } from '../haptics';
import { CountryShape, describeMapMarks, MapCanvas, type MapTransform } from '../components/MapCanvas';
import { RoadMap } from '../components/RoadMap';
import { TapTick } from '../components/TapTick';
import { Button, Flag, PlayerAvatar, PlayerName, TimerRing } from '../components/ui';
import { IdentificationPrompt } from '../components/RoundStage';
import { BidControls, BlurControls, BuzzerControls, HotColdControls } from './ExtraModeControls';
import { MatchingControls, PointlessControls, Top10Controls, WhereWhenControls } from './TriviaControls';

const BUZZER_ANSWER_MS = 10_000;

export interface ControlProps {
  state: PublicState;
  me: Player;
  clockOffset: number;
}

export function RoundControls(props: ControlProps) {
  const round = props.state.round!;
  const view = round.view;
  let body: ReactNode;
  switch (view.kind) {
    case 'ranking':
      body = <TurnGate turn={view.turn} {...props}><RankingControls view={view} /></TurnGate>;
      break;
    case 'partyRanking':
      body = <PartyGate key={`${round.number}-${view.index}`} view={view} {...props}><RankingControls view={view} /></PartyGate>;
      break;
    case 'typed':
      body = <TurnGate turn={view.turn} {...props}><TypedControls view={view} me={props.me} minimumLetters={round.modeId === 'letterChallenge' ? 3 : 2} /></TurnGate>;
      break;
    case 'nameIt':
      body = <NameItControls key={`${round.number}-${view.index}`} view={view} {...props} />;
      break;
    case 'pick':
      body = <TurnGate turn={view.turn} {...props}><PickControls view={view} /></TurnGate>;
      break;
    case 'partyPick':
      body = <PartyGate key={`${round.number}-${view.index}`} view={view} {...props}><PickControls view={view} /></PartyGate>;
      break;
    case 'grid':
      body = <TurnGate turn={view.turn} {...props}><GridControls view={view} /></TurnGate>;
      break;
    case 'partyGrid':
      body = <PartyGate key={`${round.number}-${view.index}`} view={view} {...props}><GridControls view={view} /></PartyGate>;
      break;
    case 'quiz':
      body = <QuizControls view={view} {...props} />;
      break;
    case 'closest':
      body = <ClosestControls view={view} {...props} />;
      break;
    case 'map':
      body = <TurnGate turn={view.turn} {...props}><MapControls view={view} players={props.state.players} /></TurnGate>;
      break;
    case 'partyMap':
      body = <PartyGate key={`${round.number}-${view.index}`} view={view} {...props}><MapControls view={view} players={props.state.players} /></PartyGate>;
      break;
    case 'mapPin':
      body = <MapPinControls view={view} {...props} />;
      break;
    case 'hotCold':
      body = <HotColdControls view={view} {...props} />;
      break;
    case 'bid':
      body = <BidControls view={view} {...props} />;
      break;
    case 'buzzer':
      body = <BuzzerControls view={view} {...props} />;
      break;
    case 'blur':
      body = <BlurControls view={view} {...props} />;
      break;
    case 'partyTop10':
      body = <PartyGate key={`${round.number}-${view.index}`} view={view} {...props}><Top10Controls view={view} {...props} /></PartyGate>;
      break;
    case 'top10':
      body = <TurnGate turn={view.turn} hideCorrectCount {...props}><Top10Controls view={view} {...props} /></TurnGate>;
      break;
    case 'matching':
      body = <MatchingControls view={view} {...props} />;
      break;
    case 'whereWhen':
      body = <WhereWhenControls view={view} {...props} />;
      break;
    case 'pointless':
      body = <PointlessControls view={view} {...props} />;
      break;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RoundHeader {...props} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2">{body}</div>
      <TimeWarning deadline={isWaitingFor(view, props.me.id) ? findDeadline(view) : null} clockOffset={props.clockOffset} />
    </div>
  );
}

function isWaitingFor(view: RoundView, playerId: string): boolean {
  if (view.kind === 'buzzer') return view.stage === 'answering' && view.buzzedBy === playerId;
  if ('turn' in view) return !view.turn.paused && view.turn.activePlayerId === playerId;
  if (view.reveal || view.answered.includes(playerId)) return false;
  return !('order' in view) || (view.order.includes(playerId) && !view.eliminated.includes(playerId));
}

/** Buzzes and pulses the screen edge in the last seconds, only while this player still has to answer. */
function TimeWarning({ deadline, clockOffset }: { deadline: number | null; clockOffset: number }) {
  const [urgentDeadline, setUrgentDeadline] = useState<number | null>(null);
  useLastSeconds(deadline, clockOffset, (second) => {
    setUrgentDeadline(deadline);
    vibrate(second === 1 ? HAPTICS.finalSecond : HAPTICS.lastSeconds);
  });
  if (deadline === null || urgentDeadline !== deadline) return null;
  return <div aria-hidden="true" className="time-warning pointer-events-none fixed inset-0 z-50" />;
}

/** The countdown this player should see; null while someone else plays or an answer is shown. */
function findOwnTimer(view: RoundView, playerId: string, turnSeconds: number): { deadline: number; totalMs: number } | null {
  let deadline = findDeadline(view);
  let totalMs = turnSeconds * 1000;
  if ('turn' in view) {
    if (view.turn.activePlayerId !== playerId) deadline = null;
  } else if (view.kind === 'buzzer' && view.stage === 'answering') {
    totalMs = BUZZER_ANSWER_MS;
    if (view.buzzedBy !== playerId) deadline = null;
  } else if (view.reveal) deadline = null;
  return deadline === null ? null : { deadline, totalMs };
}

/** Everything that is not the game itself, in one slim row, so the controls get the rest of a small screen. */
function RoundHeader({ state, me, clockOffset }: ControlProps) {
  const round = state.round!;
  const view = round.view;
  const timer = findOwnTimer(view, me.id, round.turnSeconds ?? state.settings.turnSeconds);
  const remaining = useRemainingMs(timer?.deadline ?? null, clockOffset);
  const [error, setError] = useState<string | null>(null);
  const myTurn = 'turn' in view && view.turn.activePlayerId === me.id;
  return (
    <div className="panel rounded-none border-x-0 border-t-0 px-3 py-1">
      <div className="flex h-10 items-center gap-2">
        <PlayerAvatar player={me} size={30} className="shrink-0" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className={`truncate text-sm font-extrabold ${myTurn ? 'text-teal' : ''}`}>
            {myTurn ? translateUiText('Your turn') : round.modeName}
            {'index' in view && 'total' in view && <span className="text-white/50"> {view.index + 1}/{view.total}</span>}
          </div>
          <div className="truncate text-xs text-white/50">{round.topicTitle}</div>
        </div>
        <DoubleButton state={state} me={me} clockOffset={clockOffset} onError={setError} />
        <div className="shrink-0 text-sm font-extrabold tabular-nums">
          {me.score}
          <span className="text-white/40">/{state.settings.targetScore}</span>
        </div>
        {timer && <TimerRing remainingMs={remaining} totalMs={timer.totalMs} size={38} />}
      </div>
      <ErrorText error={error} />
    </div>
  );
}

/** One 2x token per game, usable in the first seconds of any round. */
function DoubleButton({ state, me, clockOffset, onError }: ControlProps & { onError: (error: string | null) => void }) {
  const round = state.round!;
  const remaining = useRemainingMs(round.doubleOpenUntil, clockOffset);
  if (round.doubledPlayerIds.includes(me.id)) {
    return <div role="img" aria-label={translateUiText('2× points this round')} className="shrink-0 rounded-full bg-amber px-2 py-0.5 text-sm font-extrabold text-ink">2×</div>;
  }
  if (state.doubleUsedBy.includes(me.id) || remaining <= 0) return null;
  const use = () => socket.emit('player:useDouble', (res) => onError(res.ok ? null : res.error));
  return (
    <motion.button whileTap={{ scale: 0.94 }} onClick={use} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border-2 border-amber px-3 text-sm font-extrabold text-amber">
      {translateUiText('Use 2×')}
      <span className="tabular-nums text-xs text-amber/70">{Math.ceil(remaining / 1000)}s</span>
      <TapTick />
    </motion.button>
  );
}

function PartyGate({ view, me, children }: ControlProps & { view: PartyStatusView; children: ReactNode }) {
  const result = view.reveal?.answers[me.id];
  const joined = view.order.includes(me.id);
  const out = view.eliminated.includes(me.id);
  useEffect(() => {
    if (result) vibrate(result.correct ? 40 : [60, 60, 60]);
  }, [view.index, !!view.reveal, me.id]);

  let content: ReactNode;
  if (result) {
    content = (
      <div className="flex flex-col gap-2 text-center">
        <p className={`text-2xl font-extrabold ${result.correct ? 'text-teal' : 'text-coral'}`}>
          {result.correct ? translateUiText('Correct!') : result.answered ? translateUiText('Wrong') : translateUiText('No answer')}
        </p>
        {result.text && <p className="break-words text-white/70">{result.text}</p>}
        {view.reveal?.answer && <p className="break-words text-xl font-bold text-amber">{view.reveal.answer.label}: {view.reveal.answer.display}</p>}
        {!result.correct && <p className="text-white/60">{translateUiText("You're out")}</p>}
      </div>
    );
  } else if (!joined) {
    content = <p className="py-8 text-center text-white/60">{translateUiText("You joined after this round started")}</p>;
  } else if (out) {
    content = <p className="py-8 text-center text-2xl font-extrabold text-coral">{translateUiText("You're out")}</p>;
  } else if (view.reveal || view.answered.includes(me.id)) {
    content = <p className="py-8 text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>;
  } else {
    content = children;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {content}
      {view.reveal && 'stuck' in view && view.stuck === true && <p className="text-center font-bold text-amber">{translateUiText("No more squares can be filled")}</p>}
    </div>
  );
}

/** Shows the controls only on the player's turn; otherwise who is playing. */
export function TurnGate({ turn, state, me, hideCorrectCount = false, children }: ControlProps & { turn: TurnView; hideCorrectCount?: boolean; children: ReactNode }) {
  const myTurn = turn.activePlayerId === me.id;
  const out = turn.eliminated.includes(me.id);
  const active = state.players.find((p) => p.id === turn.activePlayerId);
  const next = state.players.find((p) => p.id === turn.nextPlayerId);

  useEffect(() => {
    if (myTurn) vibrate(80);
  }, [myTurn]);

  const lastEvent = turn.lastEvent;
  useEffect(() => {
    if (lastEvent?.playerId !== me.id) return;
    vibrate(lastEvent.correct ? 40 : lastEvent.retry ? HAPTICS.rejected : [60, 60, 60]);
  }, [lastEvent?.seq]);

  if (!myTurn) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        {turn.paused && lastEvent ? (
          <>
            <div className={`text-lg font-bold ${lastEvent.correct ? 'text-teal' : 'text-coral'}`}>
              {lastEvent.playerId === me.id ? translateUiText('You') : state.players.find((p) => p.id === lastEvent.playerId)?.name}: {lastEvent.text}
            </div>
            {lastEvent.answer && (
              <>
                <div className="text-sm uppercase tracking-widest text-white/50">{translateUiText("Answer")}</div>
                <div className="text-3xl font-extrabold text-amber">{lastEvent.answer}</div>
              </>
            )}
            {next && !turn.closing && (
              <p className="mt-4 text-white/60">{next.id === me.id ? translateUiText('You are up next') : <>{translateUiText("Next: ")}<PlayerName player={next} /></>}</p>
            )}
          </>
        ) : out ? (
          <>
            <div className="text-3xl font-extrabold text-coral">{translateUiText("You're out")}</div>
            {!hideCorrectCount && <p className="text-white/60">{turn.correct[me.id] ?? 0}{translateUiText(" correct this round.")}</p>}
          </>
        ) : (
          <>
            <div className="text-white/50">{translateUiText("Waiting for")}</div>
            <div className="text-3xl"><PlayerName player={active} /></div>
            {!hideCorrectCount && <p className="text-white/60">{translateUiText("You have ")}{turn.correct[me.id] ?? 0}{translateUiText(" correct.")}</p>}
          </>
        )}
        {lastEvent && !turn.paused && (
          <p className={`mt-4 text-sm ${lastEvent.correct ? 'text-teal' : 'text-coral'}`}>
            {state.players.find((p) => p.id === lastEvent.playerId)?.name}: {lastEvent.text}
          </p>
        )}
      </div>
    );
  }
  return children;
}

/** seq makes the same message shake again when it is repeated. */
interface SubmitError {
  text: string;
  seq: number;
}

export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SubmitError | null>(null);
  const attempts = useRef(0);
  const submit = async (action: Parameters<typeof sendAction>[0]) => {
    if (busy) return;
    vibrate(HAPTICS.lockIn);
    setBusy(true);
    const result = await sendAction(action);
    setBusy(false);
    if (result) vibrate(HAPTICS.rejected);
    setError(result ? { text: result, seq: ++attempts.current } : null);
  };
  return { busy, error, submit };
}

/** Why the game turned down this player's last answer, if it did. */
export function findRejection(turn: TurnView, playerId: string): SubmitError | null {
  const event = turn.lastEvent;
  return event?.retry && event.playerId === playerId ? event : null;
}

export function ErrorText({ error }: { error: SubmitError | string | null }) {
  if (!error) return null;
  const { text, seq } = typeof error === 'string' ? { text: error, seq: 0 } : error;
  return (
    <motion.p
      key={seq}
      role="alert"
      initial={{ x: 0 }}
      animate={{ x: [0, -12, 12, -9, 9, -4, 0] }}
      transition={{ duration: 0.45 }}
      className="flex items-center justify-center gap-2 rounded-xl border-2 border-coral bg-coral/20 px-3 py-1.5 text-center leading-tight font-bold text-coral"
    >
      <CircleAlert size={20} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{translateUiText(text)}</span>
    </motion.p>
  );
}

/** Stands in for the item being placed in the draggable list; no list item has an empty label. */
const PLACING = '';

function LineEnd({ label, end }: { label: string; end: 'high' | 'low' }) {
  const Arrow = end === 'high' ? ArrowUp : ArrowDown;
  return (
    <div className={`flex items-center justify-center gap-2 shrink-0 rounded-xl py-1 text-sm font-extrabold uppercase tracking-wide ${end === 'high' ? 'bg-amber/15 text-amber' : 'bg-sky/15 text-sky'}`}>
      <Arrow size={18} strokeWidth={3} aria-hidden="true" />
      {label}
    </div>
  );
}

function RankingControls({ view }: { view: RankingView | PartyRankingView }) {
  const { busy, error, submit } = useSubmit();
  // Slots count from the low end of the line, so the new item starts at the top.
  const [slot, setSlot] = useState(view.line.length);
  // An untouched card is no answer unless the player locks it in.
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!moved) return;
    vibrate(HAPTICS.tap);
    void sendAction({ type: 'place', slot, draft: true });
  }, [slot, moved]);
  // Highest at the top.
  const items = [...view.line].reverse();
  const order = items.map((item) => item.label);
  order.splice(view.line.length - slot, 0, PLACING);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      <p className="text-center text-sm leading-tight text-white/60">{view.question}</p>
      <LineEnd label={view.highLabel} end="high" />
      {/* Only a long line scrolls, so both ends and the button stay in view. */}
      <motion.div layoutScroll className="no-scrollbar min-h-0 overflow-y-auto overscroll-contain">
        <Reorder.Group as="div" axis="y" values={order} onReorder={(next: string[]) => setSlot(view.line.length - next.indexOf(PLACING))} className="flex flex-col gap-1.5 px-1 py-0.5">
          {order.map((label) => {
            if (label === PLACING) {
              return (
                <Reorder.Item as="div" key={label} value={label} drag={busy ? false : 'y'} onDragStart={() => setMoved(true)} whileDrag={{ scale: 1.02 }} className="relative flex cursor-grab touch-none select-none items-center gap-3 rounded-2xl border-2 border-teal bg-ink px-3 py-2 text-lg leading-tight font-extrabold shadow-lg [-webkit-touch-callout:none]">
                  <GripVertical className="shrink-0 text-teal" aria-hidden="true" />
                  {view.current?.flagCode && <Flag code={view.current.flagCode} className="h-7" />}
                  <span className="min-w-0 flex-1">
                    {view.current?.label}
                    <span className="block text-xs font-bold text-teal">{translateUiText("Drag the card to where it belongs")}</span>
                  </span>
                </Reorder.Item>
              );
            }
            const item = items.find((other) => other.label === label)!;
            return (
              <Reorder.Item as="div" key={label} value={label} drag={false} className="relative flex select-none items-center gap-3 rounded-xl bg-white/5 px-3 py-1.5 leading-tight">
                {item.flagCode && <Flag code={item.flagCode} className="h-5" />}
                <span className="min-w-0 flex-1 font-bold">{item.label}</span>
                <span className="font-bold tabular-nums text-amber">{item.display}</span>
              </Reorder.Item>
            );
          })}
        </Reorder.Group>
      </motion.div>
      <LineEnd label={view.lowLabel} end="low" />
      <ErrorText error={error} />
      <Button disabled={busy} onClick={() => submit({ type: 'place', slot })} className="mt-auto shrink-0">{translateUiText("Lock in")}</Button>
    </div>
  );
}

/** Text input that streams what is typed to the TV and suggests names. */
export function AnswerInput({ suggestions, onSubmit, busy, placeholder = 'Type your answer', minimumLetters = 2, streamDraft = true }: { suggestions: string[] | null; onSubmit: (text: string) => void; busy: boolean; placeholder?: string; minimumLetters?: number; streamDraft?: boolean }) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const matches = suggestions ? suggestAnswers(text, suggestions, 5, minimumLetters) : [];

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const change = (next: string) => {
    setText(next);
    if (streamDraft) socket.emit('player:draft', next);
  };
  const send = (value: string) => {
    if (!value.trim()) return;
    onSubmit(value);
    change('');
    // Lets the player type the next answer right away.
    inputRef.current?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(text);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => change(e.target.value)}
          placeholder={translateUiText(placeholder)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={60}
          className="min-w-0 flex-1 rounded-2xl bg-white/10 px-4 py-2.5 text-xl font-bold outline-none focus:ring-2 focus:ring-inset focus:ring-teal"
        />
        <Button type="submit" disabled={busy || !text.trim()}>{translateUiText("Go")}</Button>
      </div>
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {matches.map((m) => (
            <button key={m} type="button" onClick={() => send(m)} className="grow rounded-xl bg-white/10 px-3 py-2 text-left font-semibold active:bg-teal/30">
              {m}
              <TapTick />
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

function TypedControls({ view, me, minimumLetters }: { view: TypedAnswerView; me: Player; minimumLetters: number }) {
  const { busy, error, submit } = useSubmit();
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center leading-tight text-white/70">{view.question}</p>
      {view.prompt && (
        <div className="flex flex-col items-center gap-2">
          {view.prompt.flagCode && <Flag code={view.prompt.flagCode} className="h-24 group-data-keyboard/phone:h-14" />}
          {view.prompt.shapeCode && <CountryShape code={view.prompt.shapeCode} size={160} className="group-data-keyboard/phone:size-20" />}
          {(view.prompt.audioId || view.prompt.audioUrl) && <div className="font-bold text-amber">{translateUiText("Listen to the TV")}</div>}
          {view.prompt.image && <img src={view.prompt.image.url} alt="" className="max-h-48 rounded-xl object-contain group-data-keyboard/phone:max-h-20" />}
          {view.prompt.text && <div className="text-2xl font-extrabold">{view.prompt.text}</div>}
        </div>
      )}
      <ErrorText error={error ?? findRejection(view.turn, me.id)} />
      <AnswerInput suggestions={view.suggestions} minimumLetters={minimumLetters} busy={busy} onSubmit={(text) => submit({ type: 'answer', text })} />
    </div>
  );
}

function PickControls({ view }: { view: Omit<PickView, 'kind' | 'turn'> }) {
  const { busy, error, submit } = useSubmit();
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center leading-tight text-white/70">{view.question}</p>
      <div className="grid min-h-0 max-h-[34rem] flex-1 auto-rows-[minmax(2.25rem,1fr)] grid-cols-2 gap-1.5">
        {view.options.map((o, i) => (
          <motion.button
            key={o.label}
            whileTap={{ scale: 0.94 }}
            disabled={busy || o.state !== 'open'}
            onClick={() => submit({ type: 'pick', index: i })}
            className={`flex items-center gap-2 rounded-xl px-3 py-1 text-left font-bold ${o.state === 'open' ? 'panel' : o.state === 'correct' ? 'bg-teal/25 opacity-60' : 'bg-coral/25 opacity-60'}`}
          >
            {o.flagCode && <Flag code={o.flagCode} className="h-5" />}
            <span className="leading-tight">{o.label}</span>
            <TapTick />
          </motion.button>
        ))}
      </div>
      <ErrorText error={error} />
    </div>
  );
}

function GridControls({ view }: { view: GridView | PartyGridView }) {
  const { busy, error, submit } = useSubmit();
  const [cell, setCell] = useState<number | null>(null);
  const chooseCell = (next: number) => {
    vibrate(HAPTICS.tap);
    setCell(next);
  };
  const size = view.columns.length;
  const blocked = view.kind === 'partyGrid' ? view.blocked : [];
  const chosen = cell !== null && !view.cells[cell] && !blocked.includes(cell) ? cell : null;
  const unused = view.suggestions.filter((name) => !view.cells.some((c) => c?.label === name));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="no-scrollbar grid min-h-0 flex-1 gap-1 overflow-y-auto p-0.5 text-[11px] hyphens-auto [overflow-wrap:anywhere] group-data-keyboard/phone:flex-none" style={{ gridTemplateColumns: `4.5rem repeat(${size}, minmax(0, 1fr))`, gridTemplateRows: 'auto', gridAutoRows: 'minmax(3.25rem, 1fr)', maxHeight: `${size * 6 + 4}rem` }}>
        <div />
        {view.columns.map((c) => (
          <div key={c} className="flex items-end justify-center text-center font-bold leading-tight text-amber">{c}</div>
        ))}
        {view.rows.map((row, r) => (
          <GridPhoneRow key={row} row={row} cells={view.cells.slice(r * size, r * size + size)} startIndex={r * size} blocked={blocked} chosen={chosen} onChoose={chooseCell} />
        ))}
      </div>
      <ErrorText error={error} />
      {chosen === null ? (
        <p className="text-center text-white/60">{translateUiText("Tap an empty square.")}</p>
      ) : (
        <AnswerInput
          key={chosen}
          suggestions={unused}
          busy={busy}
          streamDraft={view.kind === 'grid'}
          placeholder={translateUiText(`${view.rows[Math.floor(chosen / size)]} + ${view.columns[chosen % size]}`)}
          onSubmit={(text) => submit({ type: 'answer', text, cell: chosen })}
        />
      )}
    </div>
  );
}

function GridPhoneRow({ row, cells, startIndex, blocked, chosen, onChoose }: { row: string; cells: GridView['cells']; startIndex: number; blocked: number[]; chosen: number | null; onChoose: (cell: number) => void }) {
  const hasChosen = chosen !== null && chosen >= startIndex && chosen < startIndex + cells.length;
  return (
    <div className={`contents ${chosen !== null && !hasChosen ? 'group-data-keyboard/phone:hidden' : ''}`}>
      <div className="flex items-center justify-end pr-1 text-right font-bold leading-tight text-teal">{row}</div>
      {cells.map((c, i) => {
        const index = startIndex + i;
        return (
          <button
            key={index}
            disabled={!!c || blocked.includes(index)}
            onClick={() => onChoose(index)}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl p-1 ${c ? 'bg-white/5' : 'panel'} ${chosen === index ? 'ring-2 ring-teal' : ''}`}
          >
            {c ? (
              <>
                {c.flagCode && <Flag code={c.flagCode} className="h-5" />}
                <span className="leading-tight">{c.label}</span>
              </>
            ) : (
              <span className={`text-lg font-extrabold ${blocked.includes(index) ? 'text-coral/60' : 'text-white/20'}`}>{blocked.includes(index) ? '✕' : index + 1}</span>
            )}
            <TapTick />
          </button>
        );
      })}
    </div>
  );
}

function NameItControls({ view, me, state, clockOffset }: ControlProps & { view: NameItView }) {
  const { busy, error, submit } = useSubmit();
  const answered = view.answered.includes(me.id);
  const mine = view.reveal?.answers[me.id];
  useEffect(() => {
    if (mine) vibrate(mine.correct ? 40 : [60, 60, 60]);
  }, [view.reveal]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center leading-tight text-white/70">{view.question}</p>
      <IdentificationPrompt prompt={view.prompt} compact silent />
      {view.reveal ? (
        <>
          <div className="break-words text-center text-3xl font-extrabold text-amber">{view.reveal.answer}</div>
          <p className={`text-center font-bold ${mine?.correct ? 'text-teal' : 'text-coral'}`}>{mine?.correct ? translateUiText('Correct!') : mine ? translateUiText('Wrong') : translateUiText('No answer')}</p>
          {mine && <p className="break-words text-center text-white/60">{mine.text}</p>}
        </>
      ) : answered ? (
        <p className="text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>
      ) : (
        <AnswerInput suggestions={view.suggestions} streamDraft={false} busy={busy} onSubmit={(text) => submit({ type: 'answer', text })} />
      )}
      <ErrorText error={error} />
    </div>
  );
}

function QuizControls({ view, me, state, clockOffset }: ControlProps & { view: QuizView }) {
  const { busy, error, submit } = useSubmit();
  const myPick = view.reveal ? view.reveal.picks[me.id] : undefined;
  const answered = view.answered.includes(me.id);
  const revealed = !!view.reveal;
  useEffect(() => {
    if (revealed && myPick !== undefined) vibrate(myPick === view.reveal!.correctIndex ? 40 : [60, 60, 60]);
  }, [revealed, view.index]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center text-sm leading-tight text-white/70">{view.question}</p>
      <div className="text-center text-xl font-extrabold leading-tight">{view.current.prompt}</div>
      <div className="flex flex-col gap-2">
        {view.current.options.map((o, i) => {
          let style = 'panel';
          if (view.reveal && i === view.reveal.correctIndex) style = 'bg-teal/30 ring-2 ring-teal';
          else if (view.reveal && i === myPick) style = 'bg-coral/30 ring-2 ring-coral';
          return (
            <motion.button
              key={`${view.index}-${i}`}
              whileTap={{ scale: 0.95 }}
              disabled={busy || answered || !!view.reveal}
              onClick={() => submit({ type: 'choose', index: i })}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg leading-tight font-bold disabled:opacity-90 ${style}`}
            >
              {o.flagCode && <Flag code={o.flagCode} className="h-7" />}
              {o.label}
              <TapTick />
            </motion.button>
          );
        })}
      </div>
      {answered && !view.reveal && <p className="text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>}
      {view.reveal && <p className="text-center font-bold">{myPick === view.reveal.correctIndex ? translateUiText('Correct!') : myPick === undefined ? translateUiText('No answer') : translateUiText('Wrong')}</p>}
      <ErrorText error={error} />
    </div>
  );
}

function ClosestControls({ view, me, state, clockOffset }: ControlProps & { view: ClosestView }) {
  const { busy, error, submit } = useSubmit();
  const [text, setText] = useState('');
  const answered = view.answered.includes(me.id);
  useEffect(() => setText(''), [view.index]);
  const hasDigit = /\d/.test(text);
  const send = () => {
    if (hasDigit) submit({ type: 'guess', value: Number(text) });
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-center text-xl font-extrabold leading-tight">{view.prompt}</div>
      {view.reveal ? (
        <div className="flex flex-col items-center gap-1">
          <div className="text-4xl font-extrabold text-amber">{view.reveal.display}</div>
          {me.id in view.reveal.guesses && <p className="text-white/60">{translateUiText("You guessed ")}{formatNumber(view.reveal.guesses[me.id])}</p>}
        </div>
      ) : answered ? (
        <p className="text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>
      ) : (
        <>
          <NumberKeypad text={text} unit={view.unit} onChange={setText} />
          <Button onClick={send} disabled={busy || !hasDigit} className="shrink-0">{translateUiText("Lock in")}</Button>
        </>
      )}
      <ErrorText error={error} />
    </div>
  );
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;
const MAX_NUMBER_DIGITS = 12;

function applyKeypadKey(text: string, key: (typeof KEYPAD_KEYS)[number] | 'sign'): string {
  if (key === 'back') return text.slice(0, -1);
  if (key === 'sign') return text.startsWith('-') ? text.slice(1) : `-${text}`;
  if (key === '.') return text.includes('.') ? text : `${text.replace(/^(-?)$/, '$10')}.`;
  if (text.replace(/\D/g, '').length >= MAX_NUMBER_DIGITS) return text;
  return /^-?0$/.test(text) ? text.slice(0, -1) + key : text + key;
}

/** Groups the whole part in threes with spaces, e.g. "-1234567.5" as "-1 234 567.5"; four digits such as years stay ungrouped. */
function formatKeypadText(text: string): string {
  const [whole, fraction] = text.split('.');
  const grouped = whole.replace(/\D/g, '').length <= 4 ? whole : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** On-screen number pad, so players need no phone keyboard (many lack an easy "." key). */
function NumberKeypad({ text, unit, onChange }: { text: string; unit: string; onChange: (text: string) => void }) {
  const press = (key: (typeof KEYPAD_KEYS)[number] | 'sign') => {
    vibrate(HAPTICS.tap);
    onChange(applyKeypadKey(text, key));
  };
  return (
    <div className="flex min-h-0 max-h-[26rem] flex-1 flex-col gap-2">
      <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-white/10 px-4 py-2">
        <button type="button" onClick={() => press('sign')} className="rounded-lg bg-white/10 px-2 py-1 text-lg font-bold text-white/70 active:bg-white/25" aria-label={translateUiText("Toggle minus")}>
          +/−
          <TapTick />
        </button>
        <span className="min-w-0 flex-1 truncate text-right text-3xl font-extrabold tabular-nums">
          {text ? formatKeypadText(text) : <span className="text-white/30">0</span>}
        </span>
        {unit && <span className="text-lg font-bold text-white/50">{unit}</span>}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(2.25rem,1fr)] grid-cols-3 gap-2">
        {KEYPAD_KEYS.map((key) => (
          <motion.button
            key={key}
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => press(key)}
            aria-label={translateUiText(key === 'back' ? 'Delete' : key === '.' ? 'Decimal point' : key)}
            className="flex items-center justify-center rounded-2xl bg-white/10 text-2xl font-extrabold active:bg-white/25"
          >
            {key === 'back' ? <Delete className="h-7 w-7" /> : key}
            <TapTick />
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/** Sends this phone's map zoom and selection to the TV, at most every 80 ms. */
function useMapViewportSender(selected: string | null): (transform: MapTransform) => void {
  const viewport = useRef<MapViewport>({ k: 1, x: 0, y: 0, selected });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleSend = () => {
    timer.current ??= setTimeout(() => {
      timer.current = null;
      socket.emit('player:mapView', viewport.current);
    }, 80);
  };
  useEffect(() => {
    viewport.current = { ...viewport.current, selected };
    scheduleSend();
  }, [selected]);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  return useCallback((transform: MapTransform) => {
    viewport.current = { ...viewport.current, ...transform };
    scheduleSend();
  }, []);
}

function MapControls({ view, players }: { view: Omit<MapView, 'kind' | 'turn'>; players: Player[] }) {
  const { busy, error, submit } = useSubmit();
  const [selected, setSelected] = useState<string | null>(null);
  const { fills } = describeMapMarks(view.marks, players);
  const sendViewport = useMapViewportSender(selected);
  useEffect(() => setSelected(null), [view.marks.length, view.prompt?.text]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-center leading-tight">
        <p className="text-sm text-white/70">{view.question}</p>
        {view.prompt && <div className="text-xl font-extrabold text-amber">{view.prompt.text}</div>}
      </div>
      <MapCanvas
        region={view.region}
        selectable={view.selectable}
        fills={fills}
        outlined={selected}
        interactive
        onViewChange={sendViewport}
        onTapRegion={(id) => {
          if (id in fills) return;
          vibrate(HAPTICS.tap);
          setSelected(id);
        }}
        className="h-0 min-h-28 w-full flex-1 touch-none rounded-2xl bg-white/5"
      />
      <ErrorText error={error} />
      <Button disabled={busy || !selected} onClick={() => selected && submit({ type: 'tapRegion', id: selected })} className="shrink-0">{selected ? translateUiText('Confirm') : translateUiText('Tap the map')}</Button>
    </div>
  );
}

function MapPinControls({ view, me, state, clockOffset }: ControlProps & { view: MapPinView }) {
  const { busy, error, submit } = useSubmit();
  const [pin, setPin] = useState<[number, number] | null>(null);
  const answered = view.answered.includes(me.id);
  useEffect(() => setPin(null), [view.index]);
  const reveal = view.reveal;
  const mine = reveal?.pins[me.id];
  const pins = mine ? [{ key: me.id, color: me.color, latlng: mine.latlng }] : pin ? [{ key: me.id, color: me.color, latlng: pin }] : [];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-center text-xl font-extrabold leading-tight">{view.question}</div>
      <RoadMap
        region={view.region}
        pins={pins}
        target={reveal?.target ?? null}
        targetRadiusKm={reveal?.radiusKm}
        interactive
        onTapPoint={(latlng) => {
          if (answered || reveal) return;
          vibrate(HAPTICS.tap);
          setPin(latlng);
          void sendAction({ type: 'pin', lat: latlng[0], lng: latlng[1], draft: true });
        }}
        className="h-0 min-h-28 w-full flex-1 rounded-2xl bg-white/5"
      />
      <ErrorText error={error} />
      {reveal ? (
        <p className="flex min-h-12 shrink-0 items-center justify-center text-center text-lg font-bold leading-tight text-amber">
          <span>{reveal.label}{mine ? (mine.km === 0 ? translateUiText(': spot on!') : translateUiText(`: ${mine.km.toLocaleString('en').replace(/,/g, ' ')} km away`)) : translateUiText('')}</span>
        </p>
      ) : answered ? (
        <p className="flex h-12 shrink-0 items-center justify-center text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>
      ) : (
        <Button disabled={busy || !pin} onClick={() => pin && submit({ type: 'pin', lat: pin[0], lng: pin[1] })} className="shrink-0">{pin ? translateUiText('Lock in') : translateUiText('Tap the map')}</Button>
      )}
    </div>
  );
}
