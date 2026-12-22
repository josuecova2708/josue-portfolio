// Regenerate screenshots: `npm run shots` (or `npm run shots -- keel table-organizer`).
// Landing pages: desktop (1440x900) + mobile (390x844) at the top of each page,
// written to public/landing/. Featured projects: desktop views written to
// public/projects/. All output is size-budgeted WebP.
import { chromium, devices } from 'playwright';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';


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

// Featured-project screenshots (desktop only). `prepare` runs after load.
const PROJECT_SHOTS = [
  {
    slug: 'table-organizer',
    file: 'table-organizer_1.webp',
    url: 'https://table-organizer-five.vercel.app',
    // The public demo (sample guests, resets daily) shows the actual planner.
    prepare: openTableOrganizerDemo,
  },
  {
    slug: 'table-organizer',
    file: 'table-organizer_2.webp',
    url: 'https://table-organizer-five.vercel.app',
  },
];

async function openTableOrganizerDemo(page) {
  // The demo is rate-limited per network (a few starts a day), so start it once
  // and fail with a clear message instead of retrying.
  const start = page.getByRole('button', { name: 'Try the live demo' });
  await page.waitForFunction(() => document.readyState === 'complete');
  await page.waitForTimeout(1500); // let React hydrate, or the click is ignored
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/demo'), { timeout: 15_000 }),
    start.click(),
  ]);
  if (response.status() === 429) {
    throw new Error('Table Organizer demo is rate-limited for this network today; try again tomorrow.');
  }
  await page.waitForURL(/\/demo/, { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  // Close the dismissible demo notice so the shot shows the planner itself.
  const dismiss = page.getByRole('button', { name: 'Dismiss' });
  if (await dismiss.isVisible().catch(() => false)) await dismiss.click();
}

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
  // target: { url, cookies?, hide?, prepare? }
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
  if (target.prepare) await target.prepare(page);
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

const jobs = [
  ...TARGETS.flatMap((target) =>
    VARIANTS.map((variant) => ({
      target,
      variant,
      out: `public/landing/${target.slug}-${variant.name}.webp`,
    })),
  ),
  ...PROJECT_SHOTS.map((shot) => ({
    target: shot,
    variant: VARIANTS[0],
    out: `public/projects/${shot.file}`,
  })),
];

const only = process.argv.slice(2);
const selected = only.length ? jobs.filter((j) => only.includes(j.target.slug)) : jobs;

const browser = await chromium.launch();
try {
  for (const { target, variant, out } of selected) {
    let png;
    try {
      png = await capture(browser, target, variant);
    } catch (error) {
      console.error(`SKIPPED ${out}: ${error.message.split('\n')[0]}`);
      process.exitCode = 1;
      continue;
    }
    const { buf, quality } = await toWebp(png, variant.budgetKB);
    const { width, height } = await sharp(buf).metadata();
    const file = path.resolve(out);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, buf);
    console.log(`${out}  ${width}x${height}  ${(buf.length / 1024).toFixed(1)} KB  q${quality}`);
  }
} finally {
  await browser.close();
}
