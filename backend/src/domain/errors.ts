/**
 * Errores de aplicacion con codigo estable.
 *
 * El codigo es lo que consume el frontend (`error.code`); el mensaje es solo
 * para humanos. Nunca se expone informacion interna (stack, SQL, etc.).
 */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class UnauthorizedError extends AppError {
  constructor(code = 'unauthorized', message = 'Necesitas iniciar sesion.') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(code = 'forbidden', message = 'No tienes permisos para esta accion.') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(code = 'not_found', message = 'El recurso no existe.') {
    super(404, code, message);
  }
}

export class ConflictError extends AppError {
  constructor(code = 'conflict', message = 'La operacion entra en conflicto con el estado actual.') {
    super(409, code, message);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Datos invalidos.', details?: unknown) {
    super(422, 'validation_error', message, details);
  }
}
