import express from 'express';
import multer from 'multer';
import { Document, Packer, Paragraph, HeadingLevel } from 'docx';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import History from '../models/History.js';

const router = express.Router();
const run = promisify(execFile);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const log = (type, name) => {
  if (mongoose.connection.readyState === 1) History.create({ type, name }).catch(console.error);
};

router.post('/text-to-docx', async (req, res, next) => {
  try {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Text is required' });

    const children = text.split(/\r?\n/).map(line => {
      if (line.startsWith('## ')) return new Paragraph({ text: line.slice(3), heading: HeadingLevel.HEADING_2 });
      if (line.startsWith('# ')) return new Paragraph({ text: line.slice(2), heading: HeadingLevel.HEADING_1 });
      if (line.startsWith('- ')) return new Paragraph({ text: line.slice(2), bullet: { level: 0 } });
      return new Paragraph(line);
    });

    const buffer = await Packer.toBuffer(new Document({ sections: [{ children }] }));
    log('text-to-docx', 'document.docx');
    res.attachment('document.docx').send(buffer);
  } catch (error) {
    next(error);
  }
});

router.post('/doc-to-pdf', upload.single('file'), async (req, res, next) => {
  const ext = path.extname(req.file?.originalname || '').toLowerCase();
  if (!['.doc', '.docx'].includes(ext)) return res.status(400).json({ error: 'Upload a .doc or .docx file' });

  const dir = await mkdtemp(path.join(tmpdir(), 'conv-'));
  try {
    const input = path.join(dir, 'input' + ext);
    await writeFile(input, req.file.buffer);
    await run(process.env.SOFFICE || 'soffice',
      ['--headless', `-env:UserInstallation=file://${dir}/profile`, '--convert-to', 'pdf', '--outdir', dir, input],
      { timeout: 60000 });
    const pdf = await readFile(path.join(dir, 'input.pdf'));
    log('doc-to-pdf', req.file.originalname);
    res.attachment('converted.pdf').send(pdf);
  } catch (error) {
    next(error);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

export default router;
