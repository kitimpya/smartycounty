import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import { logoSvg } from './shared/logo.js';

// Drawn into the page itself, so it appears at once and follows the light and dark themes.
const logo = logoSvg({ ink: 'var(--logo-ink)', lime: 'var(--logo-lime)', back: 'var(--logo-back)' }, 'aria-hidden="true"');

export default defineConfig({
  build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000', '/og': 'http://localhost:3000', '/avatar': 'http://localhost:3000', '/ws': { target: 'ws://localhost:3000', ws: true } } },
  plugins: [{ name: 'logo', transformIndexHtml: (html) => html.replace('<!--logo-->', () => logo) }, {
    // In development Vite serves the page itself, so the settings the server normally adds come from .env.
    name: 'dev-settings', apply: 'serve',
    async transformIndexHtml(html) {
      try { process.loadEnvFile(); } catch { /* no .env file */ }
      const { SUPABASE_URL: supabaseUrl, SUPABASE_PUBLISHABLE_KEY: supabaseKey, TURNSTILE_SITE_KEY: turnstile } = process.env;
      return html.replace('<!--/head-->', `<script type="application/json" id="cfg">${JSON.stringify({ supabaseUrl, supabaseKey, turnstile, url: 'http://localhost:5173' })}</script>`);
    },
  }, {
    // Compresses once at build time, so the server does no work and holds nothing in memory.
    name: 'compress', apply: 'build',
    async closeBundle() {
      for (const f of await readdir('dist', { recursive: true, withFileTypes: true })) {
        if (!f.isFile() || !/\.(js|css|svg|txt|webmanifest)$/.test(f.name)) continue;
        const path = join(f.parentPath, f.name), body = await readFile(path);
        if (body.length < 700) continue;
        await writeFile(path + '.br', brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
        await writeFile(path + '.gz', gzipSync(body, { level: 9 }));
      }
    },
  }],
  test: { include: ['tests/unit/**/*.test.js', 'tests/integration/**/*.test.js'], testTimeout: 60000, hookTimeout: 60000, fileParallelism: false },
});
