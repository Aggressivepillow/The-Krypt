import node from '@astrojs/node';
import { defineConfig } from 'astro/config';

export default defineConfig({
  // The front page is built once. Pages under auth, enlist and dossier run on the server.
  output: 'static',
  adapter: node({ mode: 'standalone' }),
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
