import { fileURLToPath } from 'node:url';
import express from 'express';
import { openUsageRepository } from './repository.js';
import { cleanUsage, usageReport, UsageQueryError } from './usage.js';

async function start() {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const repository = await openUsageRepository({
    mongoUri: process.env.MONGODB_URI,
    mongoDb: process.env.MONGODB_DB || 'operations_usage',
    mongoCollection: process.env.MONGODB_COLLECTION || 'daily_usage',
  });
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', source: repository.source });
  });

  app.get('/api/usage', async (request, response) => {
    const data = cleanUsage(await repository.read());
    response.json(usageReport(data, request.query, repository.source));
  });

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));

  app.use((error, _request, response, _next) => {
    if (error instanceof UsageQueryError) {
      response.status(400).json({ error: error.message });
      return;
    }
    console.error(error);
    response.status(500).json({ error: 'Usage data is temporarily unavailable.' });
  });

  const server = app.listen(port, host, () => console.log(`Usage dashboard listening at http://${host}:${port}`));
  server.once('error', async (error) => {
    console.error(error.message);
    process.exitCode = 1;
    await repository.close();
  });

  const stop = () => server.close(() => void repository.close());
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

start().catch((error) => {
  console.error(`Unable to start the usage dashboard. ${error.message}`);
  process.exitCode = 1;
});
