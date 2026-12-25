import { api, hasSession } from './net.js';
import { store } from './dom.js';
import { saved } from './saved.js';
import { countyById } from '../../shared/counties.js';
import { categoryById, DIFFICULTIES } from '../../shared/game.js';

export const state = { me: null, loaded: null };
export const prefs = {
  get category() { const c = store.get('category'); return categoryById(c) ? c : 'general'; }, set category(v) { store.set('category', v); },
  get difficulty() { const d = store.get('difficulty'); return DIFFICULTIES.includes(d) ? d : 'standard'; }, set difficulty(v) { store.set('difficulty', v); },
  get county() { return state.me?.profile?.countyId ?? (countyById(store.get('county') ?? 0) ? store.get('county') : null); }, set county(v) { store.set('county', v); },
};

export function loadMe(force) {
  if (force) state.loaded = null;
  state.loaded ??= (async () => {
    if (!hasSession()) state.me = null;
    else {
      // Shows your name and character straight away, then checks with the server.
      if (!state.me && (state.me = saved('dash')?.data.me ?? null)) document.dispatchEvent(new Event('me'));
      try { state.me = await api('me'); } catch (e) { if (e.status === 401) state.me = null; if (e.status === 401 && store.get('account')) { store.set('account', null); return loadMe(true); } if (e.status !== 401) { state.loaded = null; throw e; } }
      if (state.me?.profile) prefs.county = state.me.profile.countyId;
    }
    document.dispatchEvent(new Event('me'));
    return state.me;
  })();
  return state.loaded;
}
