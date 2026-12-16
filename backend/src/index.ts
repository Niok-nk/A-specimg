import './bootstrap-env.js';

import { createContainer } from './container.js';
import { buildServer } from './http/server.js';

/**
 * Arranque sin top-level await: Hostinger LiteSpeed carga el entrypoint con
 * `require()` y Node rechaza grafos ESM con await en el nivel superior
 * (ERR_REQUIRE_ASYNC_MODULE). Todo el await vive dentro de funciones async.
 */
async function main(): Promise<void> {
  const container = createContainer();
  const app = await buildServer(container);

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;

    app.log.info({ signal }, 'shutting_down');
    try {
      await app.close();
      await container.prisma.$disconnect();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, 'shutdown_failed');
      process.exit(1);
    }
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ port: container.config.port, host: '0.0.0.0' });
  } catch (error) {
    app.log.error({ err: error }, 'listen_failed');
    process.exit(1);
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
