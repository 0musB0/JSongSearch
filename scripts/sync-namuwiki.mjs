import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSongsAtomically, writeJsonAtomically } from './verify.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const SONGS_FILE = path.join(rootDir, 'data', 'songs.json');
const META_FILE = path.join(rootDir, 'data', 'sync-meta.json');

// Namuwiki Japanese Karaoke Song List Pages (General J-POP, Artists, Anime, Subculture)
const NAMUWIKI_JAPANESE_URLS = [
  'https://namu.wiki/w/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/YOASOBI/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/%EC%9A%94%EB%84%A4%EC%A6%88%20%EC%BC%84%EC%8B%9C/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/Official%E9%AB%AD%E7%94%B7dism/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/Mrs.%20GREEN%20APPLE/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/%EC%95%84%EC%9D%B4%EB%AC%AD/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/%EC%9C%A0%EC%9A%B0%EB%A6%AC(%EA%B0%80%EC%88%98)/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/Vaundy/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/%EC%95%A0%EB%8B%88%EB%A9%94%EC%9D%B4%EC%85%98%20%EC%9D%8C%EC%95%85/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/%EC%9A%B0%ED%83%80%EC%9D%B4%ED%85%8C%20%EC%98%A4%EB%A6%AC%EC%A7%80%EB%84%90%20%EA%B3%A1/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D',
  'https://namu.wiki/w/%EC%9D%8C%EC%84%B1%20%ED%95%A9%EC%84%B1%20%EC%97%94%EC%A7%84%20%EC%98%A4%EB%A6%AC%EC%A7%80%EB%84%90%20%EA%B3%A1/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D'
];

