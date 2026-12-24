// Gives dashboard access to someone who has logged in with their email. Setting ADMIN_EMAILS does the same without a command.
// Usage: npm run admin:grant -- you@example.com
import { db } from '../server/db.js';

const email = process.argv[2];
if (!email) { console.error('Usage: npm run admin:grant -- you@example.com'); process.exit(1); }
const { rowCount } = await db.query('insert into private.admins (auth_user_id) select id from private.accounts where email = lower($1) on conflict do nothing', [email]);
console.log(rowCount ? `${email} is now an admin.` : `No change. Either ${email} is already an admin or they have not logged in with that email yet.`);
await db.end();
