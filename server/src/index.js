import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import materialRoutes from './routes/materials.js';
import moderationRoutes from './routes/moderation.js';
import { seedIfEmpty } from './seed.js';
import { migrate } from './migrate.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/moderation', moderationRoutes);

// Serve the built React app in production (npm run build in /client)
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: `Файл больше ${config.maxFileMb} МБ` });
  }
  console.error(err);
  res.status(500).json({ error: 'Ошибка сервера' });
});

// First start on a new database: create tables + demo accounts automatically
await migrate();
await seedIfEmpty();
app.listen(config.port, () => console.log(`PeerNotes → http://localhost:${config.port}`));
