// Emails the site sends itself, through Resend. Sign-in links are sent by Supabase (see the README).
// Without RESEND_API_KEY nothing is sent, and a failed email never stops the game.
import { config } from './config.js';
import { SITE_HOST, SITE_URL } from '../shared/site.js';
import { esc } from './http/kit.js';

const page = (title, lines, button) => `<!doctype html><html lang="en"><body style="margin:0;padding:24px 12px;background:#F2F5EE;font-family:Arial,Helvetica,sans-serif;color:#0C141D"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden"><tr><td style="background:#0B3A20;padding:22px 26px"><img src="${SITE_URL}/email-logo.png" width="220" alt="County Battle" style="display:block;border:0;color:#ffffff;font-size:22px;font-weight:bold"></td></tr><tr><td style="padding:26px"><h1 style="margin:0 0 14px;font-size:24px;line-height:1.25">${esc(title)}</h1>${lines.map((l) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55">${esc(l)}</p>`).join('')}<p style="margin:22px 0 6px"><a href="${esc(button[1])}" style="display:inline-block;background:#8CFF00;color:#0A1400;font-weight:bold;font-size:16px;text-decoration:none;padding:14px 24px;border-radius:10px">${esc(button[0])}</a></p></td></tr></table><p style="font-size:13px;color:#51606F;margin:16px 0 0">County Battle, ${SITE_HOST}</p></td></tr></table></body></html>`;

export async function sendEmail(to, subject, lines, button, key) {
  if (!config.resendKey || !to) return false;
  try {
    const r = await fetch(`${config.resendUrl}/emails`, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { authorization: `Bearer ${config.resendKey}`, 'content-type': 'application/json', 'idempotency-key': key }, // the same key is never sent twice
      body: JSON.stringify({ from: config.mailFrom, to: [to], subject, html: page(subject, lines, button), text: `${subject}\n\n${lines.join('\n\n')}\n\n${button[0]}: ${button[1]}` }),
    });
    if (!r.ok) console.error(`Email "${subject}" was not sent: Resend answered ${r.status}.`);
    return r.ok;
  } catch (e) { console.error(`Email "${subject}" was not sent: ${e.message}`); return false; }
}
const ksh = (n) => `Ksh ${Number(n).toLocaleString('en-GB')}`;
export const welcome = (to, name, id) => sendEmail(to, `Karibu, ${name}`, ['Your County Battle account is ready. Your points, streaks and trophies are now saved, and you can use them on any phone or computer.', 'To sign in somewhere else, open the Register page and ask for a sign-in link.'], ['Play for your county', `${SITE_URL}/`], `welcome-${id}`);
export const siteReceipt = (to, amount, website, ref) => sendEmail(to, 'Your website is on your profile', [`We received your payment of ${ksh(amount)}. ${website} now shows on your County Battle profile.`, `Payment reference: ${ref}. Keep it in case you need to contact us.`], ['See my dashboard', `${SITE_URL}/me`], `receipt-${ref}`);
export const donationThanks = (to, amount, ref) => sendEmail(to, 'Asante for your donation', [`We received ${ksh(amount)}. It helps pay for the servers and new questions, so County Battle stays free to play.`, `Payment reference: ${ref}.`], ['Play a match', `${SITE_URL}/`], `donation-${ref}`);
