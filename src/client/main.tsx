import { createRoot } from 'react-dom/client';
import { HostApp } from './host/HostApp';
import { PhoneApp } from './phone/PhoneApp';
import { HomeScreen } from './HomeScreen';
import { JoinCodeScreen, LobbyGate } from './LobbyGate';
import { normalizeLobbyCode } from './game';
import { setUiLanguage } from './i18n';
import './styles.css';

const { hostname, pathname } = window.location;
const root = createRoot(document.getElementById('root')!);

if (hostname === 'localhost') {
  // Keep one origin locally so the saved host token is found again.
  window.location.replace(window.location.href.replace('//localhost', '//127.0.0.1'));
} else {
  // Screens outside a lobby have no game language yet, so follow the browser.
  if (/^(nb|nn|no)\b/i.test(navigator.language)) setUiLanguage('nb');
  const [, section = '', rawCode = ''] = pathname.split('/');
  const code = normalizeLobbyCode(decodeURIComponent(rawCode));
  if (section === 'host' && code) root.render(<LobbyGate code={code} host><HostApp /></LobbyGate>);
  else if (section === 'join' && code) root.render(<LobbyGate code={code} host={false}><PhoneApp lobbyCode={code} /></LobbyGate>);
  else if (section === 'join') root.render(<JoinCodeScreen />);
  else root.render(<HomeScreen />);
}
