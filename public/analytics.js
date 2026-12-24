// Google Tag Manager. It waits for the first touch or a quiet moment, so it never slows down the page.
(function () {
  var id = document.currentScript.dataset.id, w = window, started = false;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function () { w.dataLayer.push(arguments); };
  w.gtag('js', new Date());
  function start() {
    if (started) return;
    started = true;
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + id;
    document.head.appendChild(s);
  }
  ['pointerdown', 'keydown', 'scroll'].forEach(function (e) { w.addEventListener(e, start, { once: true, passive: true }); });
  w.addEventListener('load', function () { setTimeout(start, 4000); });
})();
