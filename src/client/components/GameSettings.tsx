import { ChevronDown, ChevronUp, Info, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MIN_PARTY_PLAYERS, type Difficulty, type Settings } from '../../shared/types';
import { GAME_LENGTHS } from '../game';
import { formatPlace, translateUiText } from '../i18n';

const MAX_PLACES = 8;

type Update = (patch: Partial<Settings>) => void;

/** An "i" that explains a setting on hover, or on tap on a phone. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const width = 256;
  const open = () => {
    const rect = button.current!.getBoundingClientRect();
    setPosition({ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left - width / 2, window.innerWidth - width - 8)) });
  };
  const close = () => setPosition(null);
  useEffect(() => {
    if (!position) return;
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [position]);
  return (
    <span className="inline-flex">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={position !== null}
        // Focus, not click, opens it on touch screens, so one tap is enough.
        onClick={(e) => { e.preventDefault(); e.currentTarget.focus(); open(); }}
        onPointerEnter={(e) => e.pointerType === 'mouse' && open()}
        onPointerLeave={(e) => e.pointerType === 'mouse' && close()}
        onFocus={open}
        onBlur={close}
        className="rounded-full p-0.5 text-white/50 hover:text-teal focus:text-teal"
      >
        <Info size={16} strokeWidth={2.5} />
      </button>
      {position && (
        <span role="tooltip" style={{ ...position, width }} className="fixed z-50 rounded-xl border border-white/15 bg-ink p-3 text-left text-sm font-normal normal-case tracking-normal text-white/90 shadow-2xl">
          {text}
        </span>
      )}
    </span>
  );
}

function SwitchRow({ label, info, checked, disabled, onChange }: { label: string; info: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-bold text-white/80">{label}</span>
      <InfoTip label={label} text={info} />
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`ml-auto h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors disabled:opacity-30 ${checked ? 'bg-teal' : 'bg-white/15'}`}
      >
        <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

export function GameSwitches({ settings, playerCount, onChange }: { settings: Settings; playerCount: number; onChange: Update }) {
  const fewPlayers = playerCount < MIN_PARTY_PLAYERS;
  return (
    <div className="flex flex-col gap-2">
      <SwitchRow
        label={translateUiText('Party Mode')}
        info={translateUiText('For big groups: leaves out Bid and prove, and topics with too few answers for everyone to join in. Needs 6 or more players.')}
        checked={settings.partyMode}
        disabled={fewPlayers}
        onChange={(partyMode) => onChange({ partyMode })}
      />
      {fewPlayers && <p className="-mt-1 text-xs text-white/40">{translateUiText('Available with 6 or more players.')}</p>}
      <SwitchRow
        label={translateUiText('International mode')}
        info={translateUiText('For players who do not know Norway well: leaves out very Norwegian topics and questions, like Norwegian places, names and history.')}
        checked={settings.international}
        onChange={(international) => onChange({ international })}
      />
      <SwitchRow
        label={translateUiText('2× tokens')}
        info={translateUiText('Each player can double their points in one round per game.')}
        checked={settings.doubleTokens !== false}
        onChange={(doubleTokens) => onChange({ doubleTokens })}
      />
      <SwitchRow
        label={translateUiText('Show round tutorials')}
        info={translateUiText('Shows a short explanation of the game mode before each round.')}
        checked={settings.showTutorials}
        onChange={(showTutorials) => onChange({ showTutorials })}
      />
    </div>
  );
}

const DIFFICULTY_OPTIONS = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
] as const;

export function DifficultyButtons({ difficulty, onChange }: { difficulty: Difficulty; onChange: (difficulty: Difficulty) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="text-white/80">{translateUiText('Difficulty')}</span>
        <InfoTip label={translateUiText('Difficulty')} text={translateUiText('Easy sticks to well-known topics and answers. Medium adds trickier ones, and Hard has everything.')} />
      </div>
      <div className="flex gap-1.5">
        {DIFFICULTY_OPTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={difficulty === id}
            onClick={() => onChange(id)}
            className={`flex-1 rounded-xl py-2 font-bold ${difficulty === id ? 'bg-teal text-ink' : 'bg-white/10 text-white/80'}`}
          >
            {translateUiText(label)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function GameLengthButtons({ targetScore, onChange }: { targetScore: number; onChange: (targetScore: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {GAME_LENGTHS.map((length) => (
        <button
          key={length.label}
          type="button"
          aria-pressed={targetScore === length.targetScore}
          onClick={() => onChange(length.targetScore)}
          className={`flex flex-1 flex-col items-center rounded-xl py-1.5 ${targetScore === length.targetScore ? 'bg-teal text-ink' : 'bg-white/10 text-white/80'}`}
        >
          <span className="font-bold">{translateUiText(length.label)}</span>
          <span className="text-xs opacity-70">{length.targetScore} {translateUiText('points')}</span>
        </button>
      ))}
    </div>
  );
}

export function Stepper({ label, info, value, step, onChange }: { label: string; info: string; value: number; step: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-white/80">{label}</span>
      <InfoTip label={label} text={info} />
      <div className="ml-auto flex items-center rounded-xl bg-white/10 p-1">
        <RoundButton label={`${label} −`} onClick={() => onChange(value - step)}><Minus size={16} strokeWidth={3} /></RoundButton>
        <span className="w-11 text-center text-lg font-extrabold tabular-nums">{value}</span>
        <RoundButton label={`${label} +`} onClick={() => onChange(value + step)}><Plus size={16} strokeWidth={3} /></RoundButton>
      </div>
    </div>
  );
}

function RoundButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid h-7 w-7 place-items-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30">
      {children}
    </button>
  );
}

/** How many points first, second, third… place get after each round. */
export function PlacePoints({ points, onChange }: { points: number[]; onChange: (points: number[]) => void }) {
  const label = translateUiText('Points by place');
  const set = (index: number, value: number) => onChange(points.map((p, i) => (i === index ? Math.max(0, value) : p)));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="text-white/80">{label}</span>
        <InfoTip label={label} text={translateUiText('Points handed out after each round. Players who tie share them.')} />
        <div className="ml-auto flex gap-1">
          <RoundButton label={translateUiText('One place fewer')} disabled={points.length <= 1} onClick={() => onChange(points.slice(0, -1))}><Minus size={16} strokeWidth={3} /></RoundButton>
          <RoundButton label={translateUiText('One place more')} disabled={points.length >= MAX_PLACES} onClick={() => onChange([...points, 1])}><Plus size={16} strokeWidth={3} /></RoundButton>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {points.map((value, index) => (
          <div key={index} className="flex flex-col items-center rounded-xl bg-white/5 py-1">
            <span className="text-xs font-bold text-white/50">{formatPlace(index + 1)}</span>
            <button type="button" aria-label={`${formatPlace(index + 1)} +`} onClick={() => set(index, value + 1)} className="flex w-full justify-center text-white/50 hover:text-teal"><ChevronUp size={18} strokeWidth={3} /></button>
            <span className="text-xl font-extrabold tabular-nums">{value}</span>
            <button type="button" aria-label={`${formatPlace(index + 1)} −`} disabled={value === 0} onClick={() => set(index, value - 1)} className="flex w-full justify-center text-white/50 hover:text-teal disabled:opacity-20"><ChevronDown size={18} strokeWidth={3} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
