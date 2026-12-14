import { z } from 'zod';

const HTTP_URL = /^https?:\/\/[^\s"'<>`\\]+$/i;
const LOCAL_PATH = /^\/[^\s"'<>`\\]*$/;
const DATA_IMAGE = /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/i;

/** Rechaza comillas, espacios, backslashes y controles: evita romper atributos o CSS. */
function isSafeImageUrl(value: string): boolean {
  if (value === '') return true;
  if (HTTP_URL.test(value)) return true;
  if (LOCAL_PATH.test(value)) return true;
  return DATA_IMAGE.test(value);
}

/**
 * URL de recurso grafico: http(s), ruta servida por la API (`/api/media/...`,
 * `/...`) o data URL de imagen. Se usa en fichas y en la presentacion de grupos.
 */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    isSafeImageUrl,
    'Debe ser una URL http(s), una ruta local o una imagen data: validas y sin caracteres peligrosos.',
  );
