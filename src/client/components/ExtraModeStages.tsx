import { translateUiText } from '../i18n';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { BidView, BlurView, BuzzerView, ClueView, HotColdGuess, HotColdView, Player } from '../../shared/types';
import { CountryShape, MapCanvas } from './MapCanvas';
import { DraftText, EventToast, findPlayer, SimultaneousHeader, StageLayout, TurnBanner, TurnStrip, type StageProps } from './RoundStage';
import { PromptAudio, SongAudio, SoundPlayer } from './SongAudio';
import { Flag, PlayerAvatar, PlayerName } from './ui';

const HEAT_STEPS: { maxKm: number; color: string; label: string }[] = [
  { maxKm: 500, color: '#ff5a4a', label: 'Burning' },
  { maxKm: 1500, color: '#ff8a6b', label: 'Hot' },
  { maxKm: 3000, color: '#f6b26b', label: 'Warm' },
  { maxKm: 5000, color: '#f6d37a', label: 'Mild' },
  { maxKm: 8000, color: '#a9c7e8', label: 'Cold' },
  { maxKm: Infinity, color: '#6f8fb8', label: 'Freezing' },
];

export function describeGuessHeat(guess: Pick<HotColdGuess, 'km' | 'neighbour'>): { color: string; label: string } {
  if (guess.neighbour) return { color: HEAT_STEPS[0].color, label: 'Neighbour' };
  return HEAT_STEPS.find((s) => guess.km <= s.maxKm)!;
}

export function HotColdStage({ view, ...props }: StageProps & { view: HotColdView }) {
  const fills = Object.fromEntries(view.guesses.map((g) => [g.code, describeGuessHeat(g).color]));
  if (view.answer) fills[view.answer.code] = '#8fdcc2';
  const finder = findPlayer(props.players, view.answer?.foundBy);
  const nearest = view.guesses.reduce<HotColdGuess | null>((best, g) => (!best || g.km < best.km ? g : best), null);
  const focus = view.answer ? [view.answer.code] : nearest ? [nearest.code] : undefined;
  return (
    <StageLayout
      question={`${view.question} (${view.index + 1} / ${view.total})`}
      top={
        <>
          <TurnStrip turn={view.turn} {...props} />
          <TurnBanner turn={view.turn} players={props.players} />
        </>
      }
    >
      {view.answer ? (
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-4 text-4xl font-extrabold">
          <Flag code={view.answer.code} className="h-12" />
          <span className="text-teal">{view.answer.label}</span>
          {finder ? (
            <span className="text-2xl text-white/70">{translateUiText("found by ")}<PlayerName player={finder} />
            </span>
          ) : (
            <span className="text-2xl text-white/50">{translateUiText("nobody found it")}</span>
          )}
        </motion.div>
      ) : (
        <DraftText activePlayerId={view.turn.activePlayerId} turnKey={view.guesses.length} players={props.players} />
      )}
      <div className="flex w-full max-w-6xl items-start gap-4">
        <MapCanvas region={view.region} fills={fills} focus={focus} pulsing={view.answer ? [view.answer.code] : view.guesses.slice(0, 1).map((g) => g.code)} className="max-h-[52vh] flex-1 rounded-2xl" />
        <div className="flex max-h-[52vh] w-72 flex-col gap-2 overflow-y-auto">
          {[...view.guesses]
            .sort((a, b) => a.km - b.km)
            .map((g) => {
              const heat = describeGuessHeat(g);
              return (
                <motion.div key={g.code} layout initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="panel flex items-center gap-2 rounded-xl px-3 py-2">
                  <Flag code={g.code} className="h-5" />
                  <span className="flex-1 truncate font-bold">{g.label}</span>
                  <span className="text-sm font-extrabold tabular-nums" style={{ color: heat.color }}>
                    {g.neighbour ? translateUiText(heat.label) : translateUiText(`${g.km.toLocaleString('en')} km`)}
                  </span>
                </motion.div>
              );
            })}
        </div>
      </div>
    </StageLayout>
  );
}

