// Run with the server started: npm start (in another terminal), then npm test
const base = process.env.BASE || 'http://localhost:3000';
const assert = require('assert');
(async () => {
  let r = await fetch(base + '/health'); assert.equal(r.status, 200); console.log('✓ health');
  r = await fetch(base + '/api/tasks'); assert.equal(r.status, 401); console.log('✓ unauthenticated blocked');
  r = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: 'alice123' }) });
  const { token } = await r.json(); assert.ok(token); console.log('✓ login');
  const h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  r = await fetch(base + '/api/tasks', { method: 'POST', headers: h, body: JSON.stringify({ title: 'smoke test task' }) });
  const task = await r.json(); assert.equal(r.status, 201); console.log('✓ create task');
  r = await fetch(base + '/api/tasks/' + task.id, { method: 'DELETE', headers: h }); assert.equal(r.status, 204); console.log('✓ delete task');
  console.log('All checks passed');
})().catch((e) => { console.error('✗ failed:', e.message); process.exit(1); });
