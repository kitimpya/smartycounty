// Ready-made names for people who start playing straight away.
const FIRST = ['Shujaa', 'Jasiri', 'Hodari', 'Nyota', 'Baraka', 'Mwamba', 'Radi', 'Upepo', 'Jua', 'Kasi', 'Bingwa', 'Mwerevu', 'Kipaji', 'Tumaini', 'Furaha', 'Zawadi', 'Imani', 'Jabali', 'Mwanga'];
export const guestName = (r = Math.random) => `${FIRST[Math.floor(r() * FIRST.length)]}${Math.floor(1000 + r() * 89999)}`;
