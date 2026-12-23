// Runs the game server and Vite together. Vite passes /api and /ws through to the server.
import { spawn } from 'node:child_process';
const run = (cmd, args, env = {}) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
run('npx', ['vite', 'build']).on('exit', (code) => {
  if (code) process.exit(code);
  const kids = [run('node', ['--watch', 'server/index.js'], { PORT: '3000', PUBLIC_URL: 'http://localhost:3000', ALLOWED_ORIGINS: 'http://localhost:5173' }), run('npx', ['vite'])];
  kids.forEach((k) => k.on('exit', () => { kids.forEach((x) => x.kill()); process.exit(); }));
});
