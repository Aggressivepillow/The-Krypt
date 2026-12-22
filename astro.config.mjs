import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { defineConfig } from 'astro/config';

export default defineConfig({
  // Link previews need a full address.
  site: 'https://enter-the-krypt.vercel.app',
  // The front page is built once. Pages under auth, enlist and dossier run on the server.
  output: 'static',
  // Vercel sets VERCEL while it builds. Everywhere else, and in the tests, the site is a Node server.
  adapter: process.env.VERCEL ? vercel() : node({ mode: 'standalone' }),
  compressHTML: true,
  // Emits a Content-Security-Policy meta tag with hashes for the site's own code.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ],
    },
  },
});
