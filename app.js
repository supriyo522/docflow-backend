import dotenv from 'dotenv';

dotenv.config({ path: new URL('.env', import.meta.url) });

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import aiRoutes from './routes/ai.js';
import documentRoutes from './routes/documents.js';
import historyRoutes from './routes/history.js';

const app = express();

const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://docflow-frontend-three.vercel.app',
  ...String(process.env.CLIENT_URL || '').split(',').map(origin => origin.trim()).filter(Boolean),
]);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS blocked origin: ${origin}`));
  },
}));
app.use(express.json({ limit: '200kb' }));

if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI).catch(error => console.error('MongoDB:', error.message));
}

app.use('/api', aiRoutes);
app.use('/api', documentRoutes);
app.use('/api', historyRoutes);

app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Something went wrong. Check the server log.' });
});

export default app;