export function BidStage({ view, ...props }: StageProps & { view: BidView }) {
  const bidder = findPlayer(props.players, view.highBid?.playerId);
  return (
    <StageLayout
      question={view.question}
      top={
        <>
          <TurnStrip turn={view.turn} {...props} />
          <TurnBanner turn={view.turn} players={props.players} />
        </>
      }
    >
      <div className="text-xl text-white/60">
        {view.total}{translateUiText(" possible answers · ")}{view.proveSeconds}{translateUiText(" seconds to deliver them all")}</div>
      {view.stage === 'bidding' ? (
        <div className="flex flex-wrap justify-center gap-3">
          {props.players
            .filter((p) => view.turn.order.includes(p.id))
            .map((p) => {
              const bid = view.bids[p.id];
              return (
                <div key={p.id} className="panel flex min-w-40 flex-col items-center gap-2 rounded-2xl px-5 py-4" style={view.turn.activePlayerId === p.id ? { boxShadow: `0 0 0 2px ${p.color}` } : undefined}>
                  <PlayerAvatar player={p} size={40} />
                  <span className="font-bold">{p.name}</span>
                  <span className={`text-3xl font-extrabold tabular-nums ${bid === 'pass' ? 'text-white/30' : 'text-amber'}`}>{bid === undefined ? translateUiText('...') : bid === 'pass' ? translateUiText('Pass') : bid}</span>
                </div>
              );
            })}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 text-3xl font-extrabold">
            <PlayerName player={bidder} />
            <span className="tabular-nums">
              {view.given.length} / {view.highBid?.amount}
            </span>
          </div>
          {view.outcome && (
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`text-4xl font-extrabold ${view.outcome === 'made' ? 'text-teal' : 'text-coral'}`}>
              {view.outcome === 'made' ? translateUiText('Delivered!') : translateUiText(`Failed${view.lastMiss ? `: ${view.lastMiss}` : ''}`)}
            </motion.div>
          )}
          {!view.outcome && (
            <>
              <DraftText activePlayerId={view.turn.activePlayerId} turnKey={view.turn.lastEvent?.seq} players={props.players} />
              <EventToast event={view.turn.lastEvent?.retry ? view.turn.lastEvent : null} players={props.players} />
            </>
          )}
          <div className="flex max-w-5xl flex-wrap justify-center gap-2">
            {view.given.map((g) => (
              <motion.span key={g.label} initial={{ scale: 0 }} animate={{ scale: 1 }} className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 font-semibold">
                {g.flagCode && <Flag code={g.flagCode} className="h-4" />}
                {g.label}
              </motion.span>
            ))}
          </div>
        </>
      )}
    </StageLayout>
  );
}

function PromptDisplay({ view }: { view: BuzzerView }) {
  const { prompt } = view;
  return (
    <motion.div key={view.index} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-3">
      <PromptAudio prompt={prompt} playKey={String(view.index)} />
      {prompt.flagCode && <Flag code={prompt.flagCode} className="h-44" />}
      {prompt.shapeCode && <CountryShape code={prompt.shapeCode} size={300} />}
      {prompt.image && (
        <figure className="flex flex-col items-center gap-1">
          <img src={prompt.image.url} alt="" className="max-h-[38vh] max-w-[60vw] rounded-2xl object-contain shadow-2xl" />
          {view.reveal && <figcaption className="text-xs text-white/40">{prompt.image.credit}</figcaption>}
        </figure>
      )}
      {prompt.text && <div className="text-5xl font-extrabold">{prompt.text}</div>}
    </motion.div>
  );
}

