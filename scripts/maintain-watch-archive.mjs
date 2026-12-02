import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { berlinDay } from './build-ingest-watch.mjs';

function validDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().slice(0, 10) === day;
}

export function cutoffDay(today) {
  if (!validDay(today)) throw new Error('Invalid archive date.');
  const [year, month, day] = today.split('-').map(Number);
  const targetMonth = month - 1 - 6;
  const lastDay = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

async function entries(path) {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

export async function maintainArchive(root = 'watches', today = berlinDay()) {
  const cutoff = cutoffDay(today);
  let latestDay = null;
  let removed = 0;
  const ingest = join(root, 'ingest');

  for (const base of [root, ingest]) {
    const pattern = base === ingest
      ? /^Daily_Telegram_Watch_(\d{4}-\d{2}-\d{2})\.md$/
      : /^Daily_Telegram_Watch_(\d{4}-\d{2}-\d{2})_[\w-]+\.md$/;

    for (const year of await entries(base)) {
      if (!year.isDirectory() || !/^\d{4}$/.test(year.name)) continue;
      for (const month of await entries(join(base, year.name))) {
        if (!month.isDirectory() || !/^(0[1-9]|1[0-2])$/.test(month.name)) continue;
        const folder = join(base, year.name, month.name);
        for (const file of await entries(folder)) {
          if (!file.isFile()) continue;
          const day = pattern.exec(file.name)?.[1];
          if (!day || !validDay(day) || day.slice(0, 7) !== year.name + '-' + month.name) continue;

          if (day < cutoff) {
            await unlink(join(folder, file.name));
            removed++;
          } else if (base === ingest && day <= today && (!latestDay || day > latestDay)) {
            latestDay = day;
          }
        }
      }
    }
  }

  await mkdir(ingest, { recursive: true });
  await writeFile(join(ingest, 'latest.json'), JSON.stringify({ day: latestDay }) + '\n', 'utf8');
  return { cutoff, removed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { cutoff, removed } = await maintainArchive();
  console.log('Removed ' + removed + ' watch file(s) dated before ' + cutoff + '.');
}
