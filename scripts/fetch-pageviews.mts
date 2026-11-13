// Fetches recent English Wikipedia page views (last 60 days) for every Pointless answer, used to rank how obscure answers are.
// Run with: npx tsx scripts/fetch-pageviews.mts
import { writeFile } from 'node:fs/promises';
import { POINTLESS_TOPICS } from '../src/game/content/pointless.ts';

const OUT_FILE = new URL('../src/content/pointless.json', import.meta.url);
const USER_AGENT = 'GeoboxPartyGame/1.0 (local trivia game; data script)';
const API = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2';

interface ResolvedPage {
  title: string;
  valid: boolean;
}

async function fetchJson(url: string, attempt = 0): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) {
    if (attempt >= 8) throw new Error(`${res?.status ?? 'timeout'} for ${url}`);
    const retryAfter = Number(res?.headers.get('retry-after')) || 0;
    await new Promise((r) => setTimeout(r, Math.max(retryAfter * 1000, 5000 * (attempt + 1))));
    return fetchJson(url, attempt + 1);
  }
  return res.json();
}

/** Maps each requested title to its final article after normalisation and redirects. */
async function resolveTitles(titles: string[]): Promise<Map<string, ResolvedPage>> {
  const resolved = new Map<string, ResolvedPage>();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const url = `${API}&redirects=1&prop=pageprops&ppprop=disambiguation&titles=` + encodeURIComponent(batch.join('|'));
    const data = await fetchJson(url);
    await new Promise((r) => setTimeout(r, 1000));
    const step = new Map<string, string>();
    for (const n of data.query.normalized ?? []) step.set(n.from, n.to);
    for (const r of data.query.redirects ?? []) step.set(r.from, r.to);
    const pages = new Map<string, any>(data.query.pages.map((p: any) => [p.title, p]));
    for (const title of batch) {
      let current = title;
      for (let hops = 0; step.has(current) && hops < 5; hops++) current = step.get(current)!;
      const page = pages.get(current);
      resolved.set(title, {
        title: current,
        valid: !!page && !page.missing && !page.invalid && !page.pageprops?.disambiguation && !/\(disambiguation\)|^Geography of /.test(current),
      });
    }
  }
  return resolved;
}

/** Sums the last 60 days of views, 50 articles per request; the API pages through results with `continue`. */
async function fetchRecentViews(titles: string[]): Promise<Map<string, number>> {
  const views = new Map<string, number>();
  for (let i = 0; i < titles.length; i += 50) {
    const base = `${API}&prop=pageviews&pvipdays=60&titles=` + encodeURIComponent(titles.slice(i, i + 50).join('|'));
    let cont = '';
    do {
      const data = await fetchJson(base + cont);
      for (const page of data.query.pages) {
        if (!page.pageviews) continue;
        const sum = Object.values(page.pageviews as Record<string, number | null>).reduce<number>((s, v) => s + (v ?? 0), 0);
        views.set(page.title, (views.get(page.title) ?? 0) + sum);
      }
      cont = data.continue ? '&' + new URLSearchParams(data.continue).toString() : '';
      await new Promise((r) => setTimeout(r, 500));
    } while (cont);
    console.log(`views ${Math.min(i + 50, titles.length)} / ${titles.length}`);
  }
  return views;
}

const questions = POINTLESS_TOPICS.flatMap((t) => t.questions);
const allTitles = [...new Set(questions.flatMap((q) => q.answers.flatMap((a) => a.titles)))];
console.log(`Resolving ${allTitles.length} candidate titles`);
const resolved = await resolveTitles(allTitles);

const articleByAnswer = new Map<string, string>();
for (const question of questions) {
  for (const answer of question.answers) {
    const index = answer.titles.findIndex((t) => resolved.get(t)?.valid);
    const key = `${question.id}/${answer.id}`;
    if (index < 0) console.log(`UNRESOLVED ${key}: ${answer.titles.join(' | ')}`);
    else {
      const article = resolved.get(answer.titles[index])!.title;
      if (index > 0) console.log(`fallback ${key} -> ${article}`);
      articleByAnswer.set(key, article);
    }
  }
}

const articles = [...new Set(articleByAnswer.values())];
console.log(`Fetching views for ${articles.length} articles`);
const viewsByArticle = await fetchRecentViews(articles);

const output: Record<string, Record<string, number>> = {};
for (const question of questions) {
  const counts: Record<string, number> = {};
  for (const answer of question.answers) {
    const article = articleByAnswer.get(`${question.id}/${answer.id}`);
    if (article) counts[answer.id] = viewsByArticle.get(article) ?? 0;
  }
  output[question.id] = counts;
}
await writeFile(OUT_FILE, JSON.stringify(output) + '\n');
console.log(`Wrote ${questions.length} questions`);
