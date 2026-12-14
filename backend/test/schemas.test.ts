import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { imageUrlSchema } from '../src/http/lib/schemas.js';

describe('imageUrlSchema', () => {
  it('acepta rutas locales, http(s) y data URLs de imagen', () => {
    const ok = [
      '',
      '/api/media/' + 'a'.repeat(64) + '.png',
      'https://cdn.ejemplo.com/foto.webp?v=2',
      'data:image/png;base64,iVBORw0KGgo=',
    ];
    for (const value of ok) {
      assert.equal(imageUrlSchema.safeParse(value).success, true, value);
    }
  });

  it('rechaza comillas, espacios, controles y esquemas peligrosos', () => {
    const bad = [
      '/api/media/x.png" onerror="alert(1)',
      "https://ejemplo.com/a'b.png",
      'https://ejemplo.com/<script>',
      'java\nscript:alert(1)',
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'data:image/png;base64,abc"def',
      '/api/media/x.png\\evil',
    ];
    for (const value of bad) {
      assert.equal(imageUrlSchema.safeParse(value).success, false, JSON.stringify(value));
    }
  });
});
