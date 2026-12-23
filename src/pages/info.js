import { html, render } from '../lib/dom.js';
const page = (title, body) => ({ title, render(el) { render(el, html`<div class="wrap page prose"><h1>${title}</h1>${body}</div>`); } });

export const howTo = page('How to play', html`<p class="muted">A match takes about two minutes.</p>
<h2>A match</h2><ul><li>Choose your county, a category and a level.</li><li>We find a real player from another county who picked the same category and level. There are no bots.</li><li>You both get the same five questions, with four answers each.</li><li>Standard questions give you about 15 seconds. Harder maths and Sudoku give you up to 30.</li><li>The correct answer appears once you have both answered or time runs out.</li></ul>
<h2>Points</h2><div class="table-box" style="max-width:420px"><table><tbody>${[['Correct answer', '+3'], ['Wrong answer or no answer', '0'], ['Winning the match', '+3'], ['Drawing the match', '+1 each'], ['Losing the match', '0']].map(([a, b]) => html`<tr><td class="l">${a}</td><td class="strong">${b}</td></tr>`)}</tbody></table></div>
<p style="margin-top:16px">You never lose points. The most you can earn in one match is 18. Answering faster does not earn more, and speed never breaks a draw.</p><p>Your points count for you and for your county, both overall and in the category you played.</p>
<h2>Winning streaks</h2><p>Each ranked win in a row adds one to your streak. A loss or a draw sets it back to zero, but your best streak is kept for good. The first achievement comes at 3 wins in a row and the last at 500.</p>
<h2>If someone disconnects</h2><p>The match waits 15 seconds for them to come back. If they do not, the player who stayed wins and keeps their answer points plus the winning bonus. The player who left keeps the points for questions they finished. If someone leaves before the first question is finished, the match does not count.</p><p>Leaving several matches in an hour stops you playing for a while.</p>
<h2>Ranked and friendly matches</h2><p>Matches against strangers are ranked. Friend challenges and rematches are friendly: they are just for fun and do not change points, streaks or leaderboards. There is a daily limit on ranked matches, and on how often you can meet the same player.</p>
<p><a class="btn primary" href="/">Play a match</a></p>`);

export const privacy = page('Privacy policy', html`<p class="muted">Last updated 24 December 2026.</p>
<h2>What we store</h2><ul><li>Your username, county and the social profile link you paste.</li><li>Your matches, answers, points, streaks and achievements.</li><li>Your email address, only if you link one.</li><li>A scrambled code made from your IP address and browser type each time you connect. We cannot turn it back into your address. It is deleted after 30 days.</li></ul>
<h2>Why</h2><p>We use this to run matches, show leaderboards, let you recover your profile and stop cheating. We do not sell it or use it for adverts.</p>
<h2>What other people can see</h2><p>Your username, county, results and rankings are public. Your social link stays hidden unless you choose to show it. Search engines are asked not to list your profile unless you allow it. Your email is never shown.</p>
<h2>Who helps us run the site</h2><p>Supabase stores our database and handles sign-in. Cloudflare may check that new players are human. When you share a result, the app you share it to has its own privacy policy.</p>
<h2>On your device</h2><p>We keep your session, chosen county, category and theme in your browser's storage. We do not use tracking cookies.</p>
<h2>Your choices</h2><p>Under <a class="text-link" href="/me">My Stats</a> you can hide your social link or delete your account. Deleting removes your username, link, email and shared results straight away. The points you earned stay in your county's total without your name. Under Kenya's Data Protection Act you can also ask to see or correct your data, and you can complain to the Office of the Data Protection Commissioner.</p>`);

export const terms = page('Terms of use', html`<p class="muted">Last updated 24 December 2026.</p>
<h2>Play fair</h2><ul><li>Answer for yourself. Do not use bots, scripts or other tools to answer.</li><li>Use one profile. Do not arrange results with another player.</li><li>Only paste a link to a social profile that belongs to you.</li><li>Do not use an offensive name or pretend to be someone else.</li></ul>
<h2>What we may do</h2><p>If we find cheating or abuse we may cancel the points from a match, change a username, or suspend an account. You will see the reason under My Stats, and you can appeal there.</p>
<h2>Questions and answers</h2><p>We work to keep questions accurate, but mistakes happen. Use Report Question after a match and we will check it.</p>
<h2>No prizes</h2><p>Points and rankings are for fun. They have no cash value. "Smartest county" describes a quiz leaderboard and nothing more.</p>
<h2>The service</h2><p>SmartyCounty is free and provided as it is. We may change it, pause it or fix scores that were recorded wrongly.</p>`);
