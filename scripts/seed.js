// Loads questions from a file into the bank. Every one starts as "pending" until a person reviews it.
// Usage: npm run db:seed -- content/questions.jsonl
// Each line: ["category","difficulty","question","right answer","wrong","wrong","wrong","explanation","source (optional)"]
import { readFile } from 'node:fs/promises';
import { db } from '../server/db.js';

const file = process.argv[2] ?? 'content/questions.jsonl';
const items = (await readFile(file, 'utf8')).trim().split('\n').map((line) => {
  const [category, difficulty, text, answer, w1, w2, w3, explanation, source] = JSON.parse(line);
  return { category, difficulty, text, options: [answer, w1, w2, w3], correct: 0, explanation, source };
});
const { rows } = await db.query('select private.import_questions($1) as n', [JSON.stringify(items)]);
console.log(`${rows[0].n} questions added, ${items.length - rows[0].n} already there.`);
await db.end();
