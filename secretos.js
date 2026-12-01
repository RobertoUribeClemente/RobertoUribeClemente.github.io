/* ==========================================================
   Secretos (easter eggs) de Twin Peaks
   ----------------------------------------------------------
   1. Consola: un mensaje para quien abra las herramientas
      de desarrollador.
   2. Pestaña: al irte a otra pestaña, el título se despide.
   3. Teclado: escribir "coffee" en cualquier parte.
   4. Búho: hay uno escondido en el pie de página.
      Al hacerle clic, la página "habla al revés".
   5. Piso: al hacer clic en el piso de zigzag, las luces
      parpadean y el telón se sacude.
   ========================================================== */
(function () {
  var reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Aviso flotante (estilo sala roja) ---------- */
  var aviso = document.createElement('div');
  aviso.className = 'aviso-secreto';
  aviso.setAttribute('role', 'status');
  aviso.setAttribute('aria-live', 'polite');
  document.body.appendChild(aviso);
  var tAviso;
  function mostrar(texto) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    clearTimeout(tAviso);
    tAviso = setTimeout(function () { aviso.classList.remove('visible'); }, 3800);
  }

  /* ---------- 1. Consola ---------- */
  try {
    console.log(
      '%c The owls are not what they seem. ',
      'background:#0b0909;color:#f1e8d8;font:italic 16px Georgia,serif;padding:8px 12px;border-left:4px solid #b5121b'
    );
    console.log(
      '%cHay más secretos escondidos en esta página. Pista: ☕',
      'color:#b9a99a;font:12px monospace'
    );
  } catch (e) {}

  /* ---------- 2. Título de la pestaña ---------- */
  var tituloGuardado = null;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      tituloGuardado = document.title;
      document.title = 'See you in 25 years…';
    } else if (tituloGuardado) {
      document.title = tituloGuardado;
      tituloGuardado = null;
    }
  });

  /* ---------- 3. Escribir "coffee" ---------- */
  var tecleado = '';
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !e.key || e.key.length !== 1) return;
    tecleado = (tecleado + e.key.toLowerCase()).slice(-12);
    if (tecleado.slice(-6) === 'coffee') {
      mostrar('☕  Damn fine cup of coffee.');
      tecleado = '';
    } else if (tecleado.slice(-3) === 'pie') {
      mostrar('🥧  …and a slice of cherry pie.');
      tecleado = '';
    }
  });

  /* ---------- 4. El búho del pie de página: hablar al revés ---------- */
  var buho = document.querySelector('.buho');
  var alReves = false;

  // Invierte el texto de cada nodo de texto dentro de un elemento
  function invertirTextos(raiz) {
    var paseo = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, null);
    var nodos = [], nodo;
    while ((nodo = paseo.nextNode())) {
      if (nodo.nodeValue.trim()) nodos.push(nodo);
    }
    nodos.forEach(function (t) {
      t.nodeValue = Array.from(t.nodeValue).reverse().join('');
    });
  }

  if (buho) {
    buho.addEventListener('click', function () {
      if (alReves) return;
      alReves = true;
      var zonas = document.querySelectorAll('.hero .kicker, .hero .lead, main h2, main p, main h3');
      zonas.forEach(invertirTextos);
      document.body.classList.add('al-reves');
      if (window.sacudirTelon) window.sacudirTelon();
      mostrar('.mees yeht tahw ton era slwo ehT');
      setTimeout(function () {
        zonas.forEach(invertirTextos);   // invertir otra vez lo deja como estaba
        document.body.classList.remove('al-reves');
        alReves = false;
      }, 4500);
    });
  }

  /* ---------- 5. El piso: parpadeo de luces ---------- */
  var destello = document.createElement('div');
  destello.className = 'destello-sala';
  destello.setAttribute('aria-hidden', 'true');
  document.body.appendChild(destello);

  document.querySelectorAll('.floor').forEach(function (piso) {
    piso.addEventListener('click', function () {
      if (window.sacudirTelon) window.sacudirTelon();
      if (reducir) return;                 // sin parpadeos para quien pidió menos movimiento
      destello.classList.remove('activo');
      void destello.offsetWidth;           // reinicia la animación
      destello.classList.add('activo');
    });
  });
})();