// pitch = 메인 보컬 멜로디 최고음만 (하모니·코러스·애드립·화음 제외)
// Curated Korean title, artist, composer, pitch metadata for newly released TJ/KY Japanese songs
// Verified against Japanese vocal range databases (vocal-range.com, atwiki.jp/saikouon_dokoda, keytube.net, voice-key.news)
const KNOWN_JP_SONG_METADATA = {
  '90215': { title: '쿠츠즈레 (くつずれ)', artist: '하치와레 (CV: 타나카 마코토)', composer: '토쿠마루 슈고', pitch: '2옥 파#', ky_num: 'XXX' },
  '90214': { title: 'Loneliness', artist: 'Mrs. GREEN APPLE', composer: '오모리 모토키', pitch: '3옥 레', ky_num: '57727' },
  '90210': { title: '요다카 (夜鷹)', artist: '요네즈 켄시', composer: '요네즈 켄시', pitch: '3옥 도#', ky_num: 'XXX' },
  '90201': { title: '사랑받지 못하더라도 네가 있어 (愛されなくても君がいる)', artist: '하츠네 미쿠', composer: '피노키오피', pitch: '4옥 도', ky_num: 'XXX' },
  '90198': { title: '파라볼라 (パラボラ)', artist: 'Official髭男dism', composer: '후지와라 사토시', pitch: '3옥 레', ky_num: 'XXX' },
  '90179': { title: '영 -zero- (零-zero-)', artist: 'tuki.', composer: 'tuki.', pitch: '3옥 솔', ky_num: 'XXX' },
  '90195': { title: '전생사과 (転生林檎)', artist: '하츠네 미쿠', composer: '피노키오피', pitch: '3옥 파', ky_num: 'XXX' },
  '90194': { title: '이데아가 넘쳐서 잠들 수 없어 (イデアが溢れて 眠れない)', artist: 'Vaundy', composer: 'Vaundy', pitch: '2옥 라', ky_num: 'XXX' },
  '90176': { title: '융해 sink (融解sink)', artist: 'Vaundy', composer: 'Vaundy', pitch: '3옥 도#', ky_num: 'XXX' },
  '90209': { title: '좋아 (好き)', artist: '호시노 겐', composer: '호시노 겐', pitch: '2옥 라', ky_num: 'XXX' },
  '90208': { title: 'Surges', artist: 'Orangestar feat. 나츠세, 루완', composer: 'Orangestar', pitch: '3옥 라', ky_num: 'XXX' },
  '90207': { title: 'Tokimeki', artist: 'Vaundy', composer: 'Vaundy', pitch: '3옥 도', ky_num: 'XXX' },
  '90205': { title: '도깨비 꽃 (化けの花)', artist: '하츠네 미쿠', composer: '나키소', pitch: '3옥 파', ky_num: 'XXX' },
  '90203': { title: 'Brand New', artist: 'Mrs. GREEN APPLE', composer: '오모리 모토키', pitch: '3옥 파#', ky_num: 'XXX' },
  '90171': { title: '100엔 키스 (100円キッス)', artist: 'LET ME KNOW', composer: 'Matty', pitch: '3옥 도', ky_num: 'XXX' },
  '90187': { title: 'Puppet', artist: '나토리', composer: '나토리', pitch: '3옥 레#', ky_num: 'XXX' },
  '90186': { title: 'Future Place', artist: "Poppin'Party", composer: '카사이 유타(Elements Garden)', pitch: '3옥 레', ky_num: 'XXX' },
  '90185': { title: '래그 트레인 (ラグトレイン)', artist: '카아이 유키', composer: '이나바 쿠모리', pitch: '3옥 레#', ky_num: '44681' },
  '90184': { title: 'Bedroom Talk', artist: 'Official髭男dism', composer: '오자사 다이스케', pitch: '2옥 시', ky_num: 'XXX' },
  '90182': { title: '계속 러브송 (ずっとラブソング)', artist: 'Vaundy', composer: 'Vaundy', pitch: '2옥 라#', ky_num: 'XXX' },
  '90181': { title: '열이상 (熱異常)', artist: '아다치 레이', composer: '이요와', pitch: '4옥 솔#', ky_num: 'XXX' },
  '90191': { title: '아무것도 없어 (なんもねえ)', artist: '와스레란네에요', composer: '시바타 타카히로', pitch: '3옥 도#', ky_num: 'XXX' },
  '90177': { title: '새벽녘에 올라타서 (夜明け前に飛び乗って)', artist: '하츠네 미쿠', composer: 'MIMI', pitch: '3옥 파', ky_num: 'XXX' },
  '90199': { title: '올 나이트 라디오 (オールナイトレディオ)', artist: 'Ado', composer: 'Mitchie M', pitch: '3옥 미', ky_num: 'XXX' },
  '90175': { title: 'LEMON MELON COOKIE', artist: '하츠네 미쿠', composer: 'TAK', pitch: '3옥 라', ky_num: 'XXX' },
  '90174': { title: '모에찻카 파이어 (モエチャッカファイア)', artist: '잇세이 (弌誠)', composer: '잇세이 (弌誠)', pitch: '2옥 시', ky_num: 'XXX' },
  '90202': { title: '아보카도 (アボカド)', artist: 'yonige', composer: '우시마루 아리사', pitch: '2옥 시', ky_num: 'XXX' },
  '90169': { title: '아이 아이 아 (アイ・アイ・ア)', artist: 'Ado', composer: '키쿠오', pitch: '4옥 도#', ky_num: 'XXX' },
  '90168': { title: '리빙 데드 (リビングデッド)', artist: '나토리', composer: '나토리', pitch: '3옥 레', ky_num: 'XXX' },
  '90167': { title: '일난 (一難)', artist: 'Penthouse', composer: '나미오카 신타로', pitch: '3옥 레', ky_num: 'XXX' },
  '90164': { title: '앨리스 (愛麗絲)', artist: '요네즈 켄시', composer: '요네즈 켄시', pitch: '2옥 솔#', ky_num: 'XXX' }
};

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isForce = args.includes('--force');
const isCommit = args.includes('--commit');

/**
 * 1-A. Fetch live newly added Japanese songs directly from TJ Media official API
 * Ensures new releases (e.g. added 4 days ago on TJ) are always captured even without FireCrawl API key
 */
