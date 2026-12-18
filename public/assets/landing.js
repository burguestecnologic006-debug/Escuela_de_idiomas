(function () {
  var SCHOOL = 'International Languages Center';
  var WA = '573148513119';

  var PRICES = {
    weeks: 4,
    discounts: { 1: 0, 3: 0.08, 6: 0.15 },
    extras: { material: { label: 'Material digital', price: 30000 }, cert: { label: 'Certificado de nivel', price: 50000 } },
    plans: [
      { id: 'esencial', name: 'Esencial', perWeek: 2, month: 190000, features: ['2 clases por semana (8 al mes)', 'Grupos de máximo 6 personas', 'Virtual o presencial'] },
      { id: 'avanzado', name: 'Avanzado', perWeek: 3, month: 260000, pick: true, features: ['3 clases por semana (12 al mes)', 'Grupos de máximo 6 personas', 'Taller de conversación semanal'] },
      { id: 'intensivo', name: 'Intensivo', perWeek: 5, month: 380000, features: ['5 clases por semana (20 al mes)', 'Avanza de nivel más rápido', 'Prueba de progreso mensual'] },
      { id: 'uno', name: 'Personalizado 1 a 1', perClass: 65000, features: ['Tú eliges de 1 a 5 clases por semana', 'Horario flexible', 'Preparación de entrevistas o exámenes'] }
    ]
  };

  var PROFILES = [
    { id: 'jovenes', tab: 'Jóvenes desde 16 años', title: 'Para jóvenes desde 16 años', text: 'Prepárate para la universidad, un examen o tu primer empleo. Grupos dinámicos con mucha práctica oral y clases en la tarde y los sábados.', plan: 'avanzado' },
    { id: 'adultos', tab: 'Adultos', title: 'Para adultos', text: 'Empieza o retoma el inglés sin presión. Hay grupos a primera hora, al mediodía y en la noche para que cuadre con tu trabajo.', plan: 'esencial' },
    { id: 'trabajo', tab: 'Para el trabajo', title: 'Para el trabajo', text: 'Reuniones, entrevistas y presentaciones en inglés. Clases 1 a 1 con horario flexible y contenido hecho a tu medida.', plan: 'uno' }
  ];

  var DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  var SCHEDULE = [
    { d: 1, s: '06:00', e: '07:00', lv: 'A1', m: 'Virtual', f: 'Vocabulario y pronunciación', c: 2 },
    { d: 1, s: '12:00', e: '13:00', lv: 'B1', m: 'Virtual', f: 'Conversación', c: 4 },
    { d: 1, s: '18:00', e: '19:00', lv: 'A2', m: 'Presencial', f: 'Gramática en contexto', c: 3 },
    { d: 1, s: '19:30', e: '20:30', lv: 'B2', m: 'Virtual', f: 'Listening y debate', c: 5 },
    { d: 2, s: '06:00', e: '07:00', lv: 'B1', m: 'Virtual', f: 'Gramática en contexto', c: 1 },
    { d: 2, s: '17:30', e: '18:30', lv: 'A1', m: 'Presencial', f: 'Vocabulario y pronunciación', c: 4 },
    { d: 2, s: '19:00', e: '20:00', lv: 'C1', m: 'Virtual', f: 'Inglés para el trabajo', c: 2 },
    { d: 3, s: '06:00', e: '07:00', lv: 'A1', m: 'Virtual', f: 'Vocabulario y pronunciación', c: 2 },
    { d: 3, s: '12:00', e: '13:00', lv: 'B1', m: 'Virtual', f: 'Conversación', c: 4 },
    { d: 3, s: '18:00', e: '19:00', lv: 'A2', m: 'Presencial', f: 'Gramática en contexto', c: 3 },
    { d: 3, s: '19:30', e: '20:30', lv: 'B2', m: 'Virtual', f: 'Listening y debate', c: 5 },
    { d: 4, s: '06:00', e: '07:00', lv: 'B1', m: 'Virtual', f: 'Gramática en contexto', c: 1 },
    { d: 4, s: '17:30', e: '18:30', lv: 'A1', m: 'Presencial', f: 'Vocabulario y pronunciación', c: 4 },
    { d: 4, s: '19:00', e: '20:00', lv: 'C1', m: 'Virtual', f: 'Inglés para el trabajo', c: 2 },
    { d: 5, s: '18:00', e: '19:00', lv: 'A2', m: 'Virtual', f: 'Conversación', c: 3 },
    { d: 5, s: '19:30', e: '20:30', lv: 'B2', m: 'Virtual', f: 'Taller de conversación', c: 5 },
    { d: 6, s: '08:00', e: '09:00', lv: 'A1', m: 'Presencial', f: 'Vocabulario y pronunciación', c: 4 },
    { d: 6, s: '09:30', e: '10:30', lv: 'A2', m: 'Presencial', f: 'Gramática en contexto', c: 2 },
    { d: 6, s: '11:00', e: '12:00', lv: 'B1', m: 'Virtual', f: 'Taller de conversación', c: 5 },
    { d: 6, s: '14:00', e: '15:00', lv: 'B2', m: 'Virtual', f: 'Preparación de examen', c: 0 }
  ];

  var money = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  var cop = function (n) { return money.format(n); };
  var mins = function (t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; };
  var lab = function (t) {
    var p = t.split(':'), h = +p[0], m = p[1];
    return (h % 12 || 12) + ':' + m + ' ' + (h < 12 ? 'a. m.' : 'p. m.');
  };
  var range = function (s, e) {
    var a = s.split(':'), b = e.split(':'), ha = +a[0], hb = +b[0];
    if ((ha < 12) !== (hb < 12)) return lab(s) + ' – ' + lab(e);
    var f = function (h, m) { return (h % 12 || 12) + ':' + m; };
    return f(ha, a[1]) + ' – ' + f(hb, b[1]) + ' ' + (hb < 12 ? 'a. m.' : 'p. m.');
  };
  var $ = function (id) { return document.getElementById(id); };
  var planById = function (id) { return PRICES.plans.filter(function (p) { return p.id === id; })[0]; };
  var planPriceText = function (p) { return p.perClass ? cop(p.perClass) + ' por clase' : cop(p.month) + ' al mes'; };

  function bogotaNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
      var m = {};
      parts.forEach(function (x) { m[x.type] = x.value; });
      var wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[m.weekday];
      var h = parseInt(m.hour, 10) % 24;
      return { day: wd, min: h * 60 + parseInt(m.minute, 10) };
    } catch (e) {
      var d = new Date();
      return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() };
    }
  }

  /* Próxima clase */
  function renderNext() {
    var now = bogotaNow(), best = null;
    SCHEDULE.forEach(function (c) {
      for (var off = 0; off <= 7; off++) {
        if ((now.day + off) % 7 !== c.d) continue;
        if (off === 0 && mins(c.s) <= now.min) continue;
        var score = off * 1440 + mins(c.s);
        if (!best || score < best.score) best = { score: score, off: off, c: c };
        break;
      }
    });
    if (!best) { $('next-when').textContent = 'Sin clases por ahora'; return; }
    var dayName = best.off === 0 ? 'Hoy' : best.off === 1 ? 'Mañana' : DAYS[best.c.d];
    $('next-when').textContent = dayName + ' · ' + lab(best.c.s);
    $('next-what').textContent = 'Nivel ' + best.c.lv + ' · ' + best.c.m + ' · ' + best.c.f;
  }

  /* Horarios */
  var filter = { lv: 'all', m: 'all' };
  function renderWeek() {
    var today = bogotaNow().day, total = 0, html = '';
    for (var d = 1; d <= 6; d++) {
      var list = SCHEDULE.filter(function (c) {
        return c.d === d && (filter.lv === 'all' || c.lv === filter.lv) && (filter.m === 'all' || c.m === filter.m);
      }).sort(function (a, b) { return mins(a.s) - mins(b.s); });
      total += list.length;
      html += '<div class="day' + (d === today ? ' today' : '') + '"><h3>' + DAYS[d] + (d === today ? '<span class="tag">Hoy</span>' : '') + '</h3>';
      if (!list.length) html += '<p class="none">Sin clases con este filtro</p>';
      list.forEach(function (c) {
        var full = c.c === 0;
        html += '<article class="cls' + (full ? ' full' : '') + '">' +
          '<div class="row"><span class="t">' + range(c.s, c.e) + '</span></div>' +
          '<div class="row"><span class="lvl">' + c.lv + '</span><span class="seats">' + (full ? 'Completo' : c.c + (c.c === 1 ? ' cupo' : ' cupos')) + '</span></div>' +
          '<p class="m">' + c.m + ' · ' + c.f + '</p></article>';
      });
      html += '</div>';
    }
    $('week').innerHTML = html;
    $('count').textContent = total + (total === 1 ? ' clase' : ' clases') + ' por semana';
  }
  document.querySelectorAll('.fgroup').forEach(function (g) {
    g.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      g.querySelectorAll('.chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      filter[g.dataset.filter] = b.dataset.value;
      renderWeek();
    });
  });

  /* Perfiles */
  function showProfile(id, focus) {
    var pr = PROFILES.filter(function (x) { return x.id === id; })[0];
    var plan = planById(pr.plan);
    document.querySelectorAll('#tabs .tab').forEach(function (t) {
      var on = t.dataset.id === id;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    $('profile').innerHTML = '<div class="txt"><h3>' + pr.title + '</h3><p class="lead">' + pr.text + '</p></div>' +
      '<div class="reco"><p class="eyebrow">Plan recomendado</p><p class="nm">' + plan.name + '</p><p class="pr">' + planPriceText(plan) + '</p>' +
      '<button class="btn btn-primary" type="button" data-plan="' + plan.id + '">Cotizar este plan</button></div>';
  }
  $('tabs').innerHTML = PROFILES.map(function (p) {
    return '<button class="tab" type="button" role="tab" data-id="' + p.id + '" aria-selected="false">' + p.tab + '</button>';
  }).join('');
  $('tabs').addEventListener('click', function (e) {
    var t = e.target.closest('.tab');
    if (t) showProfile(t.dataset.id, false);
  });
  $('tabs').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var ids = PROFILES.map(function (p) { return p.id; });
    var cur = document.querySelector('#tabs .tab[aria-selected="true"]').dataset.id;
    var i = (ids.indexOf(cur) + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
    showProfile(ids[i], true);
    e.preventDefault();
  });

  /* Prueba de ubicación */
  $('placement').href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hola, quiero agendar la prueba de ubicación gratuita en ' + SCHOOL + '.');

  /* Planes */
  $('plans').innerHTML = PRICES.plans.map(function (p) {
    var price = p.perClass ? cop(p.perClass) + ' <small>por clase</small>' : cop(p.month) + ' <small>al mes</small>';
    return '<article class="plan' + (p.pick ? ' pick' : '') + '">' +
      (p.pick ? '<p class="eyebrow">Más elegido</p>' : '') +
      '<h3>' + p.name + '</h3><p class="price">' + price + '</p>' +
      '<ul>' + p.features.map(function (f) { return '<li>' + f + '</li>'; }).join('') + '</ul>' +
      '<button class="btn ' + (p.pick ? 'btn-primary' : 'btn-ghost') + '" type="button" data-plan="' + p.id + '">Cotizar este plan</button></article>';
  }).join('');

  /* Cotizador */
  var selPlan = $('q-plan'), selCpw = $('q-cpw');
  selPlan.innerHTML = PRICES.plans.map(function (p) {
    return '<option value="' + p.id + '">' + p.name + ' · ' + planPriceText(p) + '</option>';
  }).join('');
  selCpw.innerHTML = [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (n === 2 ? ' selected' : '') + '>' + n + (n === 1 ? ' clase por semana' : ' clases por semana') + '</option>'; }).join('');
  $('x-material-p').textContent = cop(PRICES.extras.material.price);
  $('x-cert-p').textContent = cop(PRICES.extras.cert.price);

  function months() { return +document.querySelector('input[name="months"]:checked').value; }

  function quote() {
    var plan = planById(selPlan.value);
    var perWeek = plan.perClass ? +selCpw.value : plan.perWeek;
    var monthly = plan.perClass ? plan.perClass * perWeek * PRICES.weeks : plan.month;
    var n = months();
    var subtotal = monthly * n;
    var discount = Math.round(subtotal * PRICES.discounts[n]);
    var extras = [];
    if ($('x-material').checked) extras.push(PRICES.extras.material);
    if ($('x-cert').checked) extras.push(PRICES.extras.cert);
    var extrasTotal = extras.reduce(function (s, x) { return s + x.price; }, 0);
    var net = subtotal - discount;
    var classes = perWeek * PRICES.weeks * n;
    return { plan: plan, perWeek: perWeek, monthly: monthly, n: n, subtotal: subtotal, discount: discount, extras: extras, extrasTotal: extrasTotal, total: net + extrasTotal, perClass: Math.round(net / classes), classes: classes };
  }

  function update() {
    $('cpw-field').hidden = !planById(selPlan.value).perClass;
    var q = quote();
    var monthsTxt = q.n === 1 ? '1 mes' : q.n + ' meses';
    var rows = [
      ['Plan', q.plan.name + ' (' + q.perWeek + ' por semana)'],
      ['Valor mensual', cop(q.monthly)],
      ['Duración', monthsTxt],
      ['Subtotal', cop(q.subtotal)]
    ];
    if (q.discount) rows.push(['Descuento por duración', '− ' + cop(q.discount)]);
    if (q.extrasTotal) rows.push(['Extras', cop(q.extrasTotal)]);
    $('breakdown').innerHTML = rows.map(function (r) { return '<div class="r"><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
    $('total').textContent = cop(q.total);
    $('per-class').textContent = q.classes + ' clases en total · ' + cop(q.perClass) + ' por clase';

    var name = $('q-name').value.trim();
    var lines = ['Hola, quiero solicitar esta cotización en ' + SCHOOL + ':'];
    if (name) lines.push('Nombre: ' + name);
    lines.push('Plan: ' + q.plan.name + ' (' + q.perWeek + ' clases por semana)');
    lines.push('Duración: ' + monthsTxt);
    if (q.extras.length) lines.push('Extras: ' + q.extras.map(function (x) { return x.label; }).join(', '));
    lines.push('Total estimado: ' + cop(q.total));
    var text = lines.join('\n');
    $('txt').textContent = text;
    $('wa').href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);
    $('status').textContent = '';
    return text;
  }

  $('qform').addEventListener('input', update);
  $('qform').addEventListener('submit', function (e) { e.preventDefault(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-plan]');
    if (!b) return;
    selPlan.value = b.dataset.plan;
    update();
    $('cotizador').scrollIntoView();
  });
  $('copy').addEventListener('click', function () {
    var text = update();
    var fail = function () {
      $('txt-details').open = true;
      var r = document.createRange();
      r.selectNodeContents($('txt'));
      var s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
      $('status').textContent = 'Selecciona y copia el texto de abajo.';
    };
    try {
      navigator.clipboard.writeText(text).then(function () { $('status').textContent = 'Cotización copiada.'; }, fail);
    } catch (e) { fail(); }
  });

  /* Sesión: si hay una cuenta abierta, cambia los botones de ingreso */
  fetch('/api/me').then(function (r) { return r.json(); }).then(function (d) {
    var box = $('auth-links');
    if (!box || !d.user) return;
    box.textContent = '';
    var a = document.createElement('a');
    a.className = 'btn btn-primary btn-sm';
    a.href = d.user.role === 'teacher' ? '/docente' : '/portal';
    a.textContent = d.user.role === 'teacher' ? 'Panel docente' : 'Mi portal';
    box.appendChild(a);
  }).catch(function () { /* sin servidor: se dejan los botones por defecto */ });

  /* Galería: un solo video a la vez */
  var vids = document.querySelectorAll('.gallery video');
  vids.forEach(function (v) {
    v.addEventListener('play', function () { vids.forEach(function (o) { if (o !== v) o.pause(); }); });
  });

  renderNext();
  renderWeek();
  showProfile('jovenes', false);
  update();
})();