export function BuzzerStage({ view, ...props }: StageProps & { view: BuzzerView }) {
  const buzzer = findPlayer(props.players, view.buzzedBy);
  const winner = findPlayer(props.players, view.reveal?.winnerId);
  const missed = findPlayer(props.players, view.lastMiss?.playerId);
  return (
    <StageLayout
      question={view.question}
      top={<SimultaneousHeader index={view.index} total={view.total} deadline={view.deadline} answered={view.buzzedBy ? [view.buzzedBy] : []} scores={view.scores} revealing={!!view.reveal} {...props} />}
    >
      <PromptDisplay view={view} />
      {buzzer && (
        <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-3 text-2xl font-extrabold">
            <PlayerAvatar player={buzzer} size={40} />
            <span style={{ color: buzzer.color }}>{buzzer.name}{translateUiText(" buzzed!")}</span>
          </div>
          <DraftText activePlayerId={buzzer.id} turnKey={view.lockedOut.length} players={props.players} />
        </motion.div>
      )}
      {!buzzer && !view.reveal && <div className="text-2xl font-bold text-white/50">{translateUiText("Buzz in on your phone!")}</div>}
      {missed && view.lastMiss && !view.reveal && (
        <div className="rounded-full bg-coral/20 px-5 py-2 text-lg font-bold text-coral">
          {missed.name}: {view.lastMiss.text}{translateUiText(" is wrong, -1")}</div>
      )}
      {view.reveal && (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center gap-2">
          <div className="text-4xl font-extrabold text-amber">{view.reveal.answer}</div>
          <div className="text-xl font-bold text-white/70">{winner ? translateUiText(`${winner.name} gets the point`) : translateUiText('Nobody got it')}</div>
        </motion.div>
      )}
    </StageLayout>
  );
}

const BLUR_PX_BY_STEP = [36, 22, 12, 5, 0];
/** Seconds of a song intro played at each step. */
const INTRO_SECONDS_BY_STEP = [1, 2, 4, 8, 15];
/** Flag width in pixels per step; from the last step on, the real flag is shown. */
const FLAG_PIXELS_BY_STEP = [4, 7, 12, 24];

function PixelatedFlag({ code, columns }: { code: string; columns: number | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || columns === null) return;
    const image = new Image();
    image.onload = () => {
      canvas.width = columns;
      canvas.height = Math.round((columns * 3) / 4);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    image.src = `/flags/${code}.svg`;
  }, [code, columns]);
  if (columns === null) return <Flag code={code} className="h-[40vh]" />;
  return <canvas ref={canvasRef} className="aspect-[4/3] h-[40vh] rounded-[4px]" style={{ imageRendering: 'pixelated' }} />;
}

/** Keyed by url so a new image never animates down from the previous image's sharp reveal. */
function BlurredImage({ url, blur, className = 'max-h-[50vh] max-w-[60vw]' }: { url: string; blur: number; className?: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={url}
      alt=""
      onLoad={() => setLoaded(true)}
      className={`${className} object-contain transition-[filter] duration-700 ${loaded ? '' : 'opacity-0'}`}
      style={{ filter: `blur(${blur}px)`, transform: blur ? 'scale(1.08)' : undefined }}
    />
  );
}

export function BlurStage({ view, ...props }: StageProps & { view: BlurView }) {
  const level = view.reveal ? BLUR_PX_BY_STEP.length - 1 : Math.min(view.step, BLUR_PX_BY_STEP.length - 1);
  const blur = BLUR_PX_BY_STEP[level];
  const flagColumns = FLAG_PIXELS_BY_STEP[level] ?? null;
  const pointsNow = Math.max(0, view.steps - view.step);
  return (
    <StageLayout
      question={view.question}
      top={<SimultaneousHeader index={view.index} total={view.total} deadline={view.deadline} answered={view.answered} scores={view.scores} revealing={!!view.reveal} {...props} />}
    >
      <div className="flex items-center gap-2">
        {Array.from({ length: view.steps }, (_, i) => (
          <span key={i} className={`h-2 w-10 rounded-full ${i <= view.step ? 'bg-sky' : 'bg-white/15'}`} />
        ))}
        {!view.reveal && <span className="ml-3 font-extrabold text-amber">{pointsNow}{translateUiText(" pts")}</span>}
      </div>
      {view.audioId && (
        <SongAudio
          audioId={view.audioId}
          playKey={`${view.index}-${view.reveal ? 'reveal' : view.step}`}
          maxSeconds={view.reveal ? undefined : INTRO_SECONDS_BY_STEP[Math.min(view.step, INTRO_SECONDS_BY_STEP.length - 1)]}
        />
      )}
      <div className="overflow-hidden rounded-2xl">
        {view.image && <BlurredImage key={view.image.url} url={view.image.url} blur={blur} />}
        {view.flagCode && <PixelatedFlag key={view.flagCode} code={view.flagCode} columns={flagColumns} />}
      </div>
      {view.clues && <ClueLadder key={view.index} clues={view.clues} revealing={!!view.reveal} playKey={String(view.index)} />}
      {view.reveal && view.image && <div className="text-xs text-white/40">{view.image.credit}</div>}
      {view.reveal ? (
        <BlurResults view={view} players={props.players} />
      ) : (
        <div className="text-lg text-white/50">
          {view.locked.length}{translateUiText(" locked in, ")}{view.answered.length - view.locked.length}{translateUiText(" passed")}</div>
      )}
    </StageLayout>
  );
}

