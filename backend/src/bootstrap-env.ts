/**
 * Ajustes de entorno para el motor de Prisma.
 *
 * En Hostinger (CloudLinux/LVE) el runtime de Tokio con varios hilos falla al
 * crear workers y el query engine paniquea con "PANIC: timer has gone away".
 * Un solo worker evita el problema. Se puede sobrescribir con la variable de
 * entorno TOKIO_WORKER_THREADS si el servidor lo permite.
 */
process.env.TOKIO_WORKER_THREADS ??= '1';
