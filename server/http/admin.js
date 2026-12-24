// Everything the dashboard can do. Each route checks the admin list, and each change is logged.
import { db, one, many, tx, gameConfig } from '../db.js';
import { isAdmin } from '../auth.js';
import { fail, readJson } from './kit.js';
import { register } from './api.js';
import { queue } from '../game/lobby.js';
import { live, byPlayer } from '../game/match.js';
import { players, online, sendTo } from '../game/hub.js';
import { clearBoards } from '../rankings.js';
import { GENERATORS } from '../questions/index.js';
import { MATH } from '../questions/math.js';
import { categoryById, DIFFICULTIES } from '../../shared/game.js';
import { countyById } from '../../shared/counties.js';
import { USERNAME_RE } from '../../shared/social.js';

const page = (q) => Math.max(0, (Number.parseInt(q.get('page'), 10) || 1) - 1);
const LEVELS = ['easy', 'medium', 'hard', 'expert'], STATES = ['pending', 'verified', 'rejected'];
const id = (v) => (/^[0-9a-f-]{36}$/i.test(v ?? '') ? v : fail(400, 'Unknown item.'));
const log = (c, ctx, action, target, details = {}) => c.query('insert into admin_audit_logs (admin_user_id, action, target, details) values ($1,$2,$3,$4)', [ctx.user.userId, action, target, JSON.stringify(details)]);
const change = (ctx, action, target, details, work) => tx(async (c) => { const out = await work(c); await log(c, ctx, action, target, details); return out; });

function cleanQuestion(b, line) {
  const at = line ? `Row ${line}: ` : '';
  const options = (Array.isArray(b.options) ? b.options : []).map((o) => String(o).trim());
  if (!categoryById(b.category)) fail(400, `${at}unknown category "${b.category}".`);
  if (!LEVELS.includes(b.difficulty)) fail(400, `${at}difficulty must be easy, medium, hard or expert.`);
  if (String(b.text ?? '').trim().length < 3) fail(400, `${at}the question is empty.`);
  if (options.length !== 4 || options.some((o) => !o || o.length > 200) || new Set(options.map((o) => o.toLowerCase())).size !== 4) fail(400, `${at}give four different answers.`);
  const correct = Number(b.correct);
  if (!Number.isInteger(correct) || correct < 0 || correct > 3) fail(400, `${at}mark which answer is correct.`);
  const seconds = Number(b.seconds) || 15;
  if (seconds < 5 || seconds > 60) fail(400, `${at}time must be between 5 and 60 seconds.`);
  return { category: b.category, type: String(b.type || 'choice').slice(0, 30), text: String(b.text).trim().slice(0, 500), options, correct, explanation: String(b.explanation ?? '').trim().slice(0, 500), difficulty: b.difficulty, seconds, source: String(b.source ?? '').trim().slice(0, 300), status: 'pending' };
}

const CSV_COLUMNS = ['category', 'difficulty', 'text', 'answer', 'wrong1', 'wrong2', 'wrong3', 'explanation', 'seconds', 'source', 'status'];
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return (body ?? []).map((r) => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), r[i] ?? ''])));
}

