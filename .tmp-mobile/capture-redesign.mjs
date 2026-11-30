import { chromium } from '/tmp/pw-capture/node_modules/playwright/index.mjs';
import { mkdir } from 'fs/promises';
import path from 'path';
import { homedir } from 'os';

const OUT = '/Volumes/RomanSSD/banding-area/.tmp-mobile';
const URL = 'http://127.0.0.1:4173/';
const EXEC = path.join(
  homedir(),
  'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
);

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: EXEC,
  headless: true,
});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();

console.log('navigating...');
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.sheet', { timeout: 30000 });
await page.waitForSelector('.kpis-dock', { timeout: 30000 });
await page.waitForTimeout(3000);

const measure = async (label) => {
  const m = await page.evaluate(() => {
    const sheet = document.querySelector('.sheet');
    const head = document.querySelector('.sheet-head');
    const dock = document.querySelector('.kpis-dock');
    const sr = sheet?.getBoundingClientRect();
    const hr = head?.getBoundingClientRect();
    const dr = dock?.getBoundingClientRect();
    return {
      sheetHeight: sr ? Math.round(sr.height) : null,
      sheetTop: sr ? Math.round(sr.top) : null,
      sheetHeadHeight: hr ? Math.round(hr.height) : null,
      dockHeight: dr ? Math.round(dr.height) : null,
      viewportH: window.innerHeight,
      peekHeight: sr ? Math.round(window.innerHeight - sr.top) : null,
    };
  });
  console.log(JSON.stringify({ label, ...m }));
  return m;
};

const closedPath = path.join(OUT, 'redesigned-closed-390.png');
await page.screenshot({ path: closedPath, fullPage: false });
console.log('saved', closedPath);
const closed = await measure('closed');

await page.locator('.sheet-grab').first().click({ timeout: 5000 });
await page.waitForTimeout(800);

const openPath = path.join(OUT, 'redesigned-open-390.png');
await page.screenshot({ path: openPath, fullPage: false });
console.log('saved', openPath);
const open = await measure('open');

await browser.close();
console.log('DONE');
console.log(JSON.stringify({ closed, open }, null, 2));
