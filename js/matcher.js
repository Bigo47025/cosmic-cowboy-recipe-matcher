/* Cosmic Cowboy recipe matcher: transparent keyword / ingredient / flavor-tag scoring.
   Pure functions, no network. Works in the browser (window.CCMatcher) and in Node (tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CCMatcher = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FRACTIONS = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
  var HEADER_ING = /^(ingredients?|what you.?ll need|you will need)\s*:?\s*$/i;
  var HEADER_STEP = /^(directions?|instructions?|method|steps?|preparation|procedure|how to make( it)?)\s*:?\s*$/i;
  var UNITS = 'cups?|c|tablespoons?|tbsps?|tbs|tbl|teaspoons?|tsps?|ounces?|oz|pounds?|lbs?|lb|cans?|grams?|g|kg|ml|l|liters?|quarts?|qt|pints?|pt|sticks?|cloves?|pinch(?:es)?|dash(?:es)?|packages?|pkg|packets?|cartons?';

  function normalize(text) {
    var t = String(text || '').replace(/\r/g, '').replace(/\t/g, ' ');
    Object.keys(FRACTIONS).forEach(function (k) { t = t.split(k).join(' ' + FRACTIONS[k]); });
    t = t.replace(/(\d)\s+(\d\/\d)/g, '$1 $2').replace(/[ \u00a0]+/g, ' ');
    return t;
  }

  function parseNumber(s) {
    if (!s) return null;
    s = s.trim();
    var m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    if (m) return +m[1] + +m[2] / +m[3];
    m = s.match(/^(\d+)\/(\d+)$/);
    if (m) return +m[1] / +m[2];
    m = s.match(/^\d+(?:\.\d+)?$/);
    return m ? parseFloat(s) : null;
  }

  var QTY_RE = new RegExp('^\\s*(\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?)\\s*(?:(?:-|–|to)\\s*(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?)\\s*)?(' + UNITS + ')?\\b\\.?\\s*(.*)$', 'i');

  function unitKey(u) {
    if (!u) return '';
    u = u.toLowerCase();
    if (/^(cups?|c)$/.test(u)) return 'cup';
    if (/^(tablespoons?|tbsps?|tbs|tbl)$/.test(u)) return 'tbsp';
    if (/^(teaspoons?|tsps?)$/.test(u)) return 'tsp';
    if (/^(ounces?|oz)$/.test(u)) return 'oz';
    if (/^(pounds?|lbs?|lb)$/.test(u)) return 'lb';
    if (/^cans?$/.test(u)) return 'can';
    if (/^(grams?|g)$/.test(u)) return 'g';
    if (/^(quarts?|qt)$/.test(u)) return 'quart';
    return u;
  }

  function parseIngredientLine(raw) {
    var line = raw.replace(/^[\s*\-•▪●·]+/, '').trim();
    var q = line.match(QTY_RE);
    var out = { raw: line, qty: null, unit: '', name: line.toLowerCase() };
    if (q) {
      out.qty = parseNumber(q[1]);
      out.unit = unitKey(q[2]);
      out.name = (q[3] || '').toLowerCase();
      if (!out.unit && out.qty != null && !q[3]) out.name = line.toLowerCase();
    }
    out.name = out.name.replace(/\(.*?\)/g, ' ').trim();
    out.lower = line.toLowerCase();
    return out;
  }

  function looksLikeIngredient(line) {
    if (/^\s*[-*•▪●]\s+/.test(line)) return true;
    if (QTY_RE.test(line) && /^\s*\d/.test(line) && line.length < 90) {
      // numbered steps like "1. Preheat the oven" are not ingredients
      if (/^\s*\d+[.)]\s+[A-Z][a-z]+\s/.test(line) && /\b(preheat|mix|stir|bake|cook|heat|add|combine|whisk|simmer|bring)\b/i.test(line)) return false;
      return true;
    }
    return /^(a |an |one )?(pinch|dash|splash|handful)\b/i.test(line);
  }

  function parseRecipe(text) {
    var norm = normalize(text);
    var lines = norm.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var ingHeader = -1, stepHeader = -1;
    lines.forEach(function (l, i) {
      var bare = l.replace(/^[#*_\s]+|[#*_\s:]+$/g, '');
      if (ingHeader < 0 && HEADER_ING.test(bare)) ingHeader = i;
      else if (stepHeader < 0 && HEADER_STEP.test(bare)) stepHeader = i;
    });
    var ingredients = [], steps = [], title = '';
    var first = lines[0] || '';
    var firstBare = first.replace(/^[#*_\s]+|[#*_\s]+$/g, '');
    if (first && firstBare.length <= 80 && !HEADER_ING.test(firstBare) && !HEADER_STEP.test(firstBare) && !looksLikeIngredient(first)) title = firstBare;
    if (ingHeader >= 0) {
      var end = (stepHeader > ingHeader) ? stepHeader : lines.length;
      for (var i = ingHeader + 1; i < end; i++) ingredients.push(parseIngredientLine(lines[i]));
      lines.forEach(function (l, i2) { if ((i2 < ingHeader || i2 >= end) && i2 !== stepHeader && i2 !== ingHeader && l !== first) steps.push(l); });
      if (stepHeader >= 0 && stepHeader < ingHeader) {
        ingredients = []; for (var k = ingHeader + 1; k < lines.length; k++) ingredients.push(parseIngredientLine(lines[k]));
      }
    } else {
      lines.forEach(function (l, i3) {
        if (i3 === 0 && title) return;
        if (i3 === stepHeader) return;
        if (looksLikeIngredient(l)) ingredients.push(parseIngredientLine(l)); else steps.push(l);
      });
    }
    var ingText = ingredients.map(function (x) { return x.lower; }).join('\n');
    var stepText = steps.join('\n').toLowerCase();
    return {
      title: title, ingredients: ingredients, steps: steps,
      ingText: ingText, stepText: stepText,
      full: (title + '\n' + ingText + '\n' + stepText).toLowerCase()
    };
  }

  function re(p, flags) { return new RegExp(p, flags || 'i'); }

  function detectDishes(parsed, cfg) {
    var scrub = parsed.full.replace(/cream of [a-z ]{3,18}soup|condensed [a-z ]{0,18}soup|soup mix|onion soup/g, ' ');
    var scrubTitle = (parsed.title || '').toLowerCase().replace(/cream of [a-z ]{3,18}soup/g, ' ');
    var found = [];
    cfg.dishTypes.forEach(function (d) {
      var rx = re(d.pattern, 'gi');
      var inTitle = rx.test(scrubTitle);
      var hits = (scrub.match(re(d.pattern, 'gi')) || []).length;
      if (inTitle || hits >= 2) found.push({ id: d.id, label: d.label, hits: hits, inTitle: inTitle });
    });
    found.sort(function (a, b) { return (b.inTitle - a.inTitle) || (b.hits - a.hits); });
    return found;
  }

  function detectFlavors(parsed, cfg) {
    var out = [];
    cfg.flavorCues.forEach(function (c) { if (re(c.pattern).test(parsed.full) && out.indexOf(c.tag) < 0) out.push(c.tag); });
    return out;
  }

  function canonSpice(s) {
    s = s.toLowerCase().replace(/\b(sea|kosher|table|ground|fresh|freshly|dried|dry|coarse|cracked|black)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (s === 'mustard' || s === 'mustard powder' || s === 'ground mustard') return 'mustard powder';
    if (s === 'cocoa' || s === 'cocoa powder' || s === 'unsweetened cocoa powder') return 'cocoa powder';
    if (s === 'brown sugar') return 'sugar';
    return s;
  }
  var GENERIC = { salt: 1, pepper: 1, sugar: 1 };

  function spicesIn(text, cfg) {
    var found = [];
    cfg.spices.forEach(function (sp) {
      var rx = new RegExp('\\b' + sp.replace(/ /g, '\\s+') + '\\b', 'i');
      if (rx.test(text)) { var c = canonSpice(sp); if (found.indexOf(c) < 0) found.push(c); }
    });
    // "pepper" alone also appears in "red pepper", "bell pepper": only count plain pepper lines
    return found.filter(function (c) {
      if (c !== 'pepper') return true;
      return /(^|\n|[\s,])(black |ground |freshly ground |cracked )?pepper\b(?!\s*(flakes|jack))/i.test(text.replace(/(bell|red|green|yellow|chili|cayenne|jalape\w*|poblano|hot|sweet) pepper/gi, ' '));
    });
  }

  function cupsFrom(line) {
    if (line.qty == null) return null;
    if (line.unit === 'cup') return line.qty;
    if (line.unit === 'quart') return line.qty * 4;
    if (line.unit === 'oz' && line.qty >= 8) return line.qty / 8;
    return null;
  }
  function fmt(n) {
    if (n >= 3 && Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
    var whole = Math.floor(n + 1e-9), frac = n - whole;
    var table = [[0, ''], [0.25, '1/4'], [1 / 3, '1/3'], [0.5, '1/2'], [2 / 3, '2/3'], [0.75, '3/4'], [1, '']];
    var best = table[0];
    table.forEach(function (t) { if (Math.abs(t[0] - frac) < Math.abs(best[0] - frac)) best = t; });
    if (best[0] === 1) { whole += 1; best = [0, '']; }
    if (!whole && !best[1]) return String(Math.round(n * 10) / 10);
    return (whole ? whole + (best[1] ? ' ' : '') : '') + best[1];
  }

  // Personalised amounts only where the label gives the ratio. Otherwise null.
  function personalAmount(jar, matchedLines) {
    var id = jar.id;
    if (id === 'chicken-style-bouillon' || id === 'beef-bouillon') {
      var cups = 0, n = 0;
      matchedLines.forEach(function (l) { var c = cupsFrom(l); if (c) { cups += c; n++; } });
      if (!n) return null;
      if (id === 'chicken-style-bouillon') return { text: 'Your recipe uses about ' + fmt(cups) + ' cup' + (cups <= 1 ? '' : 's') + ' of broth, so stir about ' + fmt(cups) + ' Tbsp of mix into ' + fmt(cups) + ' cup' + (cups <= 1 ? '' : 's') + ' hot water (label: 1 Tbsp per cup).', source: 'label' };
      var tsp = cups;
      return { text: 'Your recipe uses about ' + fmt(cups) + ' cup' + (cups <= 1 ? '' : 's') + ' of broth, so stir about ' + fmt(tsp) + ' tsp of mix into ' + fmt(cups) + ' cup' + (cups <= 1 ? '' : 's') + ' hot water (label: 1 tsp per cup).', source: 'label' };
    }
    if (id === 'cream-of-everything') {
      var cans = 0;
      matchedLines.forEach(function (l) { if (l.unit === 'can') cans += l.qty || 1; else if (/\bcans?\b/.test(l.lower) || /cream of|condensed/.test(l.lower)) cans += l.qty && !l.unit ? l.qty : 1; });
      if (!cans) return null;
      return { text: 'Your recipe uses ' + fmt(cans) + ' can' + (cans === 1 ? '' : 's') + ' of soup, so whisk ' + fmt(cans / 3) + ' cup of mix into ' + fmt(cans) + ' cup' + (cans <= 1 ? '' : 's') + ' cold water (label: 1/3 cup mix + 1 cup water per can).', source: 'label' };
    }
    return null;
  }

  function sloppyAmount(parsed) {
    var lb = 0;
    parsed.ingredients.forEach(function (l) {
      if (/(ground|hamburger|beef|turkey|meat)/.test(l.lower) && l.qty != null) {
        if (l.unit === 'lb') lb += l.qty; else if (l.unit === 'oz' && l.qty >= 8) lb += l.qty / 16; else if (l.unit === 'g' && l.qty >= 200) lb += l.qty / 454;
      }
    });
    if (!lb) return null;
    return { text: 'Your recipe uses about ' + fmt(lb) + ' lb of meat, so stir in about ' + fmt(lb * 4) + ' Tbsp of mix (label: 4 Tbsp per lb), plus the broth and ketchup.', source: 'label' };
  }

  function tierFor(score) {
    if (score >= 60) return 'Great fit';
    if (score >= 40) return 'Good fit';
    return 'Could work';
  }

  function scoreJar(jar, parsed, ctx, cfg) {
    var S = cfg.scoring, breakdown = [], total = 0;
    var dishHit = ctx.dishes.filter(function (d) { return jar.dishes.indexOf(d.id) >= 0; });
    if (dishHit.length) {
      total += S.dish;
      breakdown.push({ kind: 'dish', pts: S.dish, text: 'Dish type: your recipe looks like ' + dishHit[0].label.toLowerCase() + ', which this jar is made for' });
    }
    var swapPts = 0, replaces = [], replaceNotes = [], matchedForAmount = [];
    jar.swaps.forEach(function (sw) {
      if (sw.dish && !sw.dish.some(function (id) { return ctx.dishes.some(function (d) { return d.id === id; }); })) return;
      var rx = re(sw.match, 'i'), ex = sw.exclude ? re(sw.exclude, 'i') : null;
      var lines = parsed.ingredients.filter(function (l) { return rx.test(l.lower) && !(ex && ex.test(l.lower)); });
      if (!lines.length) return;
      var pts = sw.weight;
      swapPts += pts;
      lines.forEach(function (l) { if (replaces.indexOf(l.raw) < 0) replaces.push(l.raw); matchedForAmount.push(l); });
      replaceNotes.push({ label: sw.label, note: sw.note, lines: lines.map(function (l) { return l.raw; }) });
      breakdown.push({ kind: 'swap', pts: Math.min(pts, S.swapCap), text: 'Ingredient swap: ' + sw.label.toLowerCase() + ' (' + lines.slice(0, 3).map(function (l) { return l.raw; }).join('; ') + ')' });
    });
    swapPts = Math.min(swapPts, S.swapCap);
    total += swapPts;
    var jarSpices = spicesIn(jar.ingredients.join('\n'), cfg);
    var overlapAll = ctx.spices.filter(function (s) { return jarSpices.indexOf(s) >= 0; });
    var overlapScore = overlapAll.filter(function (s) { return !GENERIC[s]; });
    var oPts = Math.min(overlapScore.length * S.overlapPerIngredient, S.overlapCap);
    if (oPts) { total += oPts; breakdown.push({ kind: 'overlap', pts: oPts, text: 'Spices in your recipe that the jar already holds: ' + overlapScore.join(', ') }); }
    var kw = jar.keywords.filter(function (k) { return parsed.full.indexOf(k) >= 0; });
    var kPts = Math.min(kw.length * S.keywordPerHit, S.keywordCap);
    if (kPts) { total += kPts; breakdown.push({ kind: 'keyword', pts: kPts, text: 'Keywords found: ' + kw.slice(0, 4).join(', ') }); }
    var ft = jar.tags.filter(function (t) { return ctx.flavors.indexOf(t) >= 0; });
    var fPts = Math.min(ft.length * S.flavorPerTag, S.flavorCap);
    if (fPts) { total += fPts; breakdown.push({ kind: 'flavor', pts: fPts, text: 'Flavor tags in common: ' + ft.join(', ') }); }
    var cPts = 0, cWhy = [];
    (jar.cues || []).forEach(function (c) { if (re(c.pattern).test(parsed.full)) { cPts += c.points; cWhy.push(c.why); } });
    cPts = Math.min(cPts, S.cueCap);
    if (cPts) { total += cPts; breakdown.push({ kind: 'cue', pts: cPts, text: 'Bonus: ' + cWhy.join('; ') }); }
    total = Math.min(100, Math.round(total));

    // Spice overlap list only for jars that are actually used (a dish or swap matched).
    var used = dishHit.length > 0 || swapPts > 0;
    var inJar = used ? overlapAll.filter(function (s) { return !replaces.some(function (r) { return r.toLowerCase().indexOf(s) >= 0; }); }) : [];

    var amount = jar.id === 'sloppy-joe' ? sloppyAmount(parsed) : personalAmount(jar, matchedForAmount);
    if (!amount) amount = { text: jar.usage.amount, source: jar.usage.source };
    var tip = null;
    if (!jar.usage || jar.usage.source !== 'label') tip = cfg.generalTip;
    var advice = dishHit.length && cfg.dishAdvice[dishHit[0].id] ? cfg.dishAdvice[dishHit[0].id] : (ctx.dishes.length && cfg.dishAdvice[ctx.dishes[0].id] ? cfg.dishAdvice[ctx.dishes[0].id] : null);
    return {
      id: jar.id, jar: jar, score: total, tier: tierFor(total), breakdown: breakdown,
      replaces: replaces, replaceNotes: replaceNotes, alreadyInJar: inJar,
      amount: amount, tip: tip, advice: advice,
      how: jar.howToAdd, when: jar.whenToAdd
    };
  }

  function matchRecipe(text, data) {
    var cfg = data.matcher;
    var parsed = parseRecipe(text);
    var ctx = {
      dishes: detectDishes(parsed, cfg),
      flavors: detectFlavors(parsed, cfg),
      spices: spicesIn(parsed.ingText + '\n' + parsed.stepText, cfg)
    };
    var results = data.jars.map(function (j) { return scoreJar(j, parsed, ctx, cfg); })
      .sort(function (a, b) { return b.score - a.score || a.jar.name.localeCompare(b.jar.name); });
    var top = results.filter(function (r) { return r.score >= cfg.scoring.minimum; }).slice(0, 3);
    return { parsed: parsed, context: ctx, results: results, top: top, empty: parsed.full.trim().length < 12 };
  }

  return { normalize: normalize, parseRecipe: parseRecipe, parseIngredientLine: parseIngredientLine, detectDishes: detectDishes, detectFlavors: detectFlavors, matchRecipe: matchRecipe, fmt: fmt, tierFor: tierFor };
});