async function fetchLiveTJJapaneseRows() {
  const now = new Date();
  const currentYm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevYm = `${prevDate.getFullYear()}${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const targetMonths = [...new Set([currentYm, prevYm, '202611', '202610'])];

  const rowsByTj = new Map();

  for (const ym of targetMonths) {
    try {
      const response = await fetch('https://www.tjmedia.com/legacy/api/newSongOfMonth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: `searchYm=${ym}`,
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) continue;
      const json = await response.json();
      const items = json?.resultData?.items || [];

      for (const item of items) {
        const pro = String(item.pro || '').trim();
        const proNum = Number(pro);
        // TJ Japanese songs are strictly assigned 90100~90999, 68000~68999, 25000~28999, or 52000~52999
        // (90000~90099 are Chinese songs, 70000~89999 are Korean/Pop, 91000+ are Korean medley)
        const isJpNumberRange =
          (proNum >= 90100 && proNum <= 90999) ||
          (proNum >= 68000 && proNum <= 68999) ||
          (proNum >= 25000 && proNum <= 28999) ||
          (proNum >= 52000 && proNum <= 52999);
        if (!isJpNumberRange) {
          continue;
        }

        const cleanRawTitle = String(item.indexTitle || '')
          .replace(/\((?:TVアニメ|アニメ|ドラマ|映画|ゲーム|アサヒ飲料|大塚製薬|トヨタ自動車|舞台演劇)[^)]*\)/g, '')
          .trim();

        const known = KNOWN_JP_SONG_METADATA[pro];
        rowsByTj.set(pro, {
          tj_num: pro,
          ky_num: known?.ky_num || 'XXX',
          raw_title: known?.title || cleanRawTitle,
          artist: known?.artist || String(item.indexSong || '-').trim(),
          composer: known?.composer || String(item.com || '-').trim(),
          pitch: known?.pitch || 'X',
          publishdate: item.publishdate || ''
        });
      }
    } catch (err) {
      console.warn(`[TJ Live API] Failed to fetch ${ym}:`, err.message);
    }
  }

  console.log(`[TJ Live API] Fetched ${rowsByTj.size} recent Japanese songs from TJ Media.`);
  return Array.from(rowsByTj.values());
}

/**
 * 1. Fetch Namuwiki Japanese Karaoke markdown via FireCrawl or Fallbacks
 */
async function fetchNamuwikiMarkdown() {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;

  if (firecrawlKey) {
    console.log('[FireCrawl] Scraping Namuwiki Japanese karaoke pages with FireCrawl API...');
    const chunks = [];
    for (const url of NAMUWIKI_JAPANESE_URLS) {
      try {
        const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${firecrawlKey}`
          },
          body: JSON.stringify({
            url,
            formats: ['markdown'],
            onlyMainContent: true
          }),
          signal: AbortSignal.timeout(20000)
        });

        if (response.ok) {
          const json = await response.json();
          const md = json?.data?.markdown || json?.markdown;
          if (md && md.length > 300) {
            chunks.push(md);
          }
        }
      } catch (err) {
        console.warn(`[FireCrawl] Request failed for ${url}:`, err.message);
      }
    }
    if (chunks.length > 0) {
      return chunks.join('\n\n');
    }
  } else {
    console.log('[FireCrawl] No FIRECRAWL_API_KEY detected in env. Skipping Namuwiki scrape.');
  }

  return '';
}

function stripMarkdownLinks(text) {
  let result = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '[') {
      const closeBracket = text.indexOf(']', i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        let depth = 1;
        let j = closeBracket + 2;
        while (j < text.length && depth > 0) {
          if (text[j] === '(') depth++;
          else if (text[j] === ')') depth--;
          j++;
        }
        if (depth === 0) {
          result += text.slice(i + 1, closeBracket);
          i = j;
          continue;
        }
      }
    }
    result += text[i];
    i++;
  }
  return result;
}

function cleanCell(text) {
  if (!text) return '';
  const withoutFootnotes = text.replace(/\[\\?\[?\d+\\?\]?\]\([^)]+\)/g, '');
  return stripMarkdownLinks(withoutFootnotes)
    .replace(/\\?\[\d+\\?\]/g, '')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/<(?!\s*br\s*\/?)[^>]+>/gi, '')
    .trim();
}

/**
 * 2. Headroom Compression & Local Row Parsing:
 * Extracts table rows and diffs against existing songs to minimize LLM token usage
 */
function extractRawRows(markdown) {
  if (!markdown) return [];
  const lines = markdown.split('\n');
  const rows = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('|') || line.includes('---') || line.includes('반주곡 기호 설명')) continue;

    const cells = line.split('|').map(c => c.trim()).filter(Boolean);
    if (cells.length >= 4) {
      const headerCheck = cells.join(' ');
      if (headerCheck.includes('곡 제목') || headerCheck.includes('TJ미디어') || headerCheck.includes('금영엔터테인먼트')) {
        continue;
      }

      const tjNum = cleanCell(cells[0]);
      const kyNum = cleanCell(cells[1]);
      const rawTitle = cells[2];
      const rawArtist = cleanCell(cells[3]);
      const rawComposer = cells[4] ? cleanCell(cells[4]) : rawArtist;

      // Check that TJ or KY looks like a song number or XXX
      const isValidNum = /^(\d{4,6}[ⓗⓢ]?|XXX|-)$/.test(tjNum) || /^(\d{4,6}[ⓗⓢ]?|XXX|-)$/.test(kyNum);
      if (isValidNum && cleanCell(rawTitle)) {
        rows.push({
          tj_num: tjNum || 'XXX',
          ky_num: kyNum || 'XXX',
          raw_title: rawTitle,
          artist: rawArtist || '-',
          composer: rawComposer || '-'
        });
      }
    }
  }

  return rows;
}

