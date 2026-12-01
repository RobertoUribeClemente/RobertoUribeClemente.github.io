/* ==========================================================
   Telón de terciopelo con física
   ----------------------------------------------------------
   El telón se modela como una fila de "pliegues" (puntos de
   control) a lo ancho del encabezado. Cada pliegue es un
   resorte amortiguado acoplado a sus vecinos, como una tela:
     - una brisa suave lo mece todo el tiempo,
     - el mouse (o el dedo) empuja los pliegues cercanos,
     - la parte de arriba está fija al riel y la de abajo
       se balancea más.
   Cada cuadro se pinta en un canvas de baja resolución
   (más rápido) que el CSS estira al tamaño del encabezado.
   ========================================================== */
(function () {
  var hero = document.querySelector('.hero');
  if (!hero) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'telon';
  canvas.setAttribute('aria-hidden', 'true');
  hero.insertBefore(canvas, hero.firstChild);
  var ctx = canvas.getContext('2d');

  var ESCALA = 3;          // 1 píxel del canvas = 3 píxeles en pantalla
  var PERIODO = 26;        // ancho de un pliegue (en píxeles del canvas)
  var ESPACIO = 6;         // distancia entre puntos de control
  var RIGIDEZ = 0.012;     // fuerza del resorte que regresa al pliegue
  var AMORTIGUA = 0.94;    // fricción: qué tan rápido se calma
  var ACOPLE = 0.18;       // cuánto jala cada pliegue a sus vecinos
  var EMPUJE = 0.9;        // fuerza con la que empuja el mouse
  var RADIO = 22;          // alcance del mouse (en píxeles del canvas)

  var reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var W, H, img, n, pos, vel, fase;
  var mouse = { x: -1e4, y: -1e4, vx: 0, activo: false };

  // Paleta del terciopelo: de la sombra profunda al brillo
  var PALETA = [];
  (function () {
    var paradas = [
      [0.00, [40, 1, 3]],
      [0.30, [110, 6, 14]],
      [0.62, [190, 18, 28]],
      [0.85, [228, 52, 58]],
      [1.00, [255, 120, 110]]
    ];
    for (var i = 0; i < 256; i++) {
      var t = i / 255, j = 0;
      while (j < paradas.length - 2 && t > paradas[j + 1][0]) j++;
      var a = paradas[j], b = paradas[j + 1];
      var u = (t - a[0]) / (b[0] - a[0]);
      PALETA.push([
        a[1][0] + (b[1][0] - a[1][0]) * u,
        a[1][1] + (b[1][1] - a[1][1]) * u,
        a[1][2] + (b[1][2] - a[1][2]) * u
      ]);
    }
  })();

  function medir() {
    var r = hero.getBoundingClientRect();
    W = Math.max(40, Math.ceil(r.width / ESCALA));
    H = Math.max(40, Math.ceil(r.height / ESCALA));
    canvas.width = W;
    canvas.height = H;
    img = ctx.createImageData(W, H);
    n = Math.ceil(W / ESPACIO) + 2;
    pos = new Float32Array(n);
    vel = new Float32Array(n);
    // cada pliegue tiene su propio ritmo para que la brisa no sea uniforme
    fase = new Float32Array(n);
    for (var i = 0; i < n; i++) fase[i] = Math.random() * Math.PI * 2;
  }

  function paso(t) {
    var i;
    for (i = 0; i < n; i++) {
      var izq = pos[i > 0 ? i - 1 : i];
      var der = pos[i < n - 1 ? i + 1 : i];
      var brisa = Math.sin(t * 0.0007 + fase[i]) * 0.035 + Math.sin(t * 0.00031 + i * 0.4) * 0.025;
      var fuerza = -RIGIDEZ * pos[i] + ACOPLE * (izq + der - 2 * pos[i]) + brisa;

      // el mouse empuja en la dirección en que se mueve
      if (mouse.activo) {
        var dx = i * ESPACIO - mouse.x;
        var d = Math.abs(dx);
        if (d < RADIO) {
          var caida = 1 - d / RADIO;
          fuerza += mouse.vx * EMPUJE * caida * caida * 0.12;
          // y separa un poco la tela, como si la apartaras con la mano
          fuerza += (dx > 0 ? 1 : -1) * caida * 0.08 * (mouse.y / H);
        }
      }
      vel[i] = (vel[i] + fuerza) * AMORTIGUA;
    }
    for (i = 0; i < n; i++) {
      pos[i] += vel[i];
      if (pos[i] > 14) pos[i] = 14;
      if (pos[i] < -14) pos[i] = -14;
    }
    mouse.vx *= 0.8;
  }

  function pintar(t) {
    var datos = img.data, k = 0, x, y;
    var DOS_PI = Math.PI * 2;
    for (y = 0; y < H; y++) {
      var v = y / H;
      var colgado = Math.pow(v, 1.4);                     // arriba fijo, abajo libre
      var sombra = 0.55 + 0.45 * Math.sin(Math.min(1, v * 1.4) * Math.PI * 0.5); // oscuro junto al riel
      var piso = v > 0.82 ? 1 - (v - 0.82) * 2.2 : 1;      // se oscurece al llegar al piso
      for (x = 0; x < W; x++) {
        var f = x / ESPACIO, i0 = f | 0, u = f - i0;
        var desp = (pos[i0] * (1 - u) + pos[i0 + 1] * u) * colgado;
        var xx = x - desp;
        // pliegue principal + uno secundario para que no se vea regular
        var p = Math.cos(xx / PERIODO * DOS_PI);
        var p2 = Math.cos(xx / (PERIODO * 0.43) * DOS_PI + 1.3) * 0.25;
        var luz = (p + p2) * 0.5 + 0.5;
        // la pendiente del desplazamiento hace brillar o apagar la tela al moverse
        var pend = (pos[i0 + 1] - pos[i0]) * colgado * 0.06;
        luz = luz * sombra * piso + pend;
        if (luz < 0) luz = 0; else if (luz > 1) luz = 1;
        var c = PALETA[(luz * 255) | 0];
        datos[k++] = c[0]; datos[k++] = c[1]; datos[k++] = c[2]; datos[k++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  var visible = true, corriendo = false;

  function cuadro(t) {
    if (!visible) { corriendo = false; return; }
    paso(t);
    pintar(t);
    requestAnimationFrame(cuadro);
  }

  function arrancar() {
    if (reducir || corriendo) return;
    corriendo = true;
    requestAnimationFrame(cuadro);
  }

  // Mouse y dedo
  function mover(cx, cy) {
    var r = hero.getBoundingClientRect();
    var nx = (cx - r.left) / ESCALA, ny = (cy - r.top) / ESCALA;
    if (mouse.activo) mouse.vx = mouse.vx * 0.5 + (nx - mouse.x) * 0.5;
    mouse.x = nx; mouse.y = ny; mouse.activo = true;
  }
  hero.addEventListener('pointermove', function (e) { mover(e.clientX, e.clientY); });
  hero.addEventListener('pointerleave', function () { mouse.activo = false; });

  // Solo se anima cuando el encabezado está en pantalla (ahorra batería)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible) arrancar();
    }).observe(hero);
  }

  var espera;
  window.addEventListener('resize', function () {
    clearTimeout(espera);
    espera = setTimeout(function () { medir(); if (reducir) pintar(0); }, 150);
  });

  medir();
  hero.classList.add('con-telon');
  if (reducir) pintar(0); else arrancar();

  // Para los secretos: un "golpe de viento" que sacude todo el telón
  window.sacudirTelon = function () {
    for (var i = 0; i < n; i++) vel[i] += (Math.random() - 0.5) * 6;
  };
})();
