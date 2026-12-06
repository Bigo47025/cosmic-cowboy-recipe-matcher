(function () {
  'use strict';
  var $ = CC.$, esc = CC.esc, DATA = null, SAMPLES = [], last = null;

  Promise.all([CC.loadProducts(), fetch('data/samples.json').then(function (r) { return r.json(); })]).then(function (r) {
    DATA = r[0]; SAMPLES = r[1];
    $('#samples').innerHTML = SAMPLES.map(function (s) { return '<button type="button" class="chip btnlike" data-s="' + s.id + '">' + esc(s.title) + '</button>'; }).join('');
    var S = DATA.matcher.scoring;
    $('#rules').innerHTML = [
      'Dish type (+' + S.dish + '): the recipe looks like a dish the jar is made for (biscuits, gravy, casserole, and so on).',
      'Ingredient swap (up to +' + S.swapCap + '): the recipe lists something the jar replaces, like canned cream soup, broth, or the dry base of a from-scratch mix.',
      'Spice overlap (+' + S.overlapPerIngredient + ' each, up to +' + S.overlapCap + '): spices in your recipe that the jar already holds, from the label ingredients.',
      'Keywords (+' + S.keywordPerHit + ' each, up to +' + S.keywordCap + '): words in the recipe tied to the jar, like "gravy" or "pot roast".',
      'Flavor tags (+' + S.flavorPerTag + ' each, up to +' + S.flavorCap + '): flavors the recipe leans on that match the jar (garlic, creamy, smoky...).',
      'Bonus cues (up to +' + S.cueCap + '): a few classic pairings, like beef roast with Beef Bouillon.'
    ].map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
  }).catch(function (e) { $('#summary').textContent = 'Could not load the jar data: ' + e.message; });

  $('#samples').addEventListener('click', function (e) {
    var b = e.target.closest('[data-s]'); if (!b) return;
    var s = SAMPLES.filter(function (x) { return x.id === b.getAttribute('data-s'); })[0];
    $('#recipe').value = s.text; run();
  });
  $('#clear').addEventListener('click', function () { $('#recipe').value = ''; $('#results').classList.add('hidden'); $('#recipe').focus(); });
  $('#go').addEventListener('click', run);

  $('#txtFile').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    if (f.size > 1024 * 1024) { CC.toast('That file is too big for a recipe (limit 1 MB).'); return; }
    var fr = new FileReader();
    fr.onload = function () { $('#recipe').value = String(fr.result); run(); };
    fr.readAsText(f); e.target.value = '';
  });
  ['cam', 'imgFile'].forEach(function (id) {
    $('#' + id).addEventListener('change', function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) doOCR(f); });
  });

  async function doOCR(file) {
    if (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|heic|gif|bmp)$/i.test(file.name)) { CC.toast('Please choose a photo.'); return; }
    var box = $('#ocrBox'), bar = $('#ocrBar'), msg = $('#ocrMsg');
    box.classList.remove('hidden'); bar.style.width = '3%'; msg.textContent = 'Getting the photo ready…';
    try {
      var text = await CCOCR.readImage(file, function (status, p) {
        bar.style.width = Math.max(3, Math.round(p * 100)) + '%';
        msg.textContent = (status === 'recognizing text' ? 'Reading the text' : status.charAt(0).toUpperCase() + status.slice(1)) + '… ' + Math.round(p * 100) + '%';
      });
      if (!text || text.replace(/\s/g, '').length < 12) {
        msg.textContent = 'We could not find much text. Try a sharper, well-lit photo, or paste the recipe instead.';
        return;
      }
      $('#recipe').value = text; bar.style.width = '100%';
      msg.textContent = 'Done. Check the text below, fix any mistakes, then press Find my jars.';
      run();
    } catch (err) {
      msg.textContent = 'Photo reading failed (' + err.message + '). You can paste the recipe instead.';
    }
  }

  function run() {
    if (!DATA) return;
    var text = $('#recipe').value;
    var res = CCMatcher.matchRecipe(text, DATA);
    last = res;
    render(res);
  }

  function chips(list, cls) { return list.map(function (x) { return '<span class="chip ' + (cls || '') + '">' + esc(x) + '</span>'; }).join(''); }

  function render(res) {
    var box = $('#results'); box.classList.remove('hidden');
    var p = res.parsed;
    var sum = $('#summary');
    if (res.empty) {
      sum.innerHTML = '<h3>Add a recipe first</h3><p class="muted">Paste some recipe text, upload a file, or snap a photo, then press Find my jars.</p>';
      $('#jars').innerHTML = ''; $('#shareBox').classList.add('hidden'); return;
    }
    $('#shareBox').classList.remove('hidden');
    sum.innerHTML = '<h3>' + esc(p.title || 'Your recipe') + '</h3>' +
      '<p class="small muted" style="margin:2px 0 6px">What we read: ' + p.ingredients.length + ' ingredient line' + (p.ingredients.length === 1 ? '' : 's') + (res.context.dishes.length ? '' : ', no clear dish type') + '</p>' +
      (res.context.dishes.length ? '<div><span class="small muted">Dish type: </span>' + chips(res.context.dishes.map(function (d) { return d.label; }), 'gold') + '</div>' : '') +
      (res.context.flavors.length ? '<div><span class="small muted">Flavors: </span>' + chips(res.context.flavors) + '</div>' : '') +
      (res.context.spices.length ? '<div><span class="small muted">Spices spotted: </span>' + chips(res.context.spices) + '</div>' : '');
    var jars = $('#jars');
    if (!res.top.length) {
      jars.innerHTML = '<div class="card"><h3>No strong match for this one</h3><p class="muted">None of our jars scored 20 or more for this recipe. That is okay: not every recipe needs a mix. If it uses broth, try Chicken-Style or Beef Bouillon; if it uses canned cream soup, try Cream of Everything. Check the scores below.</p></div>';
    } else {
      jars.innerHTML = res.top.map(function (r, i) { return jarCard(r, i); }).join('');
    }
    var tb = $('#allScores tbody');
    tb.innerHTML = res.results.map(function (r) { return '<tr><td>' + esc(r.jar.name) + '</td><td>' + r.score + '</td></tr>'; }).join('');
    drawCard(res).then(function () { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  function jarCard(r, i) {
    var j = r.jar;
    return '<article class="card jar-card" data-jar="' + j.id + '">' +
      '<div class="head">' + CC.jarSVG(j) + '<div><span class="rank">#' + (i + 1) + ' · ' + esc(r.tier) + '</span><h3 style="margin-top:6px">' + esc(j.name) + '</h3><div class="small muted">' + esc(j.tagline) + '</div></div>' +
      '<div class="score">' + r.score + '<small>of 100</small></div></div>' +
      '<div class="bar" style="margin-top:10px" aria-hidden="true"><i style="width:' + r.score + '%"></i></div>' +
      '<div class="kv"><b>Why it fits</b><ul class="tight">' + r.breakdown.map(function (b) { return '<li>' + esc(b.text) + ' <span class="muted small">(+' + b.pts + ')</span></li>'; }).join('') + '</ul></div>' +
      '<div class="kv"><b>How much ' + (r.amount.source === 'label' ? '<span class="badge-label">from the label</span>' : '<span class="badge-tip">tip</span>') + '</b>' + esc(r.amount.text) + (r.tip ? '<div class="tipnote small">' + esc(r.tip) + '</div>' : '') + '</div>' +
      '<div class="kv"><b>How to add it</b>' + esc(r.how) + '</div>' +
      '<div class="kv"><b>When to add it</b>' + esc(r.when) + (r.advice ? '<div class="tipnote small">' + esc(r.advice) + '</div>' : '') + '</div>' +
      (r.replaces.length ? '<div class="kv"><b>What it can replace in your recipe</b>' + chips(r.replaces, 'orange') + r.replaceNotes.map(function (n) { return '<div class="small muted">' + esc(n.note) + '</div>'; }).join('') + '</div>' : '') +
      (r.alreadyInJar.length ? '<div class="kv"><b>Spices already in the jar</b>' + chips(r.alreadyInJar, 'gold') + '<div class="small muted">Go easy on these in your recipe, then taste and adjust.</div></div>' : '') +
      '<details><summary>Label facts</summary><div class="small"><div><b>Ingredients:</b> ' + esc(j.ingredients.join(', ')) + '.</div><div><b>Contains:</b> ' + esc(j.contains) + '</div><div><b>Yield:</b> ' + esc(j.yield) + '</div><div><b>Jar sizes:</b> ' + esc(j.sizes.join(', ')) + '</div><div><b>Label directions:</b> ' + esc(j.labelDirections) + '</div></div></details>' +
      '</article>';
  }

  function resultText(res) {
    var lines = ['Cosmic Cowboy Recipe Matcher', 'Recipe: ' + (res.parsed.title || 'My recipe'), ''];
    if (!res.top.length) lines.push('No strong jar match for this recipe.');
    res.top.forEach(function (r, i) {
      lines.push((i + 1) + '. ' + r.jar.name + ' (' + r.score + '/100, ' + r.tier + ')');
      lines.push('   How much: ' + r.amount.text);
      lines.push('   When: ' + r.when);
      if (r.replaces.length) lines.push('   Replaces: ' + r.replaces.slice(0, 4).join('; '));
    });
    lines.push('', 'Check the jar label for final directions and allergens. Pickup in Greendale, Indiana.');
    return lines.join('\n');
  }

  async function drawCard(res) {
    var W = 1080, H = 1350;
    var b = await CC.brandCanvas(W, H, 'Recipe Match'), ctx = b.ctx;
    ctx.textAlign = 'left'; ctx.fillStyle = CC.CREAM; ctx.font = '700 40px Georgia, serif';
    var y = CC.wrap(ctx, res.parsed.title || 'My recipe', 70, 252, W - 140, 46, 2) - 20;
    var top = res.top.slice(0, 3);
    if (!top.length) {
      ctx.font = '32px Georgia, serif'; ctx.fillStyle = CC.CREAM; CC.wrap(ctx, 'No strong jar match for this one. Not every recipe needs a mix!', 70, y + 40, W - 140, 44, 4);
    }
    for (var i = 0; i < top.length; i++) {
      var step = Math.min(300, (1215 - y) / 3), cardH = step - 20, r = top[i], cy = y + i * step;
      ctx.fillStyle = 'rgba(10,16,48,.78)'; CC.rr(ctx, 60, cy, W - 120, cardH, 26); ctx.fill();
      ctx.strokeStyle = i === 0 ? CC.GOLD : '#4a59b3'; ctx.lineWidth = i === 0 ? 4 : 2; ctx.stroke();
      try { var img = await CC.svgToImage(CC.jarSVG(r.jar), 150, 195); ctx.drawImage(img, 90, cy + (cardH - 195) / 2, 150, 195); } catch (e) { /* jar art optional */ }
      ctx.fillStyle = CC.ORANGE; ctx.font = '700 24px Georgia, serif'; ctx.fillText('#' + (i + 1) + ' · ' + r.tier.toUpperCase(), 280, cy + 52);
      ctx.fillStyle = CC.GOLD; ctx.font = '700 44px Georgia, serif'; ctx.fillText(r.jar.name, 280, cy + 104);
      ctx.fillStyle = CC.CREAM; ctx.textAlign = 'right'; ctx.font = '700 54px Georgia, serif'; ctx.fillText(String(r.score), W - 95, cy + 62);
      ctx.font = '20px Georgia, serif'; ctx.fillStyle = '#b9c0dd'; ctx.fillText('of 100', W - 95, cy + 88); ctx.textAlign = 'left';
      ctx.fillStyle = '#080d27'; CC.rr(ctx, 280, cy + 122, W - 400, 16, 8); ctx.fill();
      var gr = ctx.createLinearGradient(280, 0, W - 120, 0); gr.addColorStop(0, CC.ORANGE); gr.addColorStop(1, CC.GOLD);
      ctx.fillStyle = gr; CC.rr(ctx, 280, cy + 122, Math.max(16, (W - 400) * r.score / 100), 16, 8); ctx.fill();
      ctx.fillStyle = CC.CREAM; ctx.font = '28px Georgia, serif';
      CC.wrap(ctx, r.amount.text, 280, cy + 176, W - 400, 34, 2);
      if (r.replaces.length) { ctx.fillStyle = '#ffc59a'; ctx.font = 'italic 24px Georgia, serif'; CC.wrap(ctx, 'Replaces: ' + r.replaces.slice(0, 2).join('; '), 280, cy + cardH - 22, W - 400, 30, 1); }
    }
    ctx.fillStyle = CC.CREAM; ctx.font = '24px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('The jar label is the final word. Pickup in Greendale, Indiana.', W / 2, H - 100);
    ctx.fillStyle = CC.GOLD; ctx.fillText('bigo47025.github.io/cosmic-cowboy-recipe-matcher', W / 2, H - 62);
    var cv = $('#cardCanvas'); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(b.canvas, 0, 0);
  }

  function cardBlob() { return CC.toBlob($('#cardCanvas')); }
  $('#shareBtn').addEventListener('click', async function () {
    if (!last) return; var blob = await cardBlob();
    var r = await CC.shareImage(blob, 'cosmic-cowboy-recipe-match.png', 'My Cosmic Cowboy jar match', resultText(last));
    if (r === 'downloaded') CC.toast('Your device cannot share directly, so the image was saved instead.');
  });
  $('#dlBtn').addEventListener('click', async function () { if (!last) return; CC.download(await cardBlob(), 'cosmic-cowboy-recipe-match.png'); });
  $('#copyBtn').addEventListener('click', function () { if (last) CC.copyText(resultText(last)); });

  window.__cc = { run: run, resultText: function () { return last ? resultText(last) : ''; } };
})();
