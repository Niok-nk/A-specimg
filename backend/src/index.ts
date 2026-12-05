import { createContainer } from './container.js';
import { buildServer } from './http/server.js';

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
