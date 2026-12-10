// QuickTask API: local stand-in for the cloud architecture in docs/architecture.md
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.TOKEN_SECRET || 'dev-only-secret-change-me'; // Secrets Manager in the cloud
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

// ---- Identity (Cognito stand-in) ----
const USERS = {
  alice: { password: 'alice123', role: 'user' },
  bob: { password: 'bob123', role: 'user' },
  admin: { password: 'admin123', role: 'admin' },
};
const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (p) => crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
function issueToken(username, role) {
  const payload = b64(JSON.stringify({ sub: username, role, exp: Date.now() + 60 * 60 * 1000 }));
  return `${payload}.${sign(payload)}`;
}
function verifyToken(token) {
  const [payload, sig] = (token || '').split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
}

// ---- Storage (RDS / S3 stand-in) ----
fs.mkdirSync(DATA_DIR, { recursive: true });
const load = () => { try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return []; } };
const save = (tasks) => fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2));

// ---- App ----
const app = express();
app.use(express.json({ limit: '10kb' }));

// Structured logs (CloudWatch stand-in)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => console.log(JSON.stringify({
    t: new Date().toISOString(), method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start,
  })));
  next();
});

// Rate limiting (WAF stand-in): 60 requests / minute / IP
const hits = new Map();
app.use((req, res, next) => {
  const now = Date.now();
  const rec = hits.get(req.ip) || { n: 0, reset: now + 60000 };
  if (now > rec.reset) { rec.n = 0; rec.reset = now + 60000; }
  rec.n++; hits.set(req.ip, rec);
  if (rec.n > 60) return res.status(429).json({ error: 'Too many requests' });
  next();
});

const auth = (req, res, next) => {
  const user = verifyToken((req.headers.authorization || '').replace('Bearer ', ''));
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  req.user = user; next();
};

app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() })); // ALB health check

app.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = USERS[username];
  if (!u || u.password !== password) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ token: issueToken(username, u.role), role: u.role });
});

app.get('/api/tasks', auth, (req, res) => {
  const all = load();
  res.json(req.user.role === 'admin' ? all : all.filter((t) => t.owner === req.user.sub));
});

app.post('/api/tasks', auth, (req, res) => {
  const title = String((req.body || {}).title || '').trim().slice(0, 120);
  if (!title) return res.status(400).json({ error: 'title required' });
  const tasks = load();
  const task = { id: crypto.randomUUID(), title, done: false, owner: req.user.sub, createdAt: new Date().toISOString() };
  tasks.push(task); save(tasks);
  res.status(201).json(task);
});

app.patch('/api/tasks/:id', auth, (req, res) => {
  const tasks = load();
  const t = tasks.find((x) => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: 'Not found' });
  if (t.owner !== req.user.sub && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  t.done = !t.done; save(tasks); res.json(t);
});

app.delete('/api/tasks/:id', auth, (req, res) => {
  const tasks = load();
  const t = tasks.find((x) => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: 'Not found' });
  if (t.owner !== req.user.sub && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  save(tasks.filter((x) => x.id !== t.id)); res.status(204).end();
});

app.use(express.static(path.join(__dirname, 'public'))); // CloudFront + S3 stand-in

if (require.main === module) app.listen(PORT, () => console.log(`QuickTask API running at http://localhost:${PORT}`));
module.exports = app;
