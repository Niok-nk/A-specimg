import { z } from 'zod';

import { ValidationError } from '../../domain/errors.js';

/**
 * Valida una entrada con zod y convierte los errores en `ValidationError`
 * (422) con detalle por campo. Un unico formato de error para toda la API.
 */
export function parseInput<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    throw new ValidationError(
      'Datos invalidos.',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.') || '(body)',
        message: issue.message,
      })),
    );
  }
  return result.data;
}
