/**
 * The bookmarklet installed from the setup page, before the page appends `()`.
 *
 * It has to run on the first tap. iOS Safari treats a javascript: bookmark
 * that returns a value as a navigation and puts the previous page back, which
 * is how a tab still holding the upstream build came back on tap one and this
 * fork only appeared on tap two. The setup page wraps the call in `void(...)`.
 * This body also closes the document it opens, loads the fork with a cache
 * bypass, and drops stored boot records that name another origin.
 *
 * @param {string} origin asset origin, with a trailing slash
 */
function bookmarkletBody(origin) {
  if (!/^https:\/\/[a-z0-9.-]+\/$/i.test(origin)) {
    throw new Error(
      `bookmarklet origin must be an https origin root: ${origin}`
    );
  }
  return `(() => {
    var u = '${origin}';
    var foreign = /mbs1234\\.github\\.io|joelface\\.github\\.io|github\\.io\\/(?:AutoLL-3|AutoLL-2|bg1)/;
    var purge = function (store) {
      try {
        var drop = [];
        var i = store.length;
        while (i--) {
          var key = store.key(i) || '';
          var val = store.getItem(key) || '';
          var boot = /base|boot|origin|bundle|cache|html|script/i.test(key);
          var url = /^https?:\\/\\//.test(val) && val.length < 300;
          if ((boot || url) && foreign.test(key + ' ' + val) && val.indexOf(u) !== 0) {
            drop.push(key);
          }
        }
        drop.forEach(function (key) { store.removeItem(key); });
      } catch (e) {}
    };
    purge(localStorage);
    purge(sessionStorage);
    try {
      caches && caches.keys && caches.keys().then(function (keys) {
        keys.forEach(function (key) { if (foreign.test(key)) caches.delete(key); });
      });
    } catch (e) {}
    try {
      navigator.serviceWorker && navigator.serviceWorker.getRegistrations &&
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          regs.forEach(function (reg) {
            var script = (reg.active && reg.active.scriptURL) || '';
            if (foreign.test(script) && script.indexOf(u) !== 0) reg.unregister();
          });
        });
    } catch (e) {}
    if (!origin.match(/https:\\/\\/.+\\.disney(?:\\.go)?\\.com/)) {
      location.href = u + 'start.html';
      return;
    }
    window.__AUTOLL_BASE__ = u;
    var load = function () {
      var v = Date.now();
      var d = document;
      d.open();
      d.write('<!doctype html><meta charset=utf-8><meta name=autoll-base content="' + u + '"><link rel=stylesheet href="' + u + 'bg1.css?v=' + v + '"><body>');
      var s = d.createElement('script');
      s.type = 'module';
      s.src = u + 'bg1.js?v=' + v;
      (d.head || d.documentElement).appendChild(s);
      d.close();
    };
    load();
    setTimeout(function () {
      var meta = document.querySelector('meta[name=autoll-base]');
      if (!meta || meta.content !== u) load();
    }, 0);
  })`;
}

/** The same squeeze index.html applies before percent-encoding. */
function bookmarkletCall(origin) {
  return (
    bookmarkletBody(origin)
      .trim()
      .replace(/;$/, '')
      .replace(/\s*([;,{}=>+])\s*/g, '$1') + '()'
  );
}

module.exports = { bookmarkletBody, bookmarkletCall };
