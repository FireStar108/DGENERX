/* ==========================================================================
   Бесшовные бегущие ленты.

   Прошлая лента ломалась: ширина дорожки зависела от контента, а анимация
   всегда сдвигала на -50%. Если копий не хватало, лента успевала уехать
   в пустоту и «телепортировалась» в начало. Здесь дорожка достраивается
   копиями, пока не покроет два экрана, и сдвиг считается по фактической
   ширине одной копии — разрыва не возникает никогда.
   ========================================================================== */
(function () {
  'use strict';

  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ------------------------------------------------------------------ */
  /* Общий движок: получает дорожку, в которой лежит ровно одна копия    */
  /* набора элементов, и гоняет её бесконечно.                           */
  /* ------------------------------------------------------------------ */
  function marquee(track, opts) {
    opts = opts || {};
    var speed = opts.speed || 40;          // px/сек
    var viewport = track.parentNode;

    var originals = Array.prototype.slice.call(track.children);
    if (!originals.length) return;

    var copyWidth = 0, offset = 0, last = 0, raf = null, paused = false;

    function build() {
      // возвращаем дорожку к одной копии
      track.innerHTML = '';
      originals.forEach(function (el) { track.appendChild(el); });

      copyWidth = track.scrollWidth;
      if (!copyWidth) return;

      // достраиваем копии, пока лента не перекроет два экрана
      var need = Math.ceil((viewport.offsetWidth * 2) / copyWidth) + 1;
      for (var i = 0; i < need; i++) {
        originals.forEach(function (el) {
          var clone = el.cloneNode(true);
          clone.setAttribute('aria-hidden', 'true');
          track.appendChild(clone);
        });
      }
    }

    function tick(t) {
      if (!last) last = t;
      var dt = Math.min((t - last) / 1000, 0.1);   // защита от скачка после вкладки в фоне
      last = t;

      if (!paused) offset += speed * dt;
      if (copyWidth) offset %= copyWidth;          // сдвиг всегда внутри одной копии

      track.style.transform = 'translate3d(' + (-offset).toFixed(2) + 'px,0,0)';
      raf = requestAnimationFrame(tick);
    }

    function start() {
      build();
      if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
    }

    viewport.addEventListener('mouseenter', function () { paused = true; });
    viewport.addEventListener('mouseleave', function () { paused = false; });

    // пересобираем на ресайзе: ширина вьюпорта меняется — нужно больше копий
    var rt;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { offset = 0; build(); }, 200);
    });

    // вкладка вернулась из фона — сбрасываем счётчик времени, иначе рывок
    document.addEventListener('visibilitychange', function () { last = 0; });

    start();
  }

  window.DGMarquee = marquee;

  /* ------------------------------------------------------------------ */
  /* Чёрная лента под обложкой: содержимое зависит от раздела            */
  /* ------------------------------------------------------------------ */
  var esc = function (v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  var tickerRow = $('#ticker-row');
  if (tickerRow) {
    var dir = document.documentElement.getAttribute('data-dir');
    var html = '';

    if (dir === 'tech' && window.PLATES) {
      // марки плит: серийная программа и позиции под заказ
      var marks = (window.PLATES.stock || []).concat(window.PLATES.order || []);

      // цвет метки — по плотности, как в таблицах характеристик:
      // четыре ступени, чтобы читалось сразу и не рябило
      var step = function (d) {
        d = parseInt(d, 10) || 0;
        if (d <= 450) return 1;          // лёгкие SB
        if (d <= 800) return 2;          // средние MB
        if (d <= 1300) return 3;         // плотные WB
        return 4;                        // самые плотные WB
      };

      html = marks.map(function (m) {
        return '<a class="tk-d' + step(m.density) + '" href="#catalog">' +
          '<i></i>SPELDNG ' + esc(m.mark) + '</a>';
      }).join('');

    } else if (dir === 'services') {
      html = new Array(8).join('0').split('0').map(function () {
        return '<a href="#services">Услуги</a>';
      }).join('');

    } else if (window.POLY) {
      // основы технопарка — каждая ведёт в каталог
      html = window.POLY.bases.map(function (b) {
        return '<a href="catalog.html?base=' + encodeURIComponent(b) + '">' + esc(b) + '</a>';
      }).join('');
    }

    if (html) {
      tickerRow.innerHTML = html;
      marquee(tickerRow, { speed: 55 });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Лента товаров внизу страницы                                        */
  /* ------------------------------------------------------------------ */
  var stripTrack = $('#strip-track');
  if (stripTrack && window.POLY && window.DG) {
    var D = window.DG, K = window.POLY;

    // в ленте — все химические основы технопарка
    var picked = K.items;

    stripTrack.innerHTML = picked.map(function (it) {
      return '<a class="strip-card" href="product.html?slug=' + encodeURIComponent(it.slug) + '">' +
        '<img src="' + D.esc(it.img) + '" alt="" loading="lazy">' +
        '<span><b>' + D.esc(it.name) + '</b>' +
        '<span>' + it.comp.map(function (c) { return c.split(' | ')[0]; }).join(' · ') + '</span></span></a>';
    }).join('');

    marquee(stripTrack, { speed: 34 });
  }
})();
