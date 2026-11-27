// Takes the game's screenshots with a real browser: opens each ?shot=... scene in headless
// Edge/Chrome and saves a JPEG of the page, unedited.
// Usage: node tools/shoot.mjs [outDir] [scene:file ...]   e.g. node tools/shoot.mjs screenshots cover:1-cover.jpg
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser, waitFor } from './browser.mjs';

const here = fileURLToPath(new URL('..', import.meta.url));
const outDir = resolve(here, process.argv[2] ?? 'screenshots');
const jobs = process.argv.slice(3).map((spec) => spec.split(':'));
if (jobs.length === 0) jobs.push(['cover', '1-cover.jpg'], ['cockpit', '2-cockpit.jpg'], ['flare', '3-flare.jpg'], ['canyon', '4-canyon.jpg']);
mkdirSync(outDir, { recursive: true });

const page = await openBrowser();
try {
  for (const [name, file] of jobs) {
    await page.navigate(`index.html?shot=${name}&seed=1`);
    await waitFor(() => page.evaluate('window.__shotReady === true'), `shot ${name}`, 90000);
    const picture = await page.screenshot();
    writeFileSync(join(outDir, file), picture);
    console.log('saved', file, picture.length, 'bytes');
  }
  if (page.logs.length) console.log('console:\n' + page.logs.join('\n'));
} finally {
  page.close();
}
process.exit(0);
