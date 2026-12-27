import express from 'express';
import https from 'node:https';

const router = express.Router();

const openRouterRequest = (payload, apiKey) => new Promise((resolve, reject) => {
  const request = https.request('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    timeout: 90000,
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
      'HTTP-Referer': process.env.CLIENT_URL || 'http://localhost:5173',
      'X-Title': 'AI Doc Tool',
    },
  }, response => {
    let body = '';
    response.on('data', chunk => { body += chunk; });
    response.on('end', () => {
      let parsed;
      try { parsed = JSON.parse(body); } catch { parsed = { error: body }; }

      if (response.statusCode >= 400) {
        const message = parsed.error?.message || parsed.error || 'OpenRouter request failed';
        const error = new Error(typeof message === 'string' ? message : 'OpenRouter request failed');
        error.statusCode = response.statusCode;
        reject(error);
      } else {
        resolve(parsed);
      }
    });
  });

  request.setTimeout(90000, () => {
    request.destroy(new Error('OpenRouter request timed out'));
  });
  request.on('error', reject);
  request.write(payload);
  request.end();
});

router.post('/ai-write', async (req, res) => {
  const prompt = req.body?.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) return res.status(400).json({ error: 'Prompt is required' });

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'OPENROUTER_API_KEY is missing' });

  const payload = JSON.stringify({
    model: process.env.AI_MODEL || 'openrouter/free',
    max_tokens: 3000,
    messages: [
      {
        role: 'system',
        content: 'You are a professional document writer. Create a polished, complete document in clean plain text. Start with "# " for the main title, use "## " for section headings, and use "- " for list items. Do not wrap output in code fences or add commentary outside the document. Keep paragraphs concise and use realistic placeholders only where personal details are not provided.',
      },
      { role: 'user', content: prompt },
    ],
  });

  try {
    const data = await openRouterRequest(payload, apiKey);
    const choice = data.choices?.[0];
    const rawText = choice?.message?.content ?? choice?.text;

    let text;
    if (typeof rawText === 'string') text = rawText;
    else if (Array.isArray(rawText)) {
      text = rawText.map(part => typeof part === 'string' ? part : part?.text).filter(Boolean).join('\n');
    }

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(502).json({ error: 'OpenRouter returned no document text. Please try again.' });
    }

    text = text
      .replace(/```(?:markdown|text)?/gi, '')
      .replace(/```/g, '')
      .replace(/\r/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    res.json({ text });
  } catch (error) {
    console.error(error);
    res.status(error.statusCode || 502).json({ error: error.message || 'Could not contact OpenRouter' });
  }
});

export default router;
