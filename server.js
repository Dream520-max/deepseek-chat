import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const port = process.env.PORT || 3000;
const apiKey = process.env.DEEPSEEK_API_KEY;
const model = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

async function chat(req, res) {
  if (!apiKey) return json(res, 500, { error: '服务器未配置 DEEPSEEK_API_KEY' });
  let body = '';
  for await (const chunk of req) body += chunk;
  let messages;
  try { messages = JSON.parse(body).messages; } catch { return json(res, 400, { error: '请求格式错误' }); }
  if (!Array.isArray(messages) || !messages.length) return json(res, 400, { error: 'messages 不能为空' });
  const upstream = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages: messages.slice(-40), stream: true }),
  });
  if (!upstream.ok) return json(res, upstream.status, { error: await upstream.text() });
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  for await (const chunk of upstream.body) res.write(chunk);
  res.end();
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

http.createServer(async (req, res) => {
  try {
    if (req.url === '/health') return json(res, 200, { ok: true });
    if (req.url === '/api/chat' && req.method === 'POST') return await chat(req, res);
    const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    const file = join(root, path);
    if (!file.startsWith(root)) return json(res, 403, { error: 'forbidden' });
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    json(res, 404, { error: 'not found' });
  }
}).listen(port, '0.0.0.0', () => console.log(`listening on ${port}`));
