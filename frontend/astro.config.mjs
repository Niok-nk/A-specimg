// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // En producción el sitio es estático en Vercel y `/api/*` se reescribe
  // hacia Render (ver README). En local el proxy mantiene el mismo origen,
  // así la cookie de sesión es first-party en ambos entornos.
  vite: {
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: false,
        },
      },
    },
  },
});
