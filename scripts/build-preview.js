/* Genera una vista previa ESTÁTICA del sitio (para GitHub Pages) en _site/.
   El portal real (registro, login, PDFs, tareas) necesita el servidor Node; aquí solo se ve el diseño. */
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'public');
const out = path.join(__dirname, '..', '_site');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });

const pages = ['ingresar', 'registro', 'portal', 'docente', 'privacidad'];
const fixPaths = (s) => {
  s = s.replace(/(href|src|poster)="\/(?!\/)/g, '$1="');           // rutas absolutas -> relativas
  for (const p of pages) s = s.split(`href="${p}"`).join(`href="${p}.html"`);
  return s;
};
for (const f of fs.readdirSync(out).filter((f) => f.endsWith('.html'))) {
  let s = fixPaths(fs.readFileSync(path.join(out, f), 'utf8'));
  s = s.replace('</body>', '<script src="assets/preview.js"></script>\n</body>');
  fs.writeFileSync(path.join(out, f), s);
}
for (const f of fs.readdirSync(path.join(out, 'assets')).filter((f) => f.endsWith('.js'))) {
  const p = path.join(out, 'assets', f);
  let s = fs.readFileSync(p, 'utf8');
  for (const pg of pages) s = s.split(`'/${pg}'`).join(`'${pg}.html'`);
  s = s.split(`'/portal'`).join(`'portal.html'`);
  fs.writeFileSync(p, s);
}
fs.writeFileSync(path.join(out, 'assets', 'preview.js'), `/* Solo vista previa */
(function () {
  var bar = document.createElement('div');
  bar.setAttribute('role', 'note');
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#151464;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:10px 16px;text-align:center;border-top:3px solid #D5161D';
  bar.textContent = 'Vista previa del diseño. El registro, el ingreso, las guías y las tareas se activan cuando el sitio se publique en el servidor.';
  document.body.appendChild(bar);
  document.body.style.paddingBottom = '56px';
  var f = document.getElementById('f');
  if (f) f.addEventListener('submit', function (e) {
    e.preventDefault(); e.stopImmediatePropagation();
    var m = document.getElementById('msg');
    if (m) { m.hidden = false; m.className = 'alert info'; m.textContent = 'Esto es una vista previa: el ingreso y el registro funcionan en el sitio publicado.'; }
  }, true);
})();
`);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('Vista previa lista en _site/');
