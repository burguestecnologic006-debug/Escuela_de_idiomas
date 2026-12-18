/* Páginas de ingreso y registro */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var form = $('f'), msg = $('msg'), go = $('go');
  var register = form.dataset.mode === 'register';

  UI.api('GET', '/api/me').then(function (d) {
    if (d.user) location.href = d.user.role === 'teacher' ? '/docente' : '/portal';
  }).catch(function () { /* se queda en el formulario */ });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    UI.say(msg, '', '');
    var body = { email: $('email').value, password: $('password').value };
    if (register) {
      if ($('password').value !== $('password2').value) return UI.say(msg, 'err', 'Las contraseñas no coinciden.');
      body.name = $('name').value;
      body.code = $('code').value;
      body.consent = $('consent').checked;
      body.adult = $('adult').checked;
    }
    UI.busy(go, function () { return UI.api('POST', register ? '/api/register' : '/api/login', body); }).then(function (d) {
      location.href = d.user.role === 'teacher' ? '/docente' : '/portal';
    }, function (err) { UI.say(msg, 'err', err.message); });
  });
})();
