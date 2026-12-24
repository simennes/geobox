import { translateUiText } from '../i18n';
import { useState } from 'react';
import { MIN_PARTY_PLAYERS, type PublicState } from '../../shared/types';
import { canAdvanceRound, GAME_LENGTHS, socket } from '../game';
import { Button } from '../components/ui';
import { ModeToggles } from '../components/ModeToggles';
import { RoundIntroControls } from '../components/RoundIntro';

/** Lets the host player run the game from their phone, like the buttons on the TV screen. */
export function HostControls({ state }: { state: PublicState }) {
  const [error, setError] = useState<string | null>(null);
  const start = () => socket.emit('host:startGame', (res) => setError(res.ok ? null : res.error));
  const abandon = () => window.confirm(translateUiText('Abandon this game and go back to the lobby? Scores are lost.')) && socket.emit('host:backToLobby');

  let buttons;
  switch (state.phase) {
    case 'lobby':
      buttons = (
        <>
          <div className="flex gap-2">
            {GAME_LENGTHS.map(({ label, targetScore }) => (
              <button
                key={label}
                onClick={() => socket.emit('host:updateSettings', { targetScore })}
                className={`flex-1 rounded-xl py-2 text-sm font-bold ${state.settings.targetScore === targetScore ? 'bg-teal text-ink' : 'bg-white/10 text-white/80'}`}
              >
                {translateUiText(label)} {targetScore}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-3">
            <span className="font-bold">{translateUiText('Show round tutorials')}</span>
            <input
              type="checkbox"
              checked={state.settings.showTutorials}
              onChange={(e) => socket.emit('host:updateSettings', { showTutorials: e.target.checked }, (response) => setError(response.ok ? null : response.error))}
              className="h-5 w-5 accent-teal"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="font-bold">{translateUiText("Party Mode")}</span>
            <input
              type="checkbox"
              checked={state.settings.partyMode}
              disabled={state.players.length < MIN_PARTY_PLAYERS}
              onChange={(e) => socket.emit('host:updateSettings', { partyMode: e.target.checked }, (response) => setError(response.ok ? null : response.error))}
              className="h-5 w-5 accent-teal"
            />
          </label>
          {state.players.length < MIN_PARTY_PLAYERS && <p className="text-sm text-white/50">{translateUiText("Available with 6 or more players.")}</p>}
          <ModeToggles
            settings={state.settings}
            modes={state.modes}
            onChange={(disabledModes) => socket.emit('host:updateSettings', { disabledModes }, (response) => setError(response.ok ? null : response.error))}
          />
          {state.settings.debug && <Button variant="ghost" onClick={() => socket.emit('host:addBot')}>{translateUiText("Add bot")}</Button>}
          <Button onClick={start} disabled={state.players.length < (state.settings.debug ? 1 : 2)} className="py-4 text-xl">{translateUiText("Start game")}</Button>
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
  if (state.phase === 'round') return <div className="panel rounded-none border-x-0 border-b-0 px-3 py-1.5">{buttons}</div>;

  return (
    <div className="panel flex flex-col gap-2 rounded-none border-x-0 border-b-0 px-4 py-3">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-widest text-amber">
        <span>{translateUiText("Host controls")}</span>
        {state.phase !== 'lobby' && state.phase !== 'gameOver' && (
          <button onClick={abandon} className="text-white/40 normal-case tracking-normal">{translateUiText("Abandon game")}</button>
        )}
      </div>
      {buttons}
      {error && <p className="text-center text-sm text-coral">{translateUiText(error)}</p>}
    </div>
  );
}
