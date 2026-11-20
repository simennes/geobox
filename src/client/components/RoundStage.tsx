import { translateUiText } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import type {
  ClosestView,
  GridView,
  HigherLowerView,
  MapPinView,
  MapView,
  NameItView,
  PartyGridView,
  PartyTop10View,
  PartyPickView,
  PartyMapView,
  PartyHigherLowerView,
  PartyRankingView,
  PartyStatusView,
  PickView,
  Player,
  PublicRound,
  Prompt,
  QuizView,
  RankingView,
  TurnEvent,
  TurnView,
  TypedAnswerView,
} from '../../shared/types';
import { formatNumber } from '../../shared/format';
import { useDraft, useLiveMapViewport, useRemainingMs } from '../game';
import { BidStage, BlurStage, BuzzerStage, HotColdStage } from './ExtraModeStages';
import { CountryShape, describeMapMarks, MapCanvas } from './MapCanvas';
import { RoadMap } from './RoadMap';
import { SongAudio } from './SongAudio';
import { MatchingStage, PointlessStage, Top10Board, Top10Stage, WhereWhenStage } from './TriviaStages';
import { Flag, PlayerAvatar, PlayerName, TimerRing } from './ui';

export interface StageProps {
  players: Player[];
  clockOffset: number;
  turnMs: number;
}

export const findPlayer = (players: Player[], id: string | null | undefined) => players.find((p) => p.id === id);

export function RoundStage({ round, ...props }: StageProps & { round: PublicRound }) {
  const view = round.view;
  switch (view.kind) {
    case 'ranking':
      return <RankingStage view={view} {...props} />;
    case 'partyRanking':
    case 'partyHigherLower':
    case 'partyGrid':
    case 'partyTop10':
    case 'partyPick':
    case 'partyMap':
      return <PartyStage view={view} {...props} />;
    case 'typed':
      return <TypedStage view={view} {...props} />;
    case 'nameIt':
      return <NameItStage view={view} {...props} />;
    case 'pick':
      return <PickStage view={view} {...props} />;
    case 'higherLower':
      return <HigherLowerStage view={view} {...props} />;
    case 'grid':
      return <GridStage view={view} {...props} />;
    case 'quiz':
      return <QuizStage view={view} {...props} />;
    case 'closest':
      return <ClosestStage view={view} {...props} />;
    case 'map':
      return <MapStage view={view} {...props} />;
    case 'mapPin':
      return <MapPinStage view={view} {...props} />;
    case 'hotCold':
      return <HotColdStage view={view} {...props} />;
    case 'bid':
      return <BidStage view={view} {...props} />;
    case 'buzzer':
      return <BuzzerStage view={view} {...props} />;
    case 'blur':
      return <BlurStage view={view} {...props} />;
    case 'top10':
      return <Top10Stage view={view} {...props} />;
    case 'matching':
      return <MatchingStage view={view} {...props} />;
    case 'whereWhen':
      return <WhereWhenStage view={view} {...props} />;
    case 'pointless':
      return <PointlessStage view={view} {...props} />;
  }
}

/** The order of play, who is out, and the turn timer. */
export function TurnStrip({ turn, players, clockOffset, turnMs }: StageProps & { turn: TurnView }) {
  const remaining = useRemainingMs(turn.deadline, clockOffset);
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-1 flex-wrap gap-2">
        {turn.order.map((id) => {
          const player = findPlayer(players, id);
          if (!player) return null;
          const active = turn.activePlayerId === id;
          const upNext = turn.paused && turn.nextPlayerId === id;
          const out = turn.eliminated.includes(id);
          return (
            <motion.div
              key={id}
              layout
              animate={{ scale: active ? 1.08 : 1, opacity: out ? 0.35 : 1 }}
              className="panel flex items-center gap-2 rounded-full px-4 py-2"
              style={active ? { boxShadow: `0 0 0 2px ${player.color}` } : upNext ? { boxShadow: `0 0 0 2px ${player.color}55` } : undefined}
            >
              <PlayerAvatar player={player} size={28} />
              <span className={`font-bold ${out ? 'line-through' : ''}`}>{player.name}</span>
              <span className="font-extrabold tabular-nums text-teal">{turn.correct[id] ?? 0}</span>
            </motion.div>
          );
        })}
      </div>
      {turn.deadline !== null && !turn.paused && <TimerRing remainingMs={remaining} totalMs={turnMs} size={72} />}
    </div>
  );
}

