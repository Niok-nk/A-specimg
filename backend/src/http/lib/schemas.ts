import { z } from 'zod';

/**
 * URL de recurso grafico: http(s), ruta servida por la API (`/api/media/...`,
 * `/...`) o data URL de imagen. Se usa en fichas y en la presentacion de grupos.
 */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) =>
      value === '' ||
      value.startsWith('/') ||
      /^https?:\/\//i.test(value) ||
      /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(value),
    'Debe ser una URL http(s), una ruta local o una imagen data:',
  );
