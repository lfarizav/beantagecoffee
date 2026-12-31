/* Tutorial players (arte latte, etching): illustrative drawings, not a fluid simulation.
   The foam moves with the "paint marbling" formulas: a new drop pushes the other shapes out,
   a stroke drags them along. Every word and every phase duration comes from the page (data-*). */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var ESPUMA = '#fbf5ec', CREMA = '#9a6233', CEREZA = '#a8322a';
  var reducido = window.matchMedia('(prefers-reduced-motion: reduce)');

  function lim(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function suave(x) { return x * x * (3 - 2 * x); }
  function mezcla(a, b, p) { return a + (b - a) * p; }

  /* ---- foam shapes: flat arrays [x0,y0,x1,y1,...] in cup units (cup radius = 1) ---- */
  function circulo(x, y, r) {
    var n = Math.max(140, Math.min(260, Math.round(r * 520))), p = new Array(n * 2), i, a;
    for (i = 0; i < n; i++) { a = i / n * TAU; p[2 * i] = x + r * Math.cos(a); p[2 * i + 1] = y + r * Math.sin(a); }
    return p;
  }
  function gota(figs, x, y, r, tipo) {
    var k, i, p, dx, dy, m;
    if (r <= 0.001) return;
    for (k = 0; k < figs.length; k++) {
      p = figs[k].p;
      for (i = 0; i < p.length; i += 2) {
        dx = p[i] - x; dy = p[i + 1] - y;
        m = Math.sqrt(1 + r * r / Math.max(dx * dx + dy * dy, 1e-8));
        p[i] = x + dx * m; p[i + 1] = y + dy * m;
      }
    }
    figs.push({ t: tipo, p: circulo(x, y, r) });
  }
  function arrastre(figs, o, avance) {
    var ax = o.de[0], ay = o.de[1], dx = o.a[0] - ax, dy = o.a[1] - ay, L = Math.sqrt(dx * dx + dy * dy);
    var ux = dx / L, uy = dy / L, punta = avance * L, rampa = Math.max(o.amp * 1.3, 0.1), k, i, p, s, d, w, m;
    for (k = 0; k < figs.length; k++) {
      p = figs[k].p;
      for (i = 0; i < p.length; i += 2) {
        s = (p[i] - ax) * ux + (p[i + 1] - ay) * uy;
        d = Math.abs((p[i] - ax) * uy - (p[i + 1] - ay) * ux);
        w = lim((punta - s) / rampa);
        if (s < 0) w *= Math.exp(s / 0.1);
        if (!w) continue;
        m = o.amp * w * ((1 - o.pico) * Math.exp(-d / o.ancho) + o.pico * Math.exp(-d / 0.035));
        p[i] += ux * m; p[i + 1] += uy * m;
      }
    }
  }
  /* a straight line of foam drawn from left to right (capsule outline) */
  function barra(x0, x1, y, g) {
    var p = [], i, n = 90, a;
    for (i = 0; i <= n; i++) p.push(mezcla(x0, x1, i / n), y - g);
    for (i = 1; i < 12; i++) { a = -Math.PI / 2 + i / 12 * Math.PI; p.push(x1 + g * Math.cos(a), y + g * Math.sin(a)); }
    for (i = 0; i <= n; i++) p.push(mezcla(x1, x0, i / n), y + g);
    for (i = 1; i < 12; i++) { a = Math.PI / 2 + i / 12 * Math.PI; p.push(x0 + g * Math.cos(a), y + g * Math.sin(a)); }
    return p;
  }
  /* "M x,y C x1,y1 x2,y2 x,y" (absolute) -> polyline fitted into the cup */
  function leerTrazo(d) {
    var nums = d.match(/[MC]|-?\d+(\.\d+)?/g) || [], pts = [], i = 0, cmd = '', x = 0, y = 0;
    function n() { return parseFloat(nums[i++]); }
    while (i < nums.length) {
      if (nums[i] === 'M' || nums[i] === 'C') cmd = nums[i++];
      if (cmd === 'M') { x = n(); y = n(); pts.push([x, y, 0]); }
      else {
        var x1 = n(), y1 = n(), x2 = n(), y2 = n(), x3 = n(), y3 = n(), j, t, u;
        for (j = 1; j <= 16; j++) {
          t = j / 16; u = 1 - t;
          pts.push([u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
                    u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3, 1]);
        }
        x = x3; y = y3;
      }
    }
    var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
    var minx = Math.min.apply(null, xs), maxx = Math.max.apply(null, xs), miny = Math.min.apply(null, ys), maxy = Math.max.apply(null, ys);
    var e = 1.36 / (maxx - minx || 1), largo = 0;
    pts.forEach(function (q, k) {
      q[0] = (q[0] - (minx + maxx) / 2) * e; q[1] = (q[1] - (miny + maxy) / 2) * e;
      if (k && q[2]) largo += Math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1]);
      q[3] = largo;
    });
    return { pts: pts, largo: largo };
  }

  /* ---- scenes: every operation has a start and an end as [phase, fraction] ---- */
  var mezclar = { k: 'mezcla', de0: [0, 0], a0: [0, 1], alto: 1 };
  function cae(de, a, desde, hasta, r, tipo, alto) {
    return { k: 'gota', de0: de, a0: a, desde: desde, hasta: hasta, r: r, tipo: tipo || 'e', alto: alto || 0 };
  }
  var corte = function (f, amp, ancho, pico, b) {
    return { k: 'trazo', de0: [f, 0.3], a0: [f, b || 0.95], de: [0, -0.82], a: [0, 0.9], amp: amp, ancho: ancho, pico: pico, hilo: true, alto: 0.7 };
  };
  var subir = function (f) { return { k: 'subir', de0: [f, 0], a0: [f, 0.3], alto: 0.7 }; };

  function roseta() {
    var ops = [mezclar], i, f, a, b, y, x, r, antes = [0, 0.34];
    for (i = 0; i < 9; i++) {
      if (i === 0) { f = 1; a = 0.45; b = 1; }
      else if (i < 4) { f = 2; a = (i - 1) / 3; b = i / 3; }
      else { f = 3; a = (i - 4) / 5; b = (i - 3) / 5; }
      y = 0.36 - Math.max(0, i - 2) * 0.115;
      x = (i % 2 ? 1 : -1) * (i ? 0.12 - i * 0.008 : 0);
      r = 0.235 - i * 0.014;
      /* crema rim and white circle grow together: the rim separates the layers without ever showing as a dot */
      ops.push(cae([f, a], [f, b], antes, [x, y - 0.015], 0.085, 'c'));
      ops.push(cae([f, a], [f, b], antes, [x, y - 0.015], r));
      antes = [x, y];
    }
    ops.push(subir(4), corte(4, 0.15, 0.09, 0.3));
    return ops;
  }

  var ESCENAS = {
    corazon: {
      ops: [mezclar,
        cae([1, 0], [2, 1], [0, 0.1], [0, 0.0], 0.53),
        subir(3), corte(3, 0.27, 0.22, 0.3)],
      flechas: [[], [], [], [[0, -0.78, 0, 0.84]]]
    },
    tulipan: {
      ops: [mezclar,
        cae([1, 0], [1, 0.85], [0, 0.0], [0, 0.26], 0.36),
        cae([2, 0], [2, 0.5], [0, -0.04], [0, 0.04], 0.11, 'c'),
        cae([2, 0], [2, 0.5], [0, -0.04], [0, 0.04], 0.29),
        cae([2, 0.55], [2, 1], [0, -0.34], [0, -0.3], 0.1, 'c'),
        cae([2, 0.55], [2, 1], [0, -0.34], [0, -0.3], 0.2),
        subir(3), corte(3, 0.21, 0.13, 0.3)],
      flechas: [[], [[0, -0.5, 0, -0.14]], [[0.6, -0.55, 0.6, -0.2], [-0.6, -0.55, -0.6, -0.2]], [[0, -0.8, 0, 0.84]]]
    },
    roseta: {
      ops: roseta(),
      flechas: [[], [], [[-0.3, 0.74, 0.3, 0.74], [0.3, 0.74, -0.3, 0.74]], [[0.68, 0.3, 0.68, -0.4]], [[0, -0.82, 0, 0.84]]]
    },
    etching: null
  };

  function etching(word) {
    var ops = [], i, y, w, xs = [-0.46, -0.04, 0.38];
    for (i = 0; i < 3; i++) ops.push({ k: 'gota', de0: [0, i / 3 + 0.08], a0: [0, (i + 1) / 3], desde: [xs[i], 0], hasta: [xs[i], 0], r: 0.14, tipo: 'e', punzon: true });
    ops.push({ k: 'trazo', de0: [1, 0.05], a0: [1, 0.95], de: [-0.82, 0], a: [0.82, 0], amp: 0.17, ancho: 0.085, pico: 0.25, punzon: true });
    ops.push({ k: 'limpiar', de0: [2, 0], a0: [2, 0.001] });
    for (i = 0; i < 7; i++) {
      y = -0.42 + i * 0.14; w = 0.6 * Math.sqrt(1 - Math.pow(y / 0.55, 2));
      ops.push({ k: 'barra', de0: [2, i / 7], a0: [2, (i + 0.85) / 7], x0: -w, x1: w, y: y, g: 0.033, punzon: true });
    }
    ops.push({ k: 'trazo', de0: [3, 0.05], a0: [3, 0.95], de: [0, 0.78], a: [0, -0.78], amp: 0.17, ancho: 0.2, pico: 0.25, hilo: true, punzon: true });
    ops.push({ k: 'limpiar', de0: [4, 0], a0: [4, 0.001] });
    ops.push({ k: 'palabra', de0: [4, 0.05], a0: [4, 0.97], trazo: word, punzon: true });
    return { ops: ops, flechas: [[], [[-0.82, 0.3, 0.82, 0.3]], [], [[0.72, 0.5, 0.72, -0.5]], []] };
  }

  /* ---- state of the cup at time t ---- */
  function estado(esc, fases, t) {
    var figs = [], hilos = [], escrito = null, pluma = null, jarra = null, alto = 1, nivel = 0, i, o, ini, fin, p, x, y, c;
    function hora(q) { return fases.ini[q[0]] + q[1] * fases.dur[q[0]]; }
    nivel = lim(t / fases.dur[0]);
    for (i = 0; i < esc.ops.length; i++) {
      o = esc.ops[i]; ini = hora(o.de0); fin = hora(o.a0);
      if (t <= ini) continue;
      p = lim((t - ini) / (fin - ini));
      if (o.k === 'mezcla') {
        if (p < 1) { x = 0.2 * Math.cos(p * 4 * TAU); y = 0.16 * Math.sin(p * 4 * TAU); jarra = { x: x, y: y, alto: 1, chorro: 0.02, cafe: true }; }
      } else if (o.k === 'gota') {
        x = mezcla(o.desde[0], o.hasta[0], suave(p)); y = mezcla(o.desde[1], o.hasta[1], suave(p));
        gota(figs, x, y, o.r * Math.sqrt(p), o.tipo);
        if (p < 1 && o.tipo === 'e') { if (o.punzon) pluma = { x: x, y: y }; else jarra = { x: x, y: y, alto: o.alto, chorro: 0.05 }; }
        if (!o.punzon) alto = o.alto;
      } else if (o.k === 'subir') {
        alto = mezcla(0, o.alto, suave(p));
        if (p < 1) jarra = { x: 0, y: -0.72, alto: alto, chorro: 0 };
      } else if (o.k === 'trazo') {
        c = suave(p);
        arrastre(figs, o, c);
        x = mezcla(o.de[0], o.a[0], c); y = mezcla(o.de[1], o.a[1], c);
        if (o.hilo && c > 0.06) hilos.push([o.de[0], o.de[1] * 0.72, x, y * 0.98]);
        if (p < 1) { if (o.punzon) pluma = { x: x, y: y }; else jarra = { x: x, y: y, alto: o.alto, chorro: 0.018 }; }
        if (!o.punzon) alto = o.alto;
      } else if (o.k === 'limpiar') {
        figs = []; hilos = [];
      } else if (o.k === 'barra') {
        x = mezcla(o.x0, o.x1, p);
        figs.push({ t: 'e', p: barra(o.x0, x, o.y, o.g) });
        if (p < 1) pluma = { x: x, y: o.y };
      } else if (o.k === 'palabra') {
        escrito = { trazo: o.trazo, hasta: o.trazo.largo * p };
        if (p < 1) pluma = punto(o.trazo, escrito.hasta);
      }
    }
    return { figs: figs, hilos: hilos, escrito: escrito, pluma: pluma, jarra: jarra, alto: alto, nivel: nivel };
  }
  function punto(tr, l) {
    var i, p = tr.pts;
    for (i = 1; i < p.length; i++) if (p[i][3] >= l) return { x: p[i][0], y: p[i][1] };
    return { x: p[p.length - 1][0], y: p[p.length - 1][1] };
  }

  /* ---- drawing ---- */
  function camino(ctx, p, U) {
    var i;
    ctx.beginPath(); ctx.moveTo(p[0] * U, p[1] * U);
    for (i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * U, p[i + 1] * U);
    ctx.closePath();
  }
  function disco(ctx, x, y, r, color) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = color; ctx.fill(); }

  function degradadoCrema(ctx, U, rl) {
    var g = ctx.createRadialGradient(-U * 0.15, -U * 0.2, U * 0.05, 0, 0, U * rl);
    g.addColorStop(0, '#b47a44'); g.addColorStop(0.65, CREMA); g.addColorStop(1, '#6b3d1c');
    return g;
  }
  function pintarTaza(ctx, U, rl) {
    var g, i, a, r;
    disco(ctx, U * 0.05, U * 0.07, U * 1.01, 'rgba(30,18,8,.16)');
    ctx.lineWidth = U * 0.085; ctx.strokeStyle = '#d9cfc0';
    ctx.beginPath(); ctx.arc(U * 1.05, 0, U * 0.19, -1.5, 1.5); ctx.stroke();
    ctx.lineWidth = U * 0.055; ctx.strokeStyle = '#fdfaf4'; ctx.stroke();
    g = ctx.createRadialGradient(-U * 0.3, -U * 0.4, U * 0.2, 0, 0, U * 1.05);
    g.addColorStop(0, '#fffdf9'); g.addColorStop(1, '#dcd1c0');
    disco(ctx, 0, 0, U, g);
    disco(ctx, 0, 0, U * 0.93, '#c9bcaa');
    disco(ctx, 0, 0, U * 0.91, '#efe7da');
    disco(ctx, 0, 0, U * rl, degradadoCrema(ctx, U, rl));
    for (i = 0; i < 140; i++) {
      a = i * 2.39996; r = Math.sqrt((i + 0.5) / 140) * rl * 0.97;
      disco(ctx, U * r * Math.cos(a), U * r * Math.sin(a), U * (0.004 + (i % 7) * 0.0012), i % 3 ? 'rgba(74,36,16,.22)' : 'rgba(225,180,128,.25)');
    }
  }

  var tazas = {};
  function taza(ctx, U, est) {
    var rl = 0.84 + 0.06 * Math.round(est.nivel * 20) / 20, d = ctx.getTransform().a, lado = Math.ceil(U * 2.6 * d);
    var clave = lado + ':' + rl.toFixed(3), c = tazas[clave], cc;
    if (!c) {
      c = tazas[clave] = document.createElement('canvas'); c.width = c.height = lado;
      cc = c.getContext('2d'); cc.setTransform(d, 0, 0, d, U * 1.2 * d, U * 1.2 * d);
      pintarTaza(cc, U, rl);
    }
    ctx.drawImage(c, -U * 1.2, -U * 1.2, lado / d, lado / d);
    return { radio: rl, crema: degradadoCrema(ctx, U, rl) };
  }

  function espuma(ctx, U, est, info) {
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, U * info.radio, 0, TAU); ctx.clip();
    est.figs.forEach(function (f) {
      camino(ctx, f.p, U);
      if (f.t === 'c') { ctx.fillStyle = info.crema; ctx.fill(); return; }
      ctx.lineJoin = 'round';
      ctx.lineWidth = U * 0.05; ctx.strokeStyle = 'rgba(232,198,156,.55)'; ctx.stroke();
      ctx.fillStyle = ESPUMA; ctx.fill();
      ctx.lineWidth = U * 0.012; ctx.strokeStyle = 'rgba(122,70,32,.55)'; ctx.stroke();
    });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    est.hilos.forEach(function (h) {
      ctx.beginPath(); ctx.moveTo(h[0] * U, h[1] * U); ctx.lineTo(h[2] * U, h[3] * U);
      ctx.lineWidth = U * 0.022; ctx.strokeStyle = ESPUMA; ctx.stroke();
    });
    if (est.escrito) {
      var p = est.escrito.trazo.pts, i;
      ctx.beginPath();
      for (i = 0; i < p.length && p[i][3] <= est.escrito.hasta; i++) {
        if (p[i][2]) ctx.lineTo(p[i][0] * U, p[i][1] * U); else ctx.moveTo(p[i][0] * U, p[i][1] * U);
      }
      ctx.lineWidth = U * 0.062; ctx.strokeStyle = 'rgba(232,198,156,.6)'; ctx.stroke();
      ctx.lineWidth = U * 0.038; ctx.strokeStyle = ESPUMA; ctx.stroke();
    }
    ctx.restore();
  }

  function jarra(ctx, U, j) {
    var e = 0.56 + 0.44 * j.alto, x = j.x * U, y = j.y * U, pico = y - U * (0.04 + 0.16 * j.alto), g;
    function forma(dx, dy) {
      ctx.beginPath();
      ctx.moveTo(x + dx, pico + dy);
      ctx.bezierCurveTo(x + dx - U * 0.07 * e, pico + dy - U * 0.1 * e, x + dx - U * 0.09 * e, pico + dy - U * 0.26 * e, x + dx - U * 0.3 * e, pico + dy - U * 0.44 * e);
      ctx.bezierCurveTo(x + dx - U * 0.42 * e, pico + dy - U * 0.7 * e, x + dx - U * 0.3 * e, pico + dy - U * 0.95 * e, x + dx, pico + dy - U * 0.95 * e);
      ctx.bezierCurveTo(x + dx + U * 0.3 * e, pico + dy - U * 0.95 * e, x + dx + U * 0.42 * e, pico + dy - U * 0.7 * e, x + dx + U * 0.3 * e, pico + dy - U * 0.44 * e);
      ctx.bezierCurveTo(x + dx + U * 0.09 * e, pico + dy - U * 0.26 * e, x + dx + U * 0.07 * e, pico + dy - U * 0.1 * e, x + dx, pico + dy);
      ctx.closePath();
    }
    forma(U * 0.2 * j.alto, U * 0.24 * j.alto); ctx.fillStyle = 'rgba(30,18,8,.14)'; ctx.fill();
    if (j.chorro) {
      ctx.lineCap = 'round'; ctx.strokeStyle = j.cafe ? 'rgba(251,245,236,.75)' : ESPUMA; ctx.lineWidth = U * (j.chorro + 0.015);
      ctx.beginPath(); ctx.moveTo(x, pico); ctx.lineTo(x, y); ctx.stroke();
      disco(ctx, x, y, U * j.chorro * 0.9, ctx.strokeStyle);
    }
    g = ctx.createLinearGradient(x - U * 0.35 * e, 0, x + U * 0.35 * e, 0);
    g.addColorStop(0, '#8b8f94'); g.addColorStop(0.35, '#eef0f2'); g.addColorStop(0.6, '#b9bdc2'); g.addColorStop(1, '#6f7378');
    ctx.save(); ctx.globalAlpha = 0.82; forma(0, 0); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = U * 0.012; ctx.strokeStyle = '#5a5e63'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, pico - U * 0.66 * e, U * 0.21 * e, U * 0.2 * e, 0, 0, TAU); ctx.fillStyle = '#f4ede2'; ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function punzon(ctx, U, q) {
    var x = q.x * U, y = q.y * U;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.72);
    ctx.fillStyle = 'rgba(30,18,8,.18)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(U * 0.9, U * 0.09); ctx.lineTo(U * 0.9, U * 0.16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9cdd2'; ctx.strokeStyle = '#4d5156'; ctx.lineWidth = U * 0.008;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(U * 0.42, -U * 0.028); ctx.lineTo(U * 0.42, U * 0.028); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1d15';
    ctx.beginPath(); ctx.moveTo(U * 0.42, -U * 0.045); ctx.lineTo(U * 0.95, -U * 0.035); ctx.lineTo(U * 0.95, U * 0.035); ctx.lineTo(U * 0.42, U * 0.045); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function flecha(ctx, U, f) {
    var x0 = f[0] * U, y0 = f[1] * U, x1 = f[2] * U, y1 = f[3] * U, a = Math.atan2(y1 - y0, x1 - x0), l = U * 0.12;
    function trazo(c, w) {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.moveTo(x1 - l * Math.cos(a - 0.5), y1 - l * Math.sin(a - 0.5)); ctx.lineTo(x1, y1);
      ctx.lineTo(x1 - l * Math.cos(a + 0.5), y1 - l * Math.sin(a + 0.5)); ctx.stroke();
    }
    trazo(ESPUMA, U * 0.075); trazo(CEREZA, U * 0.04);
  }

  function medidor(ctx, W, alto, textos, color) {
    var x = W * 0.055, y0 = W * 0.3, y1 = W * 0.74, y = mezcla(y1, y0, alto);
    ctx.strokeStyle = color; ctx.globalAlpha = 0.35; ctx.lineWidth = W * 0.008; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.globalAlpha = 1;
    disco(ctx, x, y, W * 0.022, CEREZA);
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.font = '600 ' + Math.max(12, Math.round(W * 0.034)) + 'px "Instrument Sans", system-ui, sans-serif';
    ctx.textBaseline = 'bottom'; ctx.fillText(textos[0], W * 0.008, y0 - W * 0.028);
    ctx.textBaseline = 'top'; ctx.fillText(textos[1], W * 0.008, y1 + W * 0.028);
  }

  function ajustar(cv) {
    var w = cv.clientWidth, d = Math.min(window.devicePixelRatio || 1, 2), px = Math.round(w * d);
    if (!w) return 0;
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    cv.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
    return w;
  }

  /* ---- reading the page data ---- */
  function leerFases(el) {
    var lista = JSON.parse(el.getAttribute('data-fases')), ini = [], dur = [], txt = [], t = 0;
    lista.forEach(function (f) { ini.push(t); dur.push(f.s); txt.push(f.t || ''); t += f.s; });
    return { ini: ini, dur: dur, txt: txt, total: t };
  }
  function escenaDe(el, nombre) {
    return nombre === 'etching' ? etching(leerTrazo(el.getAttribute('data-palabra'))) : ESCENAS[nombre];
  }

  /* ---- player ---- */
  function jugador(el) {
    var nombre = el.getAttribute('data-patron'), esc = escenaDe(el, nombre), fases = leerFases(el);
    var d = function (k) { return el.getAttribute('data-' + k); };
    var lista = d('lista') ? document.getElementById(d('lista')) : null;
    var pasos = lista ? Array.prototype.filter.call(lista.children, function (c) { return c.tagName === 'LI'; }) : [];
    var lentitud = parseFloat(d('velocidad-lenta'));
    function crear(tag, clase, padre) { var n = document.createElement(tag); if (clase) n.className = clase; (padre || el).appendChild(n); return n; }
    var marco = crear('div', 'jugador__marco'), cv = crear('canvas', '', marco);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', d('titulo'));
    var rotulo = crear('p', 'jugador__fase');
    var barraT = crear('input', 'jugador__barra');
    barraT.type = 'range'; barraT.min = '0'; barraT.max = '1000'; barraT.step = '5'; barraT.setAttribute('aria-label', d('barra'));
    var botones = crear('div', 'jugador__botones');
    function boton(texto) { var b = crear('button', 'btn btn--sm btn--ghost', botones); b.type = 'button'; b.textContent = texto; return b; }
    var bPlay = boton(d('seguir')), bRep = boton(d('repetir')), bLento = boton(d('lento'));
    bLento.setAttribute('aria-pressed', 'false');

    var t = reducido.matches ? fases.total : 0, sigue = false, lento = false, visto = false, visible = false, antes = 0, rid = 0, fase = -1;

    function faseDe(s) { var i = fases.ini.length - 1; while (i > 0 && s < fases.ini[i] - 1e-6) i--; return i; }
    function pintar() {
      var W = ajustar(cv); if (!W) return;
      var ctx = cv.getContext('2d'), U = W * 0.375, est = estado(esc, fases, t), info, i = faseDe(t);
      ctx.clearRect(0, 0, W, W);
      ctx.save(); ctx.translate(W * 0.53, W * 0.53);
      info = taza(ctx, U, est);
      espuma(ctx, U, est, info);
      if (est.jarra) jarra(ctx, U, est.jarra);
      if (est.pluma) punzon(ctx, U, est.pluma);
      ctx.restore();
      if (nombre !== 'etching') medidor(ctx, W, est.alto, [d('alto'), d('bajo')], getComputedStyle(el).color);
      if (i !== fase) { fase = i; rotulo.textContent = (i + 1) + '/' + fases.ini.length + '. ' + fases.txt[i]; }
      /* mark the step being drawn; nothing is marked once the drawing is finished */
      pasos.forEach(function (li, k) { li.classList.toggle('es-actual', t < fases.total && k === i - 1); });
      barraT.value = String(Math.round(t / fases.total * 1000));
      barraT.setAttribute('aria-valuetext', fases.txt[i]);
      el.setAttribute('data-t', t.toFixed(2));
    }
    function rotular() { bPlay.textContent = sigue ? d('pausa') : d('seguir'); }
    function paso(ahora) {
      rid = 0;
      if (!sigue || !visible) return;
      var dt = antes ? Math.min((ahora - antes) / 1000, 0.1) : 0; antes = ahora;
      t = Math.min(fases.total, t + dt * (lento ? lentitud : 1));
      if (t >= fases.total) { sigue = false; rotular(); }
      pintar();
      if (sigue) rid = requestAnimationFrame(paso);
    }
    function arrancar() { antes = 0; if (sigue && visible && !rid) rid = requestAnimationFrame(paso); }
    function reproducir() { if (t >= fases.total) t = 0; sigue = true; visto = true; rotular(); pintar(); arrancar(); }
    function parar() { sigue = false; if (rid) cancelAnimationFrame(rid); rid = 0; rotular(); }

    bPlay.addEventListener('click', function () { if (sigue) parar(); else reproducir(); });
    bRep.addEventListener('click', function () { parar(); t = 0; reproducir(); });
    bLento.addEventListener('click', function () { lento = !lento; bLento.setAttribute('aria-pressed', String(lento)); if (lento && !sigue) reproducir(); });
    barraT.addEventListener('input', function () { parar(); visto = true; t = barraT.value / 1000 * fases.total; pintar(); });
    reducido.addEventListener('change', function () { if (reducido.matches) { parar(); t = fases.total; pintar(); } });
    new IntersectionObserver(function (es) {
      visible = es[es.length - 1].isIntersecting;
      if (!visible) { if (rid) cancelAnimationFrame(rid); rid = 0; return; }
      if (!visto && !reducido.matches) reproducir(); else arrancar();
    }, { threshold: 0.35 }).observe(marco);
    new ResizeObserver(pintar).observe(marco);
    window.addEventListener('bt-theme-change', pintar);
    pintar();
  }

  /* ---- still frame of one step, drawn with the same scene ---- */
  function cuadro(fig) {
    var nombre = fig.getAttribute('data-cuadro'), origen = document.querySelector('.jugador[data-patron="' + nombre + '"]');
    if (!origen) return;
    var esc = ESCENAS[nombre], fases = leerFases(origen), f = parseInt(fig.getAttribute('data-fase'), 10);
    var svg = fig.querySelector('svg'), cv = document.createElement('canvas');
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', svg.getAttribute('aria-label'));
    fig.insertBefore(cv, svg); fig.classList.add('con-lienzo');
    function pintar() {
      var W = ajustar(cv); if (!W) return;
      var ctx = cv.getContext('2d'), U = W * 0.43, est = estado(esc, fases, fases.ini[f] + fases.dur[f]), info;
      ctx.clearRect(0, 0, W, W);
      ctx.save(); ctx.translate(W * 0.47, W * 0.48);
      info = taza(ctx, U, est);
      espuma(ctx, U, est, info);
      (esc.flechas[f] || []).forEach(function (a) { flecha(ctx, U, a); });
      ctx.restore();
    }
    new ResizeObserver(pintar).observe(cv);
    pintar();
  }

  /* ---- rendered loops: load near the screen, stop on request and for reduced motion ---- */
  function bucle(v) {
    var fig = v.closest('figure'), fuente = v.querySelector('source'), b = document.createElement('button'), quiere = !reducido.matches, claro = v.getAttribute('poster');
    b.type = 'button'; b.className = 'btn btn--sm btn--ghost';
    function rotular() { b.textContent = fig.getAttribute(quiere ? 'data-pausa' : 'data-seguir'); }
    function oscuro() { return document.documentElement.dataset.theme === 'dark'; }
    function cartel() { var o = v.getAttribute('data-poster-dark'); if (o) v.poster = oscuro() ? o : claro; }
    function pelicula() { return (oscuro() && fuente.getAttribute('data-src-dark')) || fuente.getAttribute('data-src'); }
    function cargar() { if (fuente.getAttribute('src') !== pelicula()) { fuente.setAttribute('src', pelicula()); v.load(); } if (quiere) v.play().catch(function () {}); }
    /* a theme change swaps the film only if one was already loaded, and keeps the moment it was showing */
    function tema() {
      cartel();
      if (!fuente.getAttribute('src') || fuente.getAttribute('src') === pelicula()) return;
      var t = v.currentTime, corria = !v.paused;
      fuente.setAttribute('src', pelicula()); v.load();
      v.addEventListener('loadedmetadata', function () { v.currentTime = t; if (corria && quiere) v.play().catch(function () {}); }, { once: true });
    }
    if (!quiere) v.removeAttribute('autoplay');
    b.addEventListener('click', function () { quiere = !quiere; rotular(); if (quiere) cargar(); else v.pause(); });
    v.insertAdjacentElement('afterend', b);
    window.addEventListener('bt-theme-change', tema); cartel(); rotular();
    new IntersectionObserver(function (es) {
      if (es[es.length - 1].isIntersecting) { if (quiere) cargar(); } else v.pause();
    }, { rootMargin: '200px' }).observe(v);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.jugador[data-patron]'), jugador);
  Array.prototype.forEach.call(document.querySelectorAll('figure[data-cuadro]'), cuadro);
  Array.prototype.forEach.call(document.querySelectorAll('video.bucle'), bucle);

  /* for the checks only: draw one scene at time t into a new canvas */
  window.btTutoriales = {
    cuadroEn: function (el, t, W) {
      var nombre = el.getAttribute('data-patron'), esc = escenaDe(el, nombre), fases = leerFases(el), cv = document.createElement('canvas');
      cv.width = cv.height = W;
      var ctx = cv.getContext('2d'), U = W * 0.375, est = estado(esc, fases, t), info;
      ctx.translate(W * 0.53, W * 0.53);
      info = taza(ctx, U, est); espuma(ctx, U, est, info);
      if (est.jarra) jarra(ctx, U, est.jarra);
      if (est.pluma) punzon(ctx, U, est.pluma);
      return cv;
    }
  };
})();
