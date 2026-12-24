# County Battle

47 Counties. One Champion. Two strangers from different Kenyan counties answer the same five questions, and every correct answer earns points for their county.

One Node.js server does everything: it serves the website, runs the matches over WebSockets and talks to Supabase. The website is plain JavaScript, about 10 KB on first load, with no framework.

## Put it online

You need the Supabase project and somewhere that runs Docker or Node 22 continuously (HCode, Render, Railway, Fly.io or a VPS). Vercel and Cloudflare Pages alone will not work, because matches need a server that stays running.

1. **Paste the email template.** Supabase > Authentication > Email Templates: put `supabase/email-templates/link.html` into *Confirm signup* and *Magic Link*, so the login code shows in the email. Guests need no setting.
2. **Raise the email limit.** Supabase > Authentication > Rate Limits > *Emails*. The default is very low until your own SMTP is connected.
3. **Set your address.** Supabase > Authentication > URL Configuration. Put your website address in *Site URL* and add `https://your-domain/me` to *Redirect URLs*. Email sign-in links need this.
4. **Send sign-in emails through Resend.** Supabase > Authentication > Emails > SMTP Settings. Host `smtp.resend.com`, port `465`, username `resend`, password a Resend API key, sender `hello@countybattle.co.ke`. Supabase's own sender only allows a few emails an hour. Paste `supabase/email-templates/link.html` into the *Magic Link*, *Confirm signup* and *Change Email Address* templates.
5. **Deploy this repository** with the included `Dockerfile`. The server listens on `PORT` (3000 by default) and answers health checks at `/healthz`.
6. **Set the environment variables** below.
7. **Run one copy only.** The matchmaking queue and live matches are held in memory, so two copies would be two separate games.

| Variable | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | Supabase > Connect > *Session pooler* address, with your database password. Secret. |
| `SUPABASE_URL` | Yes | `https://hiveghvmqjwznxuenuic.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | See `.env.example`. Safe to publish. |
| `PAYSTACK_SECRET_KEY` | For donations and website links | From Paystack > Settings > API Keys. Set the webhook there to `https://www.countybattle.co.ke/api/paystack/webhook`. Without the key, the option is hidden. |
| `RESEND_API_KEY` | For emails | Resend > API Keys, *Sending access* only. Sends the welcome email, donation thanks and receipts from `hello@countybattle.co.ke`. |
| `PUBLIC_URL` | Yes | The address people type, such as `https://www.countybattle.co.ke`. Live play fails if it is wrong. |
| `HASH_SECRET` | Yes | Any long random text. Scrambles IP addresses. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Before launch | Free human check from Cloudflare. Without them, scripts can create profiles. |
| `TRUST_PROXY` | Sometimes | 1 for most hosts. 2 if Cloudflare also sits in front. |
| `DATABASE_CA_CERT` | Optional | Supabase's certificate, so the server also checks it is talking to the right database. |
| `ALLOWED_ORIGINS` | Optional | Other website addresses allowed to connect. |

## Make yourself an admin

1. Create a profile on the site, link your email under My Stats, and open the link Supabase sends you.
2. Run `npm run admin:grant -- you@example.com`, or this in the Supabase SQL editor:

```sql
insert into private.admins (auth_user_id)
select id from auth.users where email = 'you@example.com' and not is_anonymous;
```

3. Reload My Stats and choose **Admin**.

## Questions

**The question bank is not in this repository.** The repository is public and the bank contains the answers. It lives in Supabase. Use Admin > Questions to back it up, add to it or import a file.

- Maths, Sudoku, word puzzles, capitals, elements, physics and binary questions are made fresh for each match. The answer is calculated or comes from reference data (`server/questions`).
- Everything else comes from the bank. New questions start as *Needs review*, and only a person can mark one *Verified*.
- Unreviewed questions are used in matches until you turn off *Use pending questions* in Admin > Settings.

CSV columns: `category,difficulty,text,answer,wrong1,wrong2,wrong3,explanation,seconds,source`. Categories are `general`, `math`, `technology`, `science`, `geography` and `football`. Difficulties are `easy`, `medium`, `hard` and `expert`. Easy and medium appear in Standard matches, hard and expert in Advanced.

## Characters, badges and trophies

Players choose a 3D character and dress it: skin, face, hair, beard, clothes, shoes, beads, glasses, headwear and something to hold. Every model is original and is built and rendered by code in `scripts/art3d`, using Blender's Python module (`pip install bpy pillow`, Python 3.13).

- `wardrobe.py` holds every piece. Add new ones at the **end** of a list, because saved looks store positions.
- `python3 catalogue.py` updates `shared/wardrobe-items.js`.
- `python3 render_people.py renders` and `python3 trophies.py renders` make the pictures. Add names such as `top/kanzu` to render only those.
- `python3 pack.py renders` writes the small files the site uses into `public/wear` and `public/art`.

A look is a 12-letter code (`shared/wardrobe.js`). The server stacks the pieces into one picture at `/avatar/CODE.webp`, and `/avatar/CODE-face.webp` for lists. How many points each trophy takes is in `shared/showcase.js`.

Download cards use the two backgrounds, green and black, in `public/cards`. Their text positions are in `src/cards/card.js`.

## Search engines and AI assistants

`server/http/seo.js` writes `/sitemap.xml`, `/robots.txt`, `/llms.txt` and the structured data on every public page. The words of the rules, privacy and terms pages are in `shared/info.js`. Change `UPDATED` there when they change.

## Guests and login

Guests need no Supabase setting. Their browser makes a random key, and only its SHA-256 is stored, in `private.guest_keys`. Logging in uses one email code from Supabase Auth, and `/api/me/claim` hands the guest's profile to that email. For the code to show in the email, paste `supabase/email-templates/link.html` into the Confirm signup and Magic Link templates.

## Brand page

`/brand` offers the logos and colours. `node scripts/brand.js` makes the files in `public/brand` from `shared/logo.js`.

## Music and sounds

All music and effects are original. `python3 scripts/audio/compose.py` (needs numpy, scipy and ffmpeg) writes them to `public/audio`. `src/lib/sound.js` plays them, with separate switches for music and game sounds, and `src/lib/award.js` shows the trophy animation.

## Work on it

```bash
npm install
cp .env.example .env    # then fill it in
npm run dev             # http://localhost:5173
```

`npm run db:migrate` applies new files from `supabase/migrations`. `npm run db:seed -- file.jsonl` loads questions.

### Tests

The tests start the real server against a throwaway local Postgres. They never touch Supabase.

```bash
export TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres
npm test                # rules, generators, scoring, reconnection, security (about 5 minutes)
npx playwright install chromium
npm run test:e2e        # two real browsers play a match
```

## Where things are

| Folder | What is in it |
|---|---|
| `shared` | Rules used by both sides: counties, categories, points, social links |
| `server/game` | Connections, matchmaking and the match itself |
| `server/questions` | Question generators and selection |
| `server/http` | API, admin API, search engine pages and preview pictures |
| `src` | The website |
| `supabase/migrations` | Tables, scoring functions and access rules |

## How cheating is kept out

- Answers never reach a browser until the question has closed. The server keeps the clock and marks the answers.
- Points are awarded by one database function that can only score a match once.
- Browsers have read-only access to public totals and their own rows. Every other table is closed to them.
- Pasting a social link never opens an existing profile. Only one player can be verified for each social account.
- Very fast or machine-like answers and shared devices are flagged for an admin to look at. Nothing is punished automatically.
- There are daily limits on ranked matches and on meeting the same opponent. Friend matches and rematches never count.