const admin = {
  'GET payments': async ({ q }) => many(`select y.kind, y.reference, y.amount / 100 as amount, y.status, y.channel, y.website, coalesce(y.paid_at, y.created_at) as at, p.id as profile_id, p.username, p.website is not null as shown, count(*) over ()::int as total
    from payments y left join profiles p on p.id = y.profile_id where $1 = 'all' or y.status = 'paid' order by y.created_at desc limit 25 offset $2`, [q.get('show') === 'all' ? 'all' : 'paid', (Math.max(1, Number(q.get('page')) || 1) - 1) * 25]),
  'POST players/:id/website': async (ctx) => {
    await change(ctx, 'website.remove', id(ctx.p.id), {}, (c) => c.query('update profiles set website = null where id = $1', [ctx.p.id]));
    return { ok: true };
  },
  'GET overview': async () => {
    const t = Date.now();
    const db1 = await one(`select pg_database_size(current_database()) as size, (select count(*)::int from profiles where status <> 'deleted') as players,
      (select count(*)::int from questions where is_active) as questions, (select count(*)::int from questions where verification_status = 'pending') as pending,
      (select count(*)::int from player_reports where status = 'open') as player_reports, (select count(*)::int from question_reports where status = 'open') as question_reports,
      (select count(*)::int from account_appeals where status = 'open') as appeals, (select count(*)::int from social_accounts where verification_requested_at is not null and not is_verified) as verifications,
      (select count(*)::int from matches where flags <> '{}' and reviewed_at is null) as flagged,
      (select count(*)::int from payments where status = 'paid' and kind = 'website') as sales, (select count(*)::int from payments where status = 'paid' and kind = 'donation') as gifts, (select coalesce(sum(amount), 0)::int / 100 from payments where status = 'paid') as income`);
    const ping = Date.now() - t;
    const days = await many(`select d::date::text as day,
        (select count(*)::int from matches m where m.status in ('completed','abandoned') and (m.created_at at time zone 'Africa/Nairobi')::date = d::date) as matches,
        (select count(*)::int from profiles p where (p.created_at at time zone 'Africa/Nairobi')::date = d::date) as joined,
        (select count(distinct s.profile_id)::int from active_sessions s where (s.connected_at at time zone 'Africa/Nairobi')::date = d::date) as visitors
      from generate_series((now() at time zone 'Africa/Nairobi')::date - 13, (now() at time zone 'Africa/Nairobi')::date, '1 day') d order by d`);
    return {
      health: { databaseMs: ping, databaseSize: db1.size, uptime: Math.round(process.uptime()), memory: process.memoryUsage().rss, connections: { total: db.totalCount, waiting: db.waitingCount } },
      counts: db1, days, online: online(),
      queue: [...queue.values()].map((e) => ({ username: e.player.profile.username, county: countyById(e.player.profile.county_id).name, category: e.categoryId, difficulty: e.difficulty, seconds: Math.round((Date.now() - e.joinedAt) / 1000) })),
      live: [...live.values()].filter((m) => m.state !== 'finished').map((m) => ({ id: m.id, category: m.categoryId, difficulty: m.difficulty, mode: m.mode, state: m.state, question: m.index + 1, players: m.view() })),
    };
  },

  'GET questions': async ({ q }) => {
    const rows = await many(
      `select q.id, q.category_id as category, q.difficulty, q.type, q.text, q.time_limit_seconds as seconds, q.source, q.verification_status as status, q.is_active as active,
         a.options, a.correct_index as correct, a.explanation, count(*) over ()::int as total
       from questions q join private.question_answers a on a.question_id = q.id
       where ($1 = '' or q.category_id = $1) and ($2 = '' or q.verification_status = $2) and ($3 = '' or q.text ilike '%' || $3 || '%')
       order by q.created_at desc, q.id limit 25 offset $4`, [q.get('category') ?? '', q.get('status') ?? '', (q.get('q') ?? '').slice(0, 80), page(q) * 25]);
    return { total: rows[0]?.total ?? 0, rows };
  },
  'POST questions': async (ctx) => {
    const item = cleanQuestion(await readJson(ctx.req));
    const n = await change(ctx, 'question.create', item.text.slice(0, 80), {}, async (c) => (await c.query('select private.import_questions($1) as n', [JSON.stringify([item])])).rows[0].n);
    return n ? { ok: true } : fail(409, 'That question is already in the bank.');
  },
  'PUT questions/:id': async (ctx) => {
    const b = await readJson(ctx.req), item = cleanQuestion(b), qid = id(ctx.p.id);
    if (!STATES.includes(b.status)) fail(400, 'Choose a review status.');
    await change(ctx, 'question.edit', qid, { status: b.status, active: b.active !== false }, async (c) => {
      const r = await c.query(`update questions set category_id=$2, text=$3, difficulty=$4, time_limit_seconds=$5, source=nullif($6,''), verification_status=$7, is_active=$8, updated_at=now(),
        verified_at = case when $7 = 'verified' then now() end, fingerprint = md5($2 || '|' || lower($3)) where id=$1`, [qid, item.category, item.text, item.difficulty, item.seconds, item.source, b.status, b.active !== false]);
      if (!r.rowCount) fail(404, 'That question no longer exists.');
      await c.query('update private.question_answers set options=$2, correct_index=$3, explanation=$4 where question_id=$1', [qid, item.options, item.correct, item.explanation]);
    });
    return { ok: true };
  },
  'POST questions/review': async (ctx) => {
    const b = await readJson(ctx.req), ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 200).map(id);
    if (!STATES.includes(b.status)) fail(400, 'Choose a review status.');
    await change(ctx, 'question.review', `${ids.length} questions`, { status: b.status, ids }, (c) => c.query("update questions set verification_status = $2, verified_at = case when $2 = 'verified' then now() end, updated_at = now() where id = any($1::uuid[])", [ids, b.status]));
    return { ok: true };
  },
  'POST questions/import': async (ctx) => {
    const b = await readJson(ctx.req, 5_000_000);
    let items;
    if (b.format === 'csv') items = parseCsv(String(b.data)).map((r) => ({ ...r, options: [r.answer, r.wrong1, r.wrong2, r.wrong3], correct: 0 }));
    else { try { items = JSON.parse(b.data); } catch { fail(400, 'That JSON file could not be read.'); } }
    if (!Array.isArray(items) || !items.length) fail(400, 'There are no questions in that file.');
    if (items.length > 5000) fail(400, 'Import up to 5,000 questions at a time.');
    const clean = items.map((x, i) => cleanQuestion(x, i + 1));
    const added = await change(ctx, 'question.import', `${clean.length} rows`, {}, async (c) => (await c.query('select private.import_questions($1) as n', [JSON.stringify(clean)])).rows[0].n);
    return { added, skipped: clean.length - added };
  },
  'GET questions/export': async (ctx) => {
    const rows = await many('select q.category_id as category, q.type, q.text, a.options, a.correct_index as correct, a.explanation, q.difficulty, q.time_limit_seconds as seconds, q.source, q.verification_status as status from questions q join private.question_answers a on a.question_id = q.id order by q.category_id, q.created_at');
    await log(db, ctx, 'question.export', `${rows.length} questions`);
    if (ctx.q.get('format') === 'csv') {
      const lines = rows.map((r) => { const wrong = r.options.filter((_, i) => i !== r.correct); return [r.category, r.difficulty, r.text, r.options[r.correct], ...wrong, r.explanation, r.seconds, r.source, r.status].map(csvCell).join(','); });
      return { download: 'countybattle-questions.csv', type: 'text/csv; charset=utf-8', body: '\uFEFF' + [CSV_COLUMNS.join(','), ...lines].join('\r\n') };
    }
    return { download: 'countybattle-questions.json', type: 'application/json', body: JSON.stringify(rows, null, 2) };
  },
  // A look at what the generators make, for checking by eye.
  'GET questions/generated': async ({ q }) => {
    const level = DIFFICULTIES.includes(q.get('difficulty')) ? q.get('difficulty') : 'standard', cat = categoryById(q.get('category'))?.id ?? 'math';
    const makers = cat === 'math' ? Object.values(MATH[level]) : GENERATORS[cat][level];
    return makers.map((make) => { const x = make(); return { type: x.type, text: x.text, payload: x.payload, options: x.options, correct: x.correctIndex, explanation: x.explanation, seconds: x.timeLimitMs / 1000 }; });
  },

  'GET players': async ({ q }) => {
    const rows = await many(
      `select p.id, p.username, p.county_id, p.status, p.status_reason as reason, p.created_at as since, p.last_seen_at as seen, coalesce(st.points,0) as points, coalesce(st.matches,0) as matches, coalesce(st.wins,0) as wins,
         (select json_agg(json_build_object('id', s.id, 'platform', s.platform, 'url', s.url, 'handle', s.handle, 'verified', s.is_verified, 'code', s.verification_code, 'requested', s.verification_requested_at)) from social_accounts s where s.profile_id = p.id) as social,
         (select count(distinct o.profile_id)::int from active_sessions mine join active_sessions o on o.ip_hash = mine.ip_hash and o.device_hash = mine.device_hash and o.profile_id <> p.id where mine.profile_id = p.id) as same_device,
         count(*) over ()::int as total
       from profiles p left join player_statistics st on st.profile_id = p.id
       where p.status <> 'deleted' and ($1 = '' or p.username ilike '%' || $1 || '%') and ($2 = '' or p.status = $2)
         and ($3 <> 'verify' or exists (select 1 from social_accounts s where s.profile_id = p.id and s.verification_requested_at is not null and not s.is_verified))
       order by p.created_at desc limit 25 offset $4`, [(q.get('q') ?? '').slice(0, 40), q.get('status') ?? '', q.get('show') ?? '', page(q) * 25]);
    return { total: rows[0]?.total ?? 0, rows: rows.map((r) => ({ ...r, county: countyById(r.county_id).name })) };
  },
  'POST players/:id/status': async (ctx) => {
    const b = await readJson(ctx.req), pid = id(ctx.p.id);
    if (!['active', 'suspended', 'banned'].includes(b.status)) fail(400, 'Unknown status.');
    if (b.status !== 'active' && !String(b.reason ?? '').trim()) fail(400, 'Give a reason. The player will see it.');
    await change(ctx, `player.${b.status}`, pid, { reason: b.reason }, (c) => c.query('update profiles set status=$2, status_reason=$3, queue_blocked_until=null where id=$1', [pid, b.status, b.status === 'active' ? null : String(b.reason).slice(0, 300)]));
    if (b.status !== 'active') { sendTo(pid, { t: 'error', code: 'blocked', message: 'Your account has been suspended.' }); byPlayer.get(pid)?.quit(pid); players.get(pid)?.socket.close(4003, 'Suspended'); }
    clearBoards();
    return { ok: true };
  },
  'POST players/:id/rename': async (ctx) => {
    const b = await readJson(ctx.req), pid = id(ctx.p.id);
    if (!USERNAME_RE.test(b.username ?? '')) fail(400, 'Use 2 to 40 letters, numbers, dots, dashes or underscores.');
    try { await change(ctx, 'player.rename', pid, { to: b.username }, (c) => c.query('update profiles set username=$2 where id=$1', [pid, b.username])); } catch (e) { if (e.code === '23505') fail(409, 'That username is taken.'); throw e; }
    clearBoards();
    return { ok: true };
  },
  'POST social/:id/verify': async (ctx) => {
    const b = await readJson(ctx.req), sid = id(ctx.p.id), yes = b.verified === true;
    try { await change(ctx, yes ? 'social.verify' : 'social.decline', sid, {}, (c) => c.query('update social_accounts set is_verified=$2, verified_at = case when $2 then now() end, verification_requested_at = null where id=$1', [sid, yes])); } catch (e) { if (e.code === '23505') fail(409, 'Another player is already verified for that account.'); throw e; }
    return { ok: true };
  },

  'GET matches': async ({ q }) => many(
    `select m.id, m.category_id as category, m.difficulty, m.mode, m.status, m.flags, m.created_at as at, m.reviewed_at as reviewed,
       json_agg(json_build_object('username', p.username, 'countyId', mp.county_id, 'score', mp.answer_points, 'outcome', mp.outcome,
         'avgMs', (select round(avg(a.response_ms)) from match_answers a join match_questions mq on mq.id = a.match_question_id where mq.match_id = m.id and a.profile_id = mp.profile_id)) order by mp.seat) as players
     from matches m join match_players mp on mp.match_id = m.id join profiles p on p.id = mp.profile_id
     where ($1 <> 'flagged' or (m.flags <> '{}' and m.reviewed_at is null)) group by m.id order by m.created_at desc limit 25 offset $2`, [q.get('show') ?? 'flagged', page(q) * 25]),
  'POST matches/:id/clear': async (ctx) => { await change(ctx, 'match.clear', id(ctx.p.id), {}, (c) => c.query('update matches set reviewed_at = now() where id = $1', [ctx.p.id])); return { ok: true }; },
  'POST matches/:id/void': async (ctx) => {
    try { await change(ctx, 'match.void', id(ctx.p.id), {}, (c) => c.query('select private.void_match($1)', [ctx.p.id])); } catch (e) { if (e.code === 'P0001') fail(409, 'Only a finished match can be voided.'); throw e; }
    clearBoards();
    return { ok: true };
  },

  'GET reports': async () => ({
    players: await many(`select r.id, r.reason, r.details, r.created_at as at, a.username as reporter, b.username as reported, b.id as reported_id from player_reports r join profiles a on a.id = r.reporter_id join profiles b on b.id = r.reported_id where r.status = 'open' order by r.created_at limit 100`),
    questions: await many(`select r.id, r.reason, r.details, r.created_at as at, a.username as reporter, q.text, q.options, q.correct_index as correct, q.question_id from question_reports r join profiles a on a.id = r.reporter_id join match_questions q on q.id = r.match_question_id where r.status = 'open' order by r.created_at limit 100`),
    appeals: await many(`select r.id, r.message, r.created_at as at, p.username, p.id as profile_id, p.status, p.status_reason as reason from account_appeals r join profiles p on p.id = r.profile_id where r.status = 'open' order by r.created_at limit 100`),
  }),
  'POST reports/:kind/:id': async (ctx) => {
    const b = await readJson(ctx.req), rid = id(ctx.p.id), yes = b.accept === true;
    if (ctx.p.kind === 'appeals') {
      await change(ctx, yes ? 'appeal.accept' : 'appeal.decline', rid, {}, async (c) => {
        const r = await c.query('update account_appeals set status=$2, resolved_at=now() where id=$1 returning profile_id', [rid, yes ? 'accepted' : 'declined']);
        if (yes && r.rows[0]) await c.query("update profiles set status='active', status_reason=null where id=$1 and status in ('suspended','banned')", [r.rows[0].profile_id]);
      });
      clearBoards();
    } else {
      const table = { players: 'player_reports', questions: 'question_reports' }[ctx.p.kind] ?? fail(404, 'Unknown report.');
      await change(ctx, `report.${yes ? 'actioned' : 'dismissed'}`, rid, {}, async (c) => {
        await c.query(`update ${table} set status=$2, resolved_at=now() where id=$1`, [rid, yes ? 'actioned' : 'dismissed']);
        // Acting on a question report takes the question out of play until someone edits it.
        if (yes && ctx.p.kind === 'questions') await c.query('update questions set is_active=false, updated_at=now() where id = (select q.question_id from question_reports r join match_questions q on q.id = r.match_question_id where r.id = $1)', [rid]);
      });
    }
    return { ok: true };
  },

  'GET settings': async () => ({
    config: await many('select key, value, description from private.game_config order by key'),
    categories: await many('select id, name, description, is_active as active from categories order by sort'),
    achievements: await many('select id, name, description, threshold, is_active as active from achievements order by threshold'),
  }),
  'PUT settings/config/:key': async (ctx) => {
    const { value } = await readJson(ctx.req);
    const old = await one('select value from private.game_config where key = $1', [ctx.p.key]) ?? fail(404, 'Unknown setting.');
    if (typeof value !== typeof old.value || (typeof value === 'number' && (!Number.isInteger(value) || value < 0 || value > 100000))) fail(400, 'That value will not work for this setting.');
    await change(ctx, 'config.change', ctx.p.key, { from: old.value, to: value }, (c) => c.query('update private.game_config set value = $2 where key = $1', [ctx.p.key, JSON.stringify(value)]));
    await gameConfig(true);
    return { ok: true };
  },
  'PUT settings/categories/:id': async (ctx) => {
    const b = await readJson(ctx.req);
    await change(ctx, 'category.change', ctx.p.id, b, (c) => c.query('update categories set description = $2, is_active = $3 where id = $1', [ctx.p.id, String(b.description ?? '').slice(0, 200), b.active !== false]));
    return { ok: true };
  },
  'PUT settings/achievements/:id': async (ctx) => {
    const b = await readJson(ctx.req), name = String(b.name ?? '').trim().slice(0, 40);
    if (!name) fail(400, 'Give the achievement a name.');
    await change(ctx, 'achievement.change', ctx.p.id, b, (c) => c.query('update achievements set name = $2, description = $3, is_active = $4 where id = $1', [ctx.p.id, name, String(b.description ?? '').slice(0, 200), b.active !== false]));
    return { ok: true };
  },
  'GET audit': async ({ q }) => many('select l.id, l.action, l.target, l.details, l.created_at as at, u.email as admin from admin_audit_logs l left join private.accounts u on u.id = l.admin_user_id order by l.id desc limit 50 offset $1', [page(q) * 50]),
};

register(Object.fromEntries(Object.entries(admin).map(([key, fn]) => {
  const [method, path] = key.split(' ');
  return [`${method} /api/admin/${path}`, async (ctx) => {
    if (!(await isAdmin(ctx.user))) fail(404, 'Nothing here.');
    return [await fn(ctx)];
  }];
})));
