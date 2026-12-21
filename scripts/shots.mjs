// Regenerate landing-page screenshots: `npm run shots` (or `npm run shots -- keel`).
// Captures desktop (1440x900) and mobile (390x844) at the top of each page,
// then writes size-budgeted WebP files to public/landing/.
import { chromium, devices } from 'playwright';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = path.resolve('public/landing');

// Analytics/pixel requests are blocked so screenshot runs don't add fake
// sessions to GA4 / Meta. They don't affect how the page looks.
const BLOCKED_HOSTS =
  /(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|connect\.facebook\.net|facebook\.com\/tr|doubleclick\.net)/;

const TARGETS = [
  {
    slug: 'quiet-ledger',
    url: 'https://quiet-ledger-ten.vercel.app',
    // Pin the server-side A/B test so desktop and mobile show the same copy.
    cookies: [{ name: 'ql_variant', value: 'a' }],
  },
  {
    slug: 'keel',
    url: 'https://keel-crypto-risk-watch.lovable.app',
    // "Edit with Lovable" is editor UI, not part of the design.
    hide: ['#lovable-badge'],
  },
];

const VARIANTS = [
  {
    name: 'desktop',
    budgetKB: 150,
    context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  },
  {
    name: 'mobile',
    budgetKB: 80,
    context: {
      ...devices['iPhone 13'],
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
    },
  },
];

async function toWebp(png, budgetKB) {
  for (let quality = 82; quality >= 40; quality -= 6) {
    const buf = await sharp(png).webp({ quality, effort: 6 }).toBuffer();
    if (buf.length <= budgetKB * 1024) return { buf, quality };
  }
  throw new Error(`Could not fit image under ${budgetKB} KB`);
}

async function capture(browser, target, variant) {
  const context = await browser.newContext(variant.context);
  if (target.cookies?.length) {
    await context.addCookies(target.cookies.map((c) => ({ ...c, url: target.url })));
  }
  await context.route(BLOCKED_HOSTS, (route) => route.abort());
  const page = await context.newPage();
  await page.goto(target.url, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  // Wait for images inside the first viewport (lazy ones below the fold never
  // load, so they are skipped). Capped so a stuck request can't hang the run.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        [...document.images]
          .filter((img) => img.getBoundingClientRect().top < window.innerHeight)
          .map((img) => (img.complete ? null : img.decode().catch(() => null))),
      ),
      new Promise((r) => setTimeout(r, 10_000)),
    ]),
  );
  if (target.hide?.length) {
    await page.evaluate((selectors) => {
      for (const sel of selectors) document.querySelectorAll(sel).forEach((el) => el.remove());
    }, target.hide);
  }
  // Looping hero videos would be caught on a random frame: show the poster instead.
  await page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll('video[poster]')].map((video) => {
        video.pause();
        video.removeAttribute('autoplay');
        video.querySelectorAll('source').forEach((s) => s.remove());
        video.removeAttribute('src');
        video.load();
        const img = new Image();
        img.src = video.poster;
        return img.decode().catch(() => null);
      }),
    ),
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(1000);
  const png = await page.screenshot({ type: 'png' }); // viewport only = top of page
  await context.close();
  return png;
}

const only = process.argv.slice(2);
const targets = only.length ? TARGETS.filter((t) => only.includes(t.slug)) : TARGETS;

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
try {
  for (const target of targets) {
    for (const variant of VARIANTS) {
      const png = await capture(browser, target, variant);
      const { buf, quality } = await toWebp(png, variant.budgetKB);
      const { width, height } = await sharp(buf).metadata();
      const file = path.join(OUT_DIR, `${target.slug}-${variant.name}.webp`);
      await writeFile(file, buf);
      console.log(
        `${path.relative(process.cwd(), file)}  ${width}x${height}  ${(buf.length / 1024).toFixed(1)} KB  q${quality}`,
      );
    }
  }
} finally {
  await browser.close();
}
