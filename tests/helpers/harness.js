// Starts the real server against a throwaway Postgres database and a stand-in for Supabase Auth.
// TEST_DATABASE_URL must point at a local Postgres whose user can create databases.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { WebSocket } from 'ws';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';

pg.types.setTypeParser(20, Number);
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:5433/postgres';
const sql = (p) => readFile(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function createDatabase() {
  const name = 'sc_' + randomUUID().replace(/-/g, '').slice(0, 12);
  const admin = new pg.Client(ADMIN_URL);
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = ADMIN_URL.replace(/\/[^/]*$/, `/${name}`);
  const db = new pg.Pool({ connectionString: url });
  await db.query(await sql('tests/helpers/supabase-stub.sql'));
  for (const f of (await readdir(new URL('../../supabase/migrations/', import.meta.url))).sort()) await db.query(await sql(`supabase/migrations/${f}`));
  await db.query('select private.import_questions($1)', [JSON.stringify(sampleQuestions())]);
  return { url, db };
}
// Made-up questions, so the real bank never has to be in the repository.
function sampleQuestions() {
  const out = [];
  for (const category of ['general', 'technology', 'science', 'geography', 'football']) for (const difficulty of ['easy', 'medium', 'hard', 'expert']) for (let i = 0; i < 6; i++) {
    out.push({ category, difficulty, text: `Sample ${category} ${difficulty} question ${i}`, options: ['Right', 'Wrong one', 'Wrong two', 'Wrong three'], correct: 0, explanation: 'Because this is a test.' });
  }
  return out;
}

export async function startAuth(db, port) {
  const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'ES256', use: 'sig' };
  const base = `http://localhost:${port}`;
  const sign = (id, extra = {}) => new SignJWT({ is_anonymous: true, role: 'authenticated', ...extra }).setProtectedHeader({ alg: 'ES256', kid: 'test' }).setSubject(id).setIssuer(`${base}/auth/v1`).setAudience('authenticated').setIssuedAt().setExpirationTime('1h').sign(privateKey);
  const newUser = async () => { const id = randomUUID(); await db.query('insert into auth.users (id) values ($1)', [id]); return id; };
  const people = new Map(); // email -> user id
  const server = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', '*');
    res.setHeader('access-control-allow-methods', '*');
    if (req.method === 'OPTIONS') return res.end();
    res.setHeader('content-type', 'application/json');
    if (req.url.endsWith('/jwks.json')) return res.end(JSON.stringify({ keys: [jwk] }));
    if (req.url.startsWith('/auth/v1/otp')) return res.end('{}'); // an email with a code would be sent here
    if (req.url.startsWith('/auth/v1/verify')) {
      let raw = ''; for await (const c of req) raw += c;
      const { email, token } = JSON.parse(raw);
      if (token !== '123456') { res.statusCode = 403; return res.end('{"error_code":"otp_expired"}'); }
      if (!people.has(email)) people.set(email, await newUser());
      const id = people.get(email);
      return res.end(JSON.stringify({ access_token: await sign(id, { is_anonymous: false, email }), refresh_token: 'r-' + id, expires_in: 3600 }));
    }
    res.statusCode = 404;
    return res.end('{}');
  });
  await new Promise((r) => server.listen(port, r));
  return { base, sign, newUser, close: () => server.close() };
}

