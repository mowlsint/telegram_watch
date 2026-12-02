import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://api.github.com/repos/mowlsint/MagicPaws';
const sourceRoot = 'data/telegram/archive';

export function berlinDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const part = name => parts.find(({ type }) => type === name).value;
  return [part('year'), part('month'), part('day')].join('-');
}

function dayFolder(day) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(day)
    || !Number.isFinite(Date.parse(day))
    || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new Error('Expected a valid date in YYYY-MM-DD format.');
  }
  return day.replaceAll('-', '/');
}

export function watchPath(day) {
  const month = dayFolder(day).slice(0, 7);
  return 'watches/ingest/' + month + '/Daily_Telegram_Watch_' + day + '.md';
}

function utcMinute(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))
    || !/(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return '';
  return new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function label(value) {
  return typeof value === 'string' && /^[A-Z0-9_]{1,60}$/.test(value)
    ? value.replaceAll('_', ' ')
    : '';
}

function publicPost(row) {
  const match = /^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/([1-9]\d*)$/.exec(row.message_url);
  if (!match || row.source_family !== 'TELEGRAM'
    || match[1].toLowerCase() !== row.source_handle?.toLowerCase()
    || match[2] !== String(row.message_id)) return null;
  return {
    url: 'https://t.me/' + match[1].toLowerCase() + '/' + match[2],
    published: utcMinute(row.published_at),
    topic: label(row.classification?.subcategory) || 'OTHER MARITIME',
    regions: (row.classification?.regions ?? []).map(label).filter(Boolean)
  };
}

export function renderWatch(day, runs) {
  dayFolder(day);
  if (!runs.length) throw new Error('No archived Telegram ingest for ' + day + '.');

  const counts = ['sources_successful', 'sources_selected', 'messages_collected', 'maritime_candidates'];
  const posts = new Map();
  const lines = [
    '# Daily Telegram Watch', '',
    'WATCH DATE: ' + day, '',
    'REPORTING PERIOD: ' + day + ' (Europe/Berlin, collection date)', '',
    '## EXECUTIVE SUMMARY', '',
    'Automated Magic Paws ingest extract. Telegram posts and automated topic and region tags require verification. Publication times can precede the watch date.', ''
  ];

  const ordered = [...runs].sort((a, b) => Date.parse(a.status.collected_at) - Date.parse(b.status.collected_at));
  for (const { status, candidates } of ordered) {
    const collected = utcMinute(status.collected_at);
    if (!collected || berlinDay(new Date(status.collected_at)) !== day
      || status.source_family !== 'TELEGRAM'
      || !['ok', 'partial', 'failed', 'no_sources'].includes(status.status)
      || counts.some(key => !Number.isSafeInteger(status[key]) || status[key] < 0)
      || status.sources_successful > status.sources_selected
      || status.maritime_candidates !== candidates.length) {
      throw new Error('Telegram archive status and candidate data do not match for ' + day + '.');
    }

    lines.push('- ' + collected + ' · ' + status.status.replace('_', ' ')
      + ' · ' + status.sources_successful + '/' + status.sources_selected + ' sources reached'
      + ' · ' + status.messages_collected + ' messages collected'
      + ' · ' + status.maritime_candidates + ' maritime candidates.');
    for (const row of candidates) {
      const post = publicPost(row);
      if (post) posts.set(post.url, post);
    }
  }

  lines.splice(4, 0, 'STAND: ' + utcMinute(ordered.at(-1).status.collected_at), '');
  lines.push('', 'Public post links in this watch: ' + posts.size + '.',
    'The watch lists maritime candidates with public post links. Collection counts include other messages. A partial or failed run limits coverage.');

  if (!posts.size) {
    lines.push('', 'No eligible public maritime candidate links were available for the archived runs.');
  }

  const topics = Map.groupBy(posts.values(), post => post.topic);
  for (const [index, topic] of [...topics.keys()].sort().entries()) {
    lines.push('', '## ' + String(index + 1).padStart(2, '0') + ' | ' + topic, '');
    const entries = topics.get(topic).sort((a, b) => b.published.localeCompare(a.published)
      || a.url.localeCompare(b.url));
    for (const post of entries) {
      lines.push('- ' + [post.published || 'Publication time unavailable', ...post.regions, post.url].join(' · '));
    }
  }
  return lines.join('\n') + '\n';
}

export async function collectWatch(day, token, request = fetch) {
  const directory = sourceRoot + '/' + dayFolder(day);
  if (!token) throw new Error('Set the MAGICPAWS_READ_TOKEN Actions secret to read the private source repository.');

  async function get(path, { raw = false, missing = false } = {}) {
    const res = await request(API + '/' + path, {
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    });
    if (missing && res.status === 404) return null;
    if (!res.ok) throw new Error('Magic Paws GitHub read failed (HTTP ' + res.status + ').');
    return raw ? res.text() : res.json();
  }

  const head = await get('git/ref/heads/main');
  const commit = head?.object?.sha;
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Could not pin the Magic Paws archive revision.');
  const ref = '?ref=' + commit;
  const entries = await get('contents/' + directory + ref, { missing: true });
  if (entries === null) return null;
  if (!Array.isArray(entries) || entries.length >= 1000) throw new Error('Incomplete Telegram archive listing.');

  const runs = [];
  for (const entry of entries) {
    if (entry.type !== 'dir' || !/^\d{8}T\d{12}Z-[A-Za-z0-9_-]+-\d+$/.test(entry.name)) continue;
    const run = 'contents/' + directory + '/' + entry.name + '/';
    const [status, rows] = await Promise.all([
      get(run + 'status.json' + ref, { raw: true }),
      get(run + 'candidates.jsonl' + ref, { raw: true })
    ]);
    runs.push({ status: JSON.parse(status), candidates: rows.trim() ? rows.trim().split('\n').map(line => JSON.parse(line)) : [] });
  }
  return renderWatch(day, runs);
}

async function main() {
  const day = process.argv[2] || berlinDay();
  const output = watchPath(day);
  const markdown = await collectWatch(day, process.env.MAGICPAWS_READ_TOKEN);
  if (markdown === null) throw new Error('No archived Telegram ingest for ' + day + '.');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, markdown, 'utf8');
  console.log(output);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    // Parsing errors can contain snippets of private source material.
    console.error(error instanceof SyntaxError || error instanceof TypeError
      ? 'Telegram archive could not be read or parsed.' : error.message);
    process.exitCode = 1;
  }
}
