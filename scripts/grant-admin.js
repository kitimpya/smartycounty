// Gives dashboard access to someone who has linked and confirmed their email.
// Usage: npm run admin:grant -- you@example.com
import { db } from '../server/db.js';

const email = process.argv[2];
if (!email) { console.error('Usage: npm run admin:grant -- you@example.com'); process.exit(1); }
const { rowCount } = await db.query('insert into private.admins (auth_user_id) select id from auth.users where lower(email) = lower($1) and is_anonymous is not true on conflict do nothing', [email]);
console.log(rowCount ? `${email} is now an admin.` : `No change. Either ${email} is already an admin or they have not linked that email yet.`);
await db.end();