export async function startServer({ port, databaseUrl, supabaseUrl, env = {} }) {
  const child = spawn('node', ['--max-old-space-size=160', '--max-semi-space-size=2', 'server/index.js'], { env: { ...process.env, NODE_ENV: 'test', PORT: port, PUBLIC_URL: `http://localhost:${port}`, DATABASE_URL: databaseUrl, DATABASE_SSL: 'off', SUPABASE_URL: supabaseUrl, SUPABASE_PUBLISHABLE_KEY: 'test-key', HASH_SECRET: 'test', TRUST_PROXY: '1', SHUTDOWN_GRACE_MS: '0', ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { child.stdout.on('data', (d) => /is running/.test(d) && ok()); child.on('exit', (c) => no(new Error(`server stopped with code ${c}`))); });
  return { url: `http://localhost:${port}`, stop: () => new Promise((r) => { child.removeAllListeners('exit'); child.on('exit', r); child.kill('SIGTERM'); }) };
}

// Stands in for Paystack. Orders stay unpaid until a test calls pay().
export async function startPaystack(port) {
  const orders = new Map(), mail = [];
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/emails') { let raw = ''; for await (const c of req) raw += c; mail.push(JSON.parse(raw)); return res.end('{"id":"1"}'); } // Resend
    if (req.headers.authorization !== 'Bearer sk_test_pretend') { res.statusCode = 401; return res.end('{"status":false,"message":"Invalid key"}'); }
    if (req.url === '/transaction/initialize') {
      let raw = ''; for await (const c of req) raw += c;
      const o = JSON.parse(raw); orders.set(o.reference, { ...o, status: 'ongoing' });
      return res.end(JSON.stringify({ status: true, data: { authorization_url: `http://localhost:${port}/pay/${o.reference}`, reference: o.reference } }));
    }
    const o = orders.get(req.url.split('/').pop());
    if (!o) { res.statusCode = 404; return res.end('{"status":false,"message":"Not found"}'); }
    return res.end(JSON.stringify({ status: true, data: { reference: o.reference, status: o.status, amount: o.amount, currency: o.currency, channel: 'mobile_money', customer: { email: o.email } } }));
  });
  await new Promise((r) => server.listen(port, r));
  return { orders, mail, url: `http://localhost:${port}`, close: () => server.close() };
}

// A player with no browser: signs up, connects and plays by rule.
export async function makePlayer(app, auth, { name, countyId, token, ip = '10.0.0.' + Math.floor(Math.random() * 250) }) {
  const id = token ? null : await auth.newUser();
  token ??= await auth.sign(id);
  const call = async (path, { method = 'GET', body, as = token } = {}) => {
    const r = await fetch(`${app.url}/api/${path}`, { method, headers: { 'x-forwarded-for': ip, ...(as && { authorization: `Bearer ${as}` }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  if (id) {
    const r = await call('profile', { method: 'POST', body: { username: name, countyId } });
    if (r.status !== 200) throw new Error(`profile: ${JSON.stringify(r)}`);
    name = r.data.username;
    var profileId = r.data.id;
  }
  const p = { name, token, userId: id, profileId, call, log: [], waiters: [] };
  p.connect = (opts = {}) => new Promise((ok, no) => {
    const ws = p.ws = new WebSocket(app.url.replace('http', 'ws') + '/ws', { origin: opts.origin ?? app.url, headers: { 'x-forwarded-for': ip, 'user-agent': 'test-' + name } });
    ws.on('error', no);
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      p.log.push(m);
      if (m.t === 'ready') ok(p);
      if (m.t === 'matched') p.send({ t: 'im_ready' });
      p.waiters = p.waiters.filter((w) => !(w.test(m) && (w.ok(m), true)));
    });
    ws.on('open', () => p.send({ t: 'auth', token: opts.token ?? p.token }));
  });
  p.send = (m) => p.ws.send(JSON.stringify(m));
  p.wait = (t, test = () => true, ms = 140000) => new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error(`${p.name} never received "${t}". Last: ${JSON.stringify(p.log.slice(-4))}`)), ms);
    p.waiters.push({ test: (m) => m.t === t && test(m), ok: (m) => { clearTimeout(timer); ok(m); } });
  });
  p.queue = (category = 'math', difficulty = 'standard') => p.send({ t: 'queue', category, difficulty });
  await p.connect();
  return p;
}

// Plays a match to the end. plan[i] says whether player i gets question q right, wrong or leaves it blank.
export async function playMatch(db, pair, plan, start) {
  const results = pair.map((p) => p.wait('result'));
  const onQuestion = async (i, m) => {
    const want = plan[i](m.index);
    if (want === 'blank') return;
    const { rows: [q] } = await db.query('select correct_index from match_questions where id = $1', [m.id]);
    pair[i].send({ t: 'answer', index: m.index, choice: want === 'right' ? q.correct_index : (q.correct_index + 1) % 4 });
  };
  let active = true;
  pair.forEach((p, i) => { const loop = async () => { while (active) { const m = await p.wait('question', () => true, 90000).catch(() => null); if (!m || !active) return; await onQuestion(i, m); } }; loop(); });
  await start();
  const out = await Promise.all(results);
  active = false;
  return out;
}
