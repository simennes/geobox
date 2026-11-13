import { translateUiText } from './i18n';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { socket } from './game';
import { Backdrop, Button, Centered, Logo } from './components/ui';

export function AccessGate({ host, children }: { host: boolean; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [hosted, setHosted] = useState(false);
  const [required, setRequired] = useState(false);
  const [credential, setCredential] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const checkAccess = () => fetch('/api/access', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Could not reach Geobox');
        return response.json();
      })
      .then((access: { hosted: boolean; host: boolean; member: boolean }) => {
        setHosted(access.hosted);
        const allowed = !access.hosted || (host ? access.host : access.member);
        setRequired(!allowed);
        setReady(allowed);
        setError(null);
      })
      .catch(() => setError('Could not reach Geobox. Reload to retry.'));
    const requireSignIn = () => {
      socket.disconnect();
      setReady(false);
      void checkAccess();
    };
    const handleConnectionError = (connectionError: Error) => {
      if (connectionError.message === 'Sign in to Geobox again') requireSignIn();
    };
    const handleDisconnect = (reason: string) => {
      if (reason === 'io server disconnect') requireSignIn();
    };
    socket.on('connect_error', handleConnectionError);
    socket.on('disconnect', handleDisconnect);
    void checkAccess();
    return () => {
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectionError);
    };
  }, [host]);

  useEffect(() => {
    if (ready) socket.connect();
  }, [ready]);

  const submitCredential = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch('/api/access', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: host ? 'host' : 'player', credential }),
      });
      if (response.status === 429) throw new Error('Too many attempts. Try again in 15 minutes.');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Sign-in failed');
      setCredential('');
      setError(null);
      setRequired(false);
      setReady(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    try {
      const response = await fetch('/api/access/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out');
      socket.disconnect();
      setReady(false);
      setRequired(true);
      setError(null);
    } catch {
      window.alert(translateUiText('Could not sign out. Try again.'));
    }
  };

  if (ready) return <>{children}{hosted && <button onClick={signOut} title={translateUiText("Sign out")} aria-label={translateUiText("Sign out")} className="fixed bottom-3 left-3 z-50 rounded-lg bg-ink/90 p-3 text-white/60 hover:text-white"><LogOut size={20} /></button>}</>;
  return <Backdrop><Centered><form onSubmit={submitCredential} className="flex w-full max-w-sm flex-col gap-5 p-6">
    <Logo className="text-center text-5xl" />
    {required && <>
      <label htmlFor="access-credential" className="font-bold">{host ? translateUiText('Host password') : translateUiText('Join code')}</label>
      <input id="access-credential" type={host ? 'password' : 'text'} autoComplete={host ? 'current-password' : 'off'} value={credential} maxLength={256} onChange={(event) => setCredential(event.target.value)} className="w-full rounded-lg bg-white/10 px-4 py-3 text-xl outline-none focus:ring-2 focus:ring-amber" required />
      <Button type="submit" disabled={busy || !credential}>{host ? translateUiText('Sign in') : translateUiText('Enter game')}</Button>
    </>}
    {error && <p role="alert" className="text-coral">{translateUiText(error)}</p>}
  </form></Centered></Backdrop>;
}