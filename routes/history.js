import express from 'express';
import mongoose from 'mongoose';
import History from '../models/History.js';

const router = express.Router();

router.get('/history', async (req, res) => {
  if (mongoose.connection.readyState !== 1) return res.json([]);
  res.json(await History.find().sort({ createdAt: -1 }).limit(20));
});

export default router;
