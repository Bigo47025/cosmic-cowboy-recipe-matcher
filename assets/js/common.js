/* Shared helpers for the Cosmic Cowboy tools. No network calls except loading local files. */
window.CC = (function () {
  'use strict';
  var NAVY = '#0b1230', GOLD = '#f0c24e', ORANGE = '#e0803a', CREAM = '#f6efe3';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function loadProducts() {
    return fetch('data/products.json').then(function (r) { if (!r.ok) throw new Error('products.json ' + r.status); return r.json(); });
  }

  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast hidden'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }

  /* ---------- jar illustration (inline SVG) ---------- */
  function splitName(name) {
    var words = name.replace(/ Mix$/, '').split(' ');
    if (words.length === 1) return [words[0]];
    var best = 0, bestDiff = 99, i;
    for (i = 1; i < words.length; i++) {
      var a = words.slice(0, i).join(' ').length, b = words.slice(i).join(' ').length;
      if (Math.abs(a - b) < bestDiff) { bestDiff = Math.abs(a - b); best = i; }
    }
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  function jarSVG(jar, opts) {
    opts = opts || {};
    var lines = splitName(jar.short || jar.name), longest = Math.max.apply(null, lines.map(function (l) { return l.length; }));
    var fs = Math.max(6.2, Math.min(10.5, 52 / Math.max(longest, 5)));
    var text = lines.map(function (l, i) {
      return '<text x="50" y="' + (78 + (i - (lines.length - 1) / 2) * (fs + 1.5)) + '" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="' + fs.toFixed(1) + '" fill="#0b1230">' + esc(l) + '</text>';
    }).join('');
    var id = 'g' + Math.random().toString(36).slice(2, 8);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 130" role="img" aria-label="' + esc(jar.name) + ' jar">' +
      '<defs><linearGradient id="' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".25" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs>' +
      '<rect x="20" y="3" width="60" height="15" rx="3" fill="#5a3b1a" stroke="' + GOLD + '" stroke-width="1.5"/>' +
      '<rect x="26" y="17" width="48" height="6" fill="#d8dcec" fill-opacity=".5"/>' +
      '<rect x="10" y="22" width="80" height="104" rx="16" fill="' + jar.color + '"/>' +
      '<rect x="10" y="22" width="80" height="104" rx="16" fill="url(#' + id + ')" stroke="#d8dcec" stroke-opacity=".7" stroke-width="1.5"/>' +
      '<rect x="17" y="54" width="66" height="50" rx="5" fill="' + CREAM + '" stroke="' + ORANGE + '" stroke-width="1.2"/>' +
      '<text x="50" y="63" text-anchor="middle" font-family="Georgia,serif" font-size="5.2" letter-spacing="1" fill="' + ORANGE + '">★ COSMIC COWBOY ★</text>' + text +
      '<text x="50" y="98" text-anchor="middle" font-family="Georgia,serif" font-size="4.6" fill="#555">' + esc((jar.sizes && jar.sizes[0]) || '8 oz') + ' jar</text>' +
      '</svg>';
  }
  function svgToImage(svg, w, h) {
    return new Promise(function (resolve, reject) {
      var img = new Image(); img.width = w; img.height = h;
      img.onload = function () { resolve(img); }; img.onerror = reject;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  /* ---------- canvas card helpers ---------- */
  function loadImage(src) {
    return new Promise(function (resolve, reject) { var i = new Image(); i.onload = function () { resolve(i); }; i.onerror = reject; i.src = src; });
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function wrap(ctx, text, x, y, maxW, lineH, maxLines) {
    var words = String(text).split(/\s+/), line = '', lines = [];
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
    lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lineH); });
    return y + lines.length * lineH;
  }
  function stars(ctx, w, h, n) {
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < n; i++) {
      ctx.globalAlpha = 0.25 + rnd() * 0.6; ctx.fillStyle = rnd() > .7 ? GOLD : '#ffffff';
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * 0.7, 0.8 + rnd() * 2, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  async function brandCanvas(w, h, heading) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2760'); g.addColorStop(.55, NAVY); g.addColorStop(1, '#2a1410');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    stars(ctx, w, h, 90);
    // desert horizon
    ctx.fillStyle = '#3b1d12'; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h - 90);
    ctx.bezierCurveTo(w * .25, h - 140, w * .45, h - 60, w * .65, h - 100); ctx.bezierCurveTo(w * .8, h - 125, w * .92, h - 80, w, h - 100); ctx.lineTo(w, h); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 6; rr(ctx, 18, 18, w - 36, h - 36, 34); ctx.stroke();
    ctx.strokeStyle = ORANGE; ctx.lineWidth = 2; rr(ctx, 32, 32, w - 64, h - 64, 24); ctx.stroke();
    try {
      var logo = await loadImage('assets/img/logo.png');
      var lh = 120, lw = logo.width * lh / logo.height; ctx.save(); rr(ctx, 70, 62, lw, lh, 18); ctx.clip(); ctx.drawImage(logo, 70, 62, lw, lh); ctx.restore();
    } catch (e) { /* logo is optional */ }
    ctx.fillStyle = ORANGE; ctx.font = '700 26px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText('COSMIC COWBOY · HOMESTEAD GOODS', 215, 108);
    ctx.fillStyle = GOLD; ctx.font = '700 44px Georgia, serif'; ctx.fillText(heading, 215, 160);
    return { canvas: c, ctx: ctx };
  }
  function toBlob(canvas) { return new Promise(function (res) { canvas.toBlob(res, 'image/png'); }); }

  function download(blob, filename) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }
  async function shareImage(blob, filename, title, text) {
    try {
      var file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: title, text: text }); return 'shared';
      }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    download(blob, filename); return 'downloaded';
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied to your clipboard'); return true; }
    catch (e) {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta);
      ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ }
      ta.remove(); toast(ok ? 'Copied to your clipboard' : 'Could not copy. Select the text and copy it.'); return ok;
    }
  }
  return { $: $, $$: $$, esc: esc, loadProducts: loadProducts, toast: toast, jarSVG: jarSVG, svgToImage: svgToImage, loadImage: loadImage, rr: rr, wrap: wrap, brandCanvas: brandCanvas, toBlob: toBlob, download: download, shareImage: shareImage, copyText: copyText, GOLD: GOLD, ORANGE: ORANGE, NAVY: NAVY, CREAM: CREAM };
})();
