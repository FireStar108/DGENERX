/* ==========================================================================
   DGENERX — общая логика: меню, корзина, анимации, рендер каталога
   ========================================================================== */
(function () {
  'use strict';

  var P = (window.POLY && window.POLY.items) || [];

  /* ------------------------------- утилиты ------------------------------ */
  var money = function (n) { return n.toLocaleString('ru-RU') + ' ₽'; };
  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var qs = function (k) { return new URLSearchParams(location.search).get(k); };

  window.DG = { money: money, esc: esc, products: P, qs: qs, $: $, $$: $$ };

  /* --------------------------- разделы меню ----------------------------- */
  // в меню каталога — только химические основы, тремя колонками
  var K = window.POLY;
  var tree = {};
  if (K) {
    var per = Math.ceil(K.bases.length / 3);
    for (var c = 0; c < 3; c++) {
      var part = K.bases.slice(c * per, (c + 1) * per);
      if (!part.length) continue;
      tree['Основы ' + (c + 1)] = {};
      part.forEach(function (b) { tree['Основы ' + (c + 1)][b] = ''; });
    }
  }
  window.DG.tree = tree;

  /* ------------------------------- тема --------------------------------- */
  var THEME_KEY = 'dg_theme';
  var root = document.documentElement;

  var applyTheme = function (t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  };

  // Пока сайт всегда светлый. Тёмная тема готова: поставьте FORCE_LIGHT = false,
  // верните кнопку .theme-btn в шапку — переключение заработает.
  var FORCE_LIGHT = true;

  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  applyTheme(FORCE_LIGHT ? 'light'
    : (saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')));

  var themeBtn = $('#theme-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  /* --------------------------- полоса прогресса -------------------------- */
  var bar = $('#progress');
  if (bar) {
    var updateBar = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (h > 0 ? window.scrollY / h : 0) + ')';
    };
    updateBar();
    window.addEventListener('scroll', updateBar, { passive: true });
    window.addEventListener('resize', updateBar);
  }

  /* ---------------------------- виджет связи ----------------------------- */
  var fab = $('#contact-fab');
  if (fab) {
    setTimeout(function () { fab.classList.add('show'); }, 900);

    // прячем, когда форма заявки на экране — кнопка уже не нужна
    var target = document.getElementById('consult');
    if (target) {
      new IntersectionObserver(function (en) {
        fab.classList.toggle('hide', en[0].isIntersecting);
      }, { threshold: 0.25 }).observe(target);
    }
  }

  /* ------------------------------- шапка -------------------------------- */
  var header = $('.header');
  if (header) {
    var heroEl = $('.hero');
    var megaEl = $('#mega');
    var setOnHero = function (v) {
      header.classList.toggle('on-hero', v);
      if (megaEl) megaEl.classList.toggle('on-hero', v);   // меню одевается под шапку
    };
    if (heroEl) setOnHero(true);

    var onScroll = function () {
      header.classList.toggle('scrolled', window.scrollY > 10);
      if (heroEl) {
        // пока шапка над синей обложкой — она прозрачная и светлая
        var limit = heroEl.offsetHeight - header.offsetHeight - 10;
        setOnHero(window.scrollY < limit);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ----------------------------- мега-меню ------------------------------ */
  var megaHost = $('#mega');
  if (megaHost) {
    var cats = Object.keys(tree);
    var cols = cats.slice(0, 3).map(function (c, ci) {
      var subs = Object.keys(tree[c]);
      return '<div class="mega-col"><h5>' + (ci === 0 ? 'Основы DGENERX®' : '&nbsp;') + '</h5>' +
        subs.map(function (s) {
          return '<a class="mega-link" href="catalog.html?base=' + encodeURIComponent(s) +
            '"><span>' + esc(s) + '</span></a>';
        }).join('') + '</div>';
    }).join('');

    megaHost.innerHTML =
      '<div class="wrap mega-in">' + cols +
      '<div class="mega-promo">' +
        '<h4>Подбор под задачу</h4>' +
        '<p>Опишите объект и условия эксплуатации — технолог предложит состав и рассчитает расход.</p>' +
        '<a class="btn btn-white btn-sm" href="#consult">Получить подбор</a>' +
      '</div></div>';

    // задержка появления ссылок каскадом
    $$('.mega-link', megaHost).forEach(function (el, i) {
      el.style.transitionDelay = Math.min(i * 0.025, 0.3) + 's';
    });

    var navItem = $('.nav-item.has-mega');
    var closeTimer;
    var open = function (v) {
      clearTimeout(closeTimer);
      if (v) {
        megaHost.classList.add('open');
        navItem.classList.add('open');
        if (header) header.classList.add('mega-open');
      } else {
        closeTimer = setTimeout(function () {
          megaHost.classList.remove('open');
          navItem.classList.remove('open');
          if (header) header.classList.remove('mega-open');
        }, 140);
      }
    };
    if (navItem) {
      navItem.addEventListener('mouseenter', function () { open(true); });
      navItem.addEventListener('mouseleave', function () { open(false); });
      megaHost.addEventListener('mouseenter', function () { open(true); });
      megaHost.addEventListener('mouseleave', function () { open(false); });
    }
  }

  /* ------------------------------- корзина ------------------------------ */
  var CART_KEY = 'dg_cart_v1';
  var CUSTOM_KEY = 'dg_spec_custom_v1';
  var cart = {}, custom = [];
  try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch (e) { cart = {}; }
  try { custom = JSON.parse(localStorage.getItem(CUSTOM_KEY)) || []; } catch (e) { custom = []; }

  var save = function () {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom));
  };
  var find = function (slug) { for (var i = 0; i < P.length; i++) if (P[i].slug === slug) return P[i]; return null; };

  var count = function () {
    var n = custom.length; for (var k in cart) n += cart[k]; return n;
  };
  var positions = function () { return Object.keys(cart).length; };

  var badge = $('#cart-count');
  var syncBadge = function () {
    if (!badge) return;
    var n = count();
    badge.textContent = n;
    badge.classList.toggle('on', n > 0);
  };

  var renderCart = function () {
    var body = $('#cart-body');
    var foot = $('#cart-foot');
    if (!body) return;
    var keys = Object.keys(cart);
    if (!keys.length && !custom.length) {
      body.innerHTML = '<div class="cart-empty">Корзина пуста<br><br>' +
        '<a class="btn btn-ghost btn-sm" href="catalog.html">Перейти в каталог</a></div>';
      if (foot) foot.style.display = 'none';
      syncBadge();
      return;
    }
    if (foot) foot.style.display = '';
    body.innerHTML = keys.map(function (k) {
      var p = find(k); if (!p) return '';
      return '<div class="cart-item" data-slug="' + esc(k) + '">' +
        '<img src="' + esc(p.img) + '" alt="">' +
        '<div><h4>' + esc(p.name) + '</h4>' +
        '<div class="price">' + esc(
            p.comp ? p.comp.map(function (c) { return c.split(' | ')[0]; }).join(' · ') : (p.base || '')
          ) + '</div>' +
        '<div class="qty"><button data-act="minus">−</button><span>' + cart[k] +
        '</span><button data-act="plus">+</button></div></div>' +
        '<button class="cart-del" data-act="del" aria-label="Удалить">×</button></div>';
    }).join('');
    // позиции, собранные в конструкторе плит
    body.innerHTML += custom.map(function (c, i) {
      return '<div class="cart-item" data-custom="' + i + '">' +
        '<img src="' + esc(c.img) + '" alt="">' +
        '<div><h4>' + esc(c.title) + '</h4>' +
        '<div class="price">' + esc(c.note || '') + '</div></div>' +
        '<button class="cart-del" data-act="del-custom" aria-label="Удалить">×</button></div>';
    }).join('');

    var t = $('#cart-total');
    if (t) t.textContent = positions() + ' поз.';
    syncBadge();
  };

  var toast = function (msg) {
    var t = $('#toast');
    if (!t) return;
    $('#toast-text').textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('on'); }, 2600);
  };

  window.DG.toast = toast;

  window.DG.addToSpec = function (item) {
    custom.push(item);
    save(); renderCart();
    toast('Позиция добавлена в корзину');
  };

  window.DG.addToCart = function (slug, qty) {
    cart[slug] = (cart[slug] || 0) + (qty || 1);
    save(); renderCart();
    var p = find(slug);
    toast('«' + (p ? p.name : 'Позиция') + '» в корзине');
  };

  var drawer = $('#drawer');
  var drawerBg = $('#drawer-bg');
  var openCart = function (v) {
    if (!drawer) return;
    drawer.classList.toggle('on', v);
    drawerBg.classList.toggle('on', v);
    document.body.classList.toggle('locked', v);
    if (v) renderCart();
  };
  window.DG.openCart = openCart;

  var cartBtn = $('#cart-btn');
  if (cartBtn) cartBtn.addEventListener('click', function () { openCart(true); });
  if (drawerBg) drawerBg.addEventListener('click', function () { openCart(false); });
  var closeBtn = $('#cart-close');
  if (closeBtn) closeBtn.addEventListener('click', function () { openCart(false); });

  var cartBody = $('#cart-body');
  if (cartBody) {
    cartBody.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var row = btn.closest('.cart-item');
      var act = btn.dataset.act;
      if (act === 'del-custom') {
        custom.splice(+row.dataset.custom, 1); save(); renderCart(); return;
      }
      var slug = row.dataset.slug;
      if (act === 'plus') cart[slug]++;
      if (act === 'minus') { cart[slug]--; if (cart[slug] <= 0) delete cart[slug]; }
      if (act === 'del') delete cart[slug];
      save(); renderCart();
    });
  }

  // корзина → форма заявки
  var toForm = $('#to-form');
  if (toForm) {
    toForm.addEventListener('click', function () {
      $('#order-form').classList.add('on');
      $('#cart-summary').style.display = 'none';
      toForm.style.display = 'none';
    });
  }

  var orderForm = $('#order-form');
  if (orderForm) {
    orderForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var items = Object.keys(cart).map(function (k) {
        var p = find(k);
        return (p ? p.name : k) + ' × ' + cart[k];
      }).concat(custom.map(function (c) { return c.title; })).join('; ');
      console.log('Запрос КП:', {
        name: $('#f-name').value,
        phone: $('#f-phone').value,
        comment: $('#f-comment').value,
        items: items
      });
      cart = {}; custom = []; save(); renderCart();
      openCart(false);
      orderForm.reset();
      orderForm.classList.remove('on');
      var sum = $('#cart-summary'); if (sum) sum.style.display = '';
      if (toForm) toForm.style.display = '';
      toast('Запрос отправлен — пришлём коммерческое предложение');
    });
  }

  syncBadge();

  /* --------------------------- карточка товара --------------------------- */
  window.DG.legacyCard = function (p) {
    return '<article class="card reveal">' +
      '<a class="card-media" href="product.html?slug=' + encodeURIComponent(p.slug) + '">' +
        '<img src="' + esc(p.imgs[0]) + '" alt="' + esc(p.name) + '" loading="lazy">' +
        (p.sub ? '<span class="card-tag">' + esc(p.sub) + '</span>' : '') +
      '</a>' +
      '<button class="card-fav" aria-label="В избранное" data-fav="' + esc(p.slug) + '">' +
        '<svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 1 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/></svg>' +
      '</button>' +
      '<div class="card-body">' +
        '<div class="card-sub">' + esc(p.cat) + '</div>' +
        '<a class="card-name" href="product.html?slug=' + encodeURIComponent(p.slug) + '">' + esc(p.name) + '</a>' +
        '<div class="card-sku">Артикул: ' + esc(p.sku || '—') + '</div>' +
        '<div class="card-foot">' +
          '<div class="card-price">' + money(p.price) + '</div>' +
          '<button class="card-add" data-add="' + esc(p.slug) + '" aria-label="В корзину">' +
            '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' +
          '</button>' +
        '</div></div></article>';
  };

  // общий делегат: добавить в корзину / избранное
  document.addEventListener('click', function (e) {
    var add = e.target.closest('[data-add], [data-spec]');
    if (add) {
      e.preventDefault();
      window.DG.addToCart(add.dataset.add || add.dataset.spec, 1);
      add.classList.add('added');
      setTimeout(function () { add.classList.remove('added'); }, 900);
      return;
    }
    var fav = e.target.closest('[data-fav]');
    if (fav) { e.preventDefault(); fav.classList.toggle('on'); }
  });

  /* ------------------------- появление при скролле ----------------------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -60px' });

  var inView = function (el) {
    var r = el.getBoundingClientRect();
    return r.top < window.innerHeight && r.bottom > 0;
  };

  window.DG.observe = function (root) {
    $$('.reveal:not(.in)', root || document).forEach(function (el) {
      if (inView(el)) { el.classList.add('in'); return; }   // уже на экране — показываем сразу
      io.observe(el);
    });
  };
  window.DG.observe();

  // подстраховка: что бы ни случилось со скроллом, контент не останется скрытым
  var safety = function () {
    $$('.reveal:not(.in)').forEach(function (el) { if (inView(el)) el.classList.add('in'); });
  };
  window.addEventListener('scroll', safety, { passive: true });
  window.addEventListener('load', safety);
  setTimeout(safety, 1200);

  /* ----------------------------- счётчики -------------------------------- */
  var counters = $$('[data-count]');
  if (counters.length) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        cio.unobserve(el);
        var to = parseFloat(el.dataset.count);
        var dur = 1500, t0 = performance.now();
        var tick = function (t) {
          var k = Math.min((t - t0) / dur, 1);
          k = 1 - Math.pow(1 - k, 3);
          var v = to * k;
          el.textContent = to % 1 ? v.toFixed(1) : Math.round(v).toLocaleString('ru-RU');
          if (k < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.5 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  /* --------------------- доворот подиума за курсором --------------------- */
  var visual = $('.hero-visual');
  var plate = $('.hero-plate');
  if (visual && plate && window.matchMedia('(hover: hover)').matches) {
    visual.addEventListener('mousemove', function (e) {
      var r = visual.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      plate.style.setProperty('--ry', (px * 12).toFixed(2) + 'deg');
      plate.style.setProperty('--rx', (-py * 10).toFixed(2) + 'deg');
    });
    visual.addEventListener('mouseleave', function () {
      plate.style.setProperty('--ry', '0deg');
      plate.style.setProperty('--rx', '0deg');
    });
  }

  /* ------------------------------ назад ---------------------------------- */
  var backBtn = $('#back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', function () {
      // если пришли извне и истории нет — уводим в каталог
      if (history.length > 1 && document.referrer) history.back();
      else location.href = 'catalog.html';
    });
  }

  /* ------------- переходы по якорям: блок встаёт по центру экрана -------- */
  var centerOn = function (el, smooth) {
    var r = el.getBoundingClientRect();
    var y = r.top + window.scrollY - Math.max((window.innerHeight - r.height) / 2, 20);
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var top = Math.max(0, Math.min(y, max));
    if (smooth) {
      window.scrollTo({ top: top, behavior: 'smooth' });
    } else {
      // html { scroll-behavior: smooth } превратил бы мгновенный переход в анимацию —
      // на время прыжка отключаем
      var root = document.documentElement;
      var prev = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, top);
      root.style.scrollBehavior = prev;
    }
  };

  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[href^="#"]');
    if (!link) return;
    var id = link.getAttribute('href').slice(1);
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    centerOn(target, true);
    history.replaceState(null, '', '#' + id);
  });

  // при заходе по ссылке с якорем центрируем несколько раз:
  // ленивые картинки догружаются и сдвигают раскладку
  if (location.hash.length > 1) {
    var initial = document.getElementById(location.hash.slice(1));
    if (initial) {
      var recenter = function () { centerOn(initial, false); };
      [60, 250, 700, 1400].forEach(function (t) { setTimeout(recenter, t); });
      window.addEventListener('load', recenter);
    }
  }

  /* ------------------ логотип наклоняется в сторону курсора -------------- */
  var logoEl = $('.header .logo');
  var mark = $('.header .logo-mark');
  if (logoEl && mark && window.matchMedia('(hover: hover)').matches) {
    var ZONE = 150;   // радиус чувствительности вокруг знака, px

    var tilt = function (e) {
      var r = mark.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height / 2);
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > ZONE) { reset(); return; }

      // ближе курсор — сильнее «нажатие»; корень даёт заметный наклон уже на подлёте
      var k = 1 - dist / ZONE;
      var nx = Math.max(-1, Math.min(1, dx / (ZONE * 0.6)));
      var ny = Math.max(-1, Math.min(1, dy / (ZONE * 0.6)));
      mark.style.setProperty('--ly', (nx * 9 * k).toFixed(2) + 'deg');
      mark.style.setProperty('--lx', (-ny * 9 * k).toFixed(2) + 'deg');
      mark.style.setProperty('--ldx', (nx * 1.6 * k).toFixed(2) + 'px');
      mark.style.setProperty('--ldy', (ny * 1.6 * k).toFixed(2) + 'px');
      mark.style.transitionDuration = '0.2s';
    };

    var reset = function () {
      mark.style.setProperty('--ly', '0deg');
      mark.style.setProperty('--lx', '0deg');
      mark.style.setProperty('--ldx', '0px');
      mark.style.setProperty('--ldy', '0px');
      mark.style.transitionDuration = '0.75s';  // возврат мягче, чем наклон
    };

    window.addEventListener('mousemove', tilt, { passive: true });
    document.addEventListener('mouseleave', reset);
  }

  /* --------------------------- круговая статистика ----------------------- */
  var rings = $$('.ring');
  if (rings.length) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        rio.unobserve(en.target);
        var line = $('.ring-line', en.target);
        var v = parseFloat(en.target.dataset.value || 0);
        if (line) line.style.strokeDashoffset = (327 * (1 - v / 100)).toFixed(1);
      });
    }, { threshold: 0.35 });
    rings.forEach(function (r) { rio.observe(r); });
  }

  /* ------------------------------- поиск --------------------------------- */
  var searchBtn = $('#search-btn');
  var slot = $('#head-slot') || $('.head-slot');
  var searchForm = $('#head-search');
  var searchInput = $('#search-input');
  var acts = $('.head-acts');

  var setSearch = function (on) {
    if (!slot) return;
    slot.classList.toggle('searching', on);
    if (acts) acts.classList.toggle('searching', on);
    if (on) { setTimeout(function () { searchInput.focus(); }, 120); }
    else { searchInput.blur(); }
  };

  if (searchBtn && slot) {
    searchBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setSearch(!slot.classList.contains('searching'));
    });

    searchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = searchInput.value.trim();
      if (q) location.href = 'catalog.html?q=' + encodeURIComponent(q);
    });

    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setSearch(false);
    });

    // клик мимо шапки закрывает поиск, если поле пустое
    document.addEventListener('click', function (e) {
      if (!slot.classList.contains('searching')) return;
      if (e.target.closest('.head-acts') || e.target.closest('.head-slot')) return;
      if (!searchInput.value) setSearch(false);
    });
  }
})();

