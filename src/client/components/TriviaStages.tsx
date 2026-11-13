import { translateUiText } from '../i18n';
import { Heart } from 'lucide-react';
import { motion } from 'motion/react';
import type { MatchingView, Player, PointlessAnswerView, PointlessView, Top10View, WhereWhenView } from '../../shared/types';
import { DraftText, findPlayer, SimultaneousHeader, StageLayout, TurnLayout, type StageProps } from './RoundStage';
import { RoadMap } from './RoadMap';
import { Flag, PlayerAvatar, PlayerName } from './ui';

export const formatYear = (year: number) => (year < 0 ? `${-year} BC` : String(year));
const formatKm = (km: number) => (km === 0 ? 'Spot on' : `${km.toLocaleString('en').replace(/,/g, ' ')} km`);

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
                  <span>{formatYear(r.year)}</span>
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
      <span className="flex-1 truncate text-xl font-bold">{answer.label}</span>
      <span className={`text-xl font-extrabold tabular-nums ${answer.score === 0 ? 'text-teal' : 'text-white/60'}`}>{answer.score}</span>
    </div>
  );
}

export function PointlessStage({ view, ...props }: StageProps & { view: PointlessView }) {
  const reveal = view.reveal;
  const results = reveal
    ? props.players
        .filter((p) => p.id in reveal.answers)
        .map((p) => ({ player: p, ...reveal.answers[p.id] }))
        .sort((a, b) => (a.score ?? 101) - (b.score ?? 101))
    : [];
  return (
    <StageLayout question="The more obscure, the better" top={<SimultaneousHeader {...view} revealing={!!reveal} {...props} />}>
      <motion.div key={view.index} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl text-center text-5xl font-extrabold">
        {view.prompt}
      </motion.div>
      {reveal && (
        <div className="flex w-full max-w-7xl items-start gap-8">
          <div className="flex flex-1 flex-col gap-3">
            {results.map((r, i) => (
              <motion.div key={r.player.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.15 }} className="panel flex items-center gap-4 rounded-2xl px-5 py-3">
                <PlayerAvatar player={r.player} size={32} />
                {r.flagCode && <Flag code={r.flagCode} className="h-8" />}
                <span className={`flex-1 truncate text-2xl font-bold ${r.label ? '' : 'text-coral line-through'}`}>{r.label ?? (r.text || translateUiText('No answer'))}</span>
                <span className={`w-28 text-right text-3xl font-extrabold tabular-nums ${r.score === 0 ? 'text-teal' : r.score === null ? 'text-coral' : 'text-amber'}`}>
                  {r.score === 0 ? translateUiText('Pointless!') : r.score === null ? translateUiText('Wrong') : r.score}
                </span>
                <span className="w-12 text-right text-xl font-extrabold text-teal">+{r.points}</span>
              </motion.div>
            ))}
          </div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="flex w-96 shrink-0 flex-col gap-2">
            <div className="text-sm font-extrabold uppercase tracking-wider text-teal">{translateUiText("Most obscure")}</div>
            {reveal.obscure.map((a) => (
              <PointlessAnswerRow key={a.label} answer={a} />
            ))}
            <div className="mt-3 text-sm font-extrabold uppercase tracking-wider text-amber">{translateUiText("Best known")}</div>
            {reveal.popular.map((a) => (
              <PointlessAnswerRow key={a.label} answer={a} />
            ))}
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
      <div className="grid w-full max-w-5xl grid-flow-col grid-cols-2 grid-rows-5 gap-3">
        {view.slots.map((slot) => {
          const finder = findPlayer(props.players, slot.playerId);
          const missed = slot.label !== null && !finder;
          return (
            <motion.div
              key={slot.rank}
              layout
              className={`panel flex items-center gap-4 rounded-2xl px-5 py-3 ${missed ? 'opacity-60 ring-2 ring-amber/50' : ''}`}
              style={finder ? { boxShadow: `inset 0 0 0 2px ${finder.color}`, background: `${finder.color}22` } : undefined}
            >
              <span className="w-10 text-3xl font-extrabold tabular-nums text-white/40">{slot.rank}</span>
              {slot.label !== null ? (
                <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="flex min-w-0 flex-1 items-center gap-3">
                  {slot.flagCode && <Flag code={slot.flagCode} className="h-7" />}
                  <span className={`truncate text-2xl font-bold ${missed ? 'text-amber' : ''}`}>{slot.label}</span>
                  {slot.display && <span className="ml-auto shrink-0 text-lg font-bold tabular-nums text-white/60">{slot.display}</span>}
                </motion.div>
              ) : (
                <span className="flex-1" />
              )}
              {finder ? <PlayerAvatar player={finder} size={28} /> : <span className="rounded-full bg-white/10 px-2 py-0.5 text-sm font-extrabold text-amber">+{slot.points}</span>}
            </motion.div>
          );
        })}
      </div>
    </TurnLayout>
  );
}
