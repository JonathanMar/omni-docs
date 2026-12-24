// Teste de integração: sobe o servidor numa cópia temporária do projeto,
// com o acervo de demonstração, e confere as rotas principais.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = 40000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let dir;
let server;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/api/status`);
      if (res.ok) return;
    } catch { /* ainda subindo */ }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('O servidor não respondeu a tempo.');
}

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omnidocs-server-'));
  for (const f of ['server.js', 'scanner.js', 'package.json']) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  fs.cpSync(path.join(ROOT, 'public'), path.join(dir, 'public'), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'gerar-demo.js'), '--out', dir]);

  server = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await waitForServer();
});

test.after(async () => {
  if (server && server.exitCode === null) {
    // No Windows a pasta só pode ser apagada depois que o processo terminar de fato
    const exited = new Promise(resolve => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test('GET /api/stats resume o acervo', async () => {
  const stats = await (await fetch(`${BASE}/api/stats`)).json();
  assert.ok(stats.totalFiles > 1000);
  assert.ok(stats.totalStudents > 100);
  assert.equal(stats.unidentifiedCount, 0);
  assert.ok(stats.courses.length > 0);
});

test('GET /api/search filtra por texto e pagina', async () => {
  const data = await (await fetch(`${BASE}/api/search?q=santos&limit=10`)).json();
  assert.ok(data.total > 10);
  assert.equal(data.results.length, 10);
  for (const f of data.results) assert.match(f.studentName, /santos/i);
});

test('GET /api/ranking corrige a sobrecontagem de PDFs', async () => {
  const data = await (await fetch(`${BASE}/api/ranking`)).json();
  assert.equal(data.ranking.length, 4);
  assert.ok(data.totalDocsRaw > data.totalDocs, 'PDFs brutos devem ser mais que processos corrigidos');
  for (const r of data.ranking) {
    assert.ok(r.scoreRaw >= r.score, `${r.name}: bruto deve ser >= corrigido`);
  }
});

test('POST /api/config preserva a seção "parsing"', async () => {
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ scanDirectories: ['a'], parsing: { docPrefix: 'DOC' } }));
  const res = await fetch(`${BASE}/api/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scanDirectories: ['b'] })
  });
  assert.equal(res.status, 200);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  assert.deepEqual(saved.scanDirectories, ['b']);
  assert.equal(saved.parsing.docPrefix, 'DOC');
});

test('POST /api/scan sem diretórios não apaga o banco', async () => {
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ scanDirectories: [] }));
  const res = await fetch(`${BASE}/api/scan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 409);
  const stats = await (await fetch(`${BASE}/api/stats`)).json();
  assert.ok(stats.totalFiles > 1000);
});

test('API recusa requisições vindas de outro site e não envia cabeçalhos CORS', async () => {
  const res = await fetch(`${BASE}/api/search?q=santos`, { headers: { Origin: 'https://site-malicioso.example' } });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('access-control-allow-origin'), null);

  const post = await fetch(`${BASE}/api/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://site-malicioso.example' },
    body: JSON.stringify({ scanDirectories: ['C:\\'] })
  });
  assert.equal(post.status, 403);
});

test('API aceita requisições da própria origem', async () => {
  const res = await fetch(`${BASE}/api/stats`, { headers: { Origin: BASE } });
  assert.equal(res.status, 200);
});

test('GET /api/search limita o tamanho da página', async () => {
  const data = await (await fetch(`${BASE}/api/search?limit=100000`)).json();
  assert.equal(data.limit, 200);
  assert.equal(data.results.length, 200);
});
