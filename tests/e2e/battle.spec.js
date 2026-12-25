// Two separate browsers find each other and play a whole match, the way two strangers would.
import { test, expect, devices } from '@playwright/test';
import { createDatabase, startAuth, startServer, startPaystack } from '../helpers/harness.js';

let db, auth, app, post;
const shots = process.env.SHOTS;
test.beforeAll(async () => {
  const made = await createDatabase();
  db = made.db;
  // Quiz night is always a few hours away, so the other tests count ordinary points.
  await db.query('update private.game_config set value = $1 where key = $2', [JSON.stringify(((Date.now() / 3600000) + 3 + 5) % 24), 'quiz_night_hour']);
  auth = await startAuth(db, 4201);
  post = await startPaystack(4202);
  app = await startServer({ port: 4200, databaseUrl: made.url, supabaseUrl: auth.base, env: { PAYSTACK_SECRET_KEY: 'sk_test_pretend', PAYSTACK_API_URL: post.url, RESEND_API_KEY: 'pretend', RESEND_API_URL: post.url, ADMIN_EMAILS: 'admin@example.com' } });
});
test.afterAll(async () => { await app?.stop(); auth?.close(); post?.close(); await db?.end(); });
const codeFor = (email) => /(\d{6}) is your/.exec(post.mail.filter((m) => m.to[0] === email).at(-1).subject)[1];
const latest = async (email) => { await expect.poll(() => post.mail.filter((m) => m.to[0] === email).length).toBeGreaterThan(0); await new Promise((r) => setTimeout(r, 400)); return codeFor(email); };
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
  // Playing starts at once, with a name and character picked for them.
  await page.getByRole('radio', { name: /Science/ }).click();
  await page.getByRole('button', { name: 'Play a Stranger' }).click();
  await expect(page.getByRole('heading', { name: 'Finding a Stranger' })).toBeVisible();
  await expect(page.locator('#who')).toContainText(/[A-Z][a-z]+\d{4}/);
  await page.getByRole('button', { name: 'Cancel' }).click();
  // Then they register with a name of their own.
  await page.goto(`${app.url}/join`);
  await page.getByLabel('Username').fill(handle);
  await page.locator('#reg-email').fill(`${handle.toLowerCase()}@example.com`);
}
async function enter(page, login) {
  await page.getByRole('radio', { name: 'Kitenge', exact: true }).last().click();
  await page.getByRole('button', { name: 'Make my profile' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  if (login) {
    await page.getByLabel('Code from the email').fill('00000x');
    await page.locator('form').getByRole('button', { name: 'Log in' }).click();
    await expect(page.locator('#toasts')).toContainText('whole code');
    await page.getByLabel('Code from the email').fill(await latest(`${login.toLowerCase()}@example.com`));
    await page.locator('form').getByRole('button', { name: 'Log in' }).click();
    await expect(page.locator('.dash-me')).toContainText(login);
    await expect(page.locator('.dash-banner')).toHaveClass(/banner-kitenge/);
    await page.goto(app.url);
  } else await page.getByRole('link', { name: 'Play while you wait' }).click();
  await page.getByRole('radio', { name: /Mathematics/ }).click();
  await page.getByRole('button', { name: 'Play a Stranger' }).click();
  await expect(page.locator('.finding, .versus').first()).toBeVisible(); // the second player is often matched at once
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
  await signUp(b, 'KisumuBrain', 'Kisumu');
  await enter(a, 'MathKing254');
  await snap(a, 'searching');
  await enter(b);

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
  // Fifteen points in maths wins a trophy, with its own little show.
  await expect(a.locator('.award')).toContainText('Mathematics bronze', { timeout: 8000 });
  await a.waitForTimeout(1500);
  await snap(a, 'award');
  await a.locator('.award').getByRole('button', { name: 'Keep going' }).click();
  await snap(a, 'result', true);
  await snap(b, 'result-phone', true);

  await a.getByRole('button', { name: 'Review Answers' }).click();
  await expect(a.locator('.review > li')).toHaveCount(5);

  // What to do next comes straight after the score.
  await expect(a.locator('.next-up button').first()).toContainText('Play Another Game');
  await expect(a.locator('.near')).toContainText('to win this trophy');
  await expect(a.locator('#today')).toContainText('Win 3 ranked matches');
  await snap(a, 'result-next', true);
  for (const button of ['Download Match Card', 'Download Winning Streak']) {
    await a.getByRole('button', { name: button }).click();
    const box = a.locator('dialog');
    for (const back of ['Green', 'Black']) {
      await box.getByRole('button', { name: back }).click();
      for (const shape of ['Square', 'Wide', 'Tall']) {
        await box.getByRole('button', { name: shape }).click();
        await expect(box.getByRole('button', { name: 'Download JPG' })).toBeEnabled();
        const [file] = await Promise.all([a.waitForEvent('download'), box.getByRole('button', { name: 'Download JPG' }).click()]);
        expect(file.suggestedFilename()).toMatch(/^countybattle-(match|streak)-(square|x|story)\.jpg$/);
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
    expect(decodeURIComponent(popup.url())).toMatch(/County Battle representing Nyeri.*\/r\/\w+/s);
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
  expect([...a.problems, ...b.problems].filter((x) => !/net::ERR|403/.test(x))).toEqual([]);
});

test('every page opens, fits its screen and has no errors', async ({ browser }) => {
  const { rows: [{ slug }] } = await db.query("select slug from shareable_results where kind = 'match' limit 1");
  for (const width of [360, 768, 1280]) {
    const p = await visitor(browser, { viewport: { width, height: 800 }, colorScheme: 'light' });
    if (width === 768) await p.addInitScript(() => localStorage.setItem('sc.theme', 'light'));
    for (const path of ['/', '/how-to-play', '/leaderboards', '/leaderboards?period=week', '/category/mathematics', '/leaderboards/players', '/leaderboards/streaks', '/county/nyeri', '/u/MathKing254', `/r/${slug}`, '/join', '/donate', '/brand', '/privacy', '/terms', '/nothing-here']) {
      await p.goto(app.url + path);
      await p.waitForLoadState('networkidle');
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      expect(await p.evaluate(() => { const bar = document.querySelector('#bar').getBoundingClientRect(); return [...document.querySelectorAll('.bar-end > *')].every((x) => !x.offsetWidth || x.getBoundingClientRect().right <= bar.right); }), `top bar at ${width}`).toBe(true);
      expect(await p.locator('h1').count(), path).toBe(1);
      if (['/leaderboards', '/leaderboards/players', '/county/nyeri', '/u/MathKing254', '/'].includes(path) || path === '/brand' || path.startsWith('/r/')) await snap(p, `page-${width}-${path.replace(/\W+/g, '_')}`, path !== '/leaderboards');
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
  await a.getByRole('button', { name: 'Play with a Friend' }).click();
  await expect(a.getByRole('heading', { name: 'Send this link to a friend' })).toBeVisible();
  await snap(a, 'challenge');
  expect(await (await fetch(a.url())).text()).toContain('from Nakuru has challenged you');
  await expect(a.locator('#link')).toContainText('/c/');
  const link = a.url();
  await a.goto('about:blank'); // off to WhatsApp to send it
  await b.goto(link); // opening the link is enough, only the county is asked
  await b.getByLabel('Your county').selectOption({ label: 'Lamu' });
  await b.getByRole('button', { name: 'Start playing' }).click();
  await expect(b.locator('#wait-note')).toContainText('not on County Battle right now');
  await expect(b.getByRole('button', { name: /WhatsApp/ })).toHaveCount(0);
  await snap(b, 'friend-waiting');
  await a.goto(`${app.url}/leaderboards`); // back, on any page: the pop-up is there
  await expect(a.locator('dialog')).toContainText('accepted your challenge');
  await a.waitForTimeout(500);
  await snap(a, 'friend-here');
  await a.getByRole('button', { name: 'Accept and play' }).click();
  await Promise.all([a, b].map((p) => expect(p.locator('.q')).toBeVisible({ timeout: 20000 })));
  await answer(a, true); await answer(b, false);
  await expect(a.locator('.mid')).toContainText('Question 2', { timeout: 10000 });
  await b.getByRole('button', { name: 'Leave match' }).click();
  await b.locator('dialog').getByRole('button', { name: 'Leave match' }).click();
  await expect(a.locator('.verdict')).toHaveText('Victory');
  await expect(a.locator('.page')).toContainText('Friendly matches do not change points');
  // A second friendly match, straight from the result page.
  await a.getByRole('button', { name: 'Play with a Friend' }).click();
  await expect(a.getByRole('heading', { name: 'Send this link to a friend' })).toBeVisible();
  await b.goto(a.url());
  await a.getByRole('button', { name: 'Accept and play' }).click();
  await Promise.all([a, b].map((p) => expect(p.locator('.versus')).toBeVisible({ timeout: 15000 })));
});

test('daily quiz, account menu and rankings', async ({ browser }) => {
  const p = await visitor(browser, { viewport: { width: 1280, height: 900 } });
  await p.goto(`${app.url}/daily`);
  await snap(p, 'daily-new', true);
  await p.getByRole('button', { name: "Start today's quiz" }).click();
  await p.locator('dialog select').selectOption({ label: 'Nakuru' });
  await p.getByRole('button', { name: 'Start playing' }).click();
  for (let i = 0; i < 5; i++) {
    await expect(p.locator('.solo')).toContainText(`Question ${i + 1} of 5`, { timeout: 15000 });
    if (i === 1) await snap(p, 'daily-question');
    await p.locator('.answer').first().click();
  }
  await expect(p.getByRole('button', { name: 'Share on WhatsApp' })).toBeVisible({ timeout: 15000 });
  await snap(p, 'daily-done', true);
  await p.locator('#who').hover();
  await expect(p.locator('#who-menu')).toContainText('My dashboard');
  await expect(p.locator('#who-menu')).toContainText('My profile');
  await snap(p, 'who-menu');
  for (const [path, name] of [['/leaderboards', 'counties'], ['/leaderboards/players', 'players'], ['/leaderboards/hall-of-fame', 'fame'], ['/', 'home']]) {
    for (const width of [1280, 390]) {
      await p.setViewportSize({ width, height: 900 });
      await p.goto(app.url + path);
      await p.waitForTimeout(900);
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), path + width).toBeLessThanOrEqual(0);
      await snap(p, `rank-${name}-${width}`, true);
    }
  }
  // Rankings as pictures: one page, then all pages in one file, in every shape.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${app.url}/leaderboards`);
  await expect(p.locator('.pager')).toContainText('Page 1 of 5');
  await p.getByRole('button', { name: 'Download JPG' }).click();
  const box = p.locator('dialog');
  for (const [name, count] of [['Square', 6], ['Tall', 3], ['Wide', 5], ['Short wide', 6], ['Pin', 4], ['Round', 10], ['Portrait', 5]]) {
    await box.locator('.shapes button', { has: p.locator('b', { hasText: new RegExp(`^${name}$`) }) }).click();
    await expect(box.locator('#rank-pages')).toContainText(`Page 1 of ${count}`);
    await expect(box.getByRole('button', { name: 'Download this page' })).toBeEnabled({ timeout: 15000 });
    const [one] = await Promise.all([p.waitForEvent('download'), box.getByRole('button', { name: 'Download this page' }).click()]);
    expect(one.suggestedFilename()).toMatch(/^countybattle-counties-\w+-01\.jpg$/);
    if (shots) await one.saveAs(`${shots}/ranks-${name.replace(' ', '')}.jpg`);
  }
  await snap(p, 'rank-dialog');
  const [all] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), box.getByRole('button', { name: 'Download all pages' }).click()]);
  expect(all.suggestedFilename()).toBe('countybattle-counties-portrait.zip');
  await all.saveAs('/tmp/ranks.zip');
  expect(p.problems).toEqual([]);
  await p.context().close();
});

test('with nobody free, a guest practises against the computer', async ({ browser }) => {
  const p = await visitor(browser, { ...devices['Pixel 5'] });
  await p.goto(app.url);
  await p.getByLabel('Your county').fill('Kwale');
  await p.getByRole('option', { name: 'Kwale' }).click();
  await p.getByRole('button', { name: 'Play a Stranger' }).click();
  await expect(p.locator('.versus')).toContainText('Computer player', { timeout: 15000 });
  await p.waitForTimeout(900);
  await snap(p, 'practice-versus');
  for (let i = 0; i < 5; i++) {
    await expect(p.locator('.mid')).toContainText(`Question ${i + 1} of 5`, { timeout: 20000 });
    if (i === 0) {
      await expect(p.locator('.secs')).toHaveClass(/low/, { timeout: 30000 });
      await expect(p.locator('.secs')).toHaveText('2');
      expect(await p.evaluate(() => { const b = document.querySelector('.bar'), t = document.querySelector('.timer i'); return [Math.round(b.getBoundingClientRect().width) === b.offsetWidth, t.getBoundingClientRect().width < t.offsetWidth / 3]; })).toEqual([true, true]);
      await snap(p, 'practice-battle');
    }
    await p.locator('.answer').first().click();
  }
  await expect(p.locator('.verdict')).toBeVisible({ timeout: 20000 });
  await expect(p.locator('.page')).toContainText('no points were counted');
  await expect(p.getByRole('button', { name: 'Report Player' })).toHaveCount(0);
  await snap(p, 'practice-result', true);
  await p.getByRole('button', { name: 'Download Match Card' }).click();
  await expect(p.locator('dialog').getByRole('button', { name: 'Download JPG' })).toBeEnabled({ timeout: 15000 });
  const [card] = await Promise.all([p.waitForEvent('download'), p.locator('dialog').getByRole('button', { name: 'Download JPG' }).click()]);
  if (shots) await card.saveAs(`${shots}/practice-card.jpg`);
  await p.locator('dialog').getByRole('button', { name: 'Close' }).click();
  await p.getByRole('button', { name: 'Play Another Game' }).click();
  await expect(p.locator('.versus')).toContainText('Computer player', { timeout: 15000 });
  expect(p.problems.filter((x) => !/net::ERR|403/.test(x))).toEqual([]);
  await p.context().close();
});

test('two guests who picked different quizzes still find each other, without logging in', async ({ browser }) => {
  const a = await visitor(browser, { ...devices['Pixel 5'] }), b = await visitor(browser);
  for (const [p, county, quiz] of [[a, 'Kwale', /Geography/], [b, 'Embu', /Technology/]]) {
    await p.goto(app.url);
    await p.getByLabel('Your county').fill(county);
    await p.getByRole('option', { name: county }).click();
    await p.getByRole('radio', { name: quiz }).click();
    await p.getByRole('button', { name: 'Play a Stranger' }).click();
    if (p === a) await expect(p.getByRole('heading', { name: 'Finding a Stranger' })).toBeVisible();
  }
  await snap(a, 'searching-phone');
  await Promise.all([a, b].map((p) => expect(p.locator('.q')).toBeVisible({ timeout: 30000 })));
  expect(await a.locator('.q').innerText()).toBe(await b.locator('.q').innerText());
  await a.context().close(); await b.context().close();
});

test('Follow opens social media, and friends are a private list', async ({ browser }) => {
  const p = await visitor(browser, { ...devices['Pixel 5'] });
  const { rows: [u] } = await db.query("update profiles set show_social = true where username = 'MathKing254' returning id");
  await db.query("insert into social_accounts (profile_id, platform, handle, url) values ($1,'tiktok','mathking','https://www.tiktok.com/@mathking')", [u.id]);
  await p.goto(`${app.url}/u/MathKing254`);
  const follow = p.getByRole('link', { name: 'Follow on TikTok' });
  await expect(follow).toHaveAttribute('href', 'https://www.tiktok.com/@mathking');
  await expect(follow).toHaveAttribute('target', '_blank');
  await db.query("insert into social_accounts (profile_id, platform, handle, url) values ($1,'x','mathking','https://x.com/mathking')", [u.id]);
  await p.reload();
  await p.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(p.locator('dialog a')).toHaveCount(2);
  await p.locator('dialog').getByRole('button', { name: 'Close' }).click();
  expect(await p.locator('main').innerText()).not.toMatch(/follower/i);
  await p.getByRole('button', { name: 'Add friend' }).click();
  await p.getByLabel('Your county').selectOption({ label: 'Lamu' });
  await p.getByRole('button', { name: 'Start playing' }).click();
  await expect(p.getByRole('button', { name: 'Remove friend' })).toBeVisible();
  await snap(p, 'player-phone', true);
  await p.goto(`${app.url}/me`);
  await p.getByRole('button', { name: 'Friends' }).click();
  await expect(p.locator('.friends')).toContainText('MathKing254');
  await expect(p.locator('.friends')).toContainText('15');
  await p.getByLabel('Username').fill('nobody-here');
  await p.getByRole('button', { name: 'Add friend' }).click();
  await expect(p.locator('#toasts')).toContainText('could not find that player');
  await snap(p, 'friends-phone');
  await p.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(p.locator('.empty')).toBeVisible();
  await db.query('delete from social_accounts where profile_id = $1', [u.id]); // leaves the profile as the next test expects it
  await p.context().close();
});

test('music and game sounds can be muted apart and together, and stay that way', async ({ browser }) => {
  const p = await visitor(browser, { ...devices['Pixel 5'] });
  await p.goto(app.url);
  const music = p.locator('#links [data-act=music]'), fx = p.locator('#links [data-act=fx]');
  await p.getByRole('button', { name: 'Menu' }).click();
  await snap(p, 'menu-sound');
  await music.click();
  await expect(music).toHaveAttribute('aria-checked', 'false');
  await expect(fx).toHaveAttribute('aria-checked', 'true');
  await p.reload();
  await expect(music).toHaveAttribute('aria-checked', 'false');
  await p.getByRole('button', { name: 'Mute all sound' }).click();
  await expect(fx).toHaveAttribute('aria-checked', 'false');
  await p.getByRole('button', { name: 'Turn sound on' }).click(); // brings back only what was on
  await expect(fx).toHaveAttribute('aria-checked', 'true');
  await expect(music).toHaveAttribute('aria-checked', 'false');
  await p.context().close();
});

test('My Stats and the admin dashboard work', async ({ browser }) => {
  const p = await visitor(browser, { viewport: { width: 1280, height: 900 } });
  // MathKing254 logs in on another computer. Any code from the email works for them there too.
  await p.goto(`${app.url}/join`);
  await p.locator('#email').fill('mathking254@example.com');
  await p.getByRole('button', { name: 'Send code' }).click();
  await p.getByLabel('Code from the email').fill(await latest('mathking254@example.com'));
  await p.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(p.locator('.dash-me')).toContainText('MathKing254');
  await p.goto(`${app.url}/me`);
  await expect(p.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(p.locator('.stat.main .stat-value')).toContainText('15');
  await p.locator('.bar-hit.latest').hover();
  await expect(p.locator('.chart-tip')).toContainText('15 points');
  await snap(p, 'dash', true);
  const open = (name) => p.locator('.dash-nav').getByRole('button', { name }).click();
  await p.setViewportSize({ width: 390, height: 844 });
  for (const [t, file] of [['Overview', 'overview'], ['My character', 'look'], ['Trophies', 'trophies'], ['Matches', 'matches'], ['Share cards', 'cards'], ['Links', 'links'], ['Settings', 'settings']]) { await open(t); await p.waitForTimeout(500); expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), t).toBeLessThanOrEqual(0); await snap(p, `phone-dash-${file}`, true); }
  await open('Matches');
  await p.locator('#history').getByRole('button', { name: 'Download' }).first().click();
  await expect(p.locator('dialog').getByRole('button', { name: 'Download JPG' })).toBeEnabled({ timeout: 15000 });
  await p.locator('dialog').getByRole('button', { name: 'Close' }).click();
  await open('Overview'); await snap(p, 'phone-dash-top');
  await p.setViewportSize({ width: 1280, height: 900 });
  await open('My character');
  // Choosing a look: any clothes or badge, but only trophies that have been earned.
  await p.locator('#look').getByRole('button', { name: 'Dress your character' }).click();
  const closet = p.locator('dialog');
  await snap(p, 'dress-characters');
  await closet.getByRole('button', { name: 'Leso lady' }).click();
  for (const [tab, piece] of [['Top', 'Maasai shuka'], ['Hair', 'Box braids'], ['Neck', 'Beaded collar'], ['Headwear', 'None'], ['Holding', 'Football']]) {
    await closet.getByRole('button', { name: tab, exact: true }).click();
    await closet.locator('[data-items]').getByRole('button', { name: piece, exact: true }).click();
    if (tab === 'Top') await snap(p, 'dress-top');
  }
  await snap(p, 'dress-done');
  await closet.getByRole('button', { name: 'Use this look' }).click();
  await expect(p.locator('#look-preview .figure')).toHaveAttribute('src', '/avatar/238050101002.webp');
  await p.locator('#look').getByRole('button', { name: 'Badge', exact: true }).click();
  await p.locator('#look').getByRole('button', { name: 'Content creator' }).click();
  await expect(p.locator('.award')).toContainText('Content creator');
  await p.locator('.award').getByRole('button', { name: 'Keep going' }).click();
  await snap(p, 'me-badges');
  await p.locator('#look').getByRole('button', { name: 'Trophies' }).click();
  await p.locator('#look').getByRole('button', { name: 'Mathematics bronze' }).click();
  await expect(p.locator('#look-preview .art')).toHaveCount(3);
  await snap(p, 'me-trophies', true);
  await open('Share cards');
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
  const access = await p.evaluate(() => JSON.parse(localStorage.getItem('sc.account')));
  const cheat = await p.evaluate(async (t) => (await fetch('/api/me', { method: 'PATCH', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' }, body: JSON.stringify({ showcase: ['trophy/overall-champion'] }) })).status, access);
  expect(cheat).toBe(403);
  await p.goto(`${app.url}/u/MathKing254`);
  await expect(p.locator('.who .art')).toHaveCount(2);
  await expect(p.locator('.hem .shelf figure')).toHaveCount(1);
  await p.goto(`${app.url}/me`);
  await open('Links');
  for (const url of ['https://x.com/MathKing254', 'https://www.instagram.com/mathking', 'https://youtube.com/@mathking']) { await p.getByLabel('Link to your page').fill(url); await p.getByRole('button', { name: 'Add link' }).click(); await expect(p.getByLabel('Link to your page')).toHaveValue(''); }
  await expect(p.locator('#links-box .follow-btn')).toHaveCount(3);
  await db.query("update profiles set website = 'https://www.mathking.co.ke', website_paid_at = now() where username = 'MathKing254'");
  await p.goto(`${app.url}/u/MathKing254`);
  await expect(p.getByRole('link', { name: 'Follow MathKing254 on Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/mathking/');
  await expect(p.getByRole('link', { name: 'mathking.co.ke' })).toHaveAttribute('href', 'https://www.mathking.co.ke');
  await snap(p, 'profile', true);
  await p.goto(`${app.url}/me`);
  await snap(p, 'me', true);
  expect(await p.locator('a[href*="/admin"], .dash-nav :text("Admin")').count()).toBe(0);
  // The dashboard has its own door, and a player's login does not open it.
  await p.goto(`${app.url}/admin`);
  await p.getByLabel('Email').fill('player@example.com');
  await p.getByRole('button', { name: 'Send code' }).click();
  await expect(p.locator('main')).toContainText('You are not an admin');
  await snap(p, 'admin-refused');
  await p.getByLabel('Email').fill('admin@example.com');
  await snap(p, 'admin-login');
  await p.getByRole('button', { name: 'Send code' }).click();
  await p.getByLabel('Code from the email').fill(await latest('admin@example.com'));
  await p.locator('form').getByRole('button', { name: 'Log in' }).click();
  await expect(p.getByRole('heading', { name: 'Overview' })).toBeVisible();
  for (const tab of ['Questions', 'Generated questions', 'Reports and appeals', 'Players', 'Matches', 'Payments', 'Settings', 'Audit log', 'Overview']) {
    await open(tab === 'Questions' ? /^Questions/ : tab);
    await expect(p.locator('#panel .patch').first()).toBeVisible();
    await snap(p, `admin-${tab.replace(/\W/g, '')}`, true);
    await p.setViewportSize({ width: 390, height: 844 });
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), tab).toBeLessThanOrEqual(0);
    await snap(p, `phone-admin-${tab.replace(/\W/g, '')}`, true);
    await p.setViewportSize({ width: 1280, height: 900 });
  }
  await open(/^Questions/);
  await p.getByRole('button', { name: 'Edit' }).first().click();
  await p.getByLabel('Review status').last().selectOption('verified');
  await p.getByRole('button', { name: 'Save' }).click();
  await expect(p.locator('.tag.good').first()).toHaveText('Verified');
  expect(p.problems.filter((x) => !/403/.test(x))).toEqual([]);
});

test('flags and country shapes show a picture', async ({ browser }) => {
  for (const [name, shot] of [['Flags', 'q-flag'], ['Country Shapes', 'q-shape'], ['Capitals', 'q-capital']]) {
    const p = await visitor(browser, { ...devices['Pixel 5'] });
    await p.goto(app.url);
    { await p.getByLabel('Your county').fill('Kwale'); await p.getByRole('option', { name: 'Kwale' }).click(); }
    await p.getByRole('radio', { name }).click();
    if (shot === 'q-flag') await snap(p, 'home-pick', true);
    await p.getByRole('button', { name: 'Play a Stranger' }).click();
    await expect(p.locator('.mid')).toContainText('Question 1 of 5', { timeout: 25000 });
    await expect(p.locator('.answer').first()).toBeVisible();
    if (shot !== 'q-capital') await expect.poll(() => p.locator('.q-pic').evaluate((e) => (e.matches('img') ? e : e.querySelector('img')).naturalWidth)).toBeGreaterThan(100);
    await expect(p.locator('.answer').last()).toBeInViewport({ ratio: 1 }); // every answer fits on a phone
    await p.waitForTimeout(600); await snap(p, shot);
    expect(p.problems).toEqual([]);
    await p.context().close();
  }
});

test('a question fits every screen, with every quick message in view', async ({ browser }) => {
  for (const [quiz, thing] of [['Flags', '.q-pic img'], ['History', '.q']]) {
  const p = await visitor(browser, { ...devices['Pixel 5'] });
  await p.goto(app.url);
  await p.getByLabel('Your county').fill('Kwale'); await p.getByRole('option', { name: 'Kwale' }).click();
  await p.getByRole('radio', { name: quiz }).click();
  await p.getByRole('button', { name: 'Play a Stranger' }).click();
  await expect(p.locator(`.battle ${thing}`)).toBeVisible({ timeout: 25000 });
  const seen = [];
  // The longest names and events the engine can come up with.
  await p.evaluate((quiz) => {
    const long = quiz === 'Flags' ? ['United Arab Emirates', 'Dominican Republic', 'Bosnia and Herzegovina', 'Trinidad and Tobago'] : ['The East Africa Protectorate is declared', 'Wangari Maathai wins the Nobel Peace Prize', 'Eliud Mathu joins the Legislative Council', 'The first Lancaster House conference'];
    if (quiz !== 'Flags') document.querySelector('.q').textContent = 'Which of these countries became independent first?';
    document.querySelector('.answers').classList.add('wordy');
    document.querySelectorAll('.answer').forEach((b, i) => { b.children[1].textContent = long[i]; });
  }, quiz);
  for (const [w, h] of [[320, 568], [360, 560], [360, 640], [375, 667], [390, 664], [412, 915], [430, 932], [600, 960], [768, 1024], [1024, 768], [1366, 650], [1920, 1080], [740, 360], [844, 390]]) {
    await p.setViewportSize({ width: w, height: h });
    seen.push(await p.evaluate(({ w, h }) => {
      const boxes = [...document.querySelectorAll('.answer, .react button, .q-pic img, .side, .side .county')].map((e) => e.getBoundingClientRect());
      const low = (s) => Math.round(Math.max(...[...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect().bottom)));
      return { size: `${w}x${h}`, flag: Math.round((document.querySelector('.q-pic img') ?? document.querySelector('.q')).getBoundingClientRect().width), answers: low('.answer') <= h, messages: low('.react button') <= h, quit: low('.quit') - h, sides: boxes.every((b) => b.left >= 0 && b.right <= w), scroll: document.documentElement.scrollWidth <= w };
    }, { w, h }));
    await snap(p, `fit-${quiz}-${w}x${h}`);
  }
  console.log(seen.map((s) => JSON.stringify(s)).join('\n'));
  for (const s of seen) expect(s, s.size).toMatchObject({ answers: true, messages: true, sides: true, scroll: true });
  await p.waitForSelector('.answers.shown', { timeout: 20000 }); await p.setViewportSize({ width: 390, height: 664 }); await snap(p, `fit-${quiz}-reveal`);
  await p.context().close();
  }
});

test('the dashboard opens at once, even while the server is slow', async ({ browser }) => {
  const p = await visitor(browser, { ...devices['Pixel 5'] });
  await p.goto(app.url);
  await p.getByLabel('Your county').fill('Kwale'); await p.getByRole('option', { name: 'Kwale' }).click();
  await p.getByRole('button', { name: 'Play a Stranger' }).click();
  await expect(p.locator('.mid')).toContainText('Question 1 of 5', { timeout: 25000 });
  await p.getByRole('button', { name: 'Leave match' }).click();
  await p.locator('dialog button.danger, dialog button.primary').first().click().catch(() => {});
  await p.waitForTimeout(800);
  await p.goto(`${app.url}/me`);
  await expect(p.locator('#panel')).toContainText('My points');
  const name = await p.locator('.dash-me b').textContent();
  await p.goto(`${app.url}/u/${name}`);
  await expect(p.getByRole('link', { name: 'Edit my profile' })).toBeVisible();
  await p.route('**/api/me*', async (r) => { await new Promise((f) => setTimeout(f, 3000)); await r.continue().catch(() => {}); });
  await p.route('**/api/me/**', async (r) => { await new Promise((f) => setTimeout(f, 3000)); await r.continue().catch(() => {}); });
  const ms = () => p.evaluate(() => new Promise((done) => { const t = performance.now(); [...document.querySelectorAll('a')].find((a) => a.textContent === 'Edit my profile').click(); const look = () => (document.querySelector('#panel')?.textContent.includes('My points') ? done(performance.now() - t) : requestAnimationFrame(look)); look(); }));
  const took = await ms();
  console.log('dashboard opened in', Math.round(took), 'ms');
  expect(took).toBeLessThan(400);
  // A change made while the fresh copy is still loading is not undone by it.
  await p.unroute('**/api/me*');
  await p.getByRole('button', { name: 'Settings' }).first().click();
  await p.getByLabel('Username').fill('HarakaTena');
  await p.locator('[data-submit=rename] button').click();
  await expect(p.locator('.dash-me b')).toHaveText('HarakaTena', { timeout: 15000 });
  await p.waitForTimeout(3500);
  await expect(p.locator('.dash-me b')).toHaveText('HarakaTena');
  expect(p.problems).toEqual([]);
  await p.context().close();
});

test('quiz night shows on the home page, and reminders are asked for only on a tap', async ({ browser }) => {
  const p = await visitor(browser, { ...devices['Pixel 5'] });
  await p.addInitScript(() => {
    const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-device-1234', toJSON: () => ({ endpoint: sub.endpoint, keys: { p256dh: btoa(String.fromCharCode(4, ...new Uint8Array(64))).replace(/=/g, ''), auth: 'AAAAAAAAAAAAAAAAAAAAAA' } }), unsubscribe: async () => { window.sub = null; return true; } };
    window.asked = 0; window.sub = null;
    Object.defineProperty(Notification, 'permission', { get: () => (window.asked ? 'granted' : 'default') });
    Notification.requestPermission = async () => { window.asked++; return 'granted'; };
    PushManager.prototype.getSubscription = async () => window.sub;
    PushManager.prototype.subscribe = async () => (window.sub = sub);
  });
  await p.goto(app.url);
  await expect(p.locator('.night')).toContainText('Double points');
  await expect(p.locator('#remind')).toHaveCount(0); // nobody is asked before they have played
  await p.getByLabel('Your county').fill('Kwale'); await p.getByRole('option', { name: 'Kwale' }).click();
  await p.getByRole('button', { name: 'Play a Stranger' }).click();
  await expect(p.locator('.mid')).toContainText('Question 1 of 5', { timeout: 25000 });
  await p.getByRole('button', { name: 'Leave match' }).click();
  await p.locator('dialog button.danger, dialog button.primary').first().click();
  await expect(p.locator('#remind')).toBeVisible({ timeout: 10000 });
  await p.goto(app.url);
  await snap(p, 'home-night', true);
  expect(await p.evaluate(() => window.asked)).toBe(0);
  await p.getByRole('button', { name: 'Remind me' }).click();
  await expect(p.locator('#toasts')).toContainText('Reminders are on.');
  await expect(p.locator('#remind')).toHaveCount(0);
  expect((await db.query('select evening, county from private.push_subscriptions')).rows).toEqual([{ evening: true, county: true }]);
  await p.goto(`${app.url}/me`);
  await p.getByRole('button', { name: 'Settings' }).first().click();
  await expect(p.getByLabel('Quiz night')).toBeChecked();
  await snap(p, 'settings-remind', true);
  await p.context().close();
});
