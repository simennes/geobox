import { translateUiText } from '../i18n';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { BidView, BlurView, BuzzerView, HotColdView } from '../../shared/types';
import { describeGuessHeat } from '../components/ExtraModeStages';
import { CountryShape } from '../components/MapCanvas';
import { TapTick } from '../components/TapTick';
import { Button, Flag, PlayerName } from '../components/ui';
import { HAPTICS, vibrate } from '../haptics';
import { AnswerInput, ErrorText, findRejection, TurnGate, useSubmit, type ControlProps } from './RoundControls';

export function HotColdControls({ view, ...props }: ControlProps & { view: HotColdView }) {
  const { busy, error, submit } = useSubmit();
  const closest = [...view.guesses].sort((a, b) => a.km - b.km).slice(0, 4);
  return (
    <TurnGate turn={view.turn} {...props}>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <p className="text-center leading-tight text-white/70">
          {view.question} ({view.index + 1} / {view.total})
        </p>
        <ErrorText error={error} />
        <AnswerInput suggestions={view.suggestions} busy={busy} placeholder={translateUiText("Guess a country")} onSubmit={(text) => submit({ type: 'answer', text })} />
        {closest.length > 0 && (
          <div className="flex flex-col gap-1">
            <div className="text-xs font-bold uppercase tracking-widest text-white/40">{translateUiText("Closest so far")}</div>
            {closest.map((g) => (
              <div key={g.code} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
                <Flag code={g.code} className="h-4" />
                <span className="flex-1 font-bold">{g.label}</span>
                <span className="font-extrabold tabular-nums" style={{ color: describeGuessHeat(g).color }}>
                  {g.neighbour ? translateUiText('Neighbour') : translateUiText(`${g.km.toLocaleString('en')} km`)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </TurnGate>
  );
}

export function BidControls({ view, ...props }: ControlProps & { view: BidView }) {
  const { busy, error, submit } = useSubmit();
  const min = (view.highBid?.amount ?? 0) + 1;
  const [amount, setAmount] = useState(min);
  useEffect(() => setAmount(min), [min]);
  const changeAmount = (step: number) => {
    vibrate(HAPTICS.tap);
    setAmount((current) => Math.max(min, Math.min(view.total, current + step)));
  };
  return (
    <TurnGate turn={view.turn} hideCorrectCount {...props}>
      {view.stage === 'bidding' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <p className="text-center leading-tight text-white/70">{view.question}</p>
          <p className="text-center text-sm text-white/50">
            {view.total}{translateUiText(" possible answers, ")}{view.proveSeconds}{translateUiText(" seconds to deliver.")}{translateUiText(' ')}
            {view.highBid ? (
              <>{translateUiText("Highest bid: ")}<span className="font-bold text-amber">{view.highBid.amount}</span>{translateUiText(" by ")}<PlayerName player={props.state.players.find((p) => p.id === view.highBid!.playerId)} />
              </>
            ) : (
              translateUiText('You open the bidding.')
            )}
          </p>
          <div className="flex items-center justify-center gap-4">
            <Button variant="ghost" disabled={amount <= min} onClick={() => changeAmount(-1)}>
              -
            </Button>
            <span className="w-20 text-center text-5xl font-extrabold tabular-nums text-amber">{amount}</span>
            <Button variant="ghost" disabled={amount >= view.total} onClick={() => changeAmount(1)}>
              +
            </Button>
          </div>
          <Button disabled={busy} onClick={() => submit({ type: 'bid', amount })}>{translateUiText("Bid ")}{amount}
          </Button>
          {view.highBid && (
            <Button color="#ff8a6b" disabled={busy} onClick={() => submit({ type: 'pass' })}>{translateUiText("Pass")}</Button>
          )}
          <ErrorText error={error} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <p className="text-center leading-tight text-white/70">{view.question}</p>
          <div className="text-center text-3xl font-extrabold tabular-nums">
            {view.given.length} / {view.highBid?.amount}
          </div>
          <ErrorText error={error ?? findRejection(view.turn, props.me.id)} />
          <AnswerInput suggestions={view.suggestions} busy={busy} onSubmit={(text) => submit({ type: 'answer', text })} />
        </div>
      )}
    </TurnGate>
  );
}

export function BuzzerControls({ view, me, state }: ControlProps & { view: BuzzerView }) {
  const { busy, error, submit } = useSubmit();
  const lockedOut = view.lockedOut.includes(me.id);
  const buzzer = state.players.find((p) => p.id === view.buzzedBy);
  const myBuzz = view.buzzedBy === me.id;
  useEffect(() => {
    if (myBuzz) vibrate(80);
  }, [myBuzz]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center leading-tight text-white/70">{view.question}</p>
      {view.prompt.flagCode && <Flag code={view.prompt.flagCode} className="mx-auto h-20 group-data-keyboard/phone:h-14" />}
      {view.prompt.shapeCode && <CountryShape code={view.prompt.shapeCode} size={160} className="mx-auto group-data-keyboard/phone:size-20" />}
      {(view.prompt.audioId || view.prompt.audioUrl) && <div className="text-center font-bold text-amber">{translateUiText("Listen to the TV")}</div>}
      {view.prompt.text && <div className="text-center text-2xl font-extrabold">{view.prompt.text}</div>}
      {view.reveal ? (
        <div className="flex flex-col items-center gap-1 py-4">
          <div className="text-3xl font-extrabold text-amber">{view.reveal.answer}</div>
          <p className="text-white/60">{view.reveal.winnerId === me.id ? translateUiText('You got the point!') : view.reveal.winnerId ? <>{translateUiText("Point to ")}<PlayerName player={state.players.find((p) => p.id === view.reveal!.winnerId)} /></> : translateUiText('Nobody got it')}</p>
        </div>
      ) : myBuzz ? (
        <AnswerInput suggestions={view.suggestions} busy={busy} onSubmit={(text) => submit({ type: 'answer', text })} />
      ) : buzzer ? (
        <div className="py-8 text-center text-xl">
          <PlayerName player={buzzer} />{translateUiText(" is answering...")}</div>
      ) : lockedOut ? (
        <div className="py-8 text-center text-xl font-bold text-coral">{translateUiText("Locked out of this one")}</div>
      ) : (
        <div className="flex min-h-36 flex-1 items-center justify-center">
          <motion.button
            whileTap={{ scale: 0.92 }}
            disabled={busy}
            onClick={() => submit({ type: 'buzz' })}
            className="flex aspect-square h-full max-h-64 items-center justify-center rounded-full bg-coral text-4xl font-extrabold text-ink shadow-xl active:bg-amber"
          >
            {translateUiText("BUZZ")}
            <TapTick />
          </motion.button>
        </div>
      )}
      {view.lastMiss && !view.reveal && (
        <p className="text-center text-sm text-coral">
          {view.lastMiss.playerId === me.id ? translateUiText('You') : state.players.find((p) => p.id === view.lastMiss!.playerId)?.name}: {view.lastMiss.text}{translateUiText(" is wrong, -1")}</p>
      )}
      <ErrorText error={error} />
    </div>
  );
}

export function BlurControls({ view, me }: ControlProps & { view: BlurView }) {
  const { busy, error, submit } = useSubmit();
  const locked = view.locked.includes(me.id);
  const passed = !locked && view.answered.includes(me.id);
  const result = view.reveal?.results[me.id];
  const pointsNow = Math.max(0, view.steps - view.step);
  useEffect(() => {
    if (result) vibrate(result.correct ? 40 : [60, 60, 60]);
  }, [view.index, !!result]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center leading-tight text-white/70">{view.question}</p>
      {view.reveal ? (
        <div className="flex flex-col items-center gap-1 py-4">
          <div className="text-3xl font-extrabold text-amber">{view.reveal.answer}</div>
          <p className={result?.correct ? 'font-bold text-teal' : 'text-white/60'}>
            {!result ? translateUiText('No answer') : result.correct ? translateUiText(`Correct! +${result.points}`) : translateUiText(`"${result.text}" was wrong`)}
          </p>
        </div>
      ) : locked ? (
        <p className="py-6 text-center text-teal">{translateUiText("Locked in. Wait for the reveal.")}</p>
      ) : passed ? (
        <p className="py-6 text-center text-white/60">{translateUiText("Passed. Answer when ")}{view.clues ? translateUiText('the next clue comes') : translateUiText('the picture gets sharper')}.</p>
      ) : (
        <>
          <p className="text-center text-sm leading-tight text-white/50">{translateUiText("Look at the TV. Answer now for ")}<span className="font-bold text-amber">{pointsNow}{translateUiText(" points")}</span>{translateUiText(", or pass and wait.")}</p>
          <AnswerInput suggestions={view.suggestions} busy={busy} onSubmit={(text) => submit({ type: 'answer', text })} />
          <Button variant="ghost" disabled={busy} onClick={() => submit({ type: 'pass' })}>{translateUiText("Pass")}</Button>
        </>
      )}
      <ErrorText error={error} />
    </div>
  );
}
