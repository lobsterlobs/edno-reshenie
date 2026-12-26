#!/usr/bin/env node
// Локален тест на услугата за статистика (stats/worker.js) без Cloudflare:
// същият код, а базата D1 се симулира с вградения в Node SQLite (node:sqlite, Node 22.13+).
//   node tools/stats-dev.mjs [--port=8788] [--db=stats-dev.sqlite] [--origin=http://localhost:8080] [--password=test]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import worker from '../stats/worker.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const db = new DatabaseSync(args.db || ':memory:');
db.exec(fs.readFileSync(path.join(ROOT, 'stats/migrations/0001_init.sql'), 'utf8'));

// Минимален D1 интерфейс: prepare().bind().run()/all()/first(), batch().
class Stmt {
  constructor(sql, params = []) { this.sql = sql; this.params = params; }
  bind(...p) { return new Stmt(this.sql, p); }
  async run() { db.prepare(this.sql).run(...this.params); return { success: true }; }
  async all() { return { results: db.prepare(this.sql).all(...this.params) }; }
  async first() { return db.prepare(this.sql).get(...this.params) ?? null; }
}
const env = {
  DB: { prepare: (sql) => new Stmt(sql), batch: async (list) => { db.exec('BEGIN'); try { for (const s of list) await s.run(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } return []; } },
  ALLOWED_ORIGINS: args.origin || 'http://localhost:8080',
  SITE_URL: args.site || args.origin || 'http://localhost:8080',
  ADMIN_PASSWORD: args.password || 'test',
  SESSION_SECRET: 'dev-secret-' + Math.random(),
};
const port = +(args.port || 8788);
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  try {
    const out = await worker.fetch(r, env);
    const h = {}; out.headers.forEach((v, k) => { h[k] = v; });
    res.writeHead(out.status, h); res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) { console.error(e); res.writeHead(500); res.end(String(e)); }
}).listen(port, () => console.log(`[stats-dev] http://localhost:${port}  (admin: /admin, парола: ${env.ADMIN_PASSWORD}, сайт: ${env.ALLOWED_ORIGINS})`));
