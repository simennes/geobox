import { translateUiText } from './i18n';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { connectToLobby, createLobby, forgetLobby, loadHostToken, normalizeLobbyCode, socket } from './game';
import { Backdrop, Button, Centered, Logo } from './components/ui';
import { LOBBY_CODE_LENGTH } from '../room/tokens';
import { PatchNotes } from './components/PatchNotes';

export function HostLobbyButton({ label = 'Host a new lobby' }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const host = async () => {
    setBusy(true);
    try {
      const code = await createLobby();
      window.location.assign(`/host/${code}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create a lobby');
      setBusy(false);
    }
  };
  return <>
    <Button onClick={host} disabled={busy} color="#f6d37a" className="py-3 text-xl lg:py-4">{translateUiText(label)}</Button>
    {error && <p role="alert" className="text-center text-coral">{translateUiText(error)}</p>}
  </>;
}

/** One box per character, with a single invisible input on top so typing, pasting and deleting work as usual. */
export function JoinCodeForm({ autoFocus = false }: { autoFocus?: boolean }) {
  const [code, setCode] = useState('');
  const complete = code.length === LOBBY_CODE_LENGTH;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (complete) window.location.assign(`/join/${code}`);
  };
  return <form onSubmit={submit} className="flex gap-3 lg:flex-col">
    <div className="group relative grid min-w-0 flex-1 gap-1.5 lg:gap-2" style={{ gridTemplateColumns: `repeat(${LOBBY_CODE_LENGTH}, minmax(0, 1fr))` }}>
      {Array.from({ length: LOBBY_CODE_LENGTH }, (_, i) => (
        <span key={i} aria-hidden="true" className={`flex h-14 items-center justify-center rounded-xl font-mono text-3xl font-extrabold transition ${code[i] ? 'bg-teal text-ink' : 'bg-white/10'} ${i === Math.min(code.length, LOBBY_CODE_LENGTH - 1) ? 'group-focus-within:ring-3 group-focus-within:ring-white' : ''}`}>
          {code[i]}
        </span>
      ))}
      <input
        aria-label={translateUiText('Lobby code')}
        value={code}
        autoFocus={autoFocus}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        onChange={(event) => setCode(normalizeLobbyCode(event.target.value).slice(0, LOBBY_CODE_LENGTH))}
        className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
      />
    </div>
    <Button type="submit" disabled={!complete} className="text-lg lg:py-4 lg:text-xl">{translateUiText('Join game')}</Button>
  </form>;
}

export function JoinCodeScreen() {
  return <Backdrop><Centered><div className="flex w-full max-w-sm flex-col gap-6 p-6">
    <Logo className="text-center text-5xl" />
    <p className="text-center text-white/60">{translateUiText('Scan the QR code on the TV, or type the lobby code.')}</p>
    <JoinCodeForm autoFocus />
  </div></Centered><PatchNotes /></Backdrop>;
}

/** Connects to one lobby and shows a way out if it no longer exists (for example after a server restart). */
export function LobbyGate({ code, host, children }: { code: string; host: boolean; children: ReactNode }) {
  const hostToken = host ? loadHostToken(code) : null;
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (host && !hostToken) return;
    const handleConnectionError = (error: Error) => {
      if (error.message === 'Lobby not found') {
        socket.disconnect();
        setMissing(true);
      }
    };
    const handleDisbanded = () => {
      socket.disconnect();
      forgetLobby(code);
      window.location.assign('/');
    };
    socket.on('connect_error', handleConnectionError);
    socket.on('disbanded', handleDisbanded);
    connectToLobby(code, hostToken);
    return () => {
      socket.off('connect_error', handleConnectionError);
      socket.off('disbanded', handleDisbanded);
      socket.disconnect();
    };
  }, [code, host, hostToken]);

  if (host && !hostToken) return <Backdrop><Centered><div className="flex w-full max-w-md flex-col gap-6 p-6 text-center">
    <Logo className="text-5xl" />
    <p className="text-white/70">{translateUiText('This lobby is hosted on another screen.')}</p>
    <HostLobbyButton />
  </div></Centered></Backdrop>;

  if (missing) return <Backdrop><Centered><div className="flex w-full max-w-sm flex-col gap-6 p-6 text-center">
    <Logo className="text-5xl" />
    <p className="text-white/70">{translateUiText('This lobby has closed or does not exist.')}</p>
    {host ? <HostLobbyButton /> : <JoinCodeForm />}
  </div></Centered></Backdrop>;

  return <>{children}</>;
}
