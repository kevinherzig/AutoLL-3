/**
 * The bookmarklet installed from the setup page, before the page appends `()`.
 *
 * The first tap used to paint upstream AutoLL-3 (footer 4d756f2). That build's
 * autoloader on disneyworld.disney.go.com/vas/ calls document.open() and
 * injects mbs1234.github.io/AutoLL-3/bg1.js, and both that bundle and this
 * one used to call document.close(). close() finishes the autoloader's still
 * open stream, so the page that comes back is upstream. The second tap ran
 * after that stream was already closed, which is why only the second tap
 * showed this fork.
 *
 * This body never opens or closes the document. It silences those methods,
 * drops upstream boot records, rebuilds head and body, and if that footer
 * shows up anyway it wipes the page and loads this fork again.
 *
 * iOS Safari also treats a javascript: bookmark that returns a value as a
 * navigation. The setup page wraps the call in `void(...)`.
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
    var purgeStore = function (store) {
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
    var silence = function (d) {
      try {
        d.open = function () { return d; };
        d.write = function () {};
        d.writeln = function () {};
        d.close = function () {};
      } catch (e) {}
    };
    silence(document);
    purgeStore(localStorage);
    purgeStore(sessionStorage);
    try {
      caches && caches.keys && caches.keys().then(function (keys) {
        keys.forEach(function (key) {
          if (foreign.test(key)) {
            caches.delete(key);
            return;
          }
          caches.open(key).then(function (cache) {
            cache.keys().then(function (reqs) {
              reqs.forEach(function (req) {
                if (foreign.test(req.url)) cache.delete(req);
              });
            });
          });
        });
      });
    } catch (e) {}
    try {
      navigator.serviceWorker && navigator.serviceWorker.getRegistrations &&
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          regs.forEach(function (reg) {
            var script = (reg.active && reg.active.scriptURL) ||
              (reg.waiting && reg.waiting.scriptURL) ||
              (reg.installing && reg.installing.scriptURL) || '';
            if (foreign.test(script) && script.indexOf(u) !== 0) reg.unregister();
          });
        });
    } catch (e) {}
    try {
      indexedDB && indexedDB.databases && indexedDB.databases().then(function (dbs) {
        dbs.forEach(function (db) {
          var name = db.name || '';
          if (foreign.test(name) || /bg1|autoll/i.test(name)) indexedDB.deleteDatabase(name);
        });
      });
    } catch (e) {}
    if (!/\\.disney(\\.go)?\\.com$/.test(location.hostname)) {
      location.href = u + 'start.html';
      return;
    }
    window.__AUTOLL_BASE__ = u;
    var upstreamNow = function () {
      if (document.title === 'AutoLL-3') return true;
      var node = document.querySelector('[aria-label^="Build:"]');
      var label = node ? node.getAttribute('aria-label') || '' : '';
      if (label.indexOf('4d756f2') !== -1) return true;
      if (label.indexOf('Build: AutoLL-3 ') === 0) return true;
      var links = document.querySelectorAll('link');
      for (var i = 0; i < links.length; i++) {
        if (foreign.test(links[i].href || '')) return true;
      }
      return false;
    };
    var load = function () {
      var v = Date.now();
      var d = document;
      var h = d.documentElement;
      var nodes = d.querySelectorAll('script,link');
      for (var n = nodes.length - 1; n >= 0; n--) {
        if (foreign.test(nodes[n].src || nodes[n].href || '') && nodes[n].parentNode) {
          nodes[n].parentNode.removeChild(nodes[n]);
        }
      }
      while (h.firstChild) h.removeChild(h.firstChild);
      var hd = d.createElement('head');
      var b = d.createElement('body');
      h.appendChild(hd);
      h.appendChild(b);
      hd.innerHTML = '<meta charset=utf-8><meta name=autoll-base content="' + u + '"><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel=stylesheet href="' + u + 'bg1.css?v=' + v + '">';
      var bar = d.createElement('pre');
      bar.id = 'autoll-boot';
      bar.textContent = 'Loading AutoLL-3K…';
      bar.setAttribute('style', 'margin:16px;font:16px/1.4 -apple-system,sans-serif;white-space:pre-wrap');
      b.appendChild(bar);
      window.addEventListener('error', function (event) {
        bar.textContent += '\\n' + (event.message || event.error || 'error');
      });
      window.addEventListener('unhandledrejection', function (event) {
        var reason = event.reason;
        bar.textContent += '\\n' + (reason && (reason.stack || reason.message) || reason);
      });
      var s = d.createElement('script');
      s.type = 'module';
      s.src = u + 'bg1.js?v=' + v;
      s.onerror = function () {
        bar.textContent = 'AutoLL-3K could not load ' + s.src;
      };
      hd.appendChild(s);
      if (!window.__AUTOLL_WATCH) {
        window.__AUTOLL_WATCH = 1;
        var reloads = 0;
        var watch = new MutationObserver(function () {
          if (!upstreamNow()) {
            if (b.childNodes.length > 1 && bar.parentNode) bar.remove();
            return;
          }
          if (reloads >= 1) {
            bar.textContent = 'Upstream AutoLL-3 (4d756f2) is still running. Remove the AutoLL-3 autoloader userscript, then tap this bookmark again.';
            watch.disconnect();
            return;
          }
          reloads += 1;
          window.__AUTOLL_UPSTREAM_RELOADS = 1;
          watch.disconnect();
          load();
        });
        watch.observe(h, { subtree: true, childList: true });
        setTimeout(function () { watch.disconnect(); }, 15000);
      }
    };
    load();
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
