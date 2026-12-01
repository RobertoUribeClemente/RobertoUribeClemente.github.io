/* ==========================================================
   Detonación + partículas (menú del CV)
   ----------------------------------------------------------
   Homenaje a "Gotta Light?" (Twin Peaks, Parte 8).
   Cada vez que se abre el menú (se puede saltar; si el sistema
   pide "reducir movimiento", va directo al menú):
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
  var horaEl = menu.querySelector('.secuencia-hora');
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
    comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 6;
    comp.attack.value = 0.003; comp.release.value = 0.25;
    master.connect(comp); comp.connect(ctx.destination);

    // ruido blanco reutilizable
    var buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Sala de concierto: una reverberación hecha con ruido que se apaga
    // (respuesta al impulso sintética), para que las cuerdas no suenen "secas"
    var largo = ctx.sampleRate * 3.2;
    var ir = ctx.createBuffer(2, largo, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var dd = ir.getChannelData(ch);
      for (var j = 0; j < largo; j++) dd[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / largo, 2.6);
    }
    var sala = ctx.createConvolver(); sala.buffer = ir;
    var salaG = ctx.createGain(); salaG.gain.value = 0.12;   // casi seco hasta que aparece el menú
    sala.connect(salaG); salaG.connect(master);

    return { ctx: ctx, master: master, ruido: buf, fuentes: [], sala: sala, salaG: salaG };
  }

  // Cuerpo del violín: filtros que imitan las resonancias de la caja
  // de madera y el brillo áspero del sul ponticello (arco junto al puente).
  function cuerpoViolin() {
    var c = A.ctx;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 190;
    var madera = c.createBiquadFilter(); madera.type = 'peaking'; madera.frequency.value = 290; madera.Q.value = 1.3; madera.gain.value = 4;
    var nasal = c.createBiquadFilter(); nasal.type = 'peaking'; nasal.frequency.value = 1100; nasal.Q.value = 1.2; nasal.gain.value = -3;
    var puente = c.createBiquadFilter(); puente.type = 'peaking'; puente.frequency.value = 2900; puente.Q.value = 1.4; puente.gain.value = 5.5;
    var aire = c.createBiquadFilter(); aire.type = 'highshelf'; aire.frequency.value = 5200; aire.gain.value = 3;
    var tope = c.createBiquadFilter(); tope.type = 'lowpass'; tope.frequency.value = 9500;
    // saturación suave: cuanto más fuerte tocan, más se "rasga" el sonido
    var rasgo = c.createWaveShaper(), curva = new Float32Array(2048);
    for (var i = 0; i < 2048; i++) { var x = i / 1023.5 - 1; curva[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    rasgo.curve = curva; rasgo.oversample = '2x';
    hp.connect(madera); madera.connect(nasal); nasal.connect(puente); puente.connect(rasgo); rasgo.connect(aire); aire.connect(tope);
    var seco = c.createGain(); seco.gain.value = 0.8;
    var mojado = c.createGain(); mojado.gain.value = 0.6;
    tope.connect(seco); seco.connect(A.master);
    tope.connect(mojado); mojado.connect(A.sala);
    return hp;   // entrada de la cadena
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

  // Los sonidos ya no se programan con horas fijas: cada uno arranca
  // cuando la cuenta realmente llega a ese punto (la cuenta la marca la voz).
  var sonando = { dron: null, voces: [], arco: [] };

  // zumbido grave que acompaña toda la cuenta (crece durante ~8 s)
  function dronEmpieza() {
    var c = A.ctx, ahora = c.currentTime, lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 260;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, ahora);
    g.gain.exponentialRampToValueAtTime(0.09, ahora + 8);
    [55, 55.6, 82.4].forEach(function (f) {
      var o = seguir(c.createOscillator());
      o.type = 'sawtooth'; o.frequency.value = f;
      o.connect(lp); o.start(ahora);
    });
    lp.connect(g); g.connect(A.master);
    sonando.dron = g;
  }

  // Sección de cuerdas: 24 "atriles" separados por cuartos de tono.
  // Cada atril son dos violines ligeramente desafinados entre sí, con:
  //   - vibrato irregular (cada músico vibra a su ritmo),
  //   - trémolo de arco (cambios rápidos de dirección del arco),
  //   - entradas escalonadas, como músicos reales que no entran al mismo tiempo.
  // Encima va el ruido del arco (la resina raspando) en tres bandas.
  // Entra en el "three" y crece hasta la explosión.
  function clusterEntra() {
    var c = A.ctx, ahora = c.currentTime;
    var entrada = cuerpoViolin();
    A.entradaCuerdas = entrada;
    sonando.voces = [];

    for (var i = 0; i < 24; i++) {
      var base = 1046.5 * Math.pow(2, i / 24);            // desde Do6, en cuartos de tono
      var t = ahora + Math.random() * 0.9;                // entrada escalonada
      var oscs = [];

      // vibrato: rápido y algo irregular, más una deriva lenta de afinación
      var vib = seguir(c.createOscillator()); vib.frequency.value = 5 + Math.random() * 1.8;
      var vibG = c.createGain(); vibG.gain.value = base * (0.003 + Math.random() * 0.004);
      var deriva = seguir(c.createOscillator()); deriva.frequency.value = 0.15 + Math.random() * 0.35;
      var derivaG = c.createGain(); derivaG.gain.value = base * 0.004;
      vib.connect(vibG); deriva.connect(derivaG);

      // trémolo de arco: onda cuadrada suavizada (ataques del arco, no un "wah")
      var trem = c.createGain(); trem.gain.value = 0.6;
      var arco = seguir(c.createOscillator()); arco.type = 'square'; arco.frequency.value = 11 + Math.random() * 6;
      var suave = c.createBiquadFilter(); suave.type = 'lowpass'; suave.frequency.value = 45;
      var arcoG = c.createGain(); arcoG.gain.value = 0.4;
      arco.connect(suave); suave.connect(arcoG); arcoG.connect(trem.gain);

      [-1, 1].forEach(function (lado) {
        var o = seguir(c.createOscillator());
        o.type = 'sawtooth';
        o.detune.value = lado * (3 + Math.random() * 6);  // dos músicos, nunca idénticos
        o.frequency.setValueAtTime(base, ahora);
        vibG.connect(o.frequency); derivaG.connect(o.frequency);
        o.connect(trem);
        o.start(t);
        oscs.push(o);
      });

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.022, t + 3);   // crece y se sostiene
      trem.connect(g); g.connect(entrada);
      vib.start(t); deriva.start(t); arco.start(t);
      sonando.voces.push({ oscs: oscs, mods: [vib, deriva, arco], g: g, base: base, arco: arco, vibG: vibG });
    }

    // ruido del arco: la resina raspando la cuerda
    sonando.arco = [];
    [1900, 3300, 5600].forEach(function (f) {
      var src = seguir(c.createBufferSource()); src.buffer = A.ruido; src.loop = true;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.9;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, ahora);
      g.gain.exponentialRampToValueAtTime(0.05, ahora + 3);
      src.connect(bp); bp.connect(g); g.connect(entrada);
      src.start(ahora, Math.random());
      sonando.arco.push({ src: src, g: g });
    });
  }

  // Golpes col legno: la madera del arco golpeando las cuerdas,
  // dispersos durante la explosión (una técnica típica de esta música)
  function golpesColLegno(desde, cuantos, durante) {
    var c = A.ctx;
    for (var k = 0; k < cuantos; k++) {
      var t = desde + Math.random() * durante;
      var src = seguir(c.createBufferSource()); src.buffer = A.ruido;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 900 + Math.random() * 2600; bp.Q.value = 9;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.38, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(bp); bp.connect(g); g.connect(A.entradaCuerdas || A.master);
      src.start(t, Math.random()); src.stop(t + 0.07);
    }
  }

  // Una cuerda individual (un solo violín) que entra en un momento dado.
  //   frec:      nota de partida
  //   env:       [[segundo, volumen], …] envolvente de volumen (tiempos absolutos)
  //   gliss:     [[segundo, frecuencia], …] deslizamientos de afinación
  //   fin:       cuándo se detiene
  //   furia:     velocidad del trémolo de arco (golpes por segundo)
  function cuerda(frec, env, gliss, fin, furia, ensamble) {
    var c = A.ctx, t0 = env[0][0];
    var vib = seguir(c.createOscillator()); vib.frequency.value = 5 + Math.random() * 2;
    var vibG = c.createGain(); vibG.gain.value = frec * (0.004 + Math.random() * 0.004);
    vib.connect(vibG);
    var trem = c.createGain(); trem.gain.value = 0.62;
    var arco = seguir(c.createOscillator()); arco.type = 'square'; arco.frequency.value = furia;
    var suave = c.createBiquadFilter(); suave.type = 'lowpass'; suave.frequency.value = 50;
    var arcoG = c.createGain(); arcoG.gain.value = 0.32;
    arco.connect(suave); suave.connect(arcoG); arcoG.connect(trem.gain);

    var oscs = [];
    (ensamble ? [-1, 1] : [0]).forEach(function (lado) {
      var o = seguir(c.createOscillator());
      o.type = 'sawtooth';
      o.detune.value = lado * (3 + Math.random() * 5);
      o.frequency.setValueAtTime(frec, t0);
      (gliss || []).forEach(function (g) { o.frequency.exponentialRampToValueAtTime(g[1], g[0]); });
      vibG.connect(o.frequency);
      o.connect(trem);
      o.start(t0); o.stop(fin);
      oscs.push(o);
    });

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    env.forEach(function (p, i) {
      if (i === 0) return;
      if (p[1] <= 0.0001) g.gain.exponentialRampToValueAtTime(0.0001, p[0]);
      else g.gain.linearRampToValueAtTime(p[1], p[0]);
    });
    trem.connect(g); g.connect(A.entradaCuerdas || cuerpoViolin());
    vib.start(t0); arco.start(t0); vib.stop(fin); arco.stop(fin);
    return { oscs: oscs, arco: arco, arcoG: arcoG, vibG: vibG, g: g };
  }

  // EN EL CERO — estructura inspirada en el Treno:
  //   0.0 s  corte seco del crescendo y medio segundo de silencio
  //   0.5 s  la bomba: entra UNA sola cuerda, aguda y desgarrada
  //   1.7 s  entra la segunda cuerda, a un cuarto de tono: chocan
  //   2.9 s  entran las demás, una tras otra, y todo crece hasta el clímax
  //   5.1 s  clímax: las demás se retiran hacia la reverberación, la sala
  //          se abre (aparece el menú) y la cuerda principal se calma
  var CLIMAX = 4.6;   // segundos después de la bomba (r)

  function audioDetona() {
    var c = A.ctx, ahora = c.currentTime, r = ahora + 0.5, k;
    if (!A.entradaCuerdas) A.entradaCuerdas = cuerpoViolin();
    var cima = r + CLIMAX;

    // el eco de la sala también se corta: el medio segundo es silencio absoluto
    A.salaG.gain.cancelScheduledValues(ahora);
    A.salaG.gain.setValueAtTime(0, ahora);
    A.salaG.gain.setValueAtTime(0.12, r);
    // después del clímax la sala se abre
    A.salaG.gain.setValueAtTime(0.12, cima);
    A.salaG.gain.linearRampToValueAtTime(1.1, cima + 1.2);

    // corte del crescendo de la cuenta
    if (sonando.dron) {
      sonando.dron.gain.cancelScheduledValues(ahora);
      sonando.dron.gain.setValueAtTime(0.0001, ahora);
    }
    sonando.voces.forEach(function (v) {
      v.g.gain.cancelScheduledValues(ahora);
      v.g.gain.setValueAtTime(0.0001, ahora);
      v.oscs.forEach(function (o) { o.stop(ahora + 0.05); });
      v.mods.forEach(function (m) { m.stop(ahora + 0.05); });
    });

    // ruido del arco: casi nada con una cuerda, crece con las entradas
    // y se apaga en la reverberación
    (sonando.arco || []).forEach(function (a) {
      a.g.gain.cancelScheduledValues(ahora);
      a.g.gain.setValueAtTime(0.0001, ahora);
      a.g.gain.setValueAtTime(0.0001, r);
      a.g.gain.exponentialRampToValueAtTime(0.012, r + 0.2);
      a.g.gain.exponentialRampToValueAtTime(0.03, r + 2.6);
      a.g.gain.exponentialRampToValueAtTime(0.14, cima);
      a.g.gain.exponentialRampToValueAtTime(0.0001, cima + 2.5);
      a.src.stop(cima + 2.7);
    });

    // 1) LA cuerda principal: entra sola con la bomba, crece con las
    //    demás y, después del clímax, se calma y queda sonando en la sala
    var primera = 2489;   // Re#7: muy aguda, como el inicio del Treno
    var p1 = cuerda(primera, [
      [r, 0.0001], [r + 0.03, 0.11],        // golpe inmediato, sola
      [r + 1.2, 0.11],
      [cima, 0.145],                        // clímax
      [cima + 1.8, 0.05],                   // se calma
      [cima + 6, 0.035],
      [cima + 10, 0.0001]
    ], [[cima, primera], [cima + 9, primera * 0.94]], cima + 10.2, 14, false);
    // calmarse: el arco deja de atacar (de trémolo furioso a nota larga)
    // y el vibrato se vuelve suave
    p1.arco.frequency.setValueAtTime(14, cima);
    p1.arco.frequency.linearRampToValueAtTime(4, cima + 2);
    p1.arcoG.gain.setValueAtTime(0.32, cima);
    p1.arcoG.gain.linearRampToValueAtTime(0.04, cima + 2.5);
    p1.vibG.gain.setValueAtTime(p1.vibG.gain.value, cima);
    p1.vibG.gain.linearRampToValueAtTime(primera * 0.0035, cima + 2.5);

    // 2) la segunda cuerda: un cuarto de tono arriba. Chocan.
    var segunda = primera * Math.pow(2, 1 / 24);
    cuerda(segunda, [
      [r + 1.2, 0.0001], [r + 1.25, 0.09],
      [cima, 0.12],
      [cima + 2.5, 0.0001]
    ], [[cima, segunda], [cima + 2.5, segunda * 1.06]], cima + 2.6, 13, false);

    // 3) las demás: entran una tras otra y la intensidad crece hasta
    //    el clímax; luego se retiran deslizándose hacia la reverberación
    for (k = 0; k < 22; k++) {
      var f = 1046.5 * Math.pow(2, ((k * 7) % 22) / 24 + (k % 3) * 0.33);  // cuartos de tono repartidos
      var entra = r + 2.4 + k * ((CLIMAX - 2.6) / 22);
      var sale = cima + 1.2 + Math.random() * 1.3;
      cuerda(f, [
        [entra, 0.0001], [entra + 0.04, 0.035 + k * 0.0015],
        [cima, 0.058],
        [sale, 0.0001]
      ], [[cima, f], [sale, f * Math.pow(2, (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.9))]],
      sale + 0.1, 12 + Math.random() * 7, true);
    }

    golpesColLegno(r + 2.6, 22, CLIMAX - 2.4);   // golpes de madera durante las entradas
    estruendo(r);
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
    g.gain.exponentialRampToValueAtTime(0.45, cuando + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, cuando + 6);
    src.connect(lp); lp.connect(g); g.connect(A.master);
    src.start(cuando); src.stop(cuando + 6.2);

    var o = seguir(c.createOscillator()); o.type = 'sine';
    o.frequency.setValueAtTime(70, cuando);
    o.frequency.exponentialRampToValueAtTime(28, cuando + 3);
    var g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, cuando);
    g2.gain.exponentialRampToValueAtTime(0.7, cuando + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0001, cuando + 4);
    o.connect(g2); g2.connect(A.master);
    o.start(cuando); o.stop(cuando + 4.2);
  }

  function pararAudio() {
    if (!A) return;
    try { A.master.gain.setTargetAtTime(0, A.ctx.currentTime, 0.05); } catch (e) {}
    var viejo = A; A = null; sonando = { dron: null, voces: [], arco: [] };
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
  // Dice un número y avisa cuándo empezó y cuándo terminó de decirlo.
  // La cuenta espera a que la voz termine antes de pasar al siguiente
  // número: si la computadora se traba, la cuenta espera en vez de
  // desfasarse. Si no hay voz (silencio o navegador sin síntesis),
  // avisa de inmediato y la cuenta sigue con el reloj.
  function decir(n, alEmpezar, alTerminar) {
    var empezo = false, termino = false;
    function empieza() { if (!empezo) { empezo = true; alEmpezar(); } }
    function acaba() { if (!termino) { termino = true; empieza(); alTerminar(); } }
    if (silencio || !('speechSynthesis' in window)) { empieza(); acaba(); return; }
    try {
      var u = new SpeechSynthesisUtterance(NUM[n]);
      u.lang = 'en-US'; u.rate = 1.1; u.pitch = 0.55; u.volume = 0.95;
      if (voz) u.voice = voz;
      u.onstart = empieza;
      u.onend = acaba;
      u.onerror = acaba;
      speechSynthesis.speak(u);
      // redes de seguridad: si el navegador nunca avisa, no se queda trabada
      setTimeout(empieza, 1200);
      setTimeout(acaba, 3000);
    } catch (e) { empieza(); acaba(); }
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
  // Hora de la prueba Trinity: 5:29:45 a. m. La hora avanza un segundo
  // con cada número de la cuenta y llega a :45 justo en la explosión.
  function ponerHora(seg) {
    var lang = document.documentElement.lang || 'es', ss = (seg < 10 ? '0' : '') + seg;
    horaEl.textContent =
      lang === 'en' ? '5:29:' + ss + ' a.m.' :
      lang === 'fr' ? '5 h 29 min ' + ss + ' s' :
                      '5:29:' + ss + ' a. m.';
  }

  var sesion = 0;   // invalida avisos viejos si se cierra o se salta

  function iniciar() {
    var mia = ++sesion;
    menu.classList.add('en-secuencia');
    capa.hidden = false;
    fechaEl.classList.remove('visible', 'detonada');
    cuentaEl.textContent = '';
    ponerHora(35);
    actualizarSonido();
    medir();

    A = crearAudio();
    fase = 'cuenta';

    // 1. tarjeta de fecha (y mientras tanto se prepara la voz)
    despues(150, function () { fechaEl.classList.add('visible'); calentarVoz(); });
    despues(1000, function () { ponerHora(36); });

    // 2. cuenta regresiva: 8 … 1. Cada paso dura al menos un segundo
    //    y no avanza hasta que la voz terminó de decir el número.
    despues(2000, function () { if (A) dronEmpieza(); contar(8); });

    function contar(n) {
      if (mia !== sesion) return;
      if (n === 0) { detonar(); return; }       // en el cero: directo a la explosión
      var inicio = 0;
      decir(n, function alEmpezar() {
        if (mia !== sesion) return;
        inicio = performance.now();
        cuentaEl.textContent = n;
        cuentaEl.classList.remove('late'); void cuentaEl.offsetWidth; cuentaEl.classList.add('late');
        ponerHora(45 - n);
        if (A) { tic(A.ctx.currentTime); if (n === 3) clusterEntra(); }
      }, function alTerminar() {
        if (mia !== sesion) return;
        var falta = Math.max(0, 1000 - (performance.now() - inicio));
        despues(falta, function () { contar(n - 1); });
      });
    }
  }

  function detonar() {
    ponerHora(45);
    fechaEl.classList.add('detonada');           // la hora queda visible sobre el destello
    despues(1600, function () { fechaEl.classList.remove('visible'); });
    flashEl.classList.add('activo');
    cuentaEl.textContent = '';
    if (A) audioDetona();
    // medio segundo de silencio y blanco, luego la nube
    despues(500, function () {
      // el contenido real debe estar en su lugar (invisible) para medir las letras
      crearParticulas();
      bola.r = 10; bola.a = 1;
      fase = 'caos';
      menu.classList.add('detonado');
    });
    // la explosión y el caos duran ~4 s antes de que el CV empiece a formarse
    // el caos dura ~3 s; el CV se forma mientras las cuerdas llegan al clímax
    // y el menú aparece justo cuando se abre la reverberación
    despues(3600, function () { fase = 'forma'; tForma = performance.now(); });
    despues(5600, terminar);
  }

  // Muestra el menú real. Las partículas de las letras se desvanecen
  // y el resto queda flotando como ceniza.
  // Cuando el menú del CV ya está armado, la sala se abre: lo que queda
  // de las cuerdas se queda resonando como en una sala de concierto.
  function abrirSala() {
    if (!A || !A.salaG) return;
    var c = A.ctx, ahora = c.currentTime;
    A.salaG.gain.cancelScheduledValues(ahora);
    A.salaG.gain.setValueAtTime(A.salaG.gain.value, ahora);
    A.salaG.gain.linearRampToValueAtTime(1.1, ahora + 1.5);
  }

  function terminar() {
    abrirSala();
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
    sesion++;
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
    sesion++;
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
