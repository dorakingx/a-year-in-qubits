// Local server: serves docs/ and, if GEMINI_API_KEY is set, answers /api/ask.
// The key stays in this process. Start with: node --env-file=.env server/server.mjs
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { askGemini, MAX_QUESTION } from './ask.mjs';

const DOCS = fileURLToPath(new URL('../docs/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.sha256': 'text/plain; charset=utf-8' };

export function createApp({ key = '', model = 'gemini-flash-latest', fetch } = {}) {
  const json = (res, status, body) => {
    res.writeHead(status, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  async function readBody(req) {
    let size = 0;
    const parts = [];
    for await (const part of req) {
      size += part.length;
      if (size > 4096) throw new Error('too large');
      parts.push(part);
    }
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  }

  async function ask(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: 'Use POST.' });
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return json(res, 415, { error: 'Send JSON.' });
    if (!key) return json(res, 503, { error: 'No Gemini key is set on this server.' });
    let question;
    try {
      ({ question } = await readBody(req));
    } catch {
      return json(res, 400, { error: 'The request was not valid.' });
    }
    if (typeof question !== 'string' || !question.trim() || question.length > MAX_QUESTION) return json(res, 400, { error: `Ask a question of 1 to ${MAX_QUESTION} characters.` });
    try {
      const archive = JSON.parse(await fs.readFile(path.join(DOCS, 'data/entries.json'), 'utf8'));
      return json(res, 200, { engine: 'gemini', model, ...(await askGemini({ archive, question: question.trim(), key, model, fetch })) });
    } catch (err) {
      return json(res, 502, { error: err.name === 'TimeoutError' ? 'Gemini took too long' : err.message });
    }
  }

  return http.createServer(async (req, res) => {
    // Only answer for local names, so another website cannot spend the key through DNS tricks.
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
    if (!local.test(req.headers.host ?? '')) return json(res, 403, { error: 'Local use only.' });
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return json(res, 403, { error: 'Local use only.' });
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return json(res, 400, { error: 'Bad address.' });
    }
    if (pathname === '/api/status') return json(res, 200, { gemini: Boolean(key), model: key ? model : null });
    if (pathname === '/api/ask') return ask(req, res);
    const file = path.join(DOCS, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    if (!file.startsWith(DOCS) || pathname.includes('\0')) return json(res, 404, { error: 'Not found.' });
    try {
      const body = await fs.readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      json(res, 404, { error: 'Not found.' });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { GEMINI_API_KEY: key = '', GEMINI_MODEL: model = 'gemini-flash-latest', PORT = '8026' } = process.env;
  createApp({ key, model }).listen(Number(PORT), '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${PORT}/  (${key ? `Gemini on, model ${model}` : 'Gemini off, local search only'})`);
  });
}
