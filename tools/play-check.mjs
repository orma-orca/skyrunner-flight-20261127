// Plays the real game in headless Edge/Chrome: the title screen, then mission 1 with key presses
// (throttle up, take off), screenshots along the way, and any console errors printed.
// Usage: node tools/play-check.mjs [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser.mjs';

const here = fileURLToPath(new URL('..', import.meta.url));
const outDir = resolve(here, process.argv[2] ?? join('..', 'play-check'));
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const page = await openBrowser();
const snap = async (name) => {
  writeFileSync(join(outDir, name), await page.screenshot());
  console.log('saved', name);
};
try {
  await page.navigate('index.html');
  await sleep(6000);
  await snap('01-title.jpg');
  await page.key('Digit1', '1', 'keyDown');
  await page.key('Digit1', '1', 'keyUp');
  await sleep(1500);
  await snap('02-start.jpg');
  await page.key('ShiftLeft', 'Shift', 'keyDown');
  await sleep(4500);
  await page.key('ShiftLeft', 'Shift', 'keyUp');
  await sleep(9000);
  await snap('03-roll.jpg');
  await page.key('KeyS', 's', 'keyDown');
  await sleep(2500);
  await page.key('KeyS', 's', 'keyUp');
  await sleep(6000);
  await snap('04-airborne.jpg');
  await page.key('KeyC', 'c', 'keyDown');
  await page.key('KeyC', 'c', 'keyUp');
  await sleep(2500);
  await snap('05-cockpit.jpg');
  console.log('console:\n' + (page.logs.join('\n') || '(none)'));
} finally {
  page.close();
}
process.exit(0);
