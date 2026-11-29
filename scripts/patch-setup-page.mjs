/**
 * Add the draggable AutoLL-3 bookmarklet button to the inherited setup page.
 *
 * index.html is copied from the pinned AutoLL-2 installer and branded before
 * this runs. The button's href is not written here: the page's own script,
 * the one that fills `.bm-code`, sets it from the same string.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { bookmarkletBody } = createRequire(import.meta.url)(
  './bookmarklet-body.cjs'
);

const path = 'dist/index.html';
let html = readFileSync(path, 'utf8');

const brandedOrigin = html.match(/var u = '(https:\/\/[^']+)'/)?.[1];
if (!brandedOrigin) {
  console.error(`${path} bookmarklet has no asset origin to keep`);
  process.exit(1);
}
html = html.replace(
  /<script id="bm-script">[\s\S]*?<\/script>/,
  `<script id="bm-script">\n${bookmarkletBody(brandedOrigin)}\n</script>`
);

if (html.includes('bm-drag')) {
  console.error(`${path} already has a drag button`);
  process.exit(1);
}

const button = `<p class="bm-install-button"><a class="button bm-drag" draggable="true" href="#" title="Drag this onto the Favorites or Bookmarks bar">AutoLL-3K</a></p>`;

const instruction =
  'Show the Favorites/Bookmarks bar (Safari: View &gt; Show Favorites Bar), drag the AutoLL-3K button onto it, then sign in at disneyworld.disney.go.com and click it.';

function once(haystack, needle, replacement, label) {
  const at = haystack.indexOf(needle);
  if (at < 0) {
    console.error(`${path} is missing ${label}`);
    process.exit(1);
  }
  if (haystack.indexOf(needle, at + needle.length) !== -1) {
    console.error(`${path} has more than one ${label}`);
    process.exit(1);
  }
  return (
    haystack.slice(0, at) + replacement + haystack.slice(at + needle.length)
  );
}

html = once(
  html,
  `  .noscroll {
    overflow: hidden;
  }
</style>`,
  `  .noscroll {
    overflow: hidden;
  }

  .bm-install-button {
    margin: 0.4em 0 0.2em;
    text-align: center;
  }
</style>`,
  'the setup page style block'
);

html = once(
  html,
  '    <h2>What is AutoLL-3?</h2>',
  `    <div class="notice bm-install">
      <p><strong>On a computer.</strong> ${instruction}</p>
      ${button}
    </div>

    <h2>What is AutoLL-3?</h2>`,
  'the top of the setup page'
);

const safariAt = html.indexOf('id="safari-bookmarklet"');
const safariEnd = html.indexOf('</details>', safariAt);
if (safariAt < 0 || safariEnd < 0) {
  console.error(`${path} is missing the Safari bookmarklet section`);
  process.exit(1);
}
const creating = '<h3>Creating the bookmarklet</h3>';
const section = html.slice(safariAt, safariEnd);
const creatingAt = section.indexOf(creating);
if (creatingAt < 0) {
  console.error(`${path} Safari section has no copy-the-code steps`);
  process.exit(1);
}
const safariNext =
  section.slice(0, creatingAt) +
  `<h3>On a computer</h3>
        <p>${instruction}</p>
        ${button}
        <p>On iPhone, copy the code instead:</p>
        ` +
  section.slice(creatingAt);
html = html.slice(0, safariAt) + safariNext + html.slice(safariEnd);

html = once(
  html,
  `  document.querySelectorAll('.bm-code').forEach(code => {
    code.textContent = 'javascript:' + encodeURIComponent(scriptText);
  });`,
  `  const bookmarklet = 'javascript:void(' + encodeURIComponent(scriptText) + ')';
  document.querySelectorAll('.bm-code').forEach(code => {
    code.textContent = bookmarklet;
  });
  document.querySelectorAll('a.bm-drag').forEach(link => {
    link.setAttribute('href', bookmarklet);
  });`,
  'the bookmarklet filler script'
);

html = html
  .replaceAll('<title>AutoLL-3 Setup</title>', '<title>AutoLL-3K Setup</title>')
  .replaceAll('alt="AutoLL-3"', 'alt="AutoLL-3K"')
  .replaceAll('What is AutoLL-3?', 'What is AutoLL-3K?')
  .replaceAll(
    "document.title = 'AutoLL-3 Bookmarklet'",
    "document.title = 'AutoLL-3K Bookmarklet'"
  );

writeFileSync(path, html);
console.log('setup page: drag button shares the .bm-code bookmarklet');

// The overlaid userscript still document.open()s. On iPhone Safari that blanks
// the page, and document.close() in the bundle then finishes upstream's stream.
const autoPath = 'dist/autoloader.user.js';
if (existsSync(autoPath)) {
  const auto = readFileSync(autoPath, 'utf8');
  const origin = auto.match(/const bg1Url = '(https:\/\/[^']+)'/)?.[1];
  const headerEnd = auto.indexOf("'use strict'");
  if (!origin || headerEnd < 0) {
    console.error(`${autoPath} has no origin to keep`);
    process.exit(1);
  }
  const header = auto.slice(0, headerEnd);
  writeFileSync(
    autoPath,
    `${header}'use strict';

const bg1Url = '${origin}';
if (window.location.href === bg1Url + 'start.html') {
  document.body.classList.add('autoload');
} else {
  try {
    document.open = function () { return document; };
    document.write = function () {};
    document.writeln = function () {};
    document.close = function () {};
  } catch (e) {}
  const html = document.documentElement;
  while (html.firstChild) html.removeChild(html.firstChild);
  const head = document.createElement('head');
  const body = document.createElement('body');
  html.appendChild(head);
  html.appendChild(body);
  const v = Date.now();
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = bg1Url + 'bg1.css?v=' + v;
  head.appendChild(link);
  const script = document.createElement('script');
  script.type = 'module';
  script.src = bg1Url + 'bg1.js?v=' + v;
  head.appendChild(script);
}
`
  );
  console.log('autoloader rebuilds the page without document.open');
}
