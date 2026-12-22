import { translateUiText } from './i18n';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { connectToLobby, createLobby, loadHostToken, normalizeLobbyCode, socket } from './game';
import { Backdrop, Button, Centered, Logo } from './components/ui';
import { PatchNotes } from './components/PatchNotes';

function HostLobbyButton({ label = 'Host a lobby', variant }: { label?: string; variant?: 'ghost' }) {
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
    <Button onClick={host} disabled={busy} variant={variant} className="py-4 text-2xl">{translateUiText(label)}</Button>
    {error && <p role="alert" className="text-center text-coral">{translateUiText(error)}</p>}
  </>;
}

function JoinCodeForm({ autoFocus = false }: { autoFocus?: boolean }) {
  const [code, setCode] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeLobbyCode(code);
    if (normalized) window.location.assign(`/join/${normalized}`);
  };
  return <form onSubmit={submit} className="flex flex-col gap-3">
    <label htmlFor="lobby-code" className="font-bold">{translateUiText('Lobby code')}</label>
    <input id="lobby-code" value={code} autoFocus={autoFocus} autoCapitalize="characters" autoComplete="off" maxLength={12} onChange={(event) => setCode(event.target.value)} className="w-full rounded-lg bg-white/10 px-4 py-3 text-center font-mono text-2xl uppercase tracking-widest outline-none focus:ring-2 focus:ring-amber" />
    <Button type="submit" variant="ghost" disabled={!normalizeLobbyCode(code)}>{translateUiText('Join game')}</Button>
  </form>;
}

export function HomeScreen() {
  return <Backdrop><Centered><div className="flex w-full max-w-sm flex-col gap-8 p-6">
    <Logo className="text-center text-7xl" />
    <HostLobbyButton />
    <JoinCodeForm />
  </div></Centered><PatchNotes /></Backdrop>;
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
    socket.on('connect_error', handleConnectionError);
    connectToLobby(code, hostToken);
    return () => {
      socket.off('connect_error', handleConnectionError);
      socket.disconnect();
    };
  }, [code, host, hostToken]);

  if (host && !hostToken) return <Backdrop><Centered><div className="flex w-full max-w-md flex-col gap-6 p-6 text-center">
    <Logo className="text-5xl" />
    <p className="text-white/70">{translateUiText('This lobby is hosted on another screen.')}</p>
    <HostLobbyButton label="Host a new lobby" />
  </div></Centered></Backdrop>;

  if (missing) return <Backdrop><Centered><div className="flex w-full max-w-sm flex-col gap-6 p-6 text-center">
    <Logo className="text-5xl" />
    <p className="text-white/70">{translateUiText('This lobby has closed or does not exist.')}</p>
    {host ? <HostLobbyButton label="Host a new lobby" /> : <JoinCodeForm />}
  </div></Centered></Backdrop>;

  return <>{children}</>;
}
