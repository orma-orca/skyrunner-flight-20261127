// Dives mission 3 into the ground in the real game, to see the crash, the debrief screen and the
// restart. Usage: node tools/crash-check.mjs [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser.mjs';

const here = fileURLToPath(new URL('..', import.meta.url));
const outDir = resolve(here, process.argv[2] ?? join('..', 'play-check'));
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const page = await openBrowser();
const tap = async (code, key) => {
  await page.key(code, key, 'keyDown');
  await page.key(code, key, 'keyUp');
};
try {
  await page.navigate('index.html');
  await sleep(4000);
  await tap('Digit3', '3');
  await sleep(1000);
  await page.key('KeyW', 'w', 'keyDown');
  await sleep(9000);
  writeFileSync(join(outDir, '10-dive.jpg'), await page.screenshot());
  await sleep(9000);
  await page.key('KeyW', 'w', 'keyUp');
  writeFileSync(join(outDir, '11-after.jpg'), await page.screenshot());
  await sleep(4000);
  writeFileSync(join(outDir, '12-result.jpg'), await page.screenshot());
  await tap('KeyR', 'r');
  await sleep(2500);
  writeFileSync(join(outDir, '13-restart.jpg'), await page.screenshot());
  await tap('KeyP', 'p');
  await sleep(1500);
  writeFileSync(join(outDir, '14-pause.jpg'), await page.screenshot());
  console.log('console:\n' + (page.logs.join('\n') || '(none)'));
} finally {
  page.close();
}
process.exit(0);