/* ==========================================================================
   Переключатель разделов: бегунок едет под активный пункт,
   а при наведении — под тот, на который смотрит курсор.
   ========================================================================== */
(function () {
  var nav = document.querySelector('.dir-nav');
  if (!nav) return;

  var pill = nav.querySelector('.dir-pill');
  var links = Array.prototype.slice.call(nav.querySelectorAll('a'));
  var active = nav.querySelector('a.on') || links[0];
  if (!pill || !active) return;

  function moveTo(el) {
    pill.style.width = el.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + el.offsetLeft + 'px)';
  }

  links.forEach(function (a) {
    a.addEventListener('mouseenter', function () { moveTo(a); });
  });

  nav.addEventListener('mouseleave', function () { moveTo(active); });
  window.addEventListener('resize', function () { moveTo(active); });

  // ширина шрифта может доехать позже — ставим бегунок после загрузки
  moveTo(active);
  window.addEventListener('load', function () { moveTo(active); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveTo(active); });
})();

/* ==========================================================================
   Заказ звонка из шапки
   ========================================================================== */
(function () {
  var btn = document.getElementById('call-btn');
  var pop = document.getElementById('call-pop');
  if (!btn || !pop) return;

  var form = document.getElementById('call-form');
  var close = document.getElementById('call-close');

  function show(v) {
    pop.classList.toggle('on', v);
    if (v) setTimeout(function () { document.getElementById('call-name').focus(); }, 120);
  }

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    show(!pop.classList.contains('on'));
  });

  close.addEventListener('click', function () { show(false); });
  pop.addEventListener('click', function (e) { e.stopPropagation(); });

  document.addEventListener('click', function () { show(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') show(false); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    // здесь должна быть отправка в CRM или на почту
    console.log('Заказ звонка:', {
      name: document.getElementById('call-name').value,
      phone: document.getElementById('call-phone').value
    });
    form.reset();
    show(false);
    if (window.DG && window.DG.toast) window.DG.toast('Заявка принята — перезвоним');
  });
})();
