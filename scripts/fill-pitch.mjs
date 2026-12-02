// pitch 가 "X" 인 곡의 최고음을 vocal-range.com 에서 찾아 data/songs.json 에 채운다.
// 실행: FIRECRAWL_API_KEY=... node scripts/fill-pitch.mjs [--max-credits=300] [--dry]
// 곡당 검색 1회(약 2 크레딧) + 설명에 음역이 없으면 페이지 scrape 1회(1 크레딧). --retry 는 not-found 곡을 다시 조회. 결과는 docs/pitch-fill-cache.json 에 저장되어 중단 후 이어 실행된다.
// 출처에서 값이 확인된 곡만 채우고, 못 찾으면 X 유지. 보고서는 docs/pitch-fill-report.md.
import fs from 'node:fs';
import { parseRange, peakOf, jpTitle } from './audit-pitch.mjs';
import { writeSongsAtomicallySync } from './verify.mjs';

const CREDITS_PER_SONG = 3; // 최악: 검색 2 + scrape 1
const CACHE = 'docs/pitch-fill-cache.json';
const REPORT = 'docs/pitch-fill-report.md';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function fc(path, body, key) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.firecrawl.dev/v2/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
    if (res.status === 429 && attempt < 6) { await sleep(2000 * 2 ** attempt); continue; } // 지수 백오프
    if (!res.ok) throw new Error(`firecrawl ${res.status}`);
    return (await res.json()).data;
  }
}
const search = async (query, key) => (await fc('search', { query, limit: 5 }, key))?.web || [];
const scrape = async (url, key) => (await fc('scrape', { url, formats: ['markdown'], onlyMainContent: true }, key))?.markdown || '';

export const norm = x => String(x || '').toLowerCase().replace(/[\s・･]/g, '');
export const stripArtistParens = artist => String(artist || '').replace(/\s*\(.*$/, '').trim();
// 글 제목이 『곡명』(아티스트)의 音域 형식. DB 아티스트는 "한글 (日本語)" 혼합이라 괄호 안 원문을 우선 쓴다.
export function titleMatches(h, jp, artist) {
  const t = norm(h.title || '');
  const a = norm(/\(([^)]*[ぁ-んァ-ヶ一-龠A-Za-z][^)]*)\)/.exec(artist)?.[1] || artist);
  return t.includes(norm(`『${jp}』`)) && t.includes(a);
}
// 음역 요약 문장(「の音域についてですが、【地声最高音】…」) 이후만 파싱해 본문 중간 언급에 속지 않는다.
const rangeOf = text => { const i = text.indexOf('の音域についてですが'); return parseRange(i < 0 ? text : text.slice(i)); };

// ids(Set)를 주면 그 id 곡만 조회·반영한다(신곡 한정). 없으면 기존처럼 모든 X 곡. deadline(ms epoch) 초과 시 조회를 멈추고 지금까지 결과만 반영.
export async function fillPitch({ key, maxCredits = 300, dry = false, retry = false, ids = null, deadline = Infinity } = {}) {
  const songs = JSON.parse(fs.readFileSync('data/songs.json', 'utf8'));
  const prevCount = songs.length;
  const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  const targets = songs.filter(s => s.pitch === 'X' && (!ids || ids.has(s.id)));
  const todo = targets.filter(s => !cache[s.id] || cache[s.id].status === 'error' || (retry && cache[s.id].status === 'not-found'));
  const budget = Math.min(todo.length, Math.floor(maxCredits / CREDITS_PER_SONG));
  console.log(`대상 ${targets.length}곡, 조회 필요 ${todo.length}곡, 예상 ${todo.length * CREDITS_PER_SONG} 크레딧 (상한 ${maxCredits} → 최대 ${budget}곡)`);
  if (dry) return;
  if (budget && !key) throw new Error('FIRECRAWL_API_KEY 필요');

  for (const s of todo.slice(0, budget)) {
    if (Date.now() > deadline) break;
    const jp = jpTitle(s);
    try {
      const hits = await search(`site:vocal-range.com 『${jp}』(${stripArtistParens(s.artist)}) 音域`, key);
      const hit = hits.find(h => h.url?.includes('vocal-range.com') && titleMatches(h, jp, s.artist));
      let peak = hit ? peakOf(rangeOf(hit.description || '')) : null;
      if (hit && !peak) peak = peakOf(rangeOf(await scrape(hit.url, key)));
      cache[s.id] = { title: s.title, peak, url: hit?.url || null, status: peak ? 'found' : 'not-found' };
    } catch (e) {
      cache[s.id] = { title: s.title, status: 'error', error: e.message };
    }
    fs.writeFileSync(CACHE, JSON.stringify(cache, null, 2));
    await sleep(400);
  }

  let filled = 0;
  for (const s of songs) if (s.pitch === 'X' && (!ids || ids.has(s.id)) && cache[s.id]?.status === 'found') { s.pitch = cache[s.id].peak; filled++; }
  writeSongsAtomicallySync('data/songs.json', songs, prevCount);

  const rows = Object.entries(cache).filter(([, v]) => v.status === 'found');
  const left = songs.filter(s => s.pitch === 'X').length;
  fs.writeFileSync(REPORT, [
    '# 최고음 X 곡 채우기 보고서', '',
    `- 채움 누계(캐시 found): ${rows.length}곡`, `- 여전히 X: ${left}곡 (출처에서 못 찾음·불확실·상한 초과)`,
    `- 규칙: 메인 보컬 멜로디 최고음만, 진성·가성 중 높은 쪽, vocal-range.com 확인값 또는 서로 다른 신뢰 출처 2곳 이상 일치값(사람이 정리한 출처 포함)만`, '',
    '## 근거 출처', '', '| id | 곡 | 최고음 | 출처 |', '|---|---|---|---|',
    ...rows.map(([id, v]) => `| ${id} | ${v.title} | ${v.peak} | ${(v.sources || [v.url]).join(" ")} |`), ''
  ].join('\n'));
  console.log({ filled, left });
}

if (process.argv[1]?.endsWith('fill-pitch.mjs')) {
  const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split('=')[1];
  fillPitch({ key: process.env.FIRECRAWL_API_KEY, maxCredits: Number(arg('max-credits')) || 300, ids: arg('ids') ? new Set(arg('ids').split(',').map(Number)) : null, dry: process.argv.includes('--dry'), retry: process.argv.includes('--retry') })
    .catch(e => { console.error(e.message); process.exit(1); });
}
