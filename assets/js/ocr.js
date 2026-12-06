/* Client-side OCR with a vendored Tesseract.js. Everything loads from this site; the photo never leaves the device. */
window.CCOCR = (function () {
  'use strict';
  var worker = null, loading = null;

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (window.Tesseract) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load the OCR engine')); };
      document.head.appendChild(s);
    });
  }

  async function getWorker(onProgress) {
    if (worker) return worker;
    if (loading) return loading;
    loading = (async function () {
      await loadScript('assets/vendor/tesseract/tesseract.min.js');
      var w = await Tesseract.createWorker('eng', 1, {
        workerPath: 'assets/vendor/tesseract/worker.min.js',
        corePath: 'assets/vendor/tesseract/core',
        langPath: 'assets/vendor/tesseract/lang',
        gzip: true,
        logger: function (m) { if (onProgress && typeof m.progress === 'number') onProgress(m.status, m.progress); }
      });
      worker = w; return w;
    })();
    try { return await loading; } finally { loading = null; }
  }

  // Scale to a sensible size, honour phone-photo rotation, boost contrast.
  async function prepare(file) {
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = URL.createObjectURL(file); });
    }
    var w = bmp.width, h = bmp.height, longest = Math.max(w, h), target = longest > 2400 ? 2400 : (longest < 1200 ? 1600 : longest);
    var k = target / longest, c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    var img = ctx.getImageData(0, 0, c.width, c.height), d = img.data, lo = 255, hi = 0, i;
    for (i = 0; i < d.length; i += 4) { var g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114); d[i] = g; if (g < lo) lo = g; if (g > hi) hi = g; }
    var span = Math.max(1, hi - lo);
    for (i = 0; i < d.length; i += 4) { var v = (d[i] - lo) * 255 / span; d[i] = d[i + 1] = d[i + 2] = v; }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  async function readImage(file, onProgress) {
    var canvas = await prepare(file);
    var w = await getWorker(onProgress);
    var r = await w.recognize(canvas);
    return (r && r.data && r.data.text || '').trim();
  }
  return { readImage: readImage };
})();
