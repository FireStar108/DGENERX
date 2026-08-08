/* ==========================================================================
   Свои выпадающие списки вместо системных <select>.

   Родной select остаётся в разметке (значение, отправка формы, доступность),
   но прячется: поверх него строится кнопка со списком. Выбор пункта
   присваивает значение селекту и рассылает событие change — вся прежняя
   логика фильтров и калькуляторов продолжает работать без правок.
   ========================================================================== */
(function () {
  'use strict';

  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var openMenu = null;

  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function upgrade(native) {
    if (native.dataset.xsel || native.multiple) return;
    native.dataset.xsel = '1';

    var wrap = document.createElement('div');
    wrap.className = 'xsel';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xsel-btn';
    btn.innerHTML = '<span class="xsel-label"></span><i class="xsel-arrow"></i>';

    var menu = document.createElement('div');
    menu.className = 'xsel-menu';
    menu.setAttribute('role', 'listbox');

    native.parentNode.insertBefore(wrap, native);
    wrap.appendChild(native);
    wrap.appendChild(btn);
    wrap.appendChild(menu);

    var label = btn.querySelector('.xsel-label');

    function paint() {
      var opts = $$('option', native);
      menu.innerHTML = opts.map(function (o, i) {
        return '<div class="xsel-opt' + (i === native.selectedIndex ? ' on' : '') +
          '" role="option" data-i="' + i + '">' + esc(o.textContent) + '</div>';
      }).join('');
      label.textContent = opts.length ? opts[native.selectedIndex].textContent : '';
    }

    function close() {
      wrap.classList.remove('open');
      if (openMenu === wrap) openMenu = null;
    }

    function open() {
      if (openMenu && openMenu !== wrap) openMenu.classList.remove('open');
      paint();
      wrap.classList.add('open');
      openMenu = wrap;

      // список открывается вверх, если внизу не хватает места
      var r = btn.getBoundingClientRect();
      wrap.classList.toggle('up', window.innerHeight - r.bottom < 240 && r.top > 260);

      var on = menu.querySelector('.xsel-opt.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    }

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      wrap.classList.contains('open') ? close() : open();
    });

    menu.addEventListener('click', function (e) {
      var opt = e.target.closest('.xsel-opt');
      if (!opt) return;
      native.selectedIndex = +opt.dataset.i;
      native.dispatchEvent(new Event('change', { bubbles: true }));
      paint();
      close();
    });

    // клавиатура: стрелки листают значения, Esc закрывает
    btn.addEventListener('keydown', function (e) {
      var last = native.options.length - 1;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        native.selectedIndex = Math.max(0, Math.min(last,
          native.selectedIndex + (e.key === 'ArrowDown' ? 1 : -1)));
        native.dispatchEvent(new Event('change', { bubbles: true }));
        paint();
      } else if (e.key === 'Escape') {
        close();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        wrap.classList.contains('open') ? close() : open();
      }
    });

    // значение могли поменять программно — держим подпись в актуальном виде
    native.addEventListener('change', paint);

    // пункты часто дорисовываются скриптом страницы уже после запуска —
    // следим за содержимым селекта и обновляем подпись и меню
    new MutationObserver(paint).observe(native, { childList: true, subtree: true });

    paint();
  }

  function scan(root) { $$('select', root || document).forEach(upgrade); }

  document.addEventListener('click', function (e) {
    if (openMenu && !e.target.closest('.xsel')) openMenu.classList.remove('open'), openMenu = null;
  });

  // списки могут появиться после отрисовки страницы скриптом
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      Array.prototype.forEach.call(m.addedNodes, function (n) {
        if (n.nodeType !== 1) return;
        if (n.tagName === 'SELECT') upgrade(n);
        else scan(n);
      });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  scan();
  window.DGSelect = { scan: scan };
})();
