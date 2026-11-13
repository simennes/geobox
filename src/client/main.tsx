import { createRoot } from 'react-dom/client';
import { HostApp } from './host/HostApp';
import { PhoneApp } from './phone/PhoneApp';
import { AccessGate } from './AccessGate';
import './styles.css';

const { hostname, pathname } = window.location;
const root = createRoot(document.getElementById('root')!);

if (hostname === 'localhost') {
  // The server only trusts loopback IPs as the host.
  window.location.replace(window.location.href.replace('//localhost', '//127.0.0.1'));
} else {
  const host = pathname === '/host' || (hostname === '127.0.0.1' && pathname === '/');
  root.render(<AccessGate host={host}>{host ? <HostApp /> : <PhoneApp />}</AccessGate>);
}
