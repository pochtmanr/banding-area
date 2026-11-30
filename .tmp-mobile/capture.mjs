import { chromium } from 'playwright';
import { mkdir } from 'fs/promises';
import path from 'path';

const OUT = '/Volumes/RomanSSD/banding-area/.tmp-mobile';
const URL = 'https://banding.physics.it.com';
const VIEWPORTS = [
  { w: 390, h: 844, label: '390x844' },
  { w: 375, h: 812, label: '375x812' },
];

async function captureViewport(browser, { w, h, label }) {
  const context = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();

  console.log(`[${label}] navigating...`);
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);

  const closedPath = path.join(OUT, `closed-${label}.png`);
  await page.screenshot({ path: closedPath, fullPage: false });
  console.log(`[${label}] saved closed: ${closedPath}`);

  // Prefer the app's .sheet-grab, then aria labels / fallbacks
  const grabSelectors = [
    '.sheet-grab',
    'button.sheet-grab',
    '[aria-label*="Expand panel" i]',
    '[aria-label*="expand" i]',
    '[aria-label*="ausklappen" i]',
    '[data-sheet-grab]',
    '[class*="grab" i]',
    '[class*="handle" i]',
  ];

  let opened = false;
  for (const sel of grabSelectors) {
    const el = page.locator(sel).first();
    if (await el.count().catch(() => 0)) {
      try {
        if (await el.isVisible({ timeout: 500 })) {
          console.log(`[${label}] clicking grab via: ${sel}`);
          await el.click({ timeout: 3000 });
          opened = true;
          break;
        }
      } catch {
        /* try next */
      }
    }
  }

  if (!opened) {
    // Fallback: click near bottom center where sheet grab usually lives
    console.log(`[${label}] fallback: click bottom-center grab area`);
    const box = await page.evaluate(() => ({
      w: window.innerWidth,
      h: window.innerHeight,
    }));
    // Try a few Y offsets from bottom
    for (const yFromBottom of [48, 72, 96, 120, 160]) {
      await page.mouse.click(box.w / 2, box.h - yFromBottom);
      await page.waitForTimeout(400);
      // Check if something expanded (rough heuristic: more content or taller sheet)
      const changed = await page.evaluate(() => {
        const sheet =
          document.querySelector('[class*="sheet" i]') ||
          document.querySelector('[data-sheet]') ||
          document.querySelector('aside') ||
          document.querySelector('[role="dialog"]');
        if (!sheet) return false;
        const r = sheet.getBoundingClientRect();
        return r.height > window.innerHeight * 0.4;
      });
      if (changed) {
        opened = true;
        console.log(`[${label}] opened via click at y=${box.h - yFromBottom}`);
        break;
      }
    }
  }

  if (!opened) {
    // Last resort: swipe up from bottom
    console.log(`[${label}] fallback: swipe up from bottom`);
    const box = await page.evaluate(() => ({
      w: window.innerWidth,
      h: window.innerHeight,
    }));
    await page.mouse.move(box.w / 2, box.h - 60);
    await page.mouse.down();
    await page.mouse.move(box.w / 2, box.h * 0.35, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(800);
  } else {
    await page.waitForTimeout(800);
  }

  const openPath = path.join(OUT, `open-${label}.png`);
  await page.screenshot({ path: openPath, fullPage: false });
  console.log(`[${label}] saved open: ${openPath}`);

  // Dump DOM hints for sheet structure
  const hints = await page.evaluate(() => {
    const candidates = [];
    document.querySelectorAll('*').forEach((el) => {
      const cls = (el.className && String(el.className)) || '';
      const id = el.id || '';
      const role = el.getAttribute('role') || '';
      const aria = el.getAttribute('aria-label') || '';
      const data = [...el.attributes]
        .filter((a) => a.name.startsWith('data-'))
        .map((a) => a.name)
        .join(',');
      const blob = `${cls} ${id} ${role} ${aria} ${data}`.toLowerCase();
      if (/sheet|grab|handle|drawer|bottom|peek|panel/.test(blob)) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          candidates.push({
            tag: el.tagName,
            cls: cls.slice(0, 120),
            id,
            role,
            aria,
            data,
            rect: {
              x: Math.round(r.x),
              y: Math.round(r.y),
              w: Math.round(r.width),
              h: Math.round(r.height),
            },
          });
        }
      }
    });
    return candidates.slice(0, 40);
  });
  console.log(`[${label}] sheet-ish elements:`, JSON.stringify(hints, null, 2));

  await context.close();
  return { closedPath, openPath, opened };
}

await mkdir(OUT, { recursive: true });

const chromePath =
  process.env.CHROME ||
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;

const browser = await chromium.launch({
  headless: true,
  executablePath: chromePath,
});
const results = [];
for (const vp of VIEWPORTS) {
  results.push(await captureViewport(browser, vp));
}
await browser.close();
console.log('DONE', results);
