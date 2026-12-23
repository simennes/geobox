import { translateUiText } from '../i18n';
import { Heart } from 'lucide-react';
import { motion } from 'motion/react';
import type { MatchingView, Player, PointlessAnswerView, PointlessView, Top10View, WhereWhenView } from '../../shared/types';
import { DraftText, findPlayer, SimultaneousHeader, StageLayout, TurnLayout, type StageProps } from './RoundStage';
import { RoadMap } from './RoadMap';
import { Flag, PlayerAvatar, PlayerName } from './ui';

export const formatYear = (year: number) => (year < 0 ? `${-year} ${translateUiText('BC')}` : String(year));
const formatKm = (km: number) => (km === 0 ? translateUiText('Spot on') : `${km.toLocaleString('en').replace(/,/g, ' ')} km`);

export function WhereWhenStage({ view, ...props }: StageProps & { view: WhereWhenView }) {
  const reveal = view.reveal;
  const results = reveal
    ? props.players
        .filter((p) => p.id in reveal.pins)
        .map((p) => ({ player: p, ...reveal.pins[p.id] }))
        .sort((a, b) => b.points - a.points)
    : [];
  const pins = results.map((r) => ({ key: r.player.id, color: r.player.color, latlng: r.latlng }));
  return (
    <StageLayout question="Where and when?" top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      <motion.div key={view.index} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl text-center text-4xl font-extrabold">
        {view.prompt}
      </motion.div>
      <div className="flex w-full max-w-7xl items-start gap-6">
        <RoadMap region={view.region} pins={pins} target={reveal?.target ?? null} targetRadiusKm={reveal?.radiusKm} interactive className="h-[52vh] flex-1 rounded-2xl" />
        {reveal && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex w-80 shrink-0 flex-col gap-2">
            <div className="text-center text-6xl font-extrabold text-amber">{formatYear(reveal.year)}</div>
            {results.map((r) => (
              <div key={r.player.id} className="panel flex flex-col gap-1 rounded-xl px-4 py-2">
                <div className="flex items-center justify-between">
                  <PlayerName player={r.player} />
                  <span className="font-extrabold text-teal">+{r.points}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold tabular-nums text-white/60">
                  <span>{formatKm(r.km)}</span>
                  <span>{r.year === null ? '–' : formatYear(r.year)}</span>
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </div>
    </StageLayout>
  );
}

function PointlessAnswerRow({ answer }: { answer: PointlessAnswerView }) {
  return (
    <div className="panel flex items-center gap-3 rounded-xl px-4 py-2">
      {answer.flagCode && <Flag code={answer.flagCode} className="h-6" />}
      <span className="min-w-0 flex-1 break-words text-xl font-bold">{answer.label}</span>
      <span className={`shrink-0 text-xl font-extrabold tabular-nums ${answer.score === 0 ? 'text-teal' : 'text-white/60'}`}>{answer.score}%</span>
    </div>
  );
}

export function PointlessStage({ view, ...props }: StageProps & { view: PointlessView }) {
  const reveal = view.reveal;
  const results = reveal
    ? props.players
        .filter((player) => player.id in view.scores)
        .map((player) => ({ player, answer: reveal.answers[player.id] ?? null }))
        .sort((a, b) => (a.answer?.score ?? 101) - (b.answer?.score ?? 101))
    : [];
  return (
    <StageLayout question="The lower the percentage, the better" top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      <motion.div key={view.index} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl text-center text-3xl font-extrabold lg:text-5xl">
        {view.prompt}
      </motion.div>
      <p className="text-center text-sm font-semibold text-white/60">
        {translateUiText(`${view.sampleSize} UK participants had 60 seconds to name answers`)}. {translateUiText('Only answers in the game’s list can score.')}
      </p>
      {reveal && (
        <div className="grid w-full max-w-7xl grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            {results.map((r, i) => (
              <motion.div key={r.player.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="panel flex min-w-0 items-center gap-2 rounded-xl px-3 py-2">
                <PlayerAvatar player={r.player} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-white/60">{r.player.name}</div>
                  <div className="break-words text-lg font-bold">{r.answer?.label ?? (r.answer?.text || translateUiText('No answer'))}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end">
                  <span className={`text-right text-sm font-extrabold tabular-nums ${r.answer?.score === 0 ? 'text-teal' : r.answer?.score == null ? 'text-coral' : 'text-amber'}`}>
                    {!r.answer ? translateUiText('Missed') : r.answer.score === null ? translateUiText('Not listed') : r.answer.score === 0 ? `${translateUiText('Pointless!')} 0%` : `${r.answer.score}%`}
                  </span>
                  <span className="text-base font-extrabold text-teal">+{r.answer?.points ?? 0}</span>
                </div>
              </motion.div>
            ))}
          </div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-1">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="text-sm font-extrabold uppercase tracking-wider text-teal">{translateUiText("Most obscure")}</div>
              {reveal.obscure.map((a) => <PointlessAnswerRow key={a.label} answer={a} />)}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <div className="text-sm font-extrabold uppercase tracking-wider text-amber">{translateUiText("Best known")}</div>
              {reveal.popular.map((a) => <PointlessAnswerRow key={a.label} answer={a} />)}
            </div>
          </motion.div>
        </div>
      )}
    </StageLayout>
  );
}

export function LivesRow({ order, lives, maxLives, players }: { order: string[]; lives: Record<string, number>; maxLives: number; players: Player[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-4">
      {order.map((id) => {
        const player = findPlayer(players, id);
        if (!player) return null;
        return (
          <div key={id} className="flex items-center gap-1.5">
            <PlayerAvatar player={player} size={22} />
            {Array.from({ length: maxLives }, (_, i) => (
              <Heart key={i} size={18} className={i < (lives[id] ?? 0) ? 'fill-coral text-coral' : 'text-white/20'} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function MatchingStage({ view, ...props }: StageProps & { view: MatchingView }) {
  const reveal = view.reveal;
  return (
    <StageLayout question={view.question} top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      <div className="grid w-full max-w-6xl grid-cols-2 gap-x-10 gap-y-3">
        {view.left.map((item, i) => {
          const right = reveal ? view.right[reveal.solution[i]] : view.right[i];
          const correctPlayers = reveal ? props.players.filter((p) => reveal.picks[p.id]?.[i] === reveal.solution[i]) : [];
          return [
            <motion.div key={`${view.index}-l${i}`} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="panel flex items-center gap-4 rounded-2xl px-5 py-4">
              <span className="w-8 text-2xl font-extrabold text-white/40">{i + 1}</span>
              {item.flagCode && <Flag code={item.flagCode} className={item.label ? 'h-8' : 'h-14'} />}
              <span className="text-2xl font-bold">{item.label}</span>
            </motion.div>,
            <motion.div
              key={`${view.index}-r${i}-${reveal ? 'reveal' : 'open'}`}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`flex items-center gap-4 rounded-2xl px-5 py-4 ${reveal ? 'bg-teal/20 ring-2 ring-teal' : 'panel'}`}
            >
              <span className="w-8 text-2xl font-extrabold text-white/40">{reveal ? translateUiText('=') : String.fromCharCode(65 + i)}</span>
              <span className="flex-1 text-2xl font-bold">{right}</span>
              <span className="flex gap-1">
                {correctPlayers.map((p) => (
                  <PlayerAvatar key={p.id} player={p} size={22} />
                ))}
              </span>
            </motion.div>,
          ];
        })}
      </div>
    </StageLayout>
  );
}

export function Top10Stage({ view, ...props }: StageProps & { view: Top10View }) {
  return (
    <TurnLayout turn={view.turn} question={view.question} {...props}>
      <DraftText activePlayerId={view.turn.activePlayerId} turnKey={view.turn.lastEvent?.seq} players={props.players} />
      <LivesRow order={view.turn.order} lives={view.lives} maxLives={view.maxLives} players={props.players} />
      <Top10Board slots={view.slots} players={props.players} />
    </TurnLayout>
  );
}

type Top10Slot = { rank: number; label: string | null; display: string | null; flagCode?: string; playerId?: string | null; points?: number; found?: boolean };

export function Top10Board({ slots, players }: { slots: Top10Slot[]; players: Player[] }) {
  return (
    <div className="grid w-full max-w-5xl grid-flow-col grid-cols-2 grid-rows-5 gap-3">
      {slots.map((slot) => {
        const finder = findPlayer(players, slot.playerId);
        const missed = slot.label !== null && !finder && !slot.found;
        return (
          <motion.div
            key={slot.rank}
            layout
            className={`panel flex items-center gap-4 rounded-2xl px-5 py-3 ${missed ? 'opacity-60 ring-2 ring-amber/50' : ''} ${slot.found ? 'bg-teal/15 ring-2 ring-teal/60' : ''}`}
            style={finder ? { boxShadow: `inset 0 0 0 2px ${finder.color}`, background: `${finder.color}22` } : undefined}
          >
            <span className="w-10 text-3xl font-extrabold tabular-nums text-white/40">{slot.rank}</span>
            {slot.label !== null ? (
              <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="flex min-w-0 flex-1 items-center gap-3">
                {slot.flagCode && <Flag code={slot.flagCode} className="h-7" />}
                {slot.display?.includes(', ') ? (
                  <div className="flex min-w-0 flex-col leading-tight">
                    <span className={`truncate text-2xl font-bold ${missed ? 'text-amber' : ''}`}>{slot.label}</span>
                    <span className="truncate text-base font-bold tabular-nums text-white/60">{slot.display}</span>
                  </div>
                ) : (
                  <>
                    <span className={`truncate text-2xl font-bold ${missed ? 'text-amber' : ''}`}>{slot.label}</span>
                    {slot.display && <span className="ml-auto shrink-0 text-lg font-bold tabular-nums text-white/60">{slot.display}</span>}
                  </>
                )}
              </motion.div>
            ) : (
              <span className="flex-1" />
            )}
            {finder ? <PlayerAvatar player={finder} size={28} /> : slot.points !== undefined && slot.label === null && <span className="rounded-full bg-white/10 px-2 py-0.5 text-sm font-extrabold text-amber">+{slot.points}</span>}
          </motion.div>
        );
      })}
    </div>
  );
}
