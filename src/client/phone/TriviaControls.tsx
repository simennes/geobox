import { translateUiText } from '../i18n';
import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MatchingView, PartyTop10View, PointlessView, Top10View, WhereWhenView } from '../../shared/types';
import { RoadMap } from '../components/RoadMap';
import { TapTick } from '../components/TapTick';
import { formatYear } from '../components/TriviaStages';
import { sendAction } from '../game';
import { HAPTICS, vibrate } from '../haptics';
import { Button, Flag } from '../components/ui';
import { AnswerInput, ErrorText, useSubmit, type ControlProps } from './RoundControls';

export function WhereWhenControls({ view, me }: ControlProps & { view: WhereWhenView }) {
  const { busy, error, submit } = useSubmit();
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [yearText, setYearText] = useState('');
  const [bc, setBc] = useState(false);
  useEffect(() => {
    setPin(null);
    setYearText('');
    setBc(false);
  }, [view.index]);
  const answered = view.answered.includes(me.id);
  const reveal = view.reveal;
  const mine = reveal?.pins[me.id];
  const shownPin = mine?.latlng ?? pin;
  const digits = yearText.replace(/\D/g, '');
  const year = digits ? Number(digits) * (bc ? -1 : 1) : null;
  const validYear = year !== null && year >= -5000 && year <= 2100;
  const draftYear = validYear ? year : null;
  useEffect(() => {
    if (pin && !answered && !reveal) void sendAction({ type: 'pinYear', lat: pin[0], lng: pin[1], year: draftYear, draft: true });
  }, [pin, draftYear]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-center text-xl font-extrabold leading-tight group-data-keyboard/phone:text-base">{view.prompt}</div>
      <RoadMap
        region={view.region}
        pins={shownPin ? [{ key: me.id, color: me.color, latlng: shownPin }] : []}
        target={reveal?.target ?? null}
        targetRadiusKm={reveal?.radiusKm}
        interactive
        onTapPoint={(latlng) => {
          if (answered || reveal) return;
          vibrate(HAPTICS.tap);
          setPin(latlng);
        }}
        className="h-0 min-h-28 w-full flex-1 rounded-2xl bg-white/5"
      />
      <ErrorText error={error} />
      {reveal ? (
        <p className="flex min-h-12 shrink-0 items-center justify-center text-center text-lg font-bold leading-tight text-amber">
          <span>{formatYear(reveal.year)}{mine ? translateUiText(`: +${mine.points} (${mine.km === 0 ? translateUiText('Spot on') : `${mine.km} km`}, ${mine.year === null ? '–' : formatYear(mine.year)})`) : translateUiText('')}</span>
        </p>
      ) : answered ? (
        <p className="flex h-12 shrink-0 items-center justify-center text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>
      ) : (
        <div className="flex h-12 shrink-0 gap-2">
          <input
            inputMode="numeric"
            placeholder={translateUiText("Year")}
            value={yearText}
            onChange={(e) => setYearText(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="w-22 shrink-0 rounded-xl bg-white/10 px-2 text-center text-xl font-extrabold tabular-nums outline-none focus:ring-2 focus:ring-inset focus:ring-teal"
          />
          <button onClick={() => setBc(!bc)} className={`shrink-0 rounded-xl px-3 font-extrabold ${bc ? 'bg-amber text-ink' : 'panel text-white/60'}`}>{translateUiText("BC")}<TapTick /></button>
          <Button disabled={busy || !pin || !validYear} onClick={() => pin && validYear && submit({ type: 'pinYear', lat: pin[0], lng: pin[1], year: year! })} className="min-w-0 flex-1 px-2 leading-tight">
            {pin ? (validYear ? translateUiText('Lock in') : translateUiText('Enter a year')) : translateUiText('Tap the map')}
          </Button>
        </div>
      )}
    </div>
  );
}

export function PointlessControls({ view, me }: ControlProps & { view: PointlessView }) {
  const { busy, error, submit } = useSubmit();
  const answered = view.answered.includes(me.id);
  const mine = view.reveal?.answers[me.id];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-center text-xl font-extrabold leading-tight group-data-keyboard/phone:text-base">{view.prompt}</div>
      <p className="text-center text-sm text-white/60">
        {translateUiText(`${view.sampleSize} UK participants had 60 seconds to name answers`)}. {translateUiText('The lower the percentage, the better')}. {translateUiText('Only answers in the game’s list can score.')}
      </p>
      {view.reveal ? (
        <p className="text-center text-lg font-bold text-amber">
          {mine
            ? mine.label
              ? <>{mine.label}: {mine.score === 0 ? `${translateUiText('Pointless!')} 0%` : `${mine.score}%`} (+{mine.points})</>
              : <>&quot;{mine.text}&quot; {translateUiText('is not in the answer list')}</>
            : translateUiText('No answer')}
        </p>
      ) : answered ? (
        <p className="text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>
      ) : (
        <AnswerInput key={view.index} suggestions={null} busy={busy} placeholder={translateUiText("An obscure answer")} onSubmit={(text) => submit({ type: 'answer', text })} />
      )}
      <ErrorText error={error} />
    </div>
  );
}

const letterFor = (index: number) => String.fromCharCode(65 + index);

export function MatchingControls({ view, me }: ControlProps & { view: MatchingView }) {
  const { busy, error, submit } = useSubmit();
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [cursor, setCursor] = useState(0);
  useEffect(() => {
    setPicks(view.left.map(() => null));
    setCursor(0);
  }, [view.index]);
  const answered = view.answered.includes(me.id);
  const reveal = view.reveal;
  const shown = reveal ? (reveal.picks[me.id] ?? []) : picks;
  const locked = answered || !!reveal;
  const complete = picks.length === view.left.length && picks.every((p) => p !== null);
  const assignRight = (r: number) => {
    vibrate(HAPTICS.tap);
    const next = picks.map((p) => (p === r ? null : p));
    next[cursor] = r;
    setPicks(next);
    const open = next.findIndex((p) => p === null);
    setCursor(open === -1 ? cursor : open);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center text-white/70">{view.question}</p>
      <div className="flex flex-col gap-1.5">
        {view.left.map((item, i) => {
          const pick = shown[i];
          const right = reveal ? reveal.solution[i] === pick : null;
          let style = 'panel';
          if (right === true) style = 'bg-teal/30 ring-2 ring-teal';
          else if (right === false) style = 'bg-coral/25 ring-2 ring-coral';
          else if (!locked && i === cursor) style = 'panel ring-2 ring-amber';
          return (
            <button key={`${view.index}-${i}`} disabled={locked} onClick={() => setCursor(i)} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-left ${style}`}>
              {item.flagCode && <Flag code={item.flagCode} className={item.label ? 'h-5' : 'h-8'} />}
              <span className="flex-1 font-bold">{item.label}</span>
              <span className="text-sm font-semibold text-white/80">{pick !== null && pick !== undefined ? translateUiText(`${letterFor(pick)}  ${view.right[pick]}`) : translateUiText('?')}</span>
              <TapTick />
            </button>
          );
        })}
      </div>
      {!locked && (
        <div className="grid grid-cols-2 gap-1.5">
          {view.right.map((label, r) => (
            <button key={`${view.index}-${r}`} onClick={() => assignRight(r)} className={`rounded-xl px-3 py-2 text-left text-sm font-bold leading-tight ${picks.includes(r) ? 'bg-white/5 text-white/40' : 'panel'}`}>
              <span className="mr-1.5 text-white/40">{letterFor(r)}</span>
              {translateUiText(label)}
              <TapTick />
            </button>
          ))}
        </div>
      )}
      {!locked && (
        <Button disabled={!complete || busy} onClick={() => submit({ type: 'match', pairs: picks as number[] })}>{translateUiText("Lock in")}</Button>
      )}
      {answered && !reveal && <p className="text-center text-teal">{translateUiText("Locked in. Waiting for the others.")}</p>}
      {reveal && (
        <p className="text-center font-bold">
          {(reveal.picks[me.id] ?? []).filter((r, i) => r === reveal.solution[i]).length} / {view.left.length}{translateUiText(" correct")}</p>
      )}
      <ErrorText error={error} />
    </div>
  );
}

export function Top10Controls({ view, me }: ControlProps & { view: Top10View | PartyTop10View }) {
  const { busy, error, submit } = useSubmit();
  const lives = view.kind === 'top10' ? view.lives[me.id] ?? 0 : 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-center gap-3">
        <p className="text-center leading-tight text-white/70">{view.question}</p>
        {view.kind === 'top10' && (
          <div className="flex shrink-0 items-center gap-1">
            {Array.from({ length: view.maxLives }, (_, i) => (
              <Heart key={i} size={20} className={i < lives ? 'fill-coral text-coral' : 'text-white/20'} />
            ))}
          </div>
        )}
      </div>
      <ErrorText error={error} />
      <AnswerInput suggestions={view.suggestions} busy={busy} onSubmit={(text) => submit({ type: 'answer', text })} />
      <div className="no-scrollbar grid min-h-0 grid-cols-2 gap-1.5 overflow-y-auto group-data-keyboard/phone:gap-1">
        {view.slots.map((slot) => (
          <div key={slot.rank} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm group-data-keyboard/phone:py-0.5 ${slot.label ? 'bg-teal/15' : 'bg-white/5'}`}>
            <span className="w-5 font-extrabold tabular-nums text-white/40">{slot.rank}</span>
            {slot.flagCode && <Flag code={slot.flagCode} className="h-3.5" />}
            <span className="truncate font-semibold">{slot.label ?? translateUiText('')}</span>
            {!slot.label && 'points' in slot && <span className="ml-auto text-xs font-bold text-amber">+{slot.points}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
