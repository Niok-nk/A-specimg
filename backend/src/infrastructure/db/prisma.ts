import { PrismaClient } from '@prisma/client';

const SLOW_QUERY_MS = 200;

/**
 * Cliente Prisma unico por proceso.
 *
 * Se suscribe a los eventos de consulta para registrar las lentas (>200 ms) en
 * `warn`, cumpliendo el punto "monitoriza consultas de DB" del checklist.
 */
export function createPrismaClient(): PrismaClient {
  process.env.TOKIO_WORKER_THREADS ??= '1';

  const prisma = new PrismaClient({
    log: [
      { emit: 'event', level: 'query' },
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });

  prisma.$on('query', (event) => {
    if (event.duration >= SLOW_QUERY_MS) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          msg: 'slow_query',
          durationMs: event.duration,
          query: event.query.slice(0, 300),
        }),
      );
    }
  });
  prisma.$on('warn', (event) => console.warn(JSON.stringify({ level: 'warn', msg: event.message })));
  prisma.$on('error', (event) => console.error(JSON.stringify({ level: 'error', msg: event.message })));

  return prisma;
}
