/**
 * Shows visitors, lobbies, errors and how much of Cloudflare's free daily limits geobox.cc uses.
 * Usage: npm run traffic [-- days]. Needs a read-only key (Account Analytics + Zone Analytics), from
 * CLOUDFLARE_API_TOKEN or the Mac keychain:
 *   security add-generic-password -U -a "$USER" -s geobox-cloudflare -w
 */
import { execFileSync } from 'node:child_process';

const DOMAIN = 'geobox.cc';
const API = 'https://api.cloudflare.com/client/v4';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Workers Free plan, per UTC day. */
const FREE = { saves: 100_000, requests: 100_000, duration: 13_000 };
/** Incoming WebSocket messages count as a twentieth of a request. */
const MESSAGES_PER_REQUEST = 20;
/** Phones that lock or close the page end this way; nothing has failed. */
const HARMLESS = new Set(['success', 'clientDisconnected', 'responseStreamDisconnected']);

function readKey(): string {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN;
  try {
    return execFileSync('security', ['find-generic-password', '-s', 'geobox-cloudflare', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error('No Cloudflare key found. See the top of scripts/traffic.mts.');
  }
}

const days = Number(process.argv[2] ?? 3);
if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error('Days must be a whole number from 1 to 30');
const dates = Array.from({ length: days }, (_, i) => new Date(Date.now() - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10));

const headers = { Authorization: `Bearer ${readKey()}`, 'Content-Type': 'application/json' };

async function call(path: string, body?: unknown): Promise<any> {
  const response = await fetch(API + path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined });
  const data: any = await response.json();
  if (data.errors?.length) throw new Error(`Cloudflare: ${data.errors.map((e: { message: string }) => e.message).join(', ')}`);
  return data;
}

const zone = (await call(`/zones?name=${DOMAIN}`)).result[0];
if (!zone) throw new Error(`The key cannot see ${DOMAIN}`);

const { data } = await call('/graphql', {
  query: `query ($zone: String!, $account: String!, $from: Date!, $since: Time!) {
    viewer {
      zones(filter: { zoneTag: $zone }) {
        visitors: httpRequests1dGroups(limit: 31, filter: { date_geq: $from }) {
          dimensions { date } uniq { uniques } sum { requests countryMap { clientCountryName requests } }
        }
      }
      accounts(filter: { accountTag: $account }) {
        usage: durableObjectsPeriodicGroups(limit: 5000, filter: { date_geq: $from }) {
          dimensions { date name } sum { rowsWritten duration exceededCpuErrors exceededMemoryErrors fatalInternalErrors }
        }
        events: durableObjectsInvocationsAdaptiveGroups(limit: 5000, filter: { datetime_geq: $since }) {
          dimensions { date name type status } sum { requests }
        }
        worker: workersInvocationsAdaptive(limit: 5000, filter: { datetime_geq: $since, scriptName: "geobox" }) {
          dimensions { date status } sum { requests }
        }
      }
    }
  }`,
  variables: { zone: zone.id, account: zone.account.id, from: dates[0], since: `${dates[0]}T00:00:00Z` },
});
const { visitors } = data.viewer.zones[0];
const { usage, events, worker } = data.viewer.accounts[0];

const sum = (rows: any[], pick: (row: any) => number) => rows.reduce((total, row) => total + pick(row), 0);
const on = (rows: any[], date: string) => rows.filter((row) => row.dimensions.date === date);
const percent = (used: number, limit: number) => ((used / limit) * 100).toFixed(1) + ' %';
const tablePerDay = (describe: (date: string) => Record<string, unknown>) => console.table(Object.fromEntries(dates.map((date) => [date, describe(date)])));

console.log(`${DOMAIN}, last ${days} day(s). Days are UTC and start at 01:00 in Norway (02:00 in summer).\n`);
tablePerDay((date) => {
  const site = on(visitors, date)[0];
  const failed = [...on(events, date), ...on(worker, date)].filter((row) => !HARMLESS.has(row.dimensions.status));
  return {
    'Visitors (incl. bots)': site?.uniq.uniques ?? 0,
    Requests: site?.sum.requests ?? 0,
    'From Norway': site?.sum.countryMap.find((c: any) => c.clientCountryName === 'NO')?.requests ?? 0,
    'Failed events': sum(failed, (row) => row.sum.requests),
    'Lobby crashes': sum(on(usage, date), ({ sum: s }) => s.exceededCpuErrors + s.exceededMemoryErrors + s.fatalInternalErrors),
  };
});

console.log('\nShare of the free daily limits');
tablePerDay((date) => ({
  Saves: percent(sum(on(usage, date), (row) => row.sum.rowsWritten), FREE.saves),
  'Lobby requests': percent(sum(on(events, date), (row) => row.sum.requests / (row.dimensions.type === 'hibernation' ? MESSAGES_PER_REQUEST : 1)), FREE.requests),
  'Lobby running time': percent(sum(on(usage, date), (row) => row.sum.duration), FREE.duration),
  'Site API requests': percent(sum(on(worker, date), (row) => row.sum.requests), FREE.requests),
}));

const lobbies = usage
  .filter((row: any) => row.dimensions.name !== 'registry')
  .map(({ dimensions: { date, name }, sum: { rowsWritten } }: any) => ({
    Day: date,
    Lobby: name,
    Messages: sum(on(events, date).filter((row) => row.dimensions.name === name && row.dimensions.type === 'hibernation'), (row) => row.sum.requests),
    Saves: rowsWritten,
  }))
  .sort((a: any, b: any) => b.Messages - a.Messages);
console.log('\nBusiest lobbies');
console.table(lobbies.slice(0, 10));
