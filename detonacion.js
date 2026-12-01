/* ==========================================================
   Detonación + partículas (menú del CV)
   ----------------------------------------------------------
   Homenaje a "Gotta Light?" (Twin Peaks, Parte 8).
   La primera vez que se abre el menú en la sesión:
     1. tarjeta con fecha y lugar de la prueba Trinity,
     2. cuenta regresiva de 8 segundos,
     3. destello, medio segundo de silencio y la explosión,
     4. las partículas de la nube se ordenan hasta escribir
        "CURRICULUM VITAE" y los tres idiomas,
     5. aparece el menú real (botones HTML de verdad).
   La música no es una grabación: la genera el navegador en
   tiempo real con Web Audio (clústeres de cuartos de tono,
   trémolo y glissandi, al estilo de la música de timbres).
   La voz de la cuenta usa la síntesis de voz del navegador.
   ========================================================== */
(function () {
  var menu = document.getElementById('menu-cv');
  if (!menu) return;

  var reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Piezas del DOM de la secuencia ---------- */
  var canvas = document.createElement('canvas');
  canvas.className = 'particulas';
  canvas.setAttribute('aria-hidden', 'true');
  var ctx2d = canvas.getContext('2d');

  var capa = menu.querySelector('.secuencia');
  var fechaEl = menu.querySelector('.secuencia-fecha');
  var cuentaEl = menu.querySelector('.secuencia-cuenta');
  var flashEl = menu.querySelector('.secuencia-flash');
  var saltarBtn = menu.querySelector('.secuencia-saltar');
  var sonidoBtn = menu.querySelector('.secuencia-sonido');
  menu.insertBefore(canvas, menu.querySelector('.vacio-contenido'));

  /* ---------- Estado ---------- */
  var W = 0, H = 0, DPR = 1;
  var P = [];                 // partículas
  var objetivos = [];         // puntos de las letras
  var fase = 'quieta';        // quieta | cuenta | caos | forma | lista
  var t0 = 0, raf = 0, timers = [];
  var mouse = { x: -1e4, y: -1e4 };
  var bola = { r: 0, a: 0 };  // bola de fuego
  var silencio = false;
  try { silencio = localStorage.getItem('cv-sonido') === 'no'; } catch (e) {}

  function despues(ms, fn) { timers.push(setTimeout(fn, ms)); }

  /* ======================================================
     AUDIO (Web Audio API)
     ====================================================== */
  var A = null;   // { ctx, master, ... }

  function crearAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC();
    var master = ctx.createGain();
    master.gain.value = silencio ? 0 : 0.9;
    var comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);

    // ruido blanco reutilizable
    var buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    return { ctx: ctx, master: master, ruido: buf, fuentes: [] };
  }

  function seguir(nodo) { A.fuentes.push(nodo); return nodo; }

  // "clic" de radio en cada segundo de la cuenta
  function tic(cuando) {
    var c = A.ctx, src = seguir(c.createBufferSource());
    src.buffer = A.ruido;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 3;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, cuando);
    g.gain.exponentialRampToValueAtTime(0.35, cuando + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, cuando + 0.06);
    src.connect(bp); bp.connect(g); g.connect(A.master);
    src.start(cuando, Math.random()); src.stop(cuando + 0.08);
  }

  // zumbido grave que acompaña toda la cuenta
  function dron(inicio, fin) {
    var c = A.ctx, lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 260;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.exponentialRampToValueAtTime(0.09, fin);
    g.gain.setValueAtTime(0.0001, fin + 0.01);         // se corta en el cero
    [55, 55.6, 82.4].forEach(function (f) {
      var o = seguir(c.createOscillator());
      o.type = 'sawtooth'; o.frequency.value = f;
      o.connect(lp); o.start(inicio); o.stop(fin + 0.05);
    });
    lp.connect(g); g.connect(A.master);
  }

  // Clúster de cuerdas: 24 voces separadas por cuartos de tono,
  // cada una con su propio trémolo. Entra en el "three", se corta
  // en el cero y regresa con la explosión, deslizándose (glissandi).
  function cluster(entra, cero) {
    var c = A.ctx;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    var pico = c.createBiquadFilter(); pico.type = 'peaking'; pico.frequency.value = 3200; pico.gain.value = 6;
    hp.connect(pico); pico.connect(A.master);
    var regreso = cero + 0.5;

    for (var i = 0; i < 24; i++) {
      var base = 1046.5 * Math.pow(2, i / 24);            // desde Do6, en cuartos de tono
      var o = seguir(c.createOscillator());
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base, entra);
      // glissando lento después de la explosión: unas voces bajan, otras suben
      var destino = base * Math.pow(2, (Math.random() < 0.6 ? -1 : 1) * (0.5 + Math.random() * 2.2));
      o.frequency.setValueAtTime(base, regreso);
      o.frequency.exponentialRampToValueAtTime(destino, regreso + 6);

      // trémolo: una LFO modula la ganancia de cada voz
      var trem = c.createGain(); trem.gain.value = 0;
      var lfo = seguir(c.createOscillator()); lfo.frequency.value = 9 + Math.random() * 7;
      var lfoG = c.createGain(); lfoG.gain.value = 0.5;
      lfo.connect(lfoG); lfoG.connect(trem.gain);

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, entra);
      g.gain.exponentialRampToValueAtTime(0.022, cero - 0.05);   // crece hasta el cero
      g.gain.setValueAtTime(0.0001, cero);                       // silencio total
      g.gain.setValueAtTime(0.0001, regreso);
      g.gain.exponentialRampToValueAtTime(0.04, regreso + 0.08); // golpe
      g.gain.exponentialRampToValueAtTime(0.0001, regreso + 8);  // se disuelve

      o.connect(trem); trem.connect(g); g.connect(hp);
      o.start(entra); lfo.start(entra);
      o.stop(regreso + 8.2); lfo.stop(regreso + 8.2);
    }
  }

  // estruendo de la explosión: ruido filtrado + caída de tono grave
  function estruendo(cuando) {
    var c = A.ctx;
    var src = seguir(c.createBufferSource()); src.buffer = A.ruido; src.loop = true;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(6000, cuando);
    lp.frequency.exponentialRampToValueAtTime(120, cuando + 4);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, cuando);
    g.gain.exponentialRampToValueAtTime(0.9, cuando + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, cuando + 6);
    src.connect(lp); lp.connect(g); g.connect(A.master);
    src.start(cuando); src.stop(cuando + 6.2);

    var o = seguir(c.createOscillator()); o.type = 'sine';
    o.frequency.setValueAtTime(70, cuando);
    o.frequency.exponentialRampToValueAtTime(28, cuando + 3);
    var g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, cuando);
    g2.gain.exponentialRampToValueAtTime(0.8, cuando + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0001, cuando + 4);
    o.connect(g2); g2.connect(A.master);
    o.start(cuando); o.stop(cuando + 4.2);
  }

  function pararAudio() {
    if (!A) return;
    try { A.master.gain.setTargetAtTime(0, A.ctx.currentTime, 0.05); } catch (e) {}
    var viejo = A; A = null;
    setTimeout(function () { try { viejo.ctx.close(); } catch (e) {} }, 300);
    try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {}
  }

  // voz de la cuenta en inglés (síntesis del navegador)
  var NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  var voz = null;
  function elegirVoz() {
    try {
      var vs = speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); });
      voz = vs.filter(function (v) { return /male|daniel|david|george|fred|alex/i.test(v.name); })[0] || vs[0] || null;
    } catch (e) { voz = null; }
  }
  if ('speechSynthesis' in window) {
    elegirVoz();
    speechSynthesis.onvoiceschanged = elegirVoz;
  }
  // Cada número se dice exactamente en su segundo: antes de hablar se
  // cancela lo que haya quedado pendiente, así la voz nunca se atrasa
  // respecto a la cuenta de la pantalla (sin cola de palabras).
  function decir(n) {
    if (silencio || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(NUM[n]);
      u.lang = 'en-US'; u.rate = 1.1; u.pitch = 0.55; u.volume = 0.95;
      if (voz) u.voice = voz;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  // "Calienta" el motor de voz durante la tarjeta de fecha: la primera
  // frase que se pide suele tardar en arrancar y desfasaba el "eight".
  function calentarVoz() {
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance('.');
      u.volume = 0; u.rate = 2;
      if (voz) u.voice = voz;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ======================================================
     PARTÍCULAS
     ====================================================== */
  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = menu.clientWidth; H = menu.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  // Lee los píxeles de un texto dibujado invisible para saber
  // dónde debe caer cada partícula
  function calcularObjetivos() {
    var off = document.createElement('canvas');
    off.width = W; off.height = H;
    var o = off.getContext('2d');
    o.fillStyle = '#fff';
    o.textBaseline = 'middle';
    o.textAlign = 'center';

    function escribir(el, mayus) {
      var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      var m = menu.getBoundingClientRect();
      o.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      if ('letterSpacing' in o) o.letterSpacing = cs.letterSpacing;
      var txt = mayus ? el.textContent.toUpperCase() : el.textContent;
      o.fillText(txt.trim(), r.left - m.left + r.width / 2, r.top - m.top + r.height / 2);
    }
    escribir(menu.querySelector('#vacio-titulo'), true);
    menu.querySelectorAll('.opcion-idioma').forEach(function (el) { escribir(el, false); });

    var datos = o.getImageData(0, 0, W, H).data, paso = W < 600 ? 3 : 4, pts = [];
    for (var y = 0; y < H; y += paso) {
      for (var x = 0; x < W; x += paso) {
        if (datos[(y * W + x) * 4 + 3] > 128) pts.push([x, y]);
      }
    }
    // mezclar para que cada partícula viaje a un lugar al azar
    for (var i = pts.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0, t = pts[i]; pts[i] = pts[j]; pts[j] = t;
    }
    return pts;
  }

  function crearParticulas() {
    var total = W < 600 ? 1400 : 2800;
    var cx = W / 2, cy = H * 0.46;
    P = [];
    for (var i = 0; i < total; i++) {
      var tallo = i % 3 === 0;                // un tercio forma el tallo del hongo
      var ang = Math.random() * Math.PI * 2;
      var vel = 2 + Math.random() * 9;
      P.push({
        // el tallo nace más abajo y sube; el sombrero se abre en el centro
        x: cx + (Math.random() - 0.5) * (tallo ? 18 : 6),
        y: tallo ? cy + H * 0.22 + Math.random() * H * 0.1 : cy + (Math.random() - 0.5) * 6,
        vx: tallo ? (Math.random() - 0.5) * 1.5 : Math.cos(ang) * vel,
        vy: tallo ? -(3 + Math.random() * 7) : Math.sin(ang) * vel * 0.7 - 2.5,
        tx: null, ty: null,
        a: 0.35 + Math.random() * 0.65,
        s: 0.6 + Math.random() * 1.4,
        giro: (Math.random() - 0.5) * 0.04
      });
    }
    objetivos = calcularObjetivos();
    for (var k = 0; k < P.length; k++) {
      if (k < objetivos.length) { P[k].tx = objetivos[k][0]; P[k].ty = objetivos[k][1]; }
    }
  }

  function mover(ahora) {
    var cx = W / 2, cy = H * 0.46;
    var forma = fase === 'forma' || fase === 'lista';
    var k = 0;
    if (forma) {
      var tf = Math.min(1, (ahora - tForma) / 2200);
      k = 0.004 + tf * tf * 0.09;       // el resorte se endurece poco a poco
    }
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (forma && p.tx !== null) {
        p.vx += (p.tx - p.x) * k;
        p.vy += (p.ty - p.y) * k;
        p.vx *= 0.82; p.vy *= 0.82;
      } else {
        // caos: remolino alrededor del centro + ceniza que sube
        var dx = p.x - cx, dy = p.y - cy;
        p.vx += -dy * p.giro * 0.02 + (Math.random() - 0.5) * 0.08;
        p.vy += dx * p.giro * 0.02 - 0.012 + (Math.random() - 0.5) * 0.08;
        p.vx *= 0.975; p.vy *= 0.975;
        // las que se salen de la pantalla regresan como ceniza
        if (p.y < -20) { p.y = H + 10; p.x = Math.random() * W; }
        if (p.x < -20) p.x = W + 10; else if (p.x > W + 20) p.x = -10;
      }
      // el mouse dispersa las partículas
      var mx = p.x - mouse.x, my = p.y - mouse.y, d2 = mx * mx + my * my;
      if (d2 < 6400 && d2 > 0.01) {
        var f = (6400 - d2) / 6400 * 2.2, d = Math.sqrt(d2);
        p.vx += mx / d * f; p.vy += my / d * f;
      }
      p.x += p.vx; p.y += p.vy;
    }
  }

  var tForma = 0, opacidadTexto = 1;

  function pintar(ahora) {
    ctx2d.clearRect(0, 0, W, H);

    // bola de fuego que crece y se apaga
    if (bola.a > 0.01) {
      var g = ctx2d.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, bola.r);
      g.addColorStop(0, 'rgba(255,255,255,' + bola.a + ')');
      g.addColorStop(0.35, 'rgba(235,235,235,' + bola.a * 0.6 + ')');
      g.addColorStop(1, 'rgba(120,120,120,0)');
      ctx2d.fillStyle = g;
      ctx2d.fillRect(0, 0, W, H);
    }

    ctx2d.globalCompositeOperation = 'lighter';
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      var a = p.a;
      if (fase === 'lista') a *= p.tx !== null ? opacidadTexto : 0.45;
      if (a < 0.02) continue;
      ctx2d.fillStyle = 'rgba(255,255,255,' + a + ')';
      ctx2d.fillRect(p.x, p.y, p.s, p.s);
    }
    ctx2d.globalCompositeOperation = 'source-over';
  }

  function bucle(ahora) {
    if (fase === 'caos' || fase === 'forma' || fase === 'lista') {
      bola.r += (Math.max(W, H) * 0.55 - bola.r) * 0.06;
      bola.a *= 0.965;
      mover(ahora);
      pintar(ahora);
    }
    raf = requestAnimationFrame(bucle);
  }

  /* ======================================================
     SECUENCIA
     ====================================================== */
  function iniciar() {
    menu.classList.add('en-secuencia');
    capa.hidden = false;
    fechaEl.classList.remove('visible');
    cuentaEl.textContent = '';
    actualizarSonido();
    medir();

    A = crearAudio();
    var base = A ? A.ctx.currentTime + 0.05 : 0;

    fase = 'cuenta';
    // 1. tarjeta de fecha (y mientras tanto se prepara la voz)
    despues(150, function () { fechaEl.classList.add('visible'); calentarVoz(); });

    // 2. cuenta regresiva: 8 … 1 cada segundo; al llegar a cero (10 s), la explosión
    var INICIO = 2000;
    if (A) {
      dron(base + INICIO / 1000, base + (INICIO + 8000) / 1000);
      cluster(base + (INICIO + 5000) / 1000, base + (INICIO + 8000) / 1000);
      estruendo(base + (INICIO + 8500) / 1000);
    }
    for (var n = 8; n >= 0; n--) {
      (function (n) {
        var cuando = INICIO + (8 - n) * 1000;
        // en el cero no hay número, ni voz, ni clic: directo a la explosión
        if (n === 0) { despues(cuando, detonar); return; }
        if (A) tic(base + cuando / 1000);
        despues(cuando, function () {
          cuentaEl.textContent = n;
          cuentaEl.classList.remove('late'); void cuentaEl.offsetWidth; cuentaEl.classList.add('late');
          decir(n);
        });
      })(n);
    }
  }

  function detonar() {
    fechaEl.classList.remove('visible');
    flashEl.classList.add('activo');
    cuentaEl.textContent = '';
    // medio segundo de silencio y blanco, luego la nube
    despues(500, function () {
      // el contenido real debe estar en su lugar (invisible) para medir las letras
      crearParticulas();
      bola.r = 10; bola.a = 1;
      fase = 'caos';
      menu.classList.add('detonado');
    });
    // la explosión y el caos duran ~4 s antes de que el CV empiece a formarse
    despues(4500, function () { fase = 'forma'; tForma = performance.now(); });
    despues(7600, terminar);
  }

  // Muestra el menú real. Las partículas de las letras se desvanecen
  // y el resto queda flotando como ceniza.
  function terminar() {
    fase = 'lista';
    capa.hidden = true;
    flashEl.classList.remove('activo');
    menu.classList.remove('en-secuencia');
    menu.classList.add('revelado');
    var inicio = performance.now();
    (function apagar() {
      opacidadTexto = Math.max(0, 1 - (performance.now() - inicio) / 900);
      if (opacidadTexto > 0) requestAnimationFrame(apagar);
    })();
  }

  function saltar() {
    timers.forEach(clearTimeout); timers = [];
    pararAudio();
    if (!P.length) { medir(); crearParticulas(); }
    // sin explosión: las partículas aparecen ya dispersas como ceniza
    if (fase === 'cuenta') {
      P.forEach(function (p) {
        p.x = Math.random() * W; p.y = Math.random() * H;
        p.vx = (Math.random() - 0.5); p.vy = (Math.random() - 0.5);
      });
    }
    bola.a = 0;
    terminar();
  }

  /* ---------- Controles ---------- */
  function actualizarSonido() {
    sonidoBtn.setAttribute('aria-pressed', silencio ? 'false' : 'true');
    sonidoBtn.classList.toggle('apagado', silencio);
  }
  sonidoBtn.addEventListener('click', function () {
    silencio = !silencio;
    try { localStorage.setItem('cv-sonido', silencio ? 'no' : 'si'); } catch (e) {}
    if (A) A.master.gain.setTargetAtTime(silencio ? 0 : 0.9, A.ctx.currentTime, 0.05);
    if (silencio) { try { speechSynthesis.cancel(); } catch (e) {} }
    actualizarSonido();
  });
  saltarBtn.addEventListener('click', saltar);

  menu.addEventListener('pointermove', function (e) {
    var r = menu.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  });
  menu.addEventListener('pointerleave', function () { mouse.x = mouse.y = -1e4; });

  /* ---------- API para el script del menú ---------- */
  window.detonacionAlAbrir = function () {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(bucle);
    // La secuencia corre cada vez que se abre el CV (se puede saltar).
    // Solo se omite si el sistema pide "reducir movimiento".
    if (reducir) {
      // ya la vieron (o piden menos movimiento): directo al menú, con ceniza flotando
      capa.hidden = true;
      menu.classList.remove('en-secuencia', 'detonado');
      menu.classList.add('revelado');
      medir();
      if (!reducir) {
        crearParticulas();
        P.forEach(function (p) { p.x = Math.random() * W; p.y = Math.random() * H; p.vx = p.vy = 0; });
        fase = 'lista'; opacidadTexto = 0;
      } else {
        P = []; fase = 'quieta';
      }
      return;
    }
    menu.classList.remove('revelado', 'detonado');
    P = []; bola.a = 0; opacidadTexto = 1;
    iniciar();
  };

  window.detonacionAlCerrar = function () {
    timers.forEach(clearTimeout); timers = [];
    pararAudio();
    cancelAnimationFrame(raf);
    fase = 'quieta';
    capa.hidden = true;
    flashEl.classList.remove('activo');
    menu.classList.remove('en-secuencia', 'detonado', 'revelado');
    ctx2d.clearRect(0, 0, W, H);
  };

  // Ver la detonación otra vez sin cerrar el menú: doble clic en "Expediente 01"
  var exp = menu.querySelector('.vacio-coordenadas');
  if (exp) {
    exp.addEventListener('dblclick', function () {
      window.detonacionAlCerrar();
      window.detonacionAlAbrir();
    });
  }

  window.addEventListener('resize', function () {
    if (menu.open && fase === 'lista') {
      medir();
      objetivos = calcularObjetivos();
      for (var k = 0; k < P.length; k++) {
        if (k < objetivos.length) { P[k].tx = objetivos[k][0]; P[k].ty = objetivos[k][1]; }
        else P[k].tx = P[k].ty = null;
      }
    }
  });
})();
