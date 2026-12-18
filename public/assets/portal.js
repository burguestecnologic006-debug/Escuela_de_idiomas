/* Portal del estudiante: guías, tareas y cuenta */
(function () {
  var h = UI.h, root = document.getElementById('root');
  document.getElementById('out').addEventListener('click', UI.logout);

  UI.api('GET', '/api/me').then(function (d) {
    if (!d.user) { location.href = '/ingresar'; return; }
    if (d.user.role === 'teacher') { location.href = '/docente'; return; }
    document.getElementById('who').textContent = d.user.name;
    if (d.user.must_change) return forceChange();
    start(d.user);
  }, function () { location.href = '/ingresar'; });

  function forceChange() {
    root.textContent = '';
    root.appendChild(h('div', { class: 'narrow' },
      h('h1', { text: 'Cambia tu contraseña' }),
      h('p', { class: 'lead', text: 'Tu contraseña fue restablecida por el profesor. Elige una nueva para continuar.' }),
      UI.passwordForm(function () { location.reload(); })));
  }

  function start(user) {
    var guidesBox = h('div', { class: 'list' });
    var subsBox = h('div', { class: 'list' });
    var gMsg = UI.msgBox(), sMsg = UI.msgBox();
    var guideSel = h('select', { id: 't-guide' }, h('option', { value: '', text: 'Ninguna en particular' }));
    var file = h('input', { type: 'file', id: 't-file', accept: '.pdf,.jpg,.jpeg,.png,.docx', required: true });
    var note = h('textarea', { id: 't-note', maxlength: '500', placeholder: 'Opcional: un comentario para el profesor' });
    var send = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Enviar tarea' });
    var upForm = h('form', { class: 'panel', novalidate: true },
      h('h3', { text: 'Enviar una tarea' }), sMsg,
      UI.field('t-guide', 'Guía relacionada', guideSel),
      UI.field('t-file', 'Archivo (PDF, JPG, PNG o DOCX, máximo 15 MB)', file),
      UI.field('t-note', 'Nota', note), send);

    function loadGuides() {
      return UI.api('GET', '/api/guides').then(function (d) {
        guidesBox.textContent = '';
        if (!d.guides.length) guidesBox.appendChild(h('p', { class: 'empty', text: 'Todavía no hay guías publicadas. Tu profesor las subirá pronto.' }));
        d.guides.forEach(function (g) {
          guideSel.appendChild(h('option', { value: g.id, text: g.title }));
          var btn = h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Descargar PDF' });
          btn.addEventListener('click', function () { UI.busy(btn, function () { return UI.saveFile('/api/guides/' + g.id + '/download', gMsg); }); });
          guidesBox.appendChild(h('div', { class: 'item' },
            h('div', null,
              h('h3', null, g.title, h('span', { class: 'badge', text: g.level })),
              g.description ? h('p', { text: g.description }) : null,
              h('div', { class: 'meta', text: UI.fmtSize(g.size) + ' · publicada ' + UI.fmtDay(g.created_at) })),
            btn));
        });
      }).catch(function (e) { UI.say(gMsg, 'err', e.message); });
    }

    function loadSubs() {
      return UI.api('GET', '/api/submissions').then(function (d) {
        subsBox.textContent = '';
        if (!d.submissions.length) subsBox.appendChild(h('p', { class: 'empty', text: 'Aún no has enviado tareas.' }));
        d.submissions.forEach(function (s) {
          var dl = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Ver' });
          dl.addEventListener('click', function () { UI.saveFile('/api/submissions/' + s.id + '/download', sMsg); });
          var del = UI.confirmBtn('Eliminar', 'btn-danger', function (b) {
            UI.busy(b, function () { return UI.api('DELETE', '/api/submissions/' + s.id); }).then(loadSubs, function (e) { UI.say(sMsg, 'err', e.message); });
          });
          subsBox.appendChild(h('div', { class: 'item' },
            h('div', null,
              h('h3', { text: s.original_name }),
              h('div', { class: 'meta', text: UI.fmtDate(s.created_at) + ' · ' + UI.fmtSize(s.size) + (s.guide_title ? ' · ' + s.guide_title : '') }),
              s.note ? h('p', { text: s.note }) : null),
            h('div', { class: 'row-actions' }, dl, del)));
        });
      }).catch(function (e) { UI.say(sMsg, 'err', e.message); });
    }

    upForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!file.files[0]) return UI.say(sMsg, 'err', 'Elige un archivo.');
      var fd = new FormData();
      fd.append('guide_id', guideSel.value);
      fd.append('note', note.value);
      fd.append('file', file.files[0]);
      UI.busy(send, function () { return UI.api('POST', '/api/submissions', fd); }).then(function () {
        upForm.reset(); UI.say(sMsg, 'ok', 'Tarea enviada. Tu profesor ya puede verla.'); return loadSubs();
      }, function (err) { UI.say(sMsg, 'err', err.message); });
    });

    // Cuenta
    var delMsg = UI.msgBox();
    var delPw = h('input', { type: 'password', id: 'del-pw', autocomplete: 'current-password' });
    var delBtn = UI.confirmBtn('Eliminar mi cuenta y mis datos', 'btn-danger', function (b) {
      if (!delPw.value) return UI.say(delMsg, 'err', 'Escribe tu contraseña para confirmar.');
      UI.busy(b, function () { return UI.api('DELETE', '/api/account', { password: delPw.value }); }).then(function () {
        location.href = '/';
      }, function (err) { UI.say(delMsg, 'err', err.message); });
    });
    var danger = h('div', { class: 'panel' },
      h('h3', { text: 'Mis datos' }),
      h('p', { class: 'hint', text: 'Puedes eliminar tu cuenta cuando quieras. Se borran tu perfil, tus tareas y tus registros de descarga. Esta acción no se puede deshacer.' }),
      delMsg, UI.field('del-pw', 'Tu contraseña', delPw), h('div', { class: 'row-actions' }, delBtn));

    root.textContent = '';
    root.appendChild(h('div', null,
      h('h1', { text: 'Hola, ' + user.name.split(' ')[0] }),
      h('p', { class: 'lead', text: 'Aquí encuentras las guías de clase y envías tus tareas.' }),
      h('h2', { text: 'Guías de clase' }),
      h('p', { class: 'hint', text: 'Cada PDF se descarga con tu nombre y tu correo marcados en las páginas. Son para uso personal; no los compartas.' }),
      gMsg, guidesBox,
      h('div', { class: 'blk' }, h('h2', { text: 'Mis tareas' }), h('div', { class: 'grid2' }, upForm, subsBox)),
      h('div', { class: 'blk' }, h('h2', { text: 'Mi cuenta' }), h('div', { class: 'grid2' }, UI.passwordForm(), danger))));
    loadGuides(); loadSubs();
  }
})();
