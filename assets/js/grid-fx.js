/* ==========================================================================
   Фирменный узор и подсветка по его фигурам.

   Базовый узор — картинка (CSS-подложка), он виден всегда.
   Поверх лежит canvas: плитка узора разобрана на отдельные фигуры,
   каждая фигура на экране — самостоятельный элемент, который может
   зажечься. Светится не «круг вокруг курсора», а фигуры вдоль следа
   движения: точки траектории живут своё время, поэтому за курсором
   тянется затухающий шлейф, а при остановке остаётся компактный блик.

   Подключается к любому контейнеру с [data-grid].
   ========================================================================== */
(function () {
  'use strict';

  var ATLAS      = 'assets/img/pattern-figures.png';
  var TRAIL_MAX  = 14;      // сколько точек следа держим
  var TRAIL_STEP = 26;      // через сколько пикселей ставим новую точку
  var TRAIL_LIFE = 1.3;     // сколько секунд живёт точка следа
  var CORE_R     = 150;     // радиус свечения свежей точки
  var TAIL_R     = 70;      // радиус у самой старой точки следа

  function tone(host, name, fallback) {
    var v = getComputedStyle(host).getPropertyValue(name).trim();
    return v || fallback;
  }

  var img = new Image();
  var ready = false;
  img.onload = function () { ready = true; };
  img.src = ATLAS;

  function initGrid(host) {
    if (!host || !window.matchMedia('(hover: hover)').matches) return;

    var canvas = document.createElement('canvas');
    canvas.className = 'fx-grid';
    host.insertBefore(canvas, host.firstChild);
    var ctx = canvas.getContext('2d');

    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var accent = tone(host, '--grid-accent', '#0a5ff0');

    var figs = [];            // фигуры узора на экране
    var trail = [];           // след курсора: точки с остатком жизни
    var raf = null, last = 0;

    // две копии атласа: в цвете раздела и в цвете фона (ею гасим серый узор)
    var tint = document.createElement('canvas');
    var tctx = tint.getContext('2d');
    var wipe = document.createElement('canvas');
    var wctx = wipe.getContext('2d');

    function buildTint() {
      if (!ready) return;
      tint.width = img.width; tint.height = img.height;
      tctx.clearRect(0, 0, tint.width, tint.height);
      tctx.drawImage(img, 0, 0);
      tctx.globalCompositeOperation = 'source-in';
      tctx.fillStyle = accent;
      tctx.fillRect(0, 0, tint.width, tint.height);
      tctx.globalCompositeOperation = 'source-over';

      wipe.width = img.width; wipe.height = img.height;
      wctx.clearRect(0, 0, wipe.width, wipe.height);
      wctx.drawImage(img, 0, 0);
      wctx.globalCompositeOperation = 'source-in';
      wctx.fillStyle = tone(host, '--grid-wipe', '#ffffff');
      wctx.fillRect(0, 0, wipe.width, wipe.height);
      wctx.globalCompositeOperation = 'source-over';
    }

    /* ------------------ раскладка фигур узора по экрану ------------------ */
    function build() {
      var F = window.PATTERN_FIGS;
      if (!ready || !F) return;

      figs = [];
      var TW = F.tile[0], TH = F.tile[1];

      for (var j = -2; j * TH < H + TH; j++) {
        for (var i = -2; i * TW < W + TW; i++) {
          for (var k = 0; k < F.figures.length; k++) {
            var f = F.figures[k];
            var x = i * TW + f.x, y = j * TH + f.y;
            if (x > W + 40 || y > H + 40 || x + f.w < -40 || y + f.h < -40) continue;

            // у каждой фигуры свой характер: одна вспыхивает ярче, другая мягче
            var seed = Math.sin(i * 37.13 + j * 91.7 + k * 13.3) * 43758.5453;
            seed -= Math.floor(seed);

            figs.push({
              sx: f.sx, sy: f.sy, w: f.w, h: f.h, x: x, y: y,
              mx: x + (f.cx !== undefined ? f.cx : f.w / 2),   // центр масс фигуры
              my: y + (f.cy !== undefined ? f.cy : f.h / 2),
              gain: 0.72 + seed * 0.28,          // насыщенность слегка разная
              charge: 0
            });
          }
        }
      }
    }

    function resize() {
      var r = host.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      draw();
    }

    /* ------------------------------ отрисовка ---------------------------- */
    function draw() {
      ctx.clearRect(0, 0, W, H);
      if (!ready) return;

      ctx.shadowColor = accent;
      for (var i = 0; i < figs.length; i++) {
        var f = figs[i];
        if (f.charge < 0.015) continue;

        var a = Math.min(1, f.charge);

        // гасим серый узор под фигурой — иначе цвет выходит мутным
        ctx.shadowBlur = 0;
        ctx.globalAlpha = a;
        ctx.drawImage(wipe, f.sx, f.sy, f.w, f.h, f.x, f.y, f.w, f.h);

        // кладём цвет раздела
        ctx.globalAlpha = a * 0.9;
        ctx.shadowBlur = a > 0.7 ? 7 * a : 0;
        ctx.drawImage(tint, f.sx, f.sy, f.w, f.h, f.x, f.y, f.w, f.h);
      }

      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    }

    /* -------------------------------- цикл ------------------------------- */
    function loop(now) {
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;

      // точки следа стареют
      for (var t = trail.length - 1; t >= 0; t--) {
        trail[t].life -= dt / TRAIL_LIFE;
        if (trail[t].life <= 0) trail.splice(t, 1);
      }

      var busy = trail.length > 0;

      for (var i = 0; i < figs.length; i++) {
        var f = figs[i];

        // цель — максимальный вклад точек следа: свежие светят дальше и ярче
        var target = 0;
        for (var t2 = 0; t2 < trail.length; t2++) {
          var p = trail[t2];
          var head = t2 === trail.length - 1 ? 1.35 : 1;      // ближе к курсору — ярче
          var r = TAIL_R + (CORE_R - TAIL_R) * p.life;
          var d = Math.hypot(f.mx - p.x, f.my - p.y);
          if (d > r) continue;
          var v = Math.pow(1 - d / r, 1.35) * p.life * f.gain * head;
          if (v > target) target = v;
        }

        // разгорается быстро, гаснет медленнее — остаётся послесвечение
        if (f.charge < target) f.charge += Math.min(target - f.charge, dt * 4.5);
        else if (f.charge > target) f.charge -= Math.min(f.charge - target, dt * 0.75);

        if (f.charge > 0.015) busy = true;
      }

      draw();

      if (busy) raf = requestAnimationFrame(loop);
      else { raf = null; last = 0; }
    }

    function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } }

    /* ------------------------------ ввод --------------------------------- */
    var lastX = -1e5, lastY = -1e5;

    host.addEventListener('mousemove', function (e) {
      // над плавающей картинкой и подписями след не ведём
      if (e.target.closest && e.target.closest('.dir-plate, .dir-chip, .dir-float')) return;

      var r = host.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;

      if (trail.length && Math.hypot(x - lastX, y - lastY) < TRAIL_STEP) {
        // курсор почти стоит — освежаем верхнюю точку, шлейф не растёт
        trail[trail.length - 1].life = 1;
      } else {
        trail.push({ x: x, y: y, life: 1 });
        if (trail.length > TRAIL_MAX) trail.shift();
        lastX = x; lastY = y;
      }
      kick();
    });

    window.addEventListener('resize', resize);

    new MutationObserver(function () {
      accent = tone(host, '--grid-accent', accent);
      buildTint(); draw();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-dir'] });

    if (ready) { buildTint(); resize(); }
    else img.addEventListener('load', function () { buildTint(); resize(); });
  }

  document.querySelectorAll('[data-grid]').forEach(initGrid);
  window.initGrid = initGrid;
})();
