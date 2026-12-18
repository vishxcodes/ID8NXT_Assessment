import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { isIsoDate, seedUsage, Usage } from './usage.js';

const app = express();
const port = Number(process.env.PORT ?? 4000);

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

app.get('/api/services', async (_request, response, next) => {
  try {
    const services = await Usage.distinct('service').sort();
    response.json({ data: services });
  } catch (error) {
    next(error);
  }
});

app.get('/api/usage', async (request, response, next) => {
  try {
    const queryText = (value: unknown): string | undefined | null =>
      value === undefined ? undefined : typeof value === 'string' ? value : null;
    const service = queryText(request.query.service);
    const from = queryText(request.query.from);
    const to = queryText(request.query.to);
    const search = queryText(request.query.search);
    if (service === null || from === null || to === null || search === null) {
      response.status(400).json({ error: 'Filters must be single text values.' });
      return;
    }
    if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) {
      response.status(400).json({ error: 'Dates must use YYYY-MM-DD format.' });
      return;
    }
    if (from && to && from > to) {
      response.status(400).json({ error: 'Start date must be on or before end date.' });
      return;
    }

    const filter: Record<string, unknown> = {};
    if (service?.trim()) filter.service = service.trim().toLowerCase();
    if (from || to) {
      filter.date = {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lte: to } : {}),
      };
    }
    if (search?.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { service: { $regex: escaped, $options: 'i' } },
        { region: { $regex: escaped, $options: 'i' } },
      ];
    }

    const data = await Usage.find(filter).sort({ date: 1, service: 1, region: 1 }).lean();
    response.json({ data, meta: { count: data.length } });
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  console.error(error);
  response.status(500).json({ error: 'The service usage request could not be completed.' });
});

const start = async () => {
  await mongoose.connect(process.env.MONGODB_URI ?? 'mongodb://localhost:27017/service_usage');
  await Usage.syncIndexes();
  const result = await seedUsage();
  console.log(`Loaded ${result.imported} normalized usage records (${result.duplicatesRemoved} exact duplicate removed; ${result.aliasesMerged} service alias merged).`);
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
};

start().catch((error: unknown) => {
  console.error('Could not initialize the API:', error);
  process.exit(1);
});
