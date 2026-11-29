// ==UserScript==
// @name         AutoLL-3 Autoloader
// @namespace    https://ll.herzig.net/
// @version      0.4
// @description  Automatically loads the AutoLL-3 interface
// @author       Joel Bruick
// @match        https://ll.herzig.net/start.html
// @match        https://disneyworld.disney.go.com/vas/
// @match        https://disneyworld.disney.go.com/*/vas/
// @grant        none
// ==/UserScript==
'use strict';

const bg1Url = 'https://ll.herzig.net/';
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
