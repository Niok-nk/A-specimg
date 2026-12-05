import type { FastifyPluginAsync } from 'fastify';

/** Health check publico (Render y monitoreo externo). */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', { config: { public: true } }, async () => ({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  }));
};
