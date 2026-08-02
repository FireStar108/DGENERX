/* ==========================================================================
   Живая техническая сетка: контрольные точки, дробление к курсору,
   область по целым ячейкам, металлическая подсветка.
   Подключается к любому контейнеру с [data-grid].
   ========================================================================== */
(function () {
  'use strict';

  var CELL = 64;        // шаг базовой сетки, px
  var RADIUS_CELLS = 3; // радиус зоны реакции в ячейках

  function initGrid(host) {
    if (!host || !window.matchMedia('(hover: hover)').matches) return;

    var canvas = document.createElement('canvas');
    canvas.className = 'fx-grid';
    host.insertBefore(canvas, host.firstChild);
    var ctx = canvas.getContext('2d');

    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      draw();
    }

    /* ---------------- базовый слой: сетка + контрольные точки ------------ */
    function drawBase() {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.055)';
      ctx.beginPath();
      for (var x = 0; x <= W; x += CELL) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
      for (var y = 0; y <= H; y += CELL) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
      ctx.stroke();

      // контрольные точки на пересечениях
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (var gx = 0; gx <= W; gx += CELL) {
        for (var gy = 0; gy <= H; gy += CELL) {
          ctx.fillRect(gx - 1, gy - 1, 2, 2);
        }
      }
    }

    /* ---- зона у курсора: те же линии, только «под током» + узлы ---- */
    function drawActive() {
      if (power < 0.01) return;

      var R = RADIUS_CELLS * CELL;
      var i0 = Math.floor((cx - R) / CELL) - 1, i1 = Math.ceil((cx + R) / CELL) + 1;
      var j0 = Math.floor((cy - R) / CELL) - 1, j1 = Math.ceil((cy + R) / CELL) + 1;

      ctx.save();
      ctx.lineCap = 'round';

      // 1) отрезки сетки: яркость линии зависит от расстояния её середины до курсора
      for (var i = i0; i <= i1; i++) {
        for (var j = j0; j <= j1; j++) {
          var x = i * CELL, y = j * CELL;
          if (x > W + CELL || y > H + CELL || x + CELL < 0 || y + CELL < 0) continue;

          // горизонтальный и вертикальный отрезок ячейки
          segment(x, y, x + CELL, y);
          segment(x, y, x, y + CELL);
        }
      }

      // 2) узлы-заклёпки на пересечениях
      for (var gi = i0; gi <= i1; gi++) {
        for (var gj = j0; gj <= j1; gj++) {
          var nx = gi * CELL, ny = gj * CELL;
          var dn = Math.sqrt((nx - cx) * (nx - cx) + (ny - cy) * (ny - cy)) / R;
          if (dn > 1) continue;
          var kn = Math.pow(1 - dn, 1.4) * power;
          var sz = 2 + kn * 1.6;

          ctx.shadowColor = 'rgba(180,225,255,' + (0.7 * kn).toFixed(3) + ')';
          ctx.shadowBlur = 7 * kn;
          ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * kn).toFixed(3) + ')';
          ctx.fillRect(nx - sz / 2, ny - sz / 2, sz, sz);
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
      var k = Math.pow(1 - d, 1.6) * power;
      if (k < 0.02) return;

      var grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0,   'rgba(170,210,255,' + (0.16 * k).toFixed(3) + ')');
      grad.addColorStop(0.5, 'rgba(226,240,255,' + (0.55 * k).toFixed(3) + ')');
      grad.addColorStop(1,   'rgba(170,210,255,' + (0.16 * k).toFixed(3) + ')');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;                       // строгая волосяная линия
      ctx.shadowColor = 'rgba(150,205,255,' + (0.4 * k).toFixed(3) + ')';
      ctx.shadowBlur = 5 * k;
      ctx.beginPath();
      ctx.moveTo(x1 + 0.5, y1 + 0.5);
      ctx.lineTo(x2 + 0.5, y2 + 0.5);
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
    resize();
  }

  document.querySelectorAll('[data-grid]').forEach(initGrid);
  window.initGrid = initGrid;
})();
