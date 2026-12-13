import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Content Security Policy for the production build: scripts may only come from
 * this site (no inline or injected scripts) and the page cannot load plugins,
 * change its base URL or post forms elsewhere. Dev mode is left alone because
 * Vite's hot reload relies on inline scripts.
 */
function contentSecurityPolicy(apiUrl: string): string {
  const api = apiUrl ? ` ${new URL(apiUrl).origin}` : '';
  return [
    "default-src 'self'",
    "script-src 'self'",
    // Animations and some components set inline styles.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${api}`,
    "font-src 'self' data:",
    `connect-src 'self'${api}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/** Headers a <meta> tag cannot set; also sent by `vite preview` and listed in the README for hosts. */
const SECURITY_HEADERS = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const csp = contentSecurityPolicy(env.VITE_API_URL || '');
  const cspPlugin: Plugin = {
    name: 'avigen-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
        injectTo: 'head-prepend',
      },
    ],
  };
  return {
    plugins: [react(), cspPlugin],
    server: {
      // Only this computer can open the dev server. To try the site on a phone on
      // the same network, run `npm run dev:web -- --host` while you need it.
      host: 'localhost',
      port: 5173,
      strictPort: true,
      // Same-origin proxy avoids CORS and "localhost points to the wrong device" problems.
      proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
    },
    preview: {
      port: 4173,
      headers: { ...SECURITY_HEADERS, 'Content-Security-Policy': `${csp}; frame-ancestors 'none'` },
      proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
    },
  };
});
