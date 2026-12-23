import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000', '/og': 'http://localhost:3000', '/ws': { target: 'ws://localhost:3000', ws: true } } },
  plugins: [{
    // In development Vite serves the page itself, so the settings the server normally adds come from .env.
    name: 'dev-settings', apply: 'serve',
    async transformIndexHtml(html) {
      try { process.loadEnvFile(); } catch { /* no .env file */ }
      const { SUPABASE_URL: supabaseUrl, SUPABASE_PUBLISHABLE_KEY: supabaseKey, TURNSTILE_SITE_KEY: turnstile } = process.env;
      return html.replace('<!--/head-->', `<script type="application/json" id="cfg">${JSON.stringify({ supabaseUrl, supabaseKey, turnstile, url: 'http://localhost:5173' })}</script>`);
    },
  }],
  test: { include: ['tests/unit/**/*.test.js', 'tests/integration/**/*.test.js'], testTimeout: 60000, hookTimeout: 60000, fileParallelism: false },
});
