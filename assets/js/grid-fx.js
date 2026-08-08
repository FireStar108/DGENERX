/* ==========================================================================
   Живая техническая сетка: контрольные точки, дробление к курсору,
   область по целым ячейкам, металлическая подсветка.
   Подключается к любому контейнеру с [data-grid].
   ========================================================================== */
(function () {
  'use strict';

  var CELL = 64;        // шаг базовой сетки, px
  var RADIUS_CELLS = 3; // радиус зоны реакции в ячейках

  // цвет подсветки — из CSS-переменных раздела, чтобы сетка была в его палитре
  function tone(host, name, fallback) {
    var v = getComputedStyle(host).getPropertyValue(name).trim();
    return v || fallback;
  }

  function rgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function initGrid(host) {
    if (!host || !window.matchMedia('(hover: hover)').matches) return;

    var C = {
      line:  tone(host, '--grid-line',  'rgba(13,20,32,0.06)'),
      dot:   tone(host, '--grid-dot',   'rgba(13,20,32,0.16)'),
      accent: tone(host, '--grid-accent', '#0a5ff0')
    };

    var canvas = document.createElement('canvas');
    canvas.className = 'fx-grid';
    host.insertBefore(canvas, host.firstChild);
    var ctx = canvas.getContext('2d');

    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var ox = 0, oy = 0;                 // сдвиг сетки: поля слева и справа равны
    var tx = -1e4, ty = -1e4;   // цель — позиция курсора
    var cx = -1e4, cy = -1e4;   // текущая позиция подсветки (догоняет)
    var power = 0, tPower = 0;  // сила эффекта: 0 — курсора нет, 1 — есть
    var raf = null;

    function resize() {
      var r = host.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // остаток делим поровну — крайние ячейки одинаковые, сетка смотрится ровной
      ox = Math.round((W % CELL) / 2);
      oy = Math.round((H % CELL) / 2);
      draw();
    }

    /* ---------------- базовый слой: ровная сетка без узлов --------------- */
    function drawBase() {
      ctx.lineWidth = 1;
      ctx.strokeStyle = C.line;
      ctx.beginPath();
      for (var x = ox; x <= W; x += CELL) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
      for (var y = oy; y <= H; y += CELL) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
      ctx.stroke();
    }

    /* ---- зона у курсора: те же линии, только «под током» ---- */
    function drawActive() {
      if (power < 0.01) return;

      var R = RADIUS_CELLS * CELL;
      var i0 = Math.floor((cx - ox - R) / CELL) - 1, i1 = Math.ceil((cx - ox + R) / CELL) + 1;
      var j0 = Math.floor((cy - oy - R) / CELL) - 1, j1 = Math.ceil((cy - oy + R) / CELL) + 1;

      ctx.save();
      ctx.lineCap = 'butt';        // стыки отрезков не наслаиваются, толщина ровная

      // 1) отрезки сетки: яркость линии зависит от расстояния её середины до курсора
      for (var i = i0; i <= i1; i++) {
        for (var j = j0; j <= j1; j++) {
          var x = ox + i * CELL, y = oy + j * CELL;
          if (x > W + CELL || y > H + CELL || x + CELL < 0 || y + CELL < 0) continue;

          // горизонтальный и вертикальный отрезок ячейки
          segment(x, y, x + CELL, y);
          segment(x, y, x, y + CELL);
        }
      }

      ctx.restore();
    }

    // отрезок сетки со свечением: сила берётся из середины отрезка
    function segment(x1, y1, x2, y2) {
      var R = RADIUS_CELLS * CELL;
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      var d = Math.sqrt((mx - cx) * (mx - cx) + (my - cy) * (my - cy)) / R;
      if (d > 1) return;
      var k = Math.pow(1 - d, 1.25) * power;   // подсветка держится дальше от курсора
      if (k < 0.02) return;

      var grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0,   rgba(C.accent, (0.35 * k).toFixed(3)));
      grad.addColorStop(0.5, rgba(C.accent, Math.min(1, 1.15 * k).toFixed(3)));
      grad.addColorStop(1,   rgba(C.accent, (0.35 * k).toFixed(3)));

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.shadowColor = rgba(C.accent, Math.min(1, 0.85 * k).toFixed(3));
      ctx.shadowBlur = 9 * k;
      ctx.beginPath();
      ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
      ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
      ctx.stroke();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      drawBase();
      drawActive();
    }

    function loop() {
      cx += (tx - cx) * 0.16;
      cy += (ty - cy) * 0.16;
      power += (tPower - power) * 0.1;
      draw();
      var moving = Math.abs(tx - cx) > 0.5 || Math.abs(ty - cy) > 0.5 || Math.abs(tPower - power) > 0.01;
      raf = moving ? requestAnimationFrame(loop) : null;
    }

    host.addEventListener('mousemove', function (e) {
      // над плавающей картинкой и её подложкой сетку не ведём
      if (e.target.closest && e.target.closest('.dir-plate, .dir-chip, .dir-float')) {
        tPower = 0;
        if (!raf) raf = requestAnimationFrame(loop);
        return;
      }
      var r = host.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (tPower === 0) { cx = tx; cy = ty; }   // без рывка при входе курсора
      tPower = 1;
      if (!raf) raf = requestAnimationFrame(loop);
    });

    host.addEventListener('mouseleave', function () {
      tPower = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    });

    window.addEventListener('resize', resize);

    // раздел может смениться на лету — обновляем палитру сетки
    new MutationObserver(function () {
      C.line = tone(host, '--grid-line', C.line);
      C.dot = tone(host, '--grid-dot', C.dot);
      C.accent = tone(host, '--grid-accent', C.accent);
      draw();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-dir'] });

    resize();
  }

  document.querySelectorAll('[data-grid]').forEach(initGrid);
  window.initGrid = initGrid;
})();