/** Clue texts as a list, with the latest picture, flag and map shape next to it. */
function ClueLadder({ clues, revealing, playKey }: { clues: ClueView[]; revealing: boolean; playKey: string }) {
  const anthem = clues.find((clue) => clue.audioUrl);
  const picture = clues.findLast((clue) => clue.image);
  const flag = clues.findLast((clue) => clue.flagCode);
  const shape = clues.findLast((clue) => clue.shapeCode);
  const hasMedia = anthem || picture || flag || shape;
  return (
    <div className="flex w-full max-w-6xl items-center justify-center gap-8">
      <ol className="flex w-full max-w-3xl flex-col gap-2">
        {clues.map((clue, i) => {
          const newest = !revealing && i === clues.length - 1;
          return (
            <motion.li
              key={i}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex items-baseline gap-4 rounded-xl px-5 py-2 text-2xl ${newest ? 'bg-amber/15 font-bold text-white' : 'bg-white/5 text-white/70'}`}
            >
              <span className="font-extrabold text-amber">{i + 1}</span>
              <span>{clue.text}</span>
            </motion.li>
          );
        })}
      </ol>
      {hasMedia && (
        <div className="flex w-96 shrink-0 flex-col items-center gap-4">
          {anthem && <SoundPlayer src={anthem.audioUrl!} playKey={playKey} />}
          {picture?.image && (
            <figure className="flex flex-col items-center gap-1">
              <div className="overflow-hidden rounded-2xl">
                <BlurredImage key={picture.image.url} url={picture.image.url} blur={revealing ? 0 : (picture.blur ?? 0)} className="max-h-[38vh] max-w-full" />
              </div>
              {revealing && <figcaption className="text-xs text-white/40">{picture.image.credit}</figcaption>}
            </figure>
          )}
          {shape?.shapeCode && <CountryShape code={shape.shapeCode} size={flag ? 180 : 260} />}
          {flag?.flagCode && <Flag code={flag.flagCode} className="h-32" />}
        </div>
      )}
    </div>
  );
}

function BlurResults({ view, players }: { view: BlurView; players: Player[] }) {
  const reveal = view.reveal!;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-3">
      <div className="text-4xl font-extrabold text-amber">{reveal.answer}</div>
      <div className="flex flex-wrap justify-center gap-2">
        {players
          .filter((p) => p.id in view.scores)
          .map((p) => {
            const result = reveal.results[p.id];
            return (
              <div key={p.id} className={`flex items-center gap-2 rounded-full px-4 py-2 font-bold ${result?.correct ? 'bg-teal/20 text-teal' : 'bg-white/10 text-white/60'}`}>
                <PlayerAvatar player={p} />
                <span>{result ? result.text : translateUiText('No answer')}</span>
                {result?.correct && <span className="font-extrabold">+{result.points}</span>}
              </div>
            );
          })}
      </div>
    </motion.div>
  );
}
