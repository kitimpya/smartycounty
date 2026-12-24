// Two separate browsers find each other and play a whole match, the way two strangers would.
import { test, expect, devices } from '@playwright/test';
import { createDatabase, startAuth, startServer } from '../helpers/harness.js';

let db, auth, app;
const shots = process.env.SHOTS;
test.beforeAll(async () => {
  const made = await createDatabase();
  db = made.db;
  auth = await startAuth(db, 4201);
  app = await startServer({ port: 4200, databaseUrl: made.url, supabaseUrl: auth.base });
});
test.afterAll(async () => { await app?.stop(); auth?.close(); await db?.end(); });
const snap = (page, name, fullPage) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage });

async function visitor(browser, options) {
  const page = await (await browser.newContext({ acceptDownloads: true, ...options })).newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
  return page;
}
async function signUp(page, handle, county) {
  await page.goto(app.url);
  await page.getByLabel('Your county').fill(county.slice(0, 4));
  await page.getByRole('option', { name: county }).click();
  await page.getByRole('radio', { name: /Mathematics/ }).click();
  await page.getByRole('button', { name: 'Play a Stranger' }).click();
  await page.getByLabel('Your profile link').fill(`https://x.com/${handle}`);
  await expect(page.locator('#url-help')).toContainText(handle);
}
async function answer(page, right) {
  const { rows: [q] } = await db.query("select q.correct_index from match_questions q join matches m on m.id = q.match_id where m.status = 'active' and q.text = $1 and q.position = $2 order by m.created_at desc limit 1", [await page.locator('.q').innerText(), Number((await page.locator('.mid').innerText()).match(/Question (\d)/)[1]) - 1]);
  await page.locator('.answer').nth(right ? q.correct_index : (q.correct_index + 1) % 4).click();
}

test('two strangers sign up, play and share', async ({ browser }) => {
  const a = await visitor(browser, { viewport: { width: 1280, height: 860 } });
  const b = await visitor(browser, { ...devices['Pixel 5'] });
  await a.goto(app.url);
  await snap(a, 'home-empty', true);
  await signUp(a, 'MathKing254', 'Nyeri');
  await snap(a, 'join');
  await a.getByRole('button', { name: 'Create profile' }).click();
  await expect(a.getByRole('heading', { name: 'Finding a Stranger' })).toBeVisible();
  await snap(a, 'searching');
  await signUp(b, 'KisumuBrain', 'Kisumu');
  await b.getByRole('button', { name: 'Create profile' }).click();

  await Promise.all([a, b].map((p) => expect(p.locator('#count')).toBeVisible({ timeout: 15000 })));
  // The countdown shows the same number on both screens.
  const seen = [];
  for (let i = 0; i < 12; i++) { const [x, y] = await Promise.all([a, b].map((p) => p.evaluate(() => document.querySelector('#count')?.textContent))); if (x && y) seen.push([x, y]); await a.waitForTimeout(330); }
  expect(seen.filter(([x, y]) => x === y).length).toBeGreaterThan(seen.length * 0.75);
  expect(new Set(seen.map(([x]) => x)).size).toBeGreaterThan(2);

  for (let i = 0; i < 5; i++) {
    await Promise.all([a, b].map((p) => expect(p.locator('.mid')).toContainText(`Question ${i + 1} of 5`, { timeout: 15000 })));
    expect(await a.locator('.q').innerText()).toBe(await b.locator('.q').innerText());
    await expect(a.locator('.answer')).toHaveCount(4);
    if (i === 0) { await snap(a, 'battle'); await snap(b, 'battle-phone'); }
    if (i === 1) { // a refresh in the middle of a match brings the player straight back
      await b.reload();
      await expect(b.locator('.mid')).toContainText('Question 2 of 5', { timeout: 10000 });
    }
    await answer(a, i < 4);
    await answer(b, i < 2);
    await expect(a.locator('.answer.right')).toHaveCount(1);
    if (i === 2) { await snap(a, 'reveal'); await snap(b, 'reveal-phone'); }
  }
  await expect(a.locator('.verdict')).toHaveText('Victory', { timeout: 15000 });
  await expect(b.locator('.verdict')).toHaveText('Defeat');
  await expect(a.locator('.sum').first()).toContainText('15');
  await snap(a, 'result', true);
  await snap(b, 'result-phone', true);

  await a.getByRole('button', { name: 'Review Answers' }).click();
  await expect(a.locator('.review > li')).toHaveCount(5);

  for (const button of ['Download Match Result', 'Download Winning Streak']) {
    await a.getByRole('button', { name: button }).click();
    const box = a.locator('dialog');
    for (const back of ['Forest', 'Gold', 'Night', 'Purple']) {
      await box.getByRole('button', { name: back }).click();
      for (const shape of ['Square', 'Wide', 'Tall']) {
        await box.getByRole('button', { name: shape }).click();
        await expect(box.getByRole('button', { name: 'Download JPG' })).toBeEnabled();
        const [file] = await Promise.all([a.waitForEvent('download'), box.getByRole('button', { name: 'Download JPG' }).click()]);
        expect(file.suggestedFilename()).toMatch(/^smartycounty-(match|streak)-(square|x|story)\.jpg$/);
        if (shots) await file.saveAs(`${shots}/card-${back}-${file.suggestedFilename()}`);
      }
    }
    if (button.includes('Match')) await snap(a, 'card-dialog');
    await box.getByRole('button', { name: 'Close' }).click();
  }
  for (const [button, site] of [['Share on WhatsApp', 'https://wa.me/'], ['Share on X', 'https://x.com/intent/post']]) {
    await a.context().route(`${site}**`, (r) => r.fulfill({ body: 'ok' }));
    const [popup] = await Promise.all([a.waitForEvent('popup'), a.getByRole('button', { name: button }).click()]);
    await popup.waitForURL(`${site}**`);
    expect(decodeURIComponent(popup.url())).toMatch(/SmartyCounty representing Nyeri.*\/r\/\w+/s);
    await popup.close();
  }

  await a.goto(app.url);
  await expect(a.locator('#home-counties')).toContainText('Nyeri');
  await expect(a.locator('#home-players')).toContainText('MathKing254');
  await a.waitForTimeout(400);
  await snap(a, 'home', true);
  await snap(a, 'home-top');
  await b.goto(app.url);
  await b.waitForTimeout(600);
  await snap(b, 'home-phone', true);
  expect([...a.problems, ...b.problems].filter((x) => !/net::ERR/.test(x))).toEqual([]);
});

