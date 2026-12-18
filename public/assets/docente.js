/* Panel docente: códigos, guías, estudiantes y tareas */
(function () {
  var h = UI.h, root = document.getElementById('root');
  document.getElementById('out').addEventListener('click', UI.logout);

  UI.api('GET', '/api/me').then(function (d) {
    if (!d.user) { location.href = '/ingresar'; return; }
    if (d.user.role !== 'teacher') { location.href = '/portal'; return; }
    document.getElementById('who').textContent = d.user.name;
    if (d.user.must_change) {
      root.textContent = '';
      root.appendChild(h('div', { class: 'narrow' }, h('h1', { text: 'Cambia tu contraseña' }),
        h('p', { class: 'lead', text: 'Tu contraseña es temporal. Elige una nueva para continuar.' }),
        UI.passwordForm(function () { location.reload(); })));
      return;
    }
    start();
  }, function () { location.href = '/ingresar'; });

  function start() {
    var tabs = [
      ['codes', 'Códigos de acceso', codesTab],
      ['guides', 'Guías', guidesTab],
      ['students', 'Estudiantes', studentsTab],
      ['subs', 'Tareas recibidas', subsTab],
      ['acct', 'Mi cuenta', function (p) { p.appendChild(h('div', { class: 'narrow' }, UI.passwordForm())); }]
    ];
    var bar = h('div', { class: 'tabbar', role: 'tablist' });
    var body = h('div');
    var btns = {};
    function show(id) {
      Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-selected', k === id ? 'true' : 'false'); });
      body.textContent = '';
      tabs.filter(function (t) { return t[0] === id; })[0][2](body);
      try { sessionStorage.setItem('ilc-tab', id); } catch (e) { /* sin almacenamiento */ }
    }
    tabs.forEach(function (t) {
      var b = h('button', { type: 'button', role: 'tab', text: t[1], 'aria-selected': 'false' });
      b.addEventListener('click', function () { show(t[0]); });
      btns[t[0]] = b; bar.appendChild(b);
    });
    root.textContent = '';
    root.appendChild(h('div', null, h('h1', { text: 'Panel docente' }), h('p', { class: 'lead', text: 'Administra los códigos de registro, las guías y a tus estudiantes.' }), bar, body));
    var first = 'codes';
    try { var s = sessionStorage.getItem('ilc-tab'); if (s && btns[s]) first = s; } catch (e) { /* nada */ }
    show(first);
  }

  /* ---- Códigos ---- */
  function codesTab(p) {
    var msg = UI.msgBox(), list = h('div');
    var label = h('input', { type: 'text', id: 'c-label', maxlength: '80', placeholder: 'Ej.: Grupo B1 enero', required: true });
    var max = h('input', { type: 'number', id: 'c-max', min: '1', max: '500', value: '30' });
    var exp = h('input', { type: 'date', id: 'c-exp' });
    var go = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Crear código' });
    var f = h('form', { class: 'panel', novalidate: true }, h('h3', { text: 'Nuevo código de acceso' }),
      h('p', { class: 'hint', text: 'Entrega este código a cada estudiante al matricularlo. Sin código nadie puede registrarse.' }),
      UI.field('c-label', 'Nombre del código', label), UI.field('c-max', 'Máximo de registros', max), UI.field('c-exp', 'Vence (opcional)', exp), go);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      UI.busy(go, function () { return UI.api('POST', '/api/admin/codes', { label: label.value, max_uses: max.value, expires: exp.value }); }).then(function (r) {
        f.reset(); max.value = '30';
        UI.say(msg, 'ok', 'Código creado: ' + r.code); load();
      }, function (er) { UI.say(msg, 'err', er.message); });
    });
    function load() {
      UI.api('GET', '/api/admin/codes').then(function (d) {
        list.textContent = '';
        list.appendChild(UI.table(['Código', 'Nombre', 'Usos', 'Vence', 'Estado', ''], d.codes.map(function (c) {
          var expired = c.expires_at && c.expires_at < Date.now();
          var tog = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: c.active ? 'Desactivar' : 'Activar' });
          tog.addEventListener('click', function () { UI.api('PATCH', '/api/admin/codes/' + c.id, { active: !c.active }).then(load, function (er) { UI.say(msg, 'err', er.message); }); });
          return [h('span', { class: 'code', text: c.code }), c.label, c.uses + ' / ' + c.max_uses, UI.fmtDay(c.expires_at),
            h('span', { class: 'badge' + (c.active && !expired ? '' : ' off'), text: !c.active ? 'Inactivo' : expired ? 'Vencido' : 'Activo' }), tog];
        }), 'Aún no has creado códigos.'));
      }, function (er) { UI.say(msg, 'err', er.message); });
    }
    p.appendChild(h('div', { class: 'grid2' }, h('div', null, f, msg), list)); load();
  }

  /* ---- Guías ---- */
  function guidesTab(p) {
    var msg = UI.msgBox(), list = h('div');
    var title = h('input', { type: 'text', id: 'g-title', maxlength: '120', required: true });
    var desc = h('textarea', { id: 'g-desc', maxlength: '400' });
    var level = h('select', { id: 'g-level' }, ['General', 'A1', 'A2', 'B1', 'B2', 'C1'].map(function (l) { return h('option', { value: l, text: l }); }));
    var file = h('input', { type: 'file', id: 'g-file', accept: '.pdf,application/pdf', required: true });
    var go = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Subir guía' });
    var f = h('form', { class: 'panel', novalidate: true }, h('h3', { text: 'Subir una guía (PDF)' }),
      UI.field('g-title', 'Título', title), UI.field('g-desc', 'Descripción', desc), UI.field('g-level', 'Nivel', level), UI.field('g-file', 'Archivo PDF (máximo 25 MB)', file), go);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!file.files[0]) return UI.say(msg, 'err', 'Elige un PDF.');
      var fd = new FormData();
      fd.append('title', title.value); fd.append('description', desc.value); fd.append('level', level.value); fd.append('file', file.files[0]);
      UI.busy(go, function () { return UI.api('POST', '/api/admin/guides', fd); }).then(function () {
        f.reset(); UI.say(msg, 'ok', 'Guía publicada.'); load();
      }, function (er) { UI.say(msg, 'err', er.message); });
    });
    function load() {
      UI.api('GET', '/api/admin/guides').then(function (d) {
        list.textContent = '';
        list.appendChild(UI.table(['Guía', 'Nivel', 'Descargas', 'Estado', ''], d.guides.map(function (g) {
          var tog = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: g.published ? 'Ocultar' : 'Publicar' });
          tog.addEventListener('click', function () { UI.api('PATCH', '/api/admin/guides/' + g.id, { published: !g.published }).then(load, function (er) { UI.say(msg, 'err', er.message); }); });
          var del = UI.confirmBtn('Eliminar', 'btn-danger', function () { UI.api('DELETE', '/api/admin/guides/' + g.id).then(load, function (er) { UI.say(msg, 'err', er.message); }); });
          return [h('div', null, h('strong', { text: g.title }), h('div', { class: 'hint', text: g.original_name + ' · ' + UI.fmtSize(g.size) })), g.level, String(g.downloads),
            h('span', { class: 'badge' + (g.published ? '' : ' off'), text: g.published ? 'Publicada' : 'Oculta' }), h('div', { class: 'row-actions' }, tog, del)];
        }), 'Aún no has subido guías.'));
      }, function (er) { UI.say(msg, 'err', er.message); });
    }
    p.appendChild(h('div', { class: 'grid2' }, h('div', null, f, msg), list)); load();
  }

  /* ---- Estudiantes ---- */
  function studentsTab(p) {
    var msg = UI.msgBox(), list = h('div');
    function load() {
      UI.api('GET', '/api/admin/students').then(function (d) {
        list.textContent = '';
        list.appendChild(UI.table(['Estudiante', 'Registro', 'Último ingreso', 'Desc.', 'Tareas', 'Estado', ''], d.students.map(function (s) {
          var tog = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: s.active ? 'Suspender' : 'Reactivar' });
          tog.addEventListener('click', function () { UI.api('PATCH', '/api/admin/students/' + s.id, { active: !s.active }).then(load, function (er) { UI.say(msg, 'err', er.message); }); });
          var reset = UI.confirmBtn('Restablecer clave', 'btn-ghost', function (b) {
            UI.busy(b, function () { return UI.api('POST', '/api/admin/students/' + s.id + '/reset'); }).then(function (r) {
              UI.say(msg, 'ok', 'Contraseña temporal de ' + s.name + ': ' + r.password + ' — entrégasela por un canal privado; se muestra solo una vez y deberá cambiarla al ingresar.');
            }, function (er) { UI.say(msg, 'err', er.message); });
          });
          var del = UI.confirmBtn('Eliminar', 'btn-danger', function () { UI.api('DELETE', '/api/admin/students/' + s.id).then(load, function (er) { UI.say(msg, 'err', er.message); }); });
          return [h('div', null, h('strong', { text: s.name }), h('div', { class: 'hint', text: s.email })), UI.fmtDay(s.created_at), UI.fmtDate(s.last_login), String(s.downloads), String(s.submissions),
            h('span', { class: 'badge' + (s.active ? '' : ' off'), text: s.active ? 'Activo' : 'Suspendido' }), h('div', { class: 'row-actions' }, tog, reset, del)];
        }), 'Todavía no hay estudiantes registrados.'));
      }, function (er) { UI.say(msg, 'err', er.message); });
    }
    p.appendChild(h('div', { class: 'blk' }, msg, list)); load();
  }

  /* ---- Tareas ---- */
  function subsTab(p) {
    var msg = UI.msgBox(), list = h('div');
    UI.api('GET', '/api/admin/submissions').then(function (d) {
      list.appendChild(UI.table(['Estudiante', 'Archivo', 'Guía', 'Enviada', ''], d.submissions.map(function (s) {
        var dl = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Descargar' });
        dl.addEventListener('click', function () { UI.saveFile('/api/submissions/' + s.id + '/download', msg); });
        return [h('div', null, h('strong', { text: s.student }), h('div', { class: 'hint', text: s.email })),
          h('div', null, s.original_name, s.note ? h('div', { class: 'hint', text: s.note }) : null), s.guide_title || '—', UI.fmtDate(s.created_at), dl];
      }), 'Aún no hay tareas enviadas.'));
    }, function (er) { UI.say(msg, 'err', er.message); });
    p.appendChild(h('div', { class: 'blk' }, msg, list));
  }
})();
