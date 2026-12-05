/** The tag is disabled before navigation can expose any private URL. */
export const SAFE_ANALYTICS_BOOTSTRAP = `
(function () {
  var id = 'G-Z7RBS9TF0F';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  function sync(url) {
    var next = new URL(url || window.location.href, window.location.href);
    window['ga-disable-' + id] = next.pathname !== '/' || !!next.search || !!next.hash;
    window.gtag('set', { page_location: next.origin + next.pathname, page_referrer: '' });
  }
  ['pushState', 'replaceState'].forEach(function (method) {
    var original = window.history[method];
    window.history[method] = function (state, title, url) {
      sync(url);
      return original.apply(this, arguments);
    };
  });
  window.addEventListener('popstate', function () { sync(); });
  sync();
  window.gtag('js', new Date());
  window.gtag('config', id, { send_page_view: false, page_location: window.location.origin + window.location.pathname, page_referrer: '' });
  if (!window['ga-disable-' + id]) window.gtag('event', 'page_view', { page_location: window.location.origin + '/', page_referrer: '' });
})();
`;
