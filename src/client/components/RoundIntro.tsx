import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { MODE_INTRO_TIPS } from '../../shared/modeIntro';
import type { PublicRoundIntro } from '../../shared/types';
import { socket } from '../game';
import { translateUiText } from '../i18n';
import { RoundIntroPreview } from './RoundIntroPreview';
import { Button, CATEGORY_COLORS } from './ui';

export function RoundIntro({ intro, compact = false }: { intro: PublicRoundIntro; compact?: boolean }) {
  const reduceMotion = useReducedMotion();
  const accent = CATEGORY_COLORS[intro.category].bright;
  const tip = MODE_INTRO_TIPS[intro.modeId];

  return (
    <div className={`mx-auto flex w-full max-w-6xl flex-col items-center gap-6 ${compact ? 'py-6 text-center' : 'my-auto lg:flex-row lg:gap-10'}`}>
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className={`w-full shrink-0 ${compact ? 'max-w-sm' : 'max-w-md lg:w-2/5'}`}
      >
        <RoundIntroPreview modeId={intro.modeId} accent={accent} />
      </motion.div>
      <div className="w-full min-w-0">
        <div className="text-sm font-bold uppercase tracking-widest" style={{ color: accent }}>
          {translateUiText('Round')} {intro.number}
        </div>
        <h1 className={`mt-2 font-extrabold ${compact ? 'text-3xl' : 'text-5xl'}`}>{intro.modeName}</h1>
        <p className={`mt-2 text-white/65 ${compact ? 'text-lg' : 'text-2xl'}`}>{intro.topicTitle}</p>
        <div className={`panel mt-6 rounded-3xl ${compact ? 'p-5' : 'p-7'}`}>
          <h2 className="text-sm font-bold uppercase tracking-widest text-white/50">{translateUiText('How to play')}</h2>
          <p className={`mt-3 font-bold leading-snug ${compact ? 'text-lg' : 'text-2xl'}`}>{intro.description}</p>
          {tip && <p className={`mt-4 text-white/70 ${compact ? 'text-base' : 'text-xl'}`}><span className="font-bold" style={{ color: accent }}>{translateUiText('Tip')}:</span> {translateUiText(tip)}</p>}
        </div>
        {intro.error ? (
          <p role="alert" className="mt-5 text-coral">{translateUiText('Could not start the round.')} {translateUiText(intro.error)}</p>
        ) : <p className="mt-5 font-bold text-white/60">{translateUiText('The host starts the round when everyone is ready.')}</p>}
        <p className="mt-2 text-sm text-white/45">{translateUiText('The timer starts when the round begins.')}</p>
      </div>
    </div>
  );
}

export function RoundIntroControls({ intro, onTutorialsDisabled }: { intro: PublicRoundIntro; onTutorialsDisabled?: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const start = () => {
    socket.timeout(5_000).emit('host:skipIntro', (timeoutError, response) => {
      setError(timeoutError ? 'Could not reach the server. Try again.' : response.ok ? null : response.error);
    });
  };
  const disable = () => {
    socket.emit('host:updateSettings', { showTutorials: false }, (response) => {
      if (!response.ok) {
        setError(response.error);
        return;
      }
      onTutorialsDisabled?.();
      start();
    });
  };
  return (
    <div className="flex flex-col items-stretch justify-end gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      {error && error !== intro.error && <p role="alert" className="w-full text-coral">{translateUiText(error)}</p>}
      <Button variant="ghost" onClick={disable} title={translateUiText('Skip this and all future tutorials')}>{translateUiText('Turn off tutorials')}</Button>
      <Button onClick={start}>{intro.error ? translateUiText('Try again') : translateUiText('Start round')}</Button>
    </div>
  );
}