/**
 * 3. Deterministic Row Normalization (no external Gemini API call; Multica task handles review/pitch):
 * Strictly outputs the 7-field DB schema: id, title, artist, composer, pitch, tj_num, ky_num
 */
function normalizeRows(rows, startingId) {
  let id = startingId;
  return rows.map(r => {
    const rawTitle = r.raw_title || '';
    let titleKo = cleanCell(rawTitle);
    let titleJa = '';

    if (rawTitle.includes('<br>')) {
      const parts = rawTitle.split('<br>');
      titleKo = cleanCell(parts[0]);
      titleJa = cleanCell(parts.slice(1).join(' ')).replace(/^\(|\)$/g, '').trim();
    }

    const fullTitle = titleJa ? `${titleKo} (${titleJa})` : titleKo;

    return {
      id: id++,
      title: fullTitle,
      artist: cleanCell(r.artist || '') || '-',
      composer: cleanCell(r.composer || '') || '-',
      pitch: r.pitch || 'X',
      tj_num: r.tj_num || 'XXX',
      ky_num: r.ky_num || 'XXX'
    };
  });
}

/**
 * 이번 실행의 신곡에만 최고음(pitch)을 자동 채운다. 기존 곡은 건드리지 않는다.
 * FIRECRAWL_API_KEY 없음·오류·시간 초과여도 sync 는 실패시키지 않고 pitch X 를 유지한다.
 * 크레딧 상한: min(신곡 수 × 3, --pitch-max-credits(기본 150)). 끄기: --no-pitch. 시간 상한 5분.
 */
