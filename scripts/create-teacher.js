'use strict';
// Uso: node scripts/create-teacher.js "Nombre Apellido" correo@ejemplo.com
// Crea la cuenta del docente con una contraseña temporal que se muestra una sola vez.
const path = require('path');
const { openDb } = require('../src/db');
const sec = require('../src/security');

(async () => {
  const [name, emailRaw] = process.argv.slice(2);
  const email = String(emailRaw || '').trim().toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error('Uso: node scripts/create-teacher.js "Nombre Apellido" correo@ejemplo.com');
    process.exit(1);
  }
  const db = openDb(path.resolve(process.env.DATA_DIR || './data'));
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) {
    console.error('Ya existe una cuenta con ese correo.');
    process.exit(1);
  }
  const temp = sec.tempPassword();
  const now = Date.now();
  db.prepare("INSERT INTO users(name,email,password_hash,role,must_change,created_at) VALUES(?,?,?,'teacher',1,?)").run(name.trim(), email, await sec.hashPassword(temp), now);
  console.log(`Cuenta de docente creada para ${email}`);
  console.log(`Contraseña temporal (se pide cambiarla al ingresar): ${temp}`);
})();
