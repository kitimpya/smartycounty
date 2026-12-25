// Reminders: asks the browser only after the person taps the button.
import { html, render, $, toast, store, dialog } from './dom.js';
import { api, hasSession } from './net.js';

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const subscription = async () => (able() ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null : null);

export async function turnOn(want = { evening: true, county: true }) {
  // On iPhones, websites may only send notifications from the Home Screen.
  if (!able()) {
    if (!ios || installed()) { toast('This browser cannot show reminders. Try Chrome.'); return false; }
    await dialog(html`<form class="stack"><h2>One step for iPhone</h2><ol class="steps"><li>Log in first, so your points come with you.</li><li>Tap the Share button in your browser.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open County Battle from there, log in and turn on reminders.</li></ol><button class="btn primary" data-close type="button">OK</button></form>`);
    return false;
  }
  if (await Notification.requestPermission() !== 'granted') { toast('Reminders are blocked. You can allow them in your browser settings.'); return false; }
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { key } = await api('push/key', { auth: false });
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  await api('me/push', { method: 'PUT', body: { ...sub.toJSON(), ...want } });
  store.set('remind', want);
  return true;
}
export async function turnOff() {
  const sub = await subscription();
  store.set('remind', null);
  if (!sub) return;
  await api('me/push', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}
// Logging out on a shared phone also stops the reminders there.
export const quiet = () => (store.get('remind') ? turnOff().catch(() => {}) : null);

// A small offer that goes away for two weeks if they say no.
const later = () => Date.now() < (store.get('remind-later') ?? 0);
export const offerable = () => hasSession() && !store.get('remind') && !later() && (able() ? Notification.permission !== 'denied' : ios && !installed());
export const offer = () => (offerable() ? html`<section class="patch remind" id="remind"><div><h2>Do not miss quiz night</h2><p class="muted">Get a reminder for double points and when another county passes yours. Two a day at most.</p></div><div class="row"><button type="button" class="btn primary small" data-act="remindOn">Remind me</button><button type="button" class="btn small" data-act="remindLater">Not now</button></div></section>` : '');
export const remindActions = {
  async remindOn(b) { b.disabled = true; try { if (await turnOn()) { toast('Reminders are on.'); $('#remind')?.remove(); } } finally { b.disabled = false; } },
  remindLater() { store.set('remind-later', Date.now() + 14 * 86400000); $('#remind')?.remove(); },
  async remindSet(b) {
    const want = { evening: true, county: true, ...(store.get('remind') ?? { evening: false, county: false }), [b.dataset.id]: b.checked };
    try { if (!want.evening && !want.county) await turnOff(); else if (!(await turnOn(want))) { b.checked = !b.checked; return; } } catch (e) { b.checked = !b.checked; throw e; }
    toast(want.evening || want.county ? 'Saved.' : 'Reminders are off.');
  },
};
export const remindBox = () => { const w = store.get('remind') ?? {}; const row = (id, t, s) => html`<label class="check"><input type="checkbox" data-act="remindSet" data-id="${id}" ${w[id] ? html`checked` : ''}><span>${t}<small class="muted" style="display:block">${s}</small></span></label>`; return html`<section class="patch stack"><h2>Reminders on this device</h2>${row('evening', 'Quiz night', 'Once a day, five minutes before double points start.')}${row('county', 'County news', 'At midday, only if another county passed yours.')}</section>`; };
