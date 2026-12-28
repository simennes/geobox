import { translateUiText } from '../i18n';
import { ChevronDown, ChevronUp, Flag, LogOut, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { PublicState, Settings } from '../../shared/types';
import { canAdvanceRound, confirmDisband, socket } from '../game';
import { AcceptAnswers } from '../components/AcceptAnswers';
import { Button } from '../components/ui';
import { ModeToggles } from '../components/ModeToggles';
import { DifficultyButtons, GameLengthButtons, GameSwitches } from '../components/GameSettings';
import { RoundIntroControls } from '../components/RoundIntro';

const HIDDEN_KEY = 'geobox:hostControlsHidden';

/** Lets the host player run the game from their phone, like the buttons on the TV screen. */
export function HostControls({ state }: { state: PublicState }) {
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  const toggleHidden = () => {
    localStorage.setItem(HIDDEN_KEY, hidden ? '0' : '1');
    setHidden(!hidden);
  };
  const start = () => socket.emit('host:startGame', (res) => setError(res.ok ? null : res.error));
  const abandon = () => window.confirm(translateUiText('Abandon this game and go back to the lobby? Scores are lost.')) && socket.emit('host:backToLobby');

  const update = (patch: Partial<Settings>) => socket.emit('host:updateSettings', patch, (response) => setError(response.ok ? null : response.error));

  let buttons;
  switch (state.phase) {
    case 'lobby':
      buttons = (
        <>
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
            <DifficultyButtons difficulty={state.settings.difficulty} onChange={(difficulty) => update({ difficulty })} />
            <GameLengthButtons targetScore={state.settings.targetScore} onChange={(targetScore) => update({ targetScore })} />
            <GameSwitches settings={state.settings} playerCount={state.players.length} onChange={update} />
            <ModeToggles
              settings={state.settings}
              modes={state.modes}
              onChange={(disabledModes) => update({ disabledModes })}
            />
            {state.settings.debug && <Button variant="ghost" onClick={() => socket.emit('host:addBot')}>{translateUiText("Add bot")}</Button>}
          </div>
          <Button onClick={start} disabled={state.players.length < (state.settings.debug ? 1 : 2)} className="shrink-0 py-4 text-xl">{translateUiText("Start game")}</Button>
        </>
      );
      break;
    case 'board':
      buttons = <Button variant="ghost" onClick={() => socket.emit('host:newBoard')}>{translateUiText("New board")}</Button>;
      break;
    case 'intro':
      buttons = <RoundIntroControls intro={state.intro!} />;
      break;
    case 'round':
      buttons = (
        <div className="flex gap-2">
          {canAdvanceRound(state.round!.view) && <Button onClick={() => socket.emit('host:next')} className="flex-1 py-2">{translateUiText("Next")}</Button>}
          <Button variant="ghost" onClick={() => socket.emit('host:endRound')} className="flex-1 py-2 text-sm">{translateUiText("End round")}</Button>
        </div>
      );
      break;
    case 'results':
      buttons = (
        <Button onClick={() => socket.emit('host:continue')} className="py-4 text-xl">
          {state.winnerIds.length > 0 ? translateUiText('Show the winner') : translateUiText('Continue')}
        </Button>
      );
      break;
    case 'gameOver':
      buttons = (
        <div className="flex gap-2">
          <Button onClick={() => socket.emit('host:playAgain')} className="flex-1 py-4 text-xl">{translateUiText("Play again")}</Button>
          <Button variant="ghost" onClick={() => socket.emit('host:backToLobby')} className="flex-1">{translateUiText("Back to lobby")}</Button>
        </div>
      );
      break;
  }

  // A round needs the screen for the game, so it only gets the buttons.
  if (state.phase === 'round') {
    return (
      <div className="panel flex flex-col gap-1.5 rounded-none border-x-0 border-b-0 px-3 py-1.5">
        {!hidden && <AcceptAnswers appeals={state.round!.appeals} players={state.players} />}
        <div className="flex items-center gap-2">
          {hidden ? <span className="flex-1 text-xs font-bold uppercase tracking-widest text-amber">{translateUiText("Host controls")}</span> : <div className="flex-1">{buttons}</div>}
          <HideToggle hidden={hidden} onClick={toggleHidden} />
        </div>
      </div>
    );
  }

  return (
    <div className="panel flex max-h-[70dvh] shrink-0 flex-col gap-2 rounded-none border-x-0 border-b-0 px-4 py-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber">
        <span className="min-w-0 flex-1">{translateUiText("Host controls")}</span>
        {!hidden && state.phase === 'lobby' && <DangerButton icon={LogOut} onClick={confirmDisband}>{translateUiText("Disband lobby")}</DangerButton>}
        {!hidden && state.phase !== 'lobby' && state.phase !== 'gameOver' && <DangerButton icon={Flag} onClick={abandon}>{translateUiText("Abandon game")}</DangerButton>}
        <HideToggle hidden={hidden} onClick={toggleHidden} />
      </div>
      {!hidden && buttons}
      {!hidden && error && <p className="text-center text-sm text-coral">{translateUiText(error)}</p>}
    </div>
  );
}

function HideToggle({ hidden, onClick }: { hidden: boolean; onClick: () => void }) {
  const Icon = hidden ? ChevronUp : ChevronDown;
  return (
    <button onClick={onClick} aria-expanded={!hidden} className="flex shrink-0 items-center gap-1 rounded-full border border-white/30 px-3 py-1.5 text-xs font-bold text-white/80">
      <Icon size={14} strokeWidth={3} />
      {hidden ? translateUiText('Show') : translateUiText('Hide')}
    </button>
  );
}

function DangerButton({ icon: Icon, onClick, children }: { icon: LucideIcon; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex shrink-0 items-center gap-1.5 rounded-full border border-coral/60 px-3 py-1.5 text-xs font-bold normal-case tracking-normal text-coral">
      <Icon size={14} strokeWidth={2.5} />
      {children}
    </button>
  );
}