async function fillNewSongPitch(newSongs) {
  if (!newSongs.length || args.includes('--no-pitch')) return;
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) { console.log('[Pitch] FIRECRAWL_API_KEY 없음 - 신곡 pitch 는 X 로 둡니다.'); return; }
  const cap = Number(args.find(a => a.startsWith('--pitch-max-credits='))?.split('=')[1]) || 150;
  const maxCredits = Math.min(newSongs.length * 3, cap);
  const ids = new Set(newSongs.map(s => s.id));
  const deadline = Date.now() + 5 * 60 * 1000;
  try {
    const { fillPitch } = await import('./fill-pitch.mjs');
    const { fillAlt } = await import('./fill-pitch-alt.mjs');
    console.log(`[Pitch] 신곡 ${ids.size}곡 최고음 조회 (크레딧 상한 ${maxCredits})`);
    await fillPitch({ key, maxCredits, ids, deadline });
    await fillAlt({ key, maxCredits, ids, deadline });
    await fillPitch({ key, maxCredits: 0, ids, deadline });
    const songs = JSON.parse(await fs.readFile(SONGS_FILE, 'utf8'));
    for (const n of newSongs) { const s = songs.find(x => x.id === n.id); if (s) n.pitch = s.pitch; }
  } catch (e) {
    console.warn('[Pitch] 자동 채우기 실패 - 남은 곡은 X 유지:', e.message);
  }
}
export async function runSync() {
  console.log('====================================================');
  console.log('🎤 Starting Namuwiki Japanese Karaoke Daily Sync');
  console.log(`📅 Execution time: ${new Date().toISOString()}`);
  console.log('====================================================');

  if (!existsSync(SONGS_FILE)) {
    throw new Error(`[Existing DB] Missing ${SONGS_FILE}`);
  }
  const content = await fs.readFile(SONGS_FILE, 'utf8');
  const existingSongs = JSON.parse(content);
  if (!Array.isArray(existingSongs)) {
    throw new Error('[Existing DB] data/songs.json must be an array');
  }
  const prevCount = existingSongs.length;
  console.log(`[Existing DB] Loaded ${prevCount} Japanese songs from data/songs.json`);

  const existingSet = new Set();
  const existingByTitle = new Map();
  for (const s of existingSongs) {
    if (s.tj_num && s.tj_num !== 'XXX') existingSet.add(`tj:${s.tj_num.replace(/[ⓗⓢ]/g, '').trim()}`);
    if (s.ky_num && s.ky_num !== 'XXX') existingSet.add(`ky:${s.ky_num.trim()}`);
    if (s.title) {
      const mainTitle = s.title.split('(')[0].replace(/\s+/g, '').toLowerCase();
      existingSet.add(`title:${mainTitle}`);
      existingByTitle.set(mainTitle, s);
    }
  }

  const markdown = await fetchNamuwikiMarkdown();
  const namuRows = extractRawRows(markdown);
  const liveTjRows = await fetchLiveTJJapaneseRows();
  const rawRows = [...namuRows, ...liveTjRows];
  console.log(`[Crawl] Parsed ${namuRows.length} Namuwiki rows + ${liveTjRows.length} live TJ rows (${rawRows.length} total candidates).`);

  const newRows = [];
  let updatedExistingCount = 0;
  for (const row of rawRows) {
    const cleanTj = row.tj_num.replace(/[ⓗⓢ]/g, '').trim();
    const cleanKy = row.ky_num.trim();
    const cleanTitle = cleanCell(row.raw_title.split('<br>')[0].split('(')[0]).replace(/\s+/g, '').toLowerCase();

    // If song exists by title but had missing TJ number (XXX), backfill its new TJ number
    const matchedSong = existingByTitle.get(cleanTitle);
    if (matchedSong && (!matchedSong.tj_num || matchedSong.tj_num === 'XXX') && cleanTj !== 'XXX') {
      matchedSong.tj_num = row.tj_num;
      existingSet.add(`tj:${cleanTj}`);
      updatedExistingCount++;
      console.log(`[Backfill] Updated TJ number for existing song "${matchedSong.title}" -> ${row.tj_num}`);
      continue;
    }

    const isExisting =
      (cleanTj !== 'XXX' && existingSet.has(`tj:${cleanTj}`)) ||
      (cleanKy !== 'XXX' && existingSet.has(`ky:${cleanKy}`)) ||
      existingSet.has(`title:${cleanTitle}`);

    if (!isExisting || isForce) {
      newRows.push(row);
      if (cleanTj !== 'XXX') existingSet.add(`tj:${cleanTj}`);
      if (cleanKy !== 'XXX') existingSet.add(`ky:${cleanKy}`);
      existingSet.add(`title:${cleanTitle}`);
    }
  }

  console.log(`[Headroom Diff] Detected ${newRows.length} newly added song(s) and ${updatedExistingCount} updated TJ number(s).`);

  let newlyAddedSongs = [];
  if (newRows.length > 0 || updatedExistingCount > 0) {
    if (newRows.length > 0) {
      const nextId = existingSongs.reduce((max, s) => Math.max(max, s.id || 0), 0) + 1;
      newlyAddedSongs = normalizeRows(newRows, nextId);
      existingSongs.push(...newlyAddedSongs);
    }

    if (!isDryRun) {
      await writeSongsAtomically(SONGS_FILE, existingSongs, prevCount);
      console.log(`[DB Update] Appended ${newlyAddedSongs.length} new songs (${updatedExistingCount} backfilled). Total now: ${existingSongs.length}`);
    }
  } else {
    console.log('[Headroom Diff] All songs are up to date! Zero LLM tokens wasted.');
  }

  if (!isDryRun) await fillNewSongPitch(newlyAddedSongs);

  const crawlFailed = namuRows.length === 0 && liveTjRows.length === 0;
  if (crawlFailed) {
    process.exitCode = 1;
    console.error('❌ [Crawl] Both Namuwiki and TJ Media crawls returned 0 rows.');
  }

  const meta = {
    lastSyncedAt: new Date().toISOString(),
    lastSyncStatus: crawlFailed ? 'error' : 'success',
    totalSongs: existingSongs.length,
    newlyAddedCount: newlyAddedSongs.length,
    newlyAddedSongs: newlyAddedSongs.slice(0, 10),
    sources: NAMUWIKI_JAPANESE_URLS,
    schedule: '수동 (로컬 npm run sync 후 커밋)',
    engine: 'deterministic-parser + FireCrawl'
  };

  if (!isDryRun) {
    await writeJsonAtomically(META_FILE, meta);
  }

  if (isCommit && !isDryRun && !crawlFailed && (newlyAddedSongs.length > 0 || updatedExistingCount > 0)) {
    try {
      console.log('[Git] Committing and pushing updated song database...');
      execSync('git add data/songs.json data/sync-meta.json', { cwd: rootDir, stdio: 'inherit' });
      execSync(`git commit -m "chore(sync): add ${newlyAddedSongs.length} new Japanese karaoke songs (total ${existingSongs.length})"`, { cwd: rootDir, stdio: 'inherit' });
      execSync('git push origin main', { cwd: rootDir, stdio: 'inherit' });
    } catch (gitErr) {
      console.error('[Git] Auto-commit/push failed, resetting staged data files:', gitErr.message);
      try {
        execSync('git reset HEAD -- data/songs.json data/sync-meta.json', { cwd: rootDir, stdio: 'inherit' });
      } catch {}
      process.exitCode = 1;
    }
  }

  return meta;
}

if (process.argv[1] && process.argv[1].endsWith('sync-namuwiki.mjs')) {
  runSync().catch(err => {
    console.error('❌ Sync failed:', err);
    process.exit(1);
  });
}
