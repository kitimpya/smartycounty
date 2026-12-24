// Rules shared by the server (which enforces them) and the browser (which displays them).
export const CATEGORIES = [
  { id: 'general', name: 'General Knowledge', slug: 'general-knowledge' },
  { id: 'math', name: 'Mathematics', slug: 'mathematics' },
  { id: 'technology', name: 'Technology', slug: 'technology' },
  { id: 'science', name: 'Science', slug: 'science' },
  { id: 'geography', name: 'Geography', slug: 'geography' },
  { id: 'football', name: 'Football', slug: 'football' },
  { id: 'sports', name: 'Sports', slug: 'sports' },
  { id: 'history', name: 'History', slug: 'history' },
  { id: 'funny', name: 'Just for Laughs', slug: 'just-for-laughs' },
  { id: 'flags', name: 'Flags', slug: 'flags' },
  { id: 'shapes', name: 'Country Shapes', slug: 'country-shapes' },
  { id: 'capitals', name: 'Capitals', slug: 'capitals' },
];
export const categoryById = (id) => CATEGORIES.find((c) => c.id === id);
export const categoryBySlug = (slug) => CATEGORIES.find((c) => c.slug === slug);

export const DIFFICULTIES = ['standard', 'advanced'];
export const PERIODS = ['all', 'day', 'week', 'month'];

export const QUESTIONS_PER_MATCH = 5;
export const POINTS = { correct: 3, win: 3, draw: 1 };
export const COUNTDOWN_MS = 4000;
export const RECONNECT_MS = 15000;

export const REACTIONS = ['GG', 'Umeweza!', 'Too easy.', 'Lucky guess!', 'Wow!', 'Sawa sawa', 'Oops', 'Rematch?'];

export const REPORT_PLAYER_REASONS = ['Offensive username', 'Impersonating someone', 'Suspected cheating', 'Something else'];
export const REPORT_QUESTION_REASONS = ['Wrong answer marked correct', 'More than one right answer', 'Spelling or wording', 'Offensive', 'Something else'];
// Shown in place of a county whenever the other side is the computer.
export const COMPUTER = 'Computer player';
