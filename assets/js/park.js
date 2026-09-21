/* ==========================================================================
   Технопарк: знак на обложке, переключатель акцента, появление секций.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------- знак на обложке */
  var mark = document.querySelector('.hero-mark');
  if (mark) {
    fetch('assets/img/logo-mark.svg')
      .then(function (r) { return r.text(); })
      .then(function (markup) { mark.innerHTML = markup; })
      .catch(function () { mark.style.display = 'none'; });
  }

  /* ---------------------------------------------------- переключатель темы */
  var sw = document.getElementById('theme-switch');
  if (sw) {
    var root = document.documentElement;

    var apply = function (name) {
      if (name === 'bronze') root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', name);
      sw.querySelectorAll('button[data-set]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.set === name));
      });
    };

    var saved = null;
    try { saved = localStorage.getItem('park-theme'); } catch (err) {}
    apply(saved === 'amber' || saved === 'azure' ? saved : 'bronze');

    sw.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-set]');
      if (!b) return;
      apply(b.dataset.set);
      try { localStorage.setItem('park-theme', b.dataset.set); } catch (err) {}
    });
  }

  /* ---------------------------------------------------- появление секций */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('seen'); io.unobserve(en.target); }
    });
  }, { threshold: 0.14 });
  document.querySelectorAll('.park-in').forEach(function (el) { io.observe(el); });
})();