export function EventToast({ event, players }: { event: TurnEvent | null; players: Player[] }) {
  return (
    <div className="flex min-h-12 items-center justify-center">
      <AnimatePresence mode="popLayout">
        {event && (
          <motion.div
            key={event.seq}
            initial={{ y: 16, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -16, opacity: 0 }}
            className="flex flex-col items-center gap-1"
          >
            <div className={`flex items-center gap-3 rounded-full px-5 py-2 text-lg font-bold ${event.correct ? 'bg-teal/20 text-teal' : 'bg-coral/20 text-coral'}`}>
              <PlayerName player={findPlayer(players, event.playerId)} />
              <span>{event.correct ? translateUiText('Correct') : event.miss ? translateUiText('Miss') : translateUiText('Out')}</span>
              <span className="font-medium text-white/80">{event.text}</span>
            </div>
            {event.answer && (
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15 }} className="text-3xl font-extrabold text-amber">
                {event.answer}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Large name of whoever must answer now, shown just above their task. */
export function TurnBanner({ turn, players }: { turn: TurnView; players: Player[] }) {
  const active = findPlayer(players, turn.activePlayerId);
  const next = turn.paused && !turn.closing ? findPlayer(players, turn.nextPlayerId) : undefined;
  const player = active ?? next;
  if (!player) return null;
  return (
    <AnimatePresence mode="popLayout">
      <motion.div
        key={`${player.id}-${active ? 'now' : 'next'}`}
        initial={{ y: -10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`flex items-center justify-center gap-4 ${active ? '' : 'opacity-70'}`}
      >
        <PlayerAvatar player={player} size={active ? 64 : 44} />
        <span className={`font-extrabold ${active ? 'text-5xl' : 'text-3xl'}`}>
          {active ? (
            <>
              <span style={{ color: player.color }}>{player.name}</span>{translateUiText(", your turn")}</>
          ) : (
            <>{translateUiText("Up next: ")}<span style={{ color: player.color }}>{player.name}</span>
            </>
          )}
        </span>
      </motion.div>
    </AnimatePresence>
  );
}

export function StageLayout({ question, top, children }: { question: string; top: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col gap-4">
      {top}
      <h2 className="text-center text-3xl font-extrabold">{translateUiText(question)}</h2>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="my-auto flex flex-col items-center gap-6 py-2">{children}</div>
      </div>
    </div>
  );
}

export function TurnLayout({ turn, question, children, ...props }: StageProps & { turn: TurnView; question: string; children: ReactNode }) {
  return (
    <StageLayout
      question={question}
      top={
        <>
          <TurnStrip turn={turn} {...props} />
          <EventToast event={turn.lastEvent} players={props.players} />
          <TurnBanner turn={turn} players={props.players} />
        </>
      }
    >
      {children}
    </StageLayout>
  );
}

function ItemCard({
  label,
  flagCode,
  display,
  big = false,
  compact = false,
  position,
  revealed = false,
}: {
  label: string;
  flagCode?: string;
  display?: string;
  big?: boolean;
  compact?: boolean;
  position?: number;
  /** The item just placed in its correct spot, highlighted during a reveal. */
  revealed?: boolean;
}) {
  const size = big ? 'min-w-64 px-8 py-6' : compact ? 'w-28 px-2 py-2' : 'w-36 px-3 py-3';
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`panel relative flex shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl text-center ${size} ${revealed ? 'ring-4 ring-amber' : ''}`}
    >
      {position !== undefined && <span className="absolute left-2 top-1 text-xs font-bold tabular-nums text-white/40">{position}</span>}
      {flagCode && <Flag code={flagCode} className={big ? 'h-16' : compact ? 'h-6' : 'h-8'} />}
      <div className={`font-bold leading-tight ${big ? 'text-3xl' : compact ? 'text-xs' : 'text-sm'}`}>{label}</div>
      {display && <div className={`font-extrabold tabular-nums text-amber ${big ? 'text-2xl' : compact ? 'text-sm' : 'text-base'}`}>{display}</div>}
    </motion.div>
  );
}

/** Above this many items the line wraps onto several rows of smaller cards so all stay visible. */
const LONG_LINE_ITEMS = 8;

function RankingStage({ view, ...props }: StageProps & { view: RankingView }) {
  return (
    <TurnLayout turn={view.turn} question={view.question} {...props}>
      <RankingItems view={view} />
    </TurnLayout>
  );
}

function RankingItems({ view }: { view: RankingView | PartyRankingView }) {
  const long = view.line.length > LONG_LINE_ITEMS;
  return (
    <>
      {view.current?.audioId && <SongAudio audioId={view.current.audioId} playKey={view.current.audioId} />}
      {view.current && <ItemCard big label={view.current.label} flagCode={view.current.flagCode} />}
      <div className="flex w-full items-center gap-3">
        <span className="shrink-0 text-sm font-bold uppercase tracking-widest text-white/50">{view.lowLabel}</span>
        <div className="flex flex-1 flex-wrap items-stretch justify-center gap-2 py-2">
          {view.line.map((item, i) => (
            <ItemCard key={item.label} {...item} compact={long} position={long ? i + 1 : undefined} />
          ))}
        </div>
        <span className="shrink-0 text-sm font-bold uppercase tracking-widest text-white/50">{view.highLabel}</span>
      </div>
    </>
  );
}

export function DraftText({ activePlayerId, turnKey, players }: { activePlayerId: string | null; turnKey: unknown; players: Player[] }) {
  const draft = useDraft(activePlayerId, turnKey);
  const player = findPlayer(players, activePlayerId);
  if (!player) return null;
  return (
    <div className="caret min-h-16 text-5xl font-extrabold" style={{ color: player.color }}>
      {draft}
    </div>
  );
}

function TypedStage({ view, ...props }: StageProps & { view: TypedAnswerView }) {
  const mapFills = view.mapRegion
    ? Object.fromEntries(view.given.filter((g) => g.mapId).map((g) => [g.mapId!, findPlayer(props.players, g.playerId)?.color ?? '#2dd4bf']))
    : null;
  return (
    <TurnLayout turn={view.turn} question={view.question} {...props}>
      {view.prompt && (
        <motion.div key={view.prompt.text + view.prompt.flagCode + view.prompt.shapeCode + view.prompt.image?.url + view.prompt.audioId} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-3">
          {view.prompt.audioId && <SongAudio audioId={view.prompt.audioId} playKey={view.prompt.audioId} />}
          {view.prompt.flagCode && <Flag code={view.prompt.flagCode} className="h-48" />}
          {view.prompt.shapeCode && <CountryShape code={view.prompt.shapeCode} size={300} />}
          {view.prompt.image && (
            <figure className="flex flex-col items-center gap-1">
              <img src={view.prompt.image.url} alt="" className="max-h-[34vh] max-w-[60vw] rounded-2xl object-contain shadow-2xl" />
              <figcaption className="text-xs text-white/40">{view.prompt.image.credit}</figcaption>
            </figure>
          )}
          {view.prompt.text && <div className="text-4xl font-extrabold">{view.prompt.text}</div>}
        </motion.div>
      )}
      <DraftText activePlayerId={view.turn.activePlayerId} turnKey={view.turn.lastEvent?.seq} players={props.players} />
      {view.mapRegion && mapFills && (
        <div className="flex w-full max-w-4xl items-center gap-4">
          {view.total !== null && (
            <span className="rounded-full bg-white/10 px-3 py-1 text-2xl font-extrabold tabular-nums">
              {view.given.length} / {view.total}
            </span>
          )}
          <MapCanvas region={view.mapRegion} fills={mapFills} className="max-h-[50vh] flex-1 rounded-2xl" />
        </div>
      )}
      {view.given.length > 0 && !view.mapRegion && (
        <div className="flex max-w-5xl flex-wrap justify-center gap-2">
          {view.total !== null && (
            <span className="rounded-full bg-white/10 px-3 py-1 font-extrabold tabular-nums">
              {view.given.length} / {view.total}
            </span>
          )}
          {view.given.map((g, i) => {
            const player = findPlayer(props.players, g.playerId);
            return (
              <motion.span
                key={`${g.label}-${i}`}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold"
                style={player ? { boxShadow: `inset 0 0 0 1.5px ${player.color}` } : undefined}
              >
                {g.flagCode && <Flag code={g.flagCode} className="h-4" />}
                {g.label}
              </motion.span>
            );
          })}
        </div>
      )}
    </TurnLayout>
  );
}

export function IdentificationPrompt({ prompt, compact = false, silent = false, playKey }: { prompt: Prompt; compact?: boolean; silent?: boolean; playKey?: string }) {
  return (
    <div className="flex max-w-full flex-col items-center gap-3">
      {prompt.audioId && !silent && <SongAudio audioId={prompt.audioId} playKey={playKey ?? prompt.audioId} />}
      {prompt.flagCode && <Flag code={prompt.flagCode} className={compact ? 'h-20 max-w-full' : 'h-48 max-w-full'} />}
      {prompt.shapeCode && <CountryShape code={prompt.shapeCode} size={compact ? 160 : 300} />}
      {prompt.image && (
        <figure className="flex max-w-full flex-col items-center gap-1">
          <img src={prompt.image.url} alt="" className={`${compact ? 'max-h-[24vh]' : 'max-h-[34vh]'} max-w-full rounded-lg object-contain`} />
          <figcaption className="text-center text-xs text-white/40">{prompt.image.credit}</figcaption>
        </figure>
      )}
      {prompt.text && <div className={`${compact ? 'text-2xl' : 'text-4xl'} max-w-full break-words text-center font-extrabold`}>{prompt.text}</div>}
    </div>
  );
}

function NameItStage({ view, ...props }: StageProps & { view: NameItView }) {
  return (
    <StageLayout question={view.question} top={<SimultaneousHeader {...view} revealing={!!view.reveal} {...props} />}>
      <IdentificationPrompt key={view.index} prompt={view.prompt} playKey={String(view.index)} />
      {view.reveal && (
        <>
          <div className="max-w-full break-words text-center text-4xl font-extrabold text-amber">{view.reveal.answer}</div>
          <div className="flex w-full max-w-3xl flex-col divide-y divide-white/10">
            {props.players.filter((player) => player.id in view.scores).map((player) => {
              const answer = view.reveal!.answers[player.id];
              return (
                <div key={player.id} className="flex items-center justify-between gap-4 py-2">
                  <PlayerName player={player} />
                  <span className={`min-w-0 break-words text-right font-bold ${answer?.correct ? 'text-teal' : 'text-coral'}`}>{answer?.text ?? translateUiText('No answer')}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </StageLayout>
  );
}

const OPTION_STYLES = {
  open: 'panel',
  correct: 'bg-teal/25 ring-2 ring-teal',
  wrong: 'bg-coral/25 ring-2 ring-coral',
  missed: 'bg-amber/15 ring-2 ring-amber/60',
};

function PickStage({ view, ...props }: StageProps & { view: PickView }) {
  return (
    <TurnLayout turn={view.turn} question={view.question} {...props}>
      <PickOptions options={view.options} players={props.players} />
    </TurnLayout>
  );
}

function PickOptions({ options, players }: { options: PickView['options']; players: Player[] }) {
  return (
    <div className="grid w-full max-w-5xl grid-cols-4 gap-3">
      {options.map((o) => {
        const pickers = (o.pickers ?? (o.pickedBy ? [o.pickedBy] : [])).map((id) => findPlayer(players, id)).filter((p) => p !== undefined);
        return (
          <motion.div key={o.label} layout className={`relative flex items-center gap-3 rounded-2xl px-4 py-3 ${OPTION_STYLES[o.state]}`}>
            {o.flagCode && <Flag code={o.flagCode} className="h-7" />}
            <span className="text-lg font-bold leading-tight">{o.label}</span>
            {pickers.length > 0 && (
              <span className="absolute -right-1 -top-2 flex -space-x-2">
                {pickers.slice(0, 5).map((p) => <PlayerAvatar key={p.id} player={p} size={20} />)}
              </span>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

function PartyMapBoard({ view, players }: { view: PartyMapView; players: Player[] }) {
  const { fills, pulsing } = describeMapMarks(view.marks, players);
  return (
    <>
      {view.prompt && (
        <motion.div key={view.prompt.text} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-5xl font-extrabold text-amber">
          {view.prompt.text}
        </motion.div>
      )}
      <MapCanvas region={view.region} selectable={view.selectable} fills={fills} pulsing={pulsing} className={`${view.reveal ? 'max-h-[38vh]' : 'max-h-[52vh]'} w-full max-w-6xl rounded-2xl`} />
    </>
  );
}

function HigherLowerStage({ view, ...props }: StageProps & { view: HigherLowerView }) {
  return (
    <TurnLayout turn={view.turn} question={view.question} {...props}>
      <HigherLowerItems view={view} />
    </TurnLayout>
  );
}

function HigherLowerItems({ view }: { view: HigherLowerView | PartyHigherLowerView }) {
  return (
    <>
      <div className="flex items-center gap-8">
        <ItemCard big {...view.current} />
        <span className="text-4xl font-extrabold text-white/40">{translateUiText("vs")}</span>
        {view.next && <ItemCard big label={view.next.label} flagCode={view.next.flagCode} display={view.next.display ?? '?'} />}
      </div>
      <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto">
        {view.history.slice(-8).map((item, i) => (
          <ItemCard key={`${item.label}-${i}`} {...item} />
        ))}
      </div>
    </>
  );
}

function GridStage({ view, ...props }: StageProps & { view: GridView }) {
  return (
    <TurnLayout turn={view.turn} question={`Fill the grid · ${view.turnsEach} ${view.turnsEach === 1 ? 'turn' : 'turns'} each`} {...props}>
      <DraftText activePlayerId={view.turn.activePlayerId} turnKey={view.turn.lastEvent?.seq} players={props.players} />
      <GridBoard view={view} players={props.players} />
    </TurnLayout>
  );
}

function GridBoard({ view, players }: { view: GridView | PartyGridView; players: Player[] }) {
  const size = view.columns.length;
  return (
    <div className="grid w-full max-w-[64rem] gap-2" style={{ gridTemplateColumns: `minmax(7rem, 12rem) repeat(${size}, minmax(0, 1fr))` }}>
      <div />
      {view.columns.map((c) => (
        <div key={c} className="flex items-end justify-center p-2 text-center font-bold text-amber [overflow-wrap:anywhere]">{c}</div>
      ))}
      {view.rows.map((row, r) => (
        <GridRow key={row} row={row} cells={view.cells.slice(r * size, r * size + size)} startIndex={r * size} players={players} />
      ))}
    </div>
  );
}

type PartyView = PartyGridView | PartyRankingView | PartyHigherLowerView | PartyTop10View | PartyPickView | PartyMapView;

function PartyStage({ view, ...props }: StageProps & { view: PartyView }) {
  const question = view.kind === 'partyGrid' ? 'Fill the grid together' : view.question;
  return (
    <StageLayout question={question} top={<PartyStrip view={view} {...props} />}>
      {view.kind === 'partyGrid' && <GridBoard view={view} players={props.players} />}
      {view.kind === 'partyRanking' && <RankingItems view={view} />}
      {view.kind === 'partyHigherLower' && <HigherLowerItems view={view} />}
      {view.kind === 'partyTop10' && <Top10Board slots={view.slots} players={props.players} />}
      {view.kind === 'partyPick' && <PickOptions options={view.options} players={props.players} />}
      {view.kind === 'partyMap' && <PartyMapBoard view={view} players={props.players} />}
      {view.reveal && <PartyReveal view={view} players={props.players} />}
    </StageLayout>
  );
}

function PartyStrip({ view, players, clockOffset, turnMs }: StageProps & { view: PartyStatusView }) {
  const remaining = useRemainingMs(view.deadline, clockOffset);
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-1 flex-wrap gap-2">
        {view.order.map((id) => {
          const player = findPlayer(players, id);
          if (!player) return null;
          const result = view.reveal?.answers[id];
          const out = view.eliminated.includes(id);
          return (
            <div key={id} className={`panel flex items-center gap-2 rounded-full px-3 py-2 ${out && !result ? 'opacity-40' : ''}`}
              style={{ boxShadow: result ? `0 0 0 2px ${result.correct ? '#2dd4bf' : '#fb7185'}` : view.answered.includes(id) ? `0 0 0 2px ${player.color}` : undefined }}>
              <PlayerAvatar player={player} size={24} />
              <span className={`font-bold ${out ? 'line-through' : ''}`}>{player.name}</span>
              <span className="font-extrabold tabular-nums text-teal">{view.scores[id] ?? 0}</span>
            </div>
          );
        })}
      </div>
      {view.deadline !== null && <TimerRing remainingMs={remaining} totalMs={turnMs} size={72} />}
    </div>
  );
}

function PartyReveal({ view, players }: { view: PartyStatusView; players: Player[] }) {
  const reveal = view.reveal!;
  return (
    <div className="flex w-full max-w-4xl flex-col items-center gap-3">
      {view.closing && <div className="rounded-full bg-amber px-4 py-1 text-sm font-extrabold uppercase tracking-widest text-ink">{translateUiText('Round over')}</div>}
      {reveal.answer && <div className="text-center text-3xl font-extrabold text-amber">{reveal.answer.label}: {reveal.answer.display}</div>}
      <div className="grid w-full grid-cols-2 gap-2">
        {Object.entries(reveal.answers).map(([id, result]) => {
          const player = findPlayer(players, id);
          if (!player) return null;
          return (
            <div key={id} className="panel flex items-center justify-between gap-3 rounded-xl px-4 py-2">
              <PlayerName player={player} />
              <span className={`min-w-0 break-words text-right font-bold ${result.correct ? 'text-teal' : 'text-coral'}`}>
                {result.cell !== undefined && <>{translateUiText("Square ")}{result.cell + 1}: </>}
                {result.text ?? (result.answered ? result.correct ? translateUiText('Correct') : translateUiText('Wrong') : translateUiText('No answer'))}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GridRow({ row, cells, startIndex, players }: { row: string; cells: GridView['cells']; startIndex: number; players: Player[] }) {
  return (
    <>
      <div className="flex items-center justify-end p-2 text-right font-bold text-teal">{row}</div>
      {cells.map((cell, i) => {
        const owner = findPlayer(players, cell?.playerId);
        return (
          <div
            key={startIndex + i}
            className={`panel flex h-28 flex-col items-center justify-center gap-2 rounded-2xl ${cell?.revealed ? 'opacity-70 ring-2 ring-dashed ring-amber/60' : ''}`}
            style={owner ? { boxShadow: `inset 0 0 0 2px ${owner.color}`, background: `${owner.color}22` } : undefined}
          >
            {cell ? (
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="flex flex-col items-center gap-1">
                {cell.flagCode && <Flag code={cell.flagCode} className="h-10" />}
                <span className={`text-center font-bold leading-tight [overflow-wrap:anywhere] ${cell.revealed ? 'text-amber' : ''}`}>{cell.label}</span>
              </motion.div>
            ) : (
              <span className="text-3xl font-extrabold text-white/15">{startIndex + i + 1}</span>
            )}
          </div>
        );
      })}
    </>
  );
}

export function SimultaneousHeader({ index, total, deadline, answered, scores, revealing, ...props }: StageProps & { index: number; total: number; deadline: number | null; answered: string[]; scores: Record<string, number>; revealing: boolean }) {
  const remaining = useRemainingMs(deadline, props.clockOffset);
  return (
    <div className="flex items-center gap-3">
      <span className="rounded-full bg-white/10 px-4 py-2 font-extrabold tabular-nums">
        {index + 1} / {total}
      </span>
      <div className="flex flex-1 flex-wrap gap-2">
        {props.players
          .filter((p) => p.id in scores)
          .map((p) => (
            <div key={p.id} className="panel flex items-center gap-2 rounded-full px-4 py-2" style={answered.includes(p.id) ? { boxShadow: `0 0 0 2px ${p.color}` } : { opacity: 0.6 }}>
              <PlayerAvatar player={p} />
              <span className="font-bold">{p.name}</span>
              <span className="font-extrabold tabular-nums text-teal">{scores[p.id]}</span>
            </div>
          ))}
      </div>
      {deadline !== null && <TimerRing remainingMs={remaining} totalMs={props.turnMs} size={72} />}
    </div>
  );
}

function QuizStage({ view, ...props }: StageProps & { view: QuizView }) {
  const reveal = view.reveal;
  return (
    <StageLayout question={view.question} top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      <div className="text-4xl font-extrabold">{view.current.prompt}</div>
      <div className="grid w-full max-w-4xl grid-cols-2 gap-4">
        {view.current.options.map((o, i) => {
          const pickers = reveal ? props.players.filter((p) => reveal.picks[p.id] === i) : [];
          const state = !reveal ? 'open' : i === reveal.correctIndex ? 'correct' : pickers.length ? 'wrong' : 'open';
          return (
            <motion.div key={`${view.index}-${i}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: reveal && state === 'open' ? 0.4 : 1, y: 0 }} className={`flex items-center gap-4 rounded-2xl px-6 py-5 ${OPTION_STYLES[state]}`}>
              {o.flagCode && <Flag code={o.flagCode} className="h-12" />}
              <span className="flex-1 text-2xl font-bold">{o.label}</span>
              <span className="flex gap-1">
                {pickers.map((p) => (
                  <PlayerAvatar key={p.id} player={p} size={22} />
                ))}
              </span>
            </motion.div>
          );
        })}
      </div>
      {reveal?.explanation && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl text-center text-xl text-white/75">
          {reveal.explanation}
        </motion.p>
      )}
    </StageLayout>
  );
}

function ClosestStage({ view, ...props }: StageProps & { view: ClosestView }) {
  const reveal = view.reveal;
  const guesses = reveal
    ? props.players
        .filter((p) => p.id in reveal.guesses)
        .map((p) => ({ player: p, guess: reveal.guesses[p.id], off: Math.abs(reveal.guesses[p.id] - reveal.answer) }))
        .sort((a, b) => a.off - b.off)
    : [];
  return (
    <StageLayout question="Closest guess wins" top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      {view.audioId && <SongAudio audioId={view.audioId} playKey={String(view.index)} />}
      <div className="max-w-4xl text-center text-4xl font-extrabold">{view.prompt}</div>
      {view.unit && <div className="text-lg text-white/50">{translateUiText("Answer in ")}{view.unit}</div>}
      {reveal && (
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-4">
          <div className="text-6xl font-extrabold text-amber">{reveal.display}</div>
          <div className="flex flex-col gap-2">
            {guesses.map(({ player, guess }) => (
              <div key={player.id} className="panel flex min-w-80 items-center justify-between gap-6 rounded-xl px-5 py-2">
                <PlayerName player={player} />
                <span className="font-extrabold tabular-nums">{formatNumber(guess)}</span>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </StageLayout>
  );
}

function MapStage({ view, ...props }: StageProps & { view: MapView }) {
  const { fills, pulsing } = describeMapMarks(view.marks, props.players);
  const live = useLiveMapViewport(view.turn.activePlayerId);
  return (
    <TurnLayout turn={view.turn} question={view.question} {...props}>
      {view.prompt && (
        <motion.div key={view.prompt.text} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-5xl font-extrabold text-amber">
          {view.prompt.text}
        </motion.div>
      )}
      <MapCanvas region={view.region} selectable={view.selectable} fills={fills} pulsing={pulsing} outlined={live?.selected ?? null} viewport={live} className="max-h-[52vh] w-full max-w-6xl rounded-2xl" />
    </TurnLayout>
  );
}

function MapPinStage({ view, ...props }: StageProps & { view: MapPinView }) {
  const reveal = view.reveal;
  const results = reveal
    ? props.players
        .filter((p) => p.id in reveal.pins)
        .map((p) => ({ player: p, km: reveal.pins[p.id].km }))
        .sort((a, b) => a.km - b.km)
    : [];
  const pins = reveal ? results.map(({ player }) => ({ key: player.id, color: player.color, latlng: reveal.pins[player.id].latlng })) : [];
  return (
    <StageLayout question={view.question} top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      <div className="flex w-full max-w-7xl items-start gap-6">
        <RoadMap region={view.region} pins={pins} target={reveal?.target ?? null} targetRadiusKm={reveal?.radiusKm} interactive className="h-[58vh] flex-1 rounded-2xl" />
        {reveal && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex w-72 shrink-0 flex-col gap-2">
            {results.map(({ player, km }) => (
              <div key={player.id} className="panel flex items-center justify-between gap-4 rounded-xl px-4 py-2">
                <PlayerName player={player} />
                <span className={`font-extrabold tabular-nums ${km === 0 ? 'text-teal' : ''}`}>{km === 0 ? translateUiText('Spot on') : translateUiText(`${km.toLocaleString('en').replace(/,/g, ' ')} km`)}</span>
              </div>
            ))}
          </motion.div>
        )}
      </div>
    </StageLayout>
  );
}