test('every page opens, fits its screen and has no errors', async ({ browser }) => {
  const { rows: [{ slug }] } = await db.query("select slug from shareable_results where kind = 'match' limit 1");
  for (const width of [360, 768, 1280]) {
    const p = await visitor(browser, { viewport: { width, height: 800 }, colorScheme: 'light' });
    if (width === 768) await p.addInitScript(() => localStorage.setItem('sc.theme', 'light'));
    for (const path of ['/', '/how-to-play', '/leaderboards', '/leaderboards?period=week', '/category/mathematics', '/leaderboards/players', '/leaderboards/streaks', '/county/nyeri', '/u/MathKing254', `/r/${slug}`, '/join', '/privacy', '/terms', '/nothing-here']) {
      await p.goto(app.url + path);
      await p.waitForLoadState('networkidle');
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      expect(await p.evaluate(() => { const bar = document.querySelector('#bar').getBoundingClientRect(); return [...document.querySelectorAll('.bar-end > *')].every((x) => !x.offsetWidth || x.getBoundingClientRect().right <= bar.right); }), `top bar at ${width}`).toBe(true);
      expect(await p.locator('h1').count(), path).toBe(1);
      if (['/leaderboards', '/leaderboards/players', '/county/nyeri', '/u/MathKing254', '/'].includes(path) || path.startsWith('/r/')) await snap(p, `page-${width}-${path.replace(/\W+/g, '_')}`, path !== '/leaderboards');
    }
    expect(p.problems.filter((x) => !/404/.test(x))).toEqual([]);
    await p.context().close();
  }
});

test('an invited friend can join and play unranked', async ({ browser }) => {
  const a = await visitor(browser), b = await visitor(browser);
  await a.goto(app.url);
  await a.getByLabel('Your county').fill('Nak');
  await a.getByRole('option', { name: 'Nakuru' }).click();
  await a.getByRole('button', { name: 'Challenge a Friend' }).click();
  await a.getByLabel('Your profile link').fill('https://www.tiktok.com/@nakuru.star');
  await a.getByRole('button', { name: 'Create profile' }).click();
  await expect(a.getByRole('heading', { name: 'Waiting for your friend' })).toBeVisible();
  await snap(a, 'challenge');
  await b.goto(a.url());
  await b.getByRole('link', { name: 'Accept the challenge' }).click();
  await b.getByLabel('Your profile link').fill('https://www.instagram.com/lamu_legend');
  await b.getByLabel('Your county').fill('Lamu');
  await b.getByRole('option', { name: 'Lamu' }).click();
  await b.getByRole('button', { name: 'Create profile' }).click();
  await Promise.all([a, b].map((p) => expect(p.locator('.q')).toBeVisible({ timeout: 20000 })));
  await answer(a, true); await answer(b, false);
  await expect(a.locator('.mid')).toContainText('Question 2', { timeout: 10000 });
  await b.getByRole('button', { name: 'Leave match' }).click();
  await b.locator('dialog').getByRole('button', { name: 'Leave match' }).click();
  await expect(a.locator('.verdict')).toHaveText('Victory');
  await expect(a.locator('.page')).toContainText('Friendly matches do not change points');
});

