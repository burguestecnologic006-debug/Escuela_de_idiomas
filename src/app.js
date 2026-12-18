'use strict';
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { openDb } = require('./db');
const sec = require('./security');
const { stamp } = require('./pdf');

const CONSENT_VERSION = '2026-12';
const LEVELS = ['General', 'A1', 'A2', 'B1', 'B2', 'C1'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COOKIE = 'ilc_sid';
const SESSION_DAYS = 7;
const MB = 1024 * 1024;
const USER_QUOTA = 200 * MB;
const jpg = (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const TYPES = {
  '.pdf': { mime: 'application/pdf', ok: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  '.png': { mime: 'image/png', ok: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  '.jpg': { mime: 'image/jpeg', ok: jpg },
  '.jpeg': { mime: 'image/jpeg', ok: jpg },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ok: (b) => b[0] === 0x50 && b[1] === 0x4b }
};

class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, msg, status = 400) => res.status(status).json({ error: msg });
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const parseCookies = (h) => Object.fromEntries(String(h || '').split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
  const i = s.indexOf('=');
  try { return [s.slice(0, i), decodeURIComponent(s.slice(i + 1))]; } catch (e) { return [s.slice(0, i), '']; }
}));

function createApp(opts = {}) {
  const dataDir = path.resolve(opts.dataDir || process.env.DATA_DIR || './data');
  const production = opts.production !== undefined ? opts.production : process.env.NODE_ENV === 'production';
  const db = openDb(dataDir);
  const upDir = path.join(dataDir, 'uploads');
  const app = express();
  app.disable('x-powered-by');
  if (production || process.env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ['https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        mediaSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: production ? [] : null
      }
    },
    hsts: production
  }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'], index: 'index.html', maxAge: production ? '1h' : 0 }));
  app.use(express.json({ limit: '20kb' }));

  /* ---------- sesiones ---------- */
  const startSession = (res, userId) => {
    const token = sec.newToken();
    const ms = SESSION_DAYS * 864e5;
    db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)').run(sec.sha256(token), userId, Date.now() + ms, Date.now());
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: production, maxAge: ms, path: '/' });
  };
  const endSessions = (userId) => db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
  const purge = () => db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());
  purge();
  const timer = setInterval(purge, 36e5);
  timer.unref();

  app.use('/api', (req, res, next) => {
    req.user = null;
    const t = parseCookies(req.headers.cookie)[COOKIE];
    if (t) {
      const row = db.prepare('SELECT u.*, s.token_hash AS th FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').get(sec.sha256(t), Date.now());
      if (row) { req.user = row; req.th = row.th; }
    }
    next();
  });

  // Defensa contra CSRF: cookie SameSite=Lax, encabezado propio obligatorio y verificación de Origin.
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('x-requested-with') !== 'fetch') return bad(res, 'Solicitud no permitida.', 403);
    const origin = req.get('origin');
    if (origin) {
      let host = '';
      try { host = new URL(origin).host; } catch (e) { /* inválido */ }
      if (host !== req.get('host')) return bad(res, 'Origen no permitido.', 403);
    }
    next();
  });

  app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiadas solicitudes. Intenta más tarde.' } }));
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiados intentos. Espera unos minutos.' } });

  const auth = (req, res, next) => {
    if (!req.user) return bad(res, 'Inicia sesión para continuar.', 401);
    if (req.user.must_change && !req.allowMustChange) return bad(res, 'Debes cambiar tu contraseña para continuar.', 403);
    next();
  };
  const authAllowChange = (req, res, next) => { req.allowMustChange = true; auth(req, res, next); };
  const teacher = (req, res, next) => auth(req, res, () => (req.user.role === 'teacher' ? next() : bad(res, 'No tienes permiso para esto.', 403)));

  const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, must_change: !!u.must_change });

  /* ---------- archivos ---------- */
  const filePath = (kind, stored) => path.join(upDir, kind, path.basename(stored));
  const rm = (p) => { try { fs.unlinkSync(p); } catch (e) { /* ya no existe */ } };
  const makeUpload = (kind, maxMb) => multer({
    storage: multer.diskStorage({
      destination: (req, f, cb) => cb(null, path.join(upDir, kind)),
      filename: (req, f, cb) => cb(null, crypto.randomUUID() + path.extname(f.originalname).toLowerCase())
    }),
    limits: { fileSize: maxMb * MB, files: 1, fields: 10, fieldSize: 4000 },
    fileFilter: (req, f, cb) => {
      const ext = path.extname(f.originalname).toLowerCase();
      if (kind === 'guides' && ext !== '.pdf') return cb(new UserError('Las guías deben ser archivos PDF.'));
      if (!TYPES[ext]) return cb(new UserError('Tipo de archivo no permitido. Usa PDF, JPG, PNG o DOCX.'));
      cb(null, true);
    }
  }).single('file');
  const uploadGuide = makeUpload('guides', 25);
  const uploadTask = makeUpload('submissions', 15);
  const validFile = (file) => {
    const b = Buffer.alloc(8);
    const fd = fs.openSync(file.path, 'r');
    try { fs.readSync(fd, b, 0, 8, 0); } finally { fs.closeSync(fd); }
    return TYPES[path.extname(file.filename).toLowerCase()].ok(b);
  };
  const sendFile = (res, buf, name, ext) => {
    const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    res.set({
      'Content-Type': TYPES[ext] ? TYPES[ext].mime : 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store'
    });
    res.send(buf);
  };

  /* ---------- cuenta ---------- */
  app.get('/api/me', (req, res) => res.json({ user: req.user ? pub(req.user) : null }));

  app.post('/api/register', authLimiter, wrap(async (req, res) => {
    const b = req.body || {};
    const name = clean(b.name, 80);
    const email = clean(b.email, 120).toLowerCase();
    if (name.length < 2) return bad(res, 'Escribe tu nombre completo.');
    if (!EMAIL_RE.test(email)) return bad(res, 'Escribe un correo válido.');
    const issue = sec.passwordIssues(b.password, email);
    if (issue) return bad(res, issue);
    if (b.consent !== true || b.adult !== true) return bad(res, 'Debes aceptar la política de tratamiento de datos y confirmar tu mayoría de edad o la autorización de tu acudiente.');
    const hash = await sec.hashPassword(b.password);
    const out = db.transaction(() => {
      const c = db.prepare('SELECT * FROM codes WHERE code=? AND active=1').get(sec.normCode(b.code));
      if (!c || c.uses >= c.max_uses || (c.expires_at && c.expires_at < Date.now())) return null;
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return null;
      db.prepare('UPDATE codes SET uses=uses+1 WHERE id=?').run(c.id);
      const now = Date.now();
      return db.prepare("INSERT INTO users(name,email,password_hash,role,consent_version,consent_at,created_at,last_login) VALUES(?,?,?,'student',?,?,?,?)").run(name, email, hash, CONSENT_VERSION, now, now, now).lastInsertRowid;
    })();
    if (!out) return bad(res, 'No se pudo crear la cuenta. Revisa el código de acceso o inicia sesión si ya tienes cuenta.');
    startSession(res, out);
    res.status(201).json({ user: pub(db.prepare('SELECT * FROM users WHERE id=?').get(out)) });
  }));

  app.post('/api/login', authLimiter, wrap(async (req, res) => {
    const email = clean((req.body || {}).email, 120).toLowerCase();
    const password = String((req.body || {}).password || '').slice(0, 200);
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (u && u.locked_until > Date.now()) return bad(res, 'Demasiados intentos fallidos. Intenta de nuevo en unos minutos.', 429);
    const ok = await sec.verifyPassword(password, u ? u.password_hash : await sec.dummyHash());
    if (!u || !ok || !u.active) {
      if (u && !ok) {
        const n = u.failed_attempts + 1;
        if (n >= 5) db.prepare('UPDATE users SET failed_attempts=0, locked_until=? WHERE id=?').run(Date.now() + 15 * 60 * 1000, u.id);
        else db.prepare('UPDATE users SET failed_attempts=? WHERE id=?').run(n, u.id);
      }
      return bad(res, 'Correo o contraseña incorrectos, o la cuenta está desactivada.', 401);
    }
    db.prepare('UPDATE users SET failed_attempts=0, locked_until=0, last_login=? WHERE id=?').run(Date.now(), u.id);
    startSession(res, u.id);
    res.json({ user: pub(u) });
  }));

  app.post('/api/logout', (req, res) => {
    if (req.th) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(req.th);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  app.post('/api/password', authAllowChange, wrap(async (req, res) => {
    const { current, next } = req.body || {};
    if (!(await sec.verifyPassword(String(current || ''), req.user.password_hash))) return bad(res, 'La contraseña actual no es correcta.', 400);
    const issue = sec.passwordIssues(next, req.user.email);
    if (issue) return bad(res, issue);
    if (next === current) return bad(res, 'La contraseña nueva debe ser diferente.');
    db.prepare('UPDATE users SET password_hash=?, must_change=0 WHERE id=?').run(await sec.hashPassword(next), req.user.id);
    endSessions(req.user.id);
    startSession(res, req.user.id);
    res.json({ ok: true });
  }));

  // Derecho de supresión: borra la cuenta, sus tareas y sus registros.
  app.delete('/api/account', auth, wrap(async (req, res) => {
    if (req.user.role === 'teacher') return bad(res, 'La cuenta del docente no se puede eliminar desde aquí.', 403);
    if (!(await sec.verifyPassword(String((req.body || {}).password || ''), req.user.password_hash))) return bad(res, 'La contraseña no es correcta.');
    removeUserFiles(req.user.id);
    db.prepare('DELETE FROM users WHERE id=?').run(req.user.id);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  }));
  const removeUserFiles = (id) => db.prepare('SELECT stored_name FROM submissions WHERE user_id=?').all(id).forEach((r) => rm(filePath('submissions', r.stored_name)));

  /* ---------- estudiante: guías y tareas ---------- */
  app.get('/api/guides', auth, (req, res) => {
    res.json({ guides: db.prepare('SELECT id,title,description,level,size,created_at FROM guides WHERE published=1 ORDER BY created_at DESC, id DESC').all() });
  });

  app.get('/api/guides/:id/download', auth, wrap(async (req, res) => {
    const g = db.prepare('SELECT * FROM guides WHERE id=?').get(+req.params.id);
    if (!g || (!g.published && req.user.role !== 'teacher')) return bad(res, 'Guía no encontrada.', 404);
    let buf;
    try { buf = fs.readFileSync(filePath('guides', g.stored_name)); } catch (e) { return bad(res, 'El archivo no está disponible.', 404); }
    const when = new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota', hour12: false });
    const marked = await stamp(buf, `${req.user.name} · ${req.user.email}`, when);
    res.set('X-Watermark', marked ? 'applied' : 'unavailable');
    if (req.user.role === 'student') db.prepare('INSERT INTO downloads(user_id,guide_id,created_at) VALUES(?,?,?)').run(req.user.id, g.id, Date.now());
    sendFile(res, marked || buf, g.original_name, '.pdf');
  }));

  app.get('/api/submissions', auth, (req, res) => {
    res.json({ submissions: db.prepare('SELECT s.id,s.note,s.original_name,s.size,s.created_at,s.guide_id,g.title AS guide_title FROM submissions s LEFT JOIN guides g ON g.id=s.guide_id WHERE s.user_id=? ORDER BY s.created_at DESC').all(req.user.id) });
  });

  app.post('/api/submissions', auth, uploadTask, wrap(async (req, res) => {
    const f = req.file;
    if (!f) return bad(res, 'Selecciona un archivo.');
    const fail = (m) => { rm(f.path); return bad(res, m); };
    if (!validFile(f)) return fail('El contenido del archivo no coincide con su tipo.');
    const used = db.prepare('SELECT COALESCE(SUM(size),0) AS t FROM submissions WHERE user_id=?').get(req.user.id).t;
    if (used + f.size > USER_QUOTA) return fail('Superaste el espacio disponible para tus tareas. Elimina alguna anterior.');
    let gid = null;
    if (req.body.guide_id) {
      const g = db.prepare('SELECT id FROM guides WHERE id=? AND published=1').get(+req.body.guide_id);
      if (!g) return fail('La guía seleccionada no existe.');
      gid = g.id;
    }
    const original = clean(path.basename(f.originalname), 120) || 'tarea';
    const id = db.prepare('INSERT INTO submissions(user_id,guide_id,note,original_name,stored_name,size,created_at) VALUES(?,?,?,?,?,?,?)').run(req.user.id, gid, clean(req.body.note, 500), original, f.filename, f.size, Date.now()).lastInsertRowid;
    res.status(201).json({ id });
  }));

  app.get('/api/submissions/:id/download', auth, (req, res) => {
    const s = db.prepare('SELECT * FROM submissions WHERE id=?').get(+req.params.id);
    if (!s || (s.user_id !== req.user.id && req.user.role !== 'teacher')) return bad(res, 'Tarea no encontrada.', 404);
    let buf;
    try { buf = fs.readFileSync(filePath('submissions', s.stored_name)); } catch (e) { return bad(res, 'El archivo no está disponible.', 404); }
    sendFile(res, buf, s.original_name, path.extname(s.stored_name));
  });

  app.delete('/api/submissions/:id', auth, (req, res) => {
    const s = db.prepare('SELECT * FROM submissions WHERE id=? AND user_id=?').get(+req.params.id, req.user.id);
    if (!s) return bad(res, 'Tarea no encontrada.', 404);
    rm(filePath('submissions', s.stored_name));
    db.prepare('DELETE FROM submissions WHERE id=?').run(s.id);
    res.json({ ok: true });
  });

  /* ---------- docente ---------- */
  app.get('/api/admin/codes', teacher, (req, res) => {
    res.json({ codes: db.prepare('SELECT * FROM codes ORDER BY created_at DESC, id DESC').all() });
  });
  app.post('/api/admin/codes', teacher, (req, res) => {
    const label = clean((req.body || {}).label, 80);
    if (!label) return bad(res, 'Escribe un nombre para el código (por ejemplo, "Grupo B1 enero").');
    const max = Math.min(500, Math.max(1, parseInt((req.body || {}).max_uses, 10) || 30));
    let exp = null;
    if ((req.body || {}).expires) {
      exp = Date.parse(`${req.body.expires}T23:59:59-05:00`);
      if (!Number.isFinite(exp)) return bad(res, 'La fecha de vencimiento no es válida.');
    }
    let code, tries = 0;
    do { code = sec.newCode(); } while (db.prepare('SELECT 1 FROM codes WHERE code=?').get(code) && ++tries < 10);
    const id = db.prepare('INSERT INTO codes(code,label,max_uses,expires_at,created_at) VALUES(?,?,?,?,?)').run(code, label, max, exp, Date.now()).lastInsertRowid;
    res.status(201).json({ id, code });
  });
  app.patch('/api/admin/codes/:id', teacher, (req, res) => {
    const r = db.prepare('UPDATE codes SET active=? WHERE id=?').run((req.body || {}).active ? 1 : 0, +req.params.id);
    r.changes ? res.json({ ok: true }) : bad(res, 'Código no encontrado.', 404);
  });

  app.get('/api/admin/guides', teacher, (req, res) => {
    res.json({ guides: db.prepare('SELECT g.*, (SELECT COUNT(*) FROM downloads d WHERE d.guide_id=g.id) AS downloads FROM guides g ORDER BY created_at DESC, id DESC').all().map(({ stored_name, ...g }) => g) });
  });
  app.post('/api/admin/guides', teacher, uploadGuide, (req, res) => {
    const f = req.file;
    if (!f) return bad(res, 'Selecciona un archivo PDF.');
    const title = clean(req.body.title, 120);
    if (!title) { rm(f.path); return bad(res, 'Escribe el título de la guía.'); }
    if (!validFile(f)) { rm(f.path); return bad(res, 'El archivo no es un PDF válido.'); }
    const level = LEVELS.includes(req.body.level) ? req.body.level : 'General';
    const id = db.prepare('INSERT INTO guides(title,description,level,original_name,stored_name,size,created_at) VALUES(?,?,?,?,?,?,?)').run(title, clean(req.body.description, 400), level, clean(path.basename(f.originalname), 120) || 'guia.pdf', f.filename, f.size, Date.now()).lastInsertRowid;
    res.status(201).json({ id });
  });
  app.patch('/api/admin/guides/:id', teacher, (req, res) => {
    const r = db.prepare('UPDATE guides SET published=? WHERE id=?').run((req.body || {}).published ? 1 : 0, +req.params.id);
    r.changes ? res.json({ ok: true }) : bad(res, 'Guía no encontrada.', 404);
  });
  app.delete('/api/admin/guides/:id', teacher, (req, res) => {
    const g = db.prepare('SELECT * FROM guides WHERE id=?').get(+req.params.id);
    if (!g) return bad(res, 'Guía no encontrada.', 404);
    rm(filePath('guides', g.stored_name));
    db.prepare('DELETE FROM guides WHERE id=?').run(g.id);
    res.json({ ok: true });
  });

  app.get('/api/admin/students', teacher, (req, res) => {
    res.json({ students: db.prepare("SELECT id,name,email,active,must_change,created_at,last_login,(SELECT COUNT(*) FROM downloads d WHERE d.user_id=users.id) AS downloads,(SELECT COUNT(*) FROM submissions s WHERE s.user_id=users.id) AS submissions FROM users WHERE role='student' ORDER BY created_at DESC").all() });
  });
  const student = (id) => db.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(+id);
  app.patch('/api/admin/students/:id', teacher, (req, res) => {
    const s = student(req.params.id);
    if (!s) return bad(res, 'Estudiante no encontrado.', 404);
    const active = (req.body || {}).active ? 1 : 0;
    db.prepare('UPDATE users SET active=? WHERE id=?').run(active, s.id);
    if (!active) endSessions(s.id);
    res.json({ ok: true });
  });
  app.post('/api/admin/students/:id/reset', teacher, wrap(async (req, res) => {
    const s = student(req.params.id);
    if (!s) return bad(res, 'Estudiante no encontrado.', 404);
    const temp = sec.tempPassword();
    db.prepare('UPDATE users SET password_hash=?, must_change=1, failed_attempts=0, locked_until=0 WHERE id=?').run(await sec.hashPassword(temp), s.id);
    endSessions(s.id);
    res.json({ password: temp });
  }));
  app.delete('/api/admin/students/:id', teacher, (req, res) => {
    const s = student(req.params.id);
    if (!s) return bad(res, 'Estudiante no encontrado.', 404);
    removeUserFiles(s.id);
    db.prepare('DELETE FROM users WHERE id=?').run(s.id);
    res.json({ ok: true });
  });
  app.get('/api/admin/submissions', teacher, (req, res) => {
    res.json({ submissions: db.prepare('SELECT s.id,s.note,s.original_name,s.size,s.created_at,u.name AS student,u.email,g.title AS guide_title FROM submissions s JOIN users u ON u.id=s.user_id LEFT JOIN guides g ON g.id=s.guide_id ORDER BY s.created_at DESC LIMIT 300').all() });
  });

  app.use('/api', (req, res) => bad(res, 'No encontrado.', 404));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof UserError) return bad(res, err.message, err.status);
    if (err.code === 'LIMIT_FILE_SIZE') return bad(res, 'El archivo es demasiado grande.', 413);
    if (err.code && String(err.code).startsWith('LIMIT_')) return bad(res, 'Archivo no válido.');
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return bad(res, 'Solicitud no válida.');
    console.error(err);
    bad(res, 'Ocurrió un error. Intenta de nuevo.', 500);
  });

  return { app, db, close: () => { clearInterval(timer); db.close(); } };
}

module.exports = { createApp };
