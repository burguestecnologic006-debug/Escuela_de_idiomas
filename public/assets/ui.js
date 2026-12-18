/* Utilidades compartidas. Toda la interfaz se construye con textContent, nunca con innerHTML de datos del usuario. */
(function () {
  var UI = {};

  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  UI.h = function (tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  };
  var h = UI.h;

  UI.api = function (method, url, body) {
    var opts = { method: method, headers: { 'X-Requested-With': 'fetch' }, credentials: 'same-origin' };
    if (body instanceof FormData) opts.body = body;
    else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'Ocurrió un error. Intenta de nuevo.'); e.status = r.status; throw e; }
        return j;
      });
    });
  };

  UI.fmtDate = function (ts) { return ts ? new Date(ts).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' }) : '—'; };
  UI.fmtDay = function (ts) { return ts ? new Date(ts).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium' }) : 'Sin vencimiento'; };
  UI.fmtSize = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };

  UI.say = function (box, kind, msg) {
    box.className = msg ? 'alert ' + kind : '';
    box.textContent = msg || '';
    box.hidden = !msg;
  };
  UI.msgBox = function () { var b = h('div', { role: 'status', hidden: true }); return b; };

  UI.logout = function () { return UI.api('POST', '/api/logout').then(function () { location.href = '/'; }); };

  UI.busy = function (btn, fn) {
    btn.disabled = true;
    return Promise.resolve().then(fn).then(function (r) { btn.disabled = false; return r; }, function (e) { btn.disabled = false; throw e; });
  };

  // Botón que pide confirmar con un segundo clic.
  UI.confirmBtn = function (label, cls, fn) {
    var timer;
    var b = h('button', { type: 'button', class: 'btn btn-sm ' + cls, text: label });
    b.addEventListener('click', function () {
      if (b.dataset.armed) { clearTimeout(timer); delete b.dataset.armed; b.textContent = label; fn(b); return; }
      b.dataset.armed = '1'; b.textContent = '¿Seguro? Toca otra vez';
      timer = setTimeout(function () { delete b.dataset.armed; b.textContent = label; }, 4000);
    });
    return b;
  };

  // Descarga un archivo protegido (se pide con la sesión y se guarda con su nombre).
  UI.saveFile = function (url, box) {
    return fetch(url, { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || 'No se pudo descargar el archivo.'); });
      var cd = r.headers.get('content-disposition') || '';
      var m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
      var name = m ? decodeURIComponent(m[1]) : 'archivo';
      return r.blob().then(function (blob) {
        var a = h('a', { href: URL.createObjectURL(blob), download: name });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      });
    }).catch(function (e) { if (box) UI.say(box, 'err', e.message); });
  };

  UI.table = function (heads, rows, empty) {
    if (!rows.length) return h('p', { class: 'empty', text: empty });
    return h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, heads.map(function (t) { return h('th', { text: t }); }))),
      h('tbody', null, rows.map(function (r) { return h('tr', null, r.map(function (c) { return h('td', null, c); })); }))));
  };

  UI.field = function (id, label, input) { return h('div', { class: 'field' }, h('label', { for: id, text: label }), input); };

  // Formulario para cambiar la contraseña (sirve también cuando es obligatorio).
  UI.passwordForm = function (onDone) {
    var msg = UI.msgBox();
    var cur = h('input', { type: 'password', id: 'pw-cur', autocomplete: 'current-password', required: true });
    var nw = h('input', { type: 'password', id: 'pw-new', autocomplete: 'new-password', required: true, minlength: '10' });
    var rep = h('input', { type: 'password', id: 'pw-rep', autocomplete: 'new-password', required: true });
    var go = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Cambiar contraseña' });
    var f = h('form', { class: 'panel', novalidate: true },
      h('h3', { text: 'Cambiar contraseña' }), msg,
      UI.field('pw-cur', 'Contraseña actual', cur),
      UI.field('pw-new', 'Contraseña nueva', nw),
      h('p', { class: 'hint', text: 'Mínimo 10 caracteres. No uses tu correo ni claves comunes.' }),
      UI.field('pw-rep', 'Repite la contraseña nueva', rep), go);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (nw.value !== rep.value) return UI.say(msg, 'err', 'Las contraseñas nuevas no coinciden.');
      UI.busy(go, function () { return UI.api('POST', '/api/password', { current: cur.value, next: nw.value }); }).then(function () {
        f.reset(); UI.say(msg, 'ok', 'Contraseña actualizada.'); if (onDone) onDone();
      }, function (err) { UI.say(msg, 'err', err.message); });
    });
    return f;
  };

  window.UI = UI;
})();
