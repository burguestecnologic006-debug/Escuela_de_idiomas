'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const { createApp } = require('../src/app');
const sec = require('../src/security');

let srv, base, ctx, dir;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ilc-test-'));
  ctx = createApp({ dataDir: dir, production: false });
  await new Promise((r) => { srv = ctx.app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${srv.address().port}`;
  const now = Date.now();
  ctx.db.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES('Profe Test','profe@test.co',?,'teacher',?)").run(await sec.hashPassword('ClaveDocente#2026'), now);
});
after(() => { srv.close(); ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const client = () => ({ cookie: '' });
async function call(c, method, url, body, extra = {}) {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch', cookie: c.cookie, ...extra }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.getSetCookie();
  if (sc.length) { const m = sc[0].split(';')[0]; c.cookie = m.endsWith('=') ? '' : m; }
  const buf = Buffer.from(await r.arrayBuffer());
  let json; try { json = JSON.parse(buf.toString()); } catch (e) { /* no es JSON */ }
  return { status: r.status, json, buf, headers: r.headers };
}
async function upload(c, url, file, name, fields = {}) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  fd.append('file', new Blob([file]), name);
  const r = await fetch(base + url, { method: 'POST', headers: { 'x-requested-with': 'fetch', cookie: c.cookie }, body: fd });
  const t = await r.text(); let json; try { json = JSON.parse(t); } catch (e) { /* */ }
  return { status: r.status, json };
}
const pdf = async (pages = 2) => { const d = await PDFDocument.create(); for (let i = 0; i < pages; i++) d.addPage([400, 500]).drawText(`Present simple ${i + 1}`); return Buffer.from(await d.save()); };
const reg = (code, over = {}) => ({ name: 'Ana Pérez', email: 'ana@test.co', password: 'UnaClaveSegura2026', code, consent: true, adult: true, ...over });

let teacher, code, ana, guideId, taskId;

test('el docente inicia sesión y crea un código de acceso', async () => {
  teacher = client();
  assert.equal((await call(teacher, 'POST', '/api/login', { email: 'profe@test.co', password: 'ClaveDocente#2026' })).status, 200);
  const r = await call(teacher, 'POST', '/api/admin/codes', { label: 'Grupo B1', max_uses: 2 });
  assert.equal(r.status, 201);
  assert.match(r.json.code, /^ILC-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  code = r.json.code;
});

test('el registro exige código válido, contraseña fuerte y consentimiento', async () => {
  const c = client();
  assert.equal((await call(c, 'POST', '/api/register', reg('ILC-AAAA-BBBB'))).status, 400);
  assert.equal((await call(c, 'POST', '/api/register', reg(code, { password: 'corta' }))).status, 400);
  assert.equal((await call(c, 'POST', '/api/register', reg(code, { password: 'ana@test.co1234' }))).status, 400);
  assert.equal((await call(c, 'POST', '/api/register', reg(code, { consent: false }))).status, 400);
  assert.equal((await call(c, 'POST', '/api/register', reg(code, { adult: false }))).status, 400);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM users').get().n, 1, 'no debió crearse ningún usuario');
});

test('un estudiante se registra con el código (sin importar mayúsculas ni guiones)', async () => {
  ana = client();
  const r = await call(ana, 'POST', '/api/register', reg(code.toLowerCase().replace(/-/g, ' ')));
  assert.equal(r.status, 201);
  assert.equal(r.json.user.role, 'student');
  assert.equal(JSON.stringify(r.json).includes('password'), false);
  assert.equal((await call(ana, 'GET', '/api/me')).json.user.email, 'ana@test.co');
});

test('la contraseña se guarda con scrypt y nunca en texto plano', () => {
  const row = ctx.db.prepare("SELECT * FROM users WHERE email='ana@test.co'").get();
  assert.match(row.password_hash, /^scrypt\$32768\$8\$1\$/);
  assert.equal(JSON.stringify(row).includes('UnaClaveSegura2026'), false);
  assert.ok(row.consent_at && row.consent_version);
});

test('el código respeta su límite de usos y el correo no se repite', async () => {
  assert.equal((await call(client(), 'POST', '/api/register', reg(code))).status, 400, 'correo repetido');
  assert.equal((await call(client(), 'POST', '/api/register', reg(code, { email: 'luis@test.co', name: 'Luis' }))).status, 201);
  assert.equal((await call(client(), 'POST', '/api/register', reg(code, { email: 'otra@test.co', name: 'Otra' }))).status, 400, 'código agotado');
});

test('la API rechaza peticiones sin el encabezado propio o con otro origen (CSRF)', async () => {
  const noHeader = await fetch(base + '/api/logout', { method: 'POST', headers: { cookie: ana.cookie } });
  assert.equal(noHeader.status, 403);
  const foreign = await call(ana, 'POST', '/api/password', { current: 'x', next: 'y' }, { origin: 'https://sitio-malo.example' });
  assert.equal(foreign.status, 403);
});

test('permisos: sin sesión 401, estudiante no entra a rutas del docente', async () => {
  assert.equal((await call(client(), 'GET', '/api/guides')).status, 401);
  assert.equal((await call(ana, 'GET', '/api/admin/codes')).status, 403);
  assert.equal((await call(ana, 'GET', '/api/admin/students')).status, 403);
  assert.equal((await call(ana, 'POST', '/api/admin/codes', { label: 'x' })).status, 403);
});

test('el docente sube una guía PDF y se rechazan archivos falsos o de otro tipo', async () => {
  const ok = await upload(teacher, '/api/admin/guides', await pdf(), 'Presente simple.pdf', { title: 'Presente simple', level: 'A2', description: 'Reglas y ejercicios' });
  assert.equal(ok.status, 201);
  guideId = ok.json.id;
  assert.equal((await upload(teacher, '/api/admin/guides', Buffer.from('esto no es un pdf'), 'falso.pdf', { title: 'Falso' })).status, 400);
  assert.equal((await upload(teacher, '/api/admin/guides', Buffer.from('MZ'), 'virus.exe', { title: 'Exe' })).status, 400);
  assert.equal((await upload(ana, '/api/admin/guides', await pdf(), 'x.pdf', { title: 'No debería' })).status, 403);
  assert.equal(fs.readdirSync(path.join(dir, 'uploads', 'guides')).length, 1, 'solo debe quedar el archivo válido');
});

test('el estudiante descarga la guía marcada con su nombre y la descarga queda registrada', async () => {
  const list = await call(ana, 'GET', '/api/guides');
  assert.equal(list.json.guides.length, 1);
  assert.equal(JSON.stringify(list.json).includes('stored_name'), false);
  const r = await call(ana, 'GET', `/api/guides/${guideId}/download`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'application/pdf');
  assert.equal(r.headers.get('x-watermark'), 'applied');
  assert.match(r.headers.get('content-disposition'), /attachment; filename="Presente simple.pdf"/);
  const out = await PDFDocument.load(r.buf);
  assert.equal(out.getPageCount(), 2);
  assert.ok(r.buf.length > (await pdf()).length, 'el PDF marcado debe ser mayor que el original');
  assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM downloads').get().n, 1);
});

test('una guía despublicada deja de verse y de descargarse para estudiantes', async () => {
  assert.equal((await call(teacher, 'PATCH', `/api/admin/guides/${guideId}`, { published: false })).status, 200);
  assert.equal((await call(ana, 'GET', '/api/guides')).json.guides.length, 0);
  assert.equal((await call(ana, 'GET', `/api/guides/${guideId}/download`)).status, 404);
  await call(teacher, 'PATCH', `/api/admin/guides/${guideId}`, { published: true });
});

test('tareas: subir, validar firma, privacidad entre estudiantes y borrado', async () => {
  assert.equal((await upload(ana, '/api/submissions', Buffer.from('no soy png'), 'foto.png', { note: 'x' })).status, 400);
  const up = await upload(ana, '/api/submissions', PNG, 'mi tarea.png', { note: 'Ejercicio 3', guide_id: String(guideId) });
  assert.equal(up.status, 201);
  taskId = up.json.id;
  const mine = await call(ana, 'GET', '/api/submissions');
  assert.equal(mine.json.submissions[0].guide_title, 'Presente simple');
  const luis = client();
  await call(luis, 'POST', '/api/login', { email: 'luis@test.co', password: 'UnaClaveSegura2026' });
  assert.equal((await call(luis, 'GET', `/api/submissions/${taskId}/download`)).status, 404, 'otro estudiante no puede ver la tarea');
  const t = await call(teacher, 'GET', `/api/submissions/${taskId}/download`);
  assert.equal(t.status, 200);
  assert.deepEqual(t.buf, PNG);
  assert.equal((await call(teacher, 'GET', '/api/admin/submissions')).json.submissions.length, 1);
  assert.equal((await call(ana, 'DELETE', `/api/submissions/${taskId}`)).status, 200);
  assert.equal(fs.readdirSync(path.join(dir, 'uploads', 'submissions')).length, 0);
});

test('bloqueo temporal tras 5 intentos fallidos', async () => {
  const c = client();
  for (let i = 0; i < 5; i++) assert.equal((await call(c, 'POST', '/api/login', { email: 'luis@test.co', password: 'mala-contraseña' })).status, 401);
  assert.equal((await call(c, 'POST', '/api/login', { email: 'luis@test.co', password: 'UnaClaveSegura2026' })).status, 429);
  ctx.db.prepare("UPDATE users SET locked_until=0 WHERE email='luis@test.co'").run();
  assert.equal((await call(c, 'POST', '/api/login', { email: 'luis@test.co', password: 'UnaClaveSegura2026' })).status, 200);
});

test('el docente restablece una contraseña y el estudiante debe cambiarla', async () => {
  const list = await call(teacher, 'GET', '/api/admin/students');
  const luisRow = list.json.students.find((s) => s.email === 'luis@test.co');
  const reset = await call(teacher, 'POST', `/api/admin/students/${luisRow.id}/reset`);
  assert.match(reset.json.password, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const c = client();
  assert.equal((await call(c, 'POST', '/api/login', { email: 'luis@test.co', password: 'UnaClaveSegura2026' })).status, 401, 'la clave anterior ya no sirve');
  const login = await call(c, 'POST', '/api/login', { email: 'luis@test.co', password: reset.json.password });
  assert.equal(login.json.user.must_change, true);
  assert.equal((await call(c, 'GET', '/api/guides')).status, 403, 'bloqueado hasta cambiar la clave');
  assert.equal((await call(c, 'POST', '/api/password', { current: reset.json.password, next: 'corta' })).status, 400);
  assert.equal((await call(c, 'POST', '/api/password', { current: reset.json.password, next: 'NuevaClaveSegura2026' })).status, 200);
  assert.equal((await call(c, 'GET', '/api/guides')).status, 200);
});

test('cerrar sesión invalida la cookie y los archivos internos no son públicos', async () => {
  const c = client();
  await call(c, 'POST', '/api/login', { email: 'ana@test.co', password: 'UnaClaveSegura2026' });
  const old = c.cookie;
  await call(c, 'POST', '/api/logout');
  assert.equal((await call({ cookie: old }, 'GET', '/api/me')).json.user, null);
  for (const p of ['/ilc.sqlite', '/data/ilc.sqlite', '/src/app.js', '/package.json', '/uploads/guides/x.pdf']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});

test('cabeceras de seguridad presentes', async () => {
  const r = await fetch(base + '/');
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
  const login = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' }, body: JSON.stringify({ email: 'ana@test.co', password: 'UnaClaveSegura2026' }) });
  const cookie = login.headers.getSetCookie()[0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
});

test('eliminar la cuenta borra al usuario, sus tareas y sus archivos', async () => {
  await upload(ana, '/api/submissions', PNG, 'otra.png', {});
  assert.equal(fs.readdirSync(path.join(dir, 'uploads', 'submissions')).length, 1);
  assert.equal((await call(ana, 'DELETE', '/api/account', { password: 'incorrecta' })).status, 400);
  assert.equal((await call(ana, 'DELETE', '/api/account', { password: 'UnaClaveSegura2026' })).status, 200);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) n FROM users WHERE email='ana@test.co'").get().n, 0);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM downloads').get().n, 0);
  assert.equal(fs.readdirSync(path.join(dir, 'uploads', 'submissions')).length, 0);
  assert.equal((await call(client(), 'POST', '/api/login', { email: 'ana@test.co', password: 'UnaClaveSegura2026' })).status, 401);
  assert.equal((await call(teacher, 'DELETE', '/api/account', { password: 'ClaveDocente#2026' })).status, 403);
});