test('My Stats and the admin dashboard work', async ({ browser }) => {
  const p = await visitor(browser, { viewport: { width: 1280, height: 900 } });
  const { rows: [u] } = await db.query("select auth_user_id as id from profiles where username = 'MathKing254'");
  await db.query("update auth.users set is_anonymous = false, email = 'admin@example.com' where id = $1", [u.id]);
  await db.query('insert into private.admins values ($1)', [u.id]);
  const access = await auth.sign(u.id, { is_anonymous: false, email: 'admin@example.com' });
  await p.addInitScript((t) => localStorage.setItem('sc.session', JSON.stringify({ access: t, refresh: 'x', until: Date.now() + 3e6 })), access);
  await p.goto(`${app.url}/me`);
  await expect(p.getByRole('heading', { name: 'MathKing254' })).toBeVisible();
  // Choosing a look: any animal or badge, but only trophies that have been earned.
  await p.locator('#look').getByRole('button', { name: 'Elephant' }).click();
  await p.locator('#look').getByRole('button', { name: 'Badge', exact: true }).click();
  await p.locator('#look').getByRole('button', { name: 'Content creator' }).click();
  await snap(p, 'me-badges');
  await p.locator('#look').getByRole('button', { name: 'Trophies' }).click();
  await p.locator('#look').getByRole('button', { name: 'Mathematics bronze' }).click();
  await expect(p.locator('#look-preview .art')).toHaveCount(3);
  await snap(p, 'me-trophies', true);
  await p.getByRole('button', { name: 'My statistics' }).click();
  for (const shape of ['Square', 'Wide', 'Tall']) {
    await p.locator('dialog').getByRole('button', { name: shape }).click();
    const [file] = await Promise.all([p.waitForEvent('download'), p.locator('dialog').getByRole('button', { name: 'Download JPG' }).click()]);
    if (shots) await file.saveAs(`${shots}/stats-${shape}.jpg`);
  }
  await p.locator('dialog').getByRole('button', { name: 'Close' }).click();
  if (shots) {
    const fs = await import('node:fs');
    const { rows: [r] } = await db.query("select slug from shareable_results where kind = 'match' and data->>'outcome' = 'win' limit 1");
    fs.writeFileSync(`${shots}/preview.png`, Buffer.from(await (await fetch(`${app.url}/og/${r.slug}.png`)).arrayBuffer()));
  }
  const cheat = await p.evaluate(async (t) => (await fetch('/api/me', { method: 'PATCH', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' }, body: JSON.stringify({ showcase: ['trophy/overall-champion'] }) })).status, access);
  expect(cheat).toBe(403);
  await p.goto(`${app.url}/u/MathKing254`);
  await expect(p.locator('.who .art')).toHaveCount(2);
  await expect(p.locator('.hem .shelf figure')).toHaveCount(1);
  await snap(p, 'profile', true);
  await p.goto(`${app.url}/me`);
  await p.getByLabel(/Show my social link/).check();
  await expect(p.locator('.toast')).toContainText('Saved');
  await snap(p, 'me', true);
  await p.getByRole('link', { name: 'Admin' }).click();
  for (const tab of ['Questions', 'Generated questions', 'Reports and appeals', 'Players', 'Matches', 'Settings', 'Audit log', 'Overview']) {
    await p.getByRole('button', { name: tab, exact: true }).click();
    await expect(p.locator('#panel .patch').first()).toBeVisible();
    await snap(p, `admin-${tab.replace(/\W/g, '')}`);
  }
  await p.getByRole('button', { name: 'Questions', exact: true }).click();
  await p.getByRole('button', { name: 'Edit' }).first().click();
  await p.getByLabel('Review status').last().selectOption('verified');
  await p.getByRole('button', { name: 'Save' }).click();
  await expect(p.locator('.tag.good').first()).toHaveText('Verified');
  expect(p.problems.filter((x) => !/403/.test(x))).toEqual([]);
});
