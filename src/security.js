'use strict';
const crypto = require('crypto');

// scrypt (parámetros recomendados por OWASP: N=2^15, r=8, p=1), sal única por usuario.
const N = 1 << 15, R = 8, P = 1;
const maxmem = (n, r) => 128 * n * r * 2;
const scrypt = (pw, salt, o) => new Promise((resolve, reject) =>
  crypto.scrypt(pw, salt, 64, { N: o.N, r: o.r, p: o.p, maxmem: maxmem(o.N, o.r) }, (e, k) => (e ? reject(e) : resolve(k))));

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw.normalize('NFKC'), salt, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyPassword(pw, stored) {
  const [alg, n, r, p, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const key = await scrypt(String(pw).normalize('NFKC'), Buffer.from(salt, 'base64'), { N: +n, r: +r, p: +p });
  const expected = Buffer.from(hash, 'base64');
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

// Hash falso para que el tiempo de respuesta sea parecido cuando el correo no existe.
let dummy;
async function dummyHash() { return (dummy = dummy || (await hashPassword('contraseña-que-nadie-usa-123'))); }

const COMMON = new Set(['1234567890', '12345678910', 'contraseña', 'contrasena123', 'password123', 'qwertyuiop', 'abcdefghij', 'iloveyou123', '0123456789', 'internationallanguagescenter']);

function passwordIssues(pw, email) {
  if (typeof pw !== 'string' || !pw) return 'Escribe una contraseña.';
  if (pw.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (pw.length > 128) return 'La contraseña es demasiado larga (máximo 128 caracteres).';
  const low = pw.toLowerCase();
  const user = String(email || '').split('@')[0].toLowerCase();
  if ((user.length >= 4 && low.includes(user)) || (email && low.includes(String(email).toLowerCase()))) return 'La contraseña no debe contener tu correo.';
  if (COMMON.has(low) || /^(.)\1+$/.test(pw)) return 'Esa contraseña es muy común. Elige otra.';
  return null;
}

const newToken = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomChars(n) {
  let out = '';
  for (let i = 0; i < n; i++) out += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return out;
}
const newCode = () => `ILC-${randomChars(4)}-${randomChars(4)}`;
function normCode(input) {
  const s = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.startsWith('ILC') && s.length === 11 ? `ILC-${s.slice(3, 7)}-${s.slice(7)}` : s;
}
const tempPassword = () => randomChars(4) + '-' + randomChars(4) + '-' + randomChars(4);

module.exports = { hashPassword, verifyPassword, dummyHash, passwordIssues, newToken, sha256, newCode, normCode, tempPassword };
