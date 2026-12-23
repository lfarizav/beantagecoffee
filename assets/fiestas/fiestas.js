/* Holiday fireworks card, 1 December to 6 January, once per browser session.
   The pages load this file only inside that window (see the small inline gate in each home).
   - The year is computed from the visitor's date: nothing to edit each year.
   - The whole scene is one pure function of time, draw(t), on a 2D canvas. No dependencies.
   - No sound. Closes itself after 8 s of real time, or with the button, a click outside,
     the first scroll or the first key.
   - prefers-reduced-motion: one still frame for 5 s, no animation.
   - ?navidad=1 shows it on any date; ?navidad=2027-12-20 simulates that date.
   The same file is used by beanters.com (tema "telco") and beantagecoffee.com (tema "cafe"). */

const KEY = "fiestas";
const cfg = window.__fiestas || {};
const cafe = cfg.tema === "cafe";
const param = new URLSearchParams(location.search).get("navidad");
const en = document.documentElement.lang === "en";
const END = 7.7;          // the clock ends the show
const LIMIT = 7800;       // ms: a timer closes it on slow devices; with the fade it is gone by 8.5 s

const THEME = cafe ? {
  sky: ["#040203", "#0d0607", "#25120f"], ridge: ["#170c0b", "#0f0707"], build: "#060303",
  window: "#f0b45c", water: "#080405", text: "#f8efe0", font: '"Fraunces", Georgia, serif',
  year: "#ffd98a", colors: ["#ffcf7a", "#e8574a", "#fff0d2", "#9fc48c", "#f39a4d"],
} : {
  sky: ["#010309", "#040b16", "#0a1d30"], ridge: ["#071524", "#040d17"], build: "#02060b",
  window: "#ffd58a", water: "#02060c", text: "#f2f7fc", font: '"Instrument Sans", system-ui, sans-serif',
  year: "#8ff0ff", colors: ["#00d9ff", "#ffc65c", "#f4fbff", "#7f9dff", "#ff8f6b"],
};

/* ---------- date and words ---------- */
function today() {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(param || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date();
}
/* From July on we greet the coming year; until June, the current one. */
export function greeting(d, english) {
  const month = d.getMonth(), year = d.getFullYear() + (month >= 6 ? 1 : 0);
  const xmas = month === 11 && d.getDate() <= 25;
  const line = english ? (xmas ? "Merry Christmas and Happy" : "Happy")
    : (xmas ? "Feliz Navidad y próspero" : "Feliz");
  return { line, year: String(year) };
}

/* ---------- helpers ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const C = THEME.colors;

/* The show on the GPU (sparks.js): one great golden shell, then smaller ones beside the year. */
const TINT = cafe ? { a: "#ff5a45", b: "#ffd27a", in: ["#ff3f3a", "#ffb02e", "#7fd06a", "#ff5f9a", "#fff0d2"] }
  : { a: "#45c8ff", b: "#ffd27a", in: ["#ff3f6a", "#39d6ff", "#5b7dff", "#a85bff", "#3ee6a0", "#ffc13d"] };
const GOLD = "#ffb347";
function showShells(asp) {
  const wide = asp > 1.6, big = Math.min(.5, asp * .46), side = Math.min(.27, asp * .2), L = wide ? .15 : .2, R = 1 - L;
  /* on a narrow card they burst above and below the year, never over it */
  const small = (x, y, at, tint, colors) => ({ x, y: wide ? y : y < .31 ? .26 : .75, at, r: wide ? side : Math.min(side, .15), tint, stars: 170, pistils: 3, crackle: 7, willow: 0, glitter: 40, colors });
  return [
    { x: .5, y: .43, at: 1.5, r: big, big: true, tint: GOLD, stars: 400, pistils: 14, crackle: 74, willow: 125, glitter: 520, colors: TINT.in },
    small(L, .33, 4.3, TINT.a, [TINT.b]), small(R, .29, 4.9, TINT.b, TINT.in),
    small(L + .03, .27, 5.6, TINT.b, TINT.in), small(R - .02, .35, 6.3, TINT.a, [TINT.b]),
  ];
}

/* Without WebGL2 a plain 2D version is drawn instead.
   x in card widths, y and r in sky heights, at = burst time in seconds.
   Bursts are at least 0.45 s apart, so there are never more than three flashes a second. */
const SHELLS = [
  { at: 1.5, x: .50, y: .40, r: .52, n: 150, c: 0, kind: "flower" },
  { at: 2.2, x: .24, y: .34, r: .34, n: 90, c: 1, kind: "flower" },
  { at: 2.8, x: .76, y: .30, r: .36, n: 90, c: 2, kind: "flower" },
  { at: 4.3, x: .14, y: .28, r: .34, n: 90, c: 1, kind: "willow" },
  { at: 4.9, x: .86, y: .32, r: .34, n: 80, c: 4, kind: "willow" },
  { at: 5.6, x: .12, y: .34, r: .30, n: 80, c: 0, kind: "flower" },
  { at: 6.3, x: .89, y: .30, r: .30, n: 80, c: 1, kind: "flower" },
].map((s, i) => {
  const r = rng(101 + i * 37), p = [];
  for (let k = 0; k < s.n; k++) {
    /* directions on a sphere, seen from the front */
    const z = r() * 2 - 1, a = r() * Math.PI * 2, q = Math.sqrt(1 - z * z), v = .86 + r() * .14;
    p.push([Math.cos(a) * q * v, Math.sin(a) * q * v, r()]);
  }
  return { ...s, p };
});
const YEAR_AT = 3.6, YEAR_GPU = 3.5, YEAR_OUT = 7;

/* ---------- scene ---------- */
function makeScene(canvas, words, sparks) {
  const ctx = canvas.getContext("2d");
  const sky = document.createElement("canvas"), sx = sky.getContext("2d");
  const land = document.createElement("canvas"), lx = land.getContext("2d");
  let W = 0, H = 0, S = 0, dpr = 1, dots = [], stars = [], sharp = 1;

  function layout() {
    const box = canvas.getBoundingClientRect();
    /* the card opens with a transform, so take its layout size */
    W = canvas.offsetWidth || box.width; H = canvas.offsetHeight || box.height; S = Math.round(H * .8);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const [c, h] of [[canvas, H], [sky, S], [land, S]]) { c.width = Math.round(W * dpr); c.height = Math.round(h * dpr); }
    for (const c of [ctx, sx, lx]) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = rng(7);
    stars = Array.from({ length: Math.round(W / 9) }, () => [r() * W, r() * S * .7, .4 + r() * .7, r() * 6.28]);
    drawLand(); yearDots();
    if (sparks) {
      sparks.size(W, H, S, dpr * sharp);
      sparks.fill({ shells: showShells(W / S), rand: rng, yearAt: YEAR_GPU, lite: W < 600,
        yearDots: { list: dots.map((d) => [(d[0] - W / 2) / S, d[1] / S]), r: dots.r * 1.25 / S, color: THEME.year } });
    }
  }

  function drawLand() {
    lx.clearRect(0, 0, W, S);
    const r = rng(cafe ? 23 : 11);
    const ridge = (base, amp, color, k) => {
      lx.fillStyle = color; lx.beginPath(); lx.moveTo(0, S);
      for (let x = 0; x <= W + 4; x += 4) {
        const u = x / Math.max(W, 700) * 6.28;
        lx.lineTo(x, S * base - S * amp * (.5 + .3 * Math.sin(u * 1.3 + k) + .2 * Math.sin(u * 3.1 + k * 2) + .05 * Math.sin(u * 9 + k)));
      }
      lx.lineTo(W, S); lx.fill();
    };
    ridge(.97, .19, THEME.ridge[0], cafe ? .6 : 2.2);
    ridge(1, .12, THEME.ridge[1], cafe ? 2.4 : 4.4);
    const lamp = (x, y, w, h) => { lx.globalAlpha = .45 + r() * .5; lx.fillStyle = THEME.window; lx.fillRect(x, y, w, h); lx.globalAlpha = 1; };
    const low = cafe ? 1 : .55; /* a low line of houses or buildings, the props stand in front */
    let x = -6;
    while (x < W) {
      const w = cafe ? 18 + r() * 18 : 14 + r() * 24, h = S * (cafe ? .035 + r() * .03 : (.05 + r() * r() * .22) * low);
      lx.fillStyle = THEME.build; lx.fillRect(x, S - h, w, h);
      if (cafe) { lx.beginPath(); lx.moveTo(x - 3, S - h); lx.lineTo(x + w / 2, S - h - 7 - r() * 3); lx.lineTo(x + w + 3, S - h); lx.fill(); }
      if (cafe) { for (let i = 5; i < w - 6; i += 9) if (r() > .35) lamp(x + i, S - h * .65, 3, 3.6); }
      else for (let yy = S - h + 5; yy < S - 4; yy += 7) for (let i = 4; i < w - 4; i += 6) if (r() > .62) lamp(x + i, yy, 2.2, 3);
      x += w + r() * (cafe ? 9 : 5);
    }
    if (cafe) coffeeProps(lx); else telcoProps(lx);
  }

  /* Props are drawn in units of U, one hundredth of the scene, from a base point on the shore. */
  const U = () => Math.min(S, W * .56) / 100;
  function at(c, x, y, fn) { c.save(); c.translate(x, y); c.scale(U(), U()); fn(c); c.restore(); }
  const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  const spot = {
    mast: () => [W * .1, S], cloud: () => [W * (W > 600 ? .22 : .3), S - 30 * U()], racks: () => [W * (W > 600 ? .22 : .3), S], robot: () => [W * .86, S],
    cup: () => [W * .84, S], v60: () => [W * .15, S],
  };

  function telcoProps(c) {
    const body = "#13304b", rim = "#6fb7d6", dark = "#081625";
    at(c, ...spot.mast(), () => { /* lattice tower with sector antennas */
      c.strokeStyle = "#4f87a6"; c.lineWidth = 1; c.beginPath();
      c.moveTo(-8, 0); c.lineTo(0, -58); c.lineTo(8, 0);
      for (let i = 0; i < 7; i++) { const p = 8 * (1 - i / 7), q = 8 * (1 - (i + 1) / 7), k = i % 2 ? 1 : -1; c.moveTo(-p * k, -58 * i / 7); c.lineTo(q * k, -58 * (i + 1) / 7); }
      c.stroke(); c.fillStyle = "#cfe6f2";
      c.fillRect(-5.5, -59, 2.4, 9); c.fillRect(3.1, -59, 2.4, 9); c.fillRect(-1.1, -61, 2.2, 9);
    });
    at(c, ...spot.racks(), () => { /* three server racks under the cloud */
      c.lineWidth = .7;
      for (let i = -1; i <= 1; i++) {
        c.fillStyle = dark; c.strokeStyle = rim; c.beginPath(); c.roundRect(i * 11 - 4.8, -19, 9.6, 19, 1.2); c.fill(); c.stroke();
        c.fillStyle = body; for (let k = 0; k < 4; k++) c.fillRect(i * 11 - 3.6, -17 + k * 4.2, 7.2, 2.8);
      }
    });
    at(c, ...spot.cloud(), () => {
      c.fillStyle = "#0f2a42"; c.strokeStyle = rim; c.lineWidth = .9; c.beginPath();
      c.moveTo(-13, 5); c.bezierCurveTo(-21, 5, -20, -6, -12, -5.5); c.bezierCurveTo(-11, -15, 3, -16, 5, -8);
      c.bezierCurveTo(12, -12, 18, -5, 14.5, -1.5); c.bezierCurveTo(19, 1, 17, 5, 12, 5); c.closePath(); c.fill(); c.stroke();
    });
    at(c, ...spot.robot(), () => { /* robot looking up at the show */
      c.fillStyle = body; c.strokeStyle = rim; c.lineWidth = .9; c.lineJoin = "round";
      const box = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); c.stroke(); };
      box(-6.5, -9, 4.4, 9, 1.6); box(2.1, -9, 4.4, 9, 1.6); box(-9, -26, 18, 18, 4.5);
      c.lineWidth = 3.4; c.lineCap = "round"; c.strokeStyle = rim; c.beginPath(); c.moveTo(-10.5, -22); c.lineTo(-15, -13); c.moveTo(10.5, -22); c.lineTo(16, -32); c.stroke();
      c.strokeStyle = body; c.lineWidth = 2; c.stroke(); c.strokeStyle = rim; c.lineWidth = .9;
      c.save(); c.translate(0, -27); c.rotate(-.13); box(-10, -15, 20, 14, 5); c.fillStyle = "#05101c"; box(-7.6, -12.6, 15.2, 8.6, 3.6);
      c.beginPath(); c.moveTo(0, -15); c.lineTo(0, -19); c.stroke(); c.restore();
    });
  }

  function coffeeProps(c) {
    const cream = "#f1dfc4", shade = "#cfae86", ink = "#3a1d14";
    at(c, ...spot.cup(), () => { /* cup and saucer */
      c.fillStyle = shade; c.beginPath(); c.ellipse(0, -2.2, 21, 2.6, 0, 0, 7); c.fill();
      c.strokeStyle = cream; c.lineWidth = 2.6; c.beginPath(); c.ellipse(15, -15, 6, 5.6, 0, 0, 7); c.stroke();
      const g = c.createLinearGradient(-15, 0, 15, 0); g.addColorStop(0, cream); g.addColorStop(.6, cream); g.addColorStop(1, shade);
      c.fillStyle = g; c.beginPath(); c.moveTo(-15, -23); c.bezierCurveTo(-15, -8, -9, -3, -5, -3); c.lineTo(5, -3); c.bezierCurveTo(9, -3, 15, -8, 15, -23); c.fill();
      c.fillStyle = "#fbf0dc"; c.beginPath(); c.ellipse(0, -23, 15, 3.2, 0, 0, 7); c.fill();
      c.fillStyle = ink; c.beginPath(); c.ellipse(0, -22.7, 13, 2.4, 0, 0, 7); c.fill();
      /* a coffee bean on the cup */
      c.save(); c.translate(0, -12.5); c.rotate(.5); c.fillStyle = "#a8322a"; c.beginPath(); c.ellipse(0, 0, 3.3, 4.7, 0, 0, 7); c.fill();
      c.strokeStyle = cream; c.lineWidth = .8; c.beginPath(); c.moveTo(0, -4.4); c.bezierCurveTo(2, -1.5, -2, 1.5, 0, 4.4); c.stroke(); c.restore();
    });
    at(c, ...spot.v60(), () => { /* V60 dripper on its glass server */
      c.fillStyle = "rgba(241,223,196,.16)"; c.strokeStyle = cream; c.lineWidth = .8;
      poly(c, [[-5, -21], [5, -21], [6.5, -17], [12, -3], [10.5, 0], [-10.5, 0], [-12, -3], [-6.5, -17]]); c.fill(); c.stroke();
      c.fillStyle = "#5a2a18"; poly(c, [[-9.2, -10], [9.2, -10], [11.4, -3], [10, -.7], [-10, -.7], [-11.4, -3]]); c.fill();
      c.strokeStyle = cream; c.lineWidth = 1.8; c.beginPath(); c.moveTo(8, -17); c.bezierCurveTo(19, -18, 18, -5, 12, -5); c.stroke();
      c.fillStyle = shade; c.fillRect(-9, -23.4, 18, 2.4);
      c.fillStyle = cream; poly(c, [[-14, -40], [14, -40], [4, -23.4], [-4, -23.4]]); c.fill();
      c.strokeStyle = shade; c.lineWidth = .7; c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 5, -39); c.lineTo(i * 1.6, -24); } c.stroke();
      c.fillStyle = "#fbf0dc"; c.beginPath(); c.ellipse(0, -40, 14, 2, 0, 0, 7); c.fill();
      c.fillStyle = ink; c.beginPath(); c.ellipse(0, -39.8, 11.6, 1.3, 0, 0, 7); c.fill();
    });
    at(c, 0, 0, () => { /* coffee branch with cherries, from the top left corner */
      c.strokeStyle = "#6b4630"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-2, 5); c.quadraticCurveTo(20, 7, 42, 19); c.stroke();
      const leaf = (x, y, a, l) => {
        c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = "#4f7348"; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * .5, -l * .32, l, 0); c.quadraticCurveTo(l * .5, l * .32, 0, 0); c.fill();
        c.strokeStyle = "#86a878"; c.lineWidth = .5; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * .9, 0); c.stroke(); c.restore();
      };
      leaf(8, 5.6, 1.25, 17); leaf(10, 5.8, -.5, 13); leaf(22, 8.6, 1.35, 17); leaf(25, 9.6, -.35, 14); leaf(34, 14, 1.4, 14); leaf(41, 18.6, .5, 14);
      for (const p of [[14, 8.6], [17.4, 9.6], [15.6, 11.8], [28, 13.4], [31.2, 15], [28.8, 16.6], [38, 19.6]]) {
        c.fillStyle = "#c93a31"; c.beginPath(); c.arc(p[0], p[1], 2.1, 0, 7); c.fill();
        c.fillStyle = "rgba(255,235,215,.75)"; c.beginPath(); c.arc(p[0] - .7, p[1] - .7, .55, 0, 7); c.fill();
      }
    });
  }

  /* moving parts of the props */
  function live(t) {
    const u = U();
    if (cafe) { /* steam, and the drip of the V60 */
      const [cx, cy] = spot.cup();
      sx.fillStyle = "#fff1dc"; /* each wisp is a stack of thin slices, so nothing overlaps into beads */
      for (let k = -1; k <= 1; k++) for (let i = 0; i < 28 * u; i++) {
        const q = i / (28 * u), w = (1.3 + 1.5 * Math.sin(Math.PI * q)) * u;
        const X = cx + (k * 5 + Math.sin(q * 5 - t * 1.6 + k * 1.7) * (1 + q * 3)) * u;
        sx.globalAlpha = .3 * Math.sin(Math.PI * q); sx.fillRect(X - w / 2, cy - 26 * u - i, w, 1);
      }
      const [vx, vy] = spot.v60(), d = (t * 1.4) % 1;
      sx.globalAlpha = .9; sx.fillStyle = "#c98a52"; sx.fillRect(vx - .5 * u, vy - (21 - d * d * 11) * u, u, 1.8 * u);
      sx.globalAlpha = 1; return;
    }
    const [mx, my] = spot.mast(), [kx, ky] = spot.cloud(), [rx] = spot.racks(), [bx, by] = spot.robot();
    const drones = [
      [W * (.27 + .045 * Math.sin(t * .5)), S * (.3 + .03 * Math.sin(t * 1.1)), 1],
      [W * (.77 + .05 * Math.sin(t * .42 + 2)), S * (.36 + .035 * Math.sin(t * .9 + 1)), 1.15],
    ];
    const top = [mx, my - 57 * u];
    /* links with travelling packets: tower, cloud, drones */
    const link = (a, b, k) => {
      sx.strokeStyle = "#00d9ff"; sx.globalAlpha = .28; sx.lineWidth = 1; sx.setLineDash([3, 5]);
      sx.beginPath(); sx.moveTo(...a); sx.lineTo(...b); sx.stroke(); sx.setLineDash([]);
      const q = (t * .45 + k) % 1; sx.globalAlpha = .95; sx.fillStyle = "#c9f7ff";
      sx.beginPath(); sx.arc(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, 1.7, 0, 7); sx.fill();
    };
    link(top, drones[0], 0); link(top, [kx - 8 * u, ky - 8 * u], .4); link([kx + 12 * u, ky - 8 * u], drones[1], .7);
    /* radio waves */
    sx.strokeStyle = "#00d9ff"; sx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const q = (t * .5 + i / 3) % 1; sx.globalAlpha = .6 * (1 - q);
      for (const a of [0, Math.PI]) { sx.beginPath(); sx.arc(top[0], top[1], (4 + q * 15) * u, a - .55, a + .55); sx.stroke(); }
    }
    /* neural network inside the cloud */
    const n = [[-9, -1], [-9, 2.6], [-1.5, -7], [-1.5, -1.6], [-1.5, 2.8], [7, -3.4], [7, 1.4]].map((p) => [kx + p[0] * u, ky + p[1] * u]);
    sx.lineWidth = .8; sx.strokeStyle = "#9be9ff"; sx.globalAlpha = .4; sx.beginPath();
    for (const i of [0, 1]) for (const j of [2, 3, 4]) { sx.moveTo(...n[i]); sx.lineTo(...n[j]); }
    for (const i of [2, 3, 4]) for (const j of [5, 6]) { sx.moveTo(...n[i]); sx.lineTo(...n[j]); }
    sx.stroke(); sx.fillStyle = "#e6fbff";
    n.forEach((p, i) => { sx.globalAlpha = .6 + .4 * Math.sin(t * 2.2 - i * .8); sx.beginPath(); sx.arc(p[0], p[1], 1.15 * u, 0, 7); sx.fill(); });
    /* rack lights, slow and out of step */
    for (let i = -1; i <= 1; i++) for (let k = 0; k < 4; k++) {
      sx.fillStyle = (i + k) % 3 ? "#57f0b0" : "#ffc65c"; sx.globalAlpha = .55 + .4 * Math.sin(t * 2 + i * 2.1 + k * 1.3);
      sx.fillRect(rx + (i * 11 + 1.6) * u, my - (16.2 - k * 4.2) * u, 1.3 * u, 1.3 * u);
    }
    /* robot: eyes and antenna light */
    const blink = t % 4.2 > 4.05 ? .15 : 1;
    sx.save(); sx.translate(bx, by - 27 * u); sx.rotate(-.13); sx.scale(u, u); sx.globalAlpha = 1; sx.fillStyle = "#4be6ff";
    for (const e of [-3.4, 3.4]) { sx.beginPath(); sx.ellipse(e, -8.6, 1.5, 1.9 * blink, 0, 0, 7); sx.fill(); }
    sx.fillStyle = "#ffc65c"; sx.beginPath(); sx.arc(0, -19.6, 1.4, 0, 7); sx.fill(); sx.restore();
    /* drones */
    for (const [dx, dy, z] of drones) {
      sx.save(); sx.translate(dx, dy); sx.rotate(.06 * Math.sin(t)); sx.scale(u * z, u * z); sx.globalAlpha = 1;
      sx.strokeStyle = "#b9d9e8"; sx.lineWidth = 1.1; sx.beginPath(); sx.moveTo(-9, -2.4); sx.lineTo(9, -2.4); sx.moveTo(-3, 2); sx.lineTo(-4.5, 5); sx.moveTo(3, 2); sx.lineTo(4.5, 5); sx.stroke();
      sx.fillStyle = "#dcecf4"; sx.beginPath(); sx.roundRect(-4.4, -3.4, 8.8, 5.6, 2.2); sx.fill();
      sx.fillStyle = "#0b1c31"; sx.beginPath(); sx.arc(0, .2, 1.4, 0, 7); sx.fill();
      sx.globalAlpha = .55; sx.fillStyle = "#dcecf4";
      for (const e of [-9, 9]) { sx.beginPath(); sx.ellipse(e, -4.2, 3.4 + 1.4 * Math.sin(t * 31 + e), .6, 0, 0, 7); sx.fill(); }
      sx.globalAlpha = .6 + .4 * Math.sin(t * 3 + z * 9); sx.fillStyle = "#ff6b5e"; sx.beginPath(); sx.arc(-9, -1, .9, 0, 7); sx.fill();
      sx.fillStyle = "#57f0b0"; sx.beginPath(); sx.arc(9, -1, .9, 0, 7); sx.fill(); sx.restore();
    }
    sx.globalAlpha = 1;
  }

  /* Sparks that settle into the digits: sample the glyphs of the computed year. */
  function yearDots() {
    const size = Math.min(S * .46, W * .27), pad = 8;
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    const font = `700 ${size}px ${THEME.font}`;
    g.font = font;
    const w = Math.ceil(g.measureText(words.year).width) + pad * 2, h = Math.ceil(size * 1.1);
    c.width = w; c.height = h; g.font = font; g.textBaseline = "middle"; g.fillText(words.year, pad, h / 2);
    const d = g.getImageData(0, 0, w, h).data, step = Math.max(2.6, size / 34), r = rng(5);
    dots = [];
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step)
      if (d[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 130) dots.push([W / 2 - w / 2 + x, S * .52 - h / 2 + y, r(), r() * 6.28]);
    dots.r = step * .36;
  }

  function glow(x, y, r, color, a) {
    if (a <= 0) return;
    const g = sx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
    sx.globalAlpha = a; sx.fillStyle = g; sx.fillRect(x - r, y - r, r * 2, r * 2); sx.globalAlpha = 1;
  }
  function fuse(t, at, x, y, color) {
    const T = 1.15, u = (t - at + T) / T;
    if (u <= 0 || u >= 1) return;
    const pos = (v) => [x + Math.sin(v * 9) * 1.6, S - (S - y) * (1 - (1 - v) * (1 - v))];
    sx.strokeStyle = color; sx.lineWidth = 1.7;
    for (let i = 0; i < 10; i++) {
      const a = pos(Math.max(0, u - i * .016)), b = pos(Math.max(0, u - (i + 1) * .016));
      sx.globalAlpha = (1 - i / 10) * .9; sx.beginPath(); sx.moveTo(...a); sx.lineTo(...b); sx.stroke();
    }
    sx.globalAlpha = 1; const p = pos(u); glow(p[0], p[1], 9, color, .8);
  }
  function shell(t, s) {
    const X = s.x * W, Y = s.y * S, color = C[s.c], willow = s.kind === "willow";
    fuse(t, s.at, X, Y, "#ffe2ac");
    const age = t - s.at, life = willow ? 3.4 : 2.3;
    if (age < 0 || age > life) return;
    const R = Math.min(s.r * S, W * .42), k = willow ? 1.9 : 2.5, g = S * (willow ? .2 : .1);
    const spread = (a) => R * (1 - Math.exp(-k * a)), fall = (a) => g * (a - (1 - Math.exp(-k * a)) / k);
    glow(X, Y, R * 1.5, color, .3 * Math.exp(-age * 3.2));
    const fade = Math.pow(1 - age / life, 1.3), seg = willow ? 9 : 5, dt = willow ? .075 : .045;
    sx.lineCap = "round"; sx.strokeStyle = color;
    for (let i = 0; i < seg; i++) {
      const a = Math.max(0, age - i * dt), b = Math.max(0, age - (i + 1) * dt);
      if (a === 0) break;
      const ra = spread(a), rb = spread(b), fa = fall(a), fb = fall(b);
      sx.globalAlpha = fade * (1 - i / seg) * .85; sx.lineWidth = 1.9 - i * .14;
      sx.beginPath();
      for (const p of s.p) { sx.moveTo(X + p[0] * ra, Y + p[1] * ra + fa); sx.lineTo(X + p[0] * rb, Y + p[1] * rb + fb); }
      sx.stroke();
    }
    /* bright heads that twinkle near the end, each at its own pace */
    const ra = spread(age), fa = fall(age); sx.fillStyle = "#fffaf0";
    for (const p of s.p) {
      sx.globalAlpha = fade * (age > life * .5 ? .45 + .4 * Math.sin(age * 9 + p[2] * 40) : .9);
      sx.fillRect(X + p[0] * ra - .9, Y + p[1] * ra + fa - .9, 1.8, 1.8);
    }
    sx.globalAlpha = 1;
  }
  function year(t) {
    const cx = W / 2, cy = S * .5;
    fuse(t, YEAR_AT, cx, cy, THEME.year);
    const age = t - YEAR_AT;
    if (age < 0) return;
    const out = clamp((t - YEAR_OUT) / 1.4);
    glow(cx, cy, S * .7, THEME.year, .26 * Math.exp(-age * 2.4) + .1 * smooth(age / 1.5) * (1 - out));
    for (const pass of [0, 1]) {
      sx.fillStyle = pass ? "#ffffff" : THEME.year;
      for (const d of dots) {
        const u = 1 - Math.pow(1 - clamp(age / (1 + d[2] * .6)), 3);
        const x = cx + (d[0] - cx) * u, y = cy + (d[1] - cy) * u + Math.sin(u * Math.PI) * (d[2] - .7) * S * .2 + out * out * S * .3 * d[2];
        const tw = .8 + .2 * Math.sin(t * 3 + d[3]);
        sx.globalAlpha = tw * (1 - out) * (pass ? .75 : .85);
        const r = pass ? dots.r * .5 : dots.r * 1.15;
        sx.beginPath(); sx.arc(x, y, r, 0, 6.2832); sx.fill();
      }
    }
    sx.globalAlpha = 1;
  }

  function draw(t) {
    sx.globalCompositeOperation = "source-over";
    const g = sx.createLinearGradient(0, 0, 0, S);
    THEME.sky.forEach((c, i) => g.addColorStop(i / 2, c));
    sx.fillStyle = g; sx.fillRect(0, 0, W, S);
    sx.fillStyle = "#fff";
    for (const s of stars) { sx.globalAlpha = .3 + .25 * Math.sin(t * 1.3 + s[3]); sx.fillRect(s[0], s[1], s[2], s[2]); }
    sx.globalAlpha = 1;
    if (sparks) {
      sparks.render(t, YEAR_OUT); const k = sparks.canvas;
      sx.globalCompositeOperation = "lighter"; sx.drawImage(k, 0, 0, k.width, k.height * S / H, 0, 0, W, S);
      sx.globalCompositeOperation = "source-over";
    }
    sx.drawImage(land, 0, 0, W, S);
    live(t);
    sx.globalCompositeOperation = "lighter";
    if (!sparks) { for (const s of SHELLS) shell(t, s); year(t); }
    sx.globalCompositeOperation = "source-over";

    ctx.drawImage(sky, 0, 0, W, S);
    /* water: the sky mirrored in thin rippling strips */
    const wh = H - S; ctx.fillStyle = THEME.water; ctx.fillRect(0, S, W, wh);
    for (let y = 0; y < wh; y += 2) {
      const q = y / wh, src = S - (y + 2) * (S / wh) * .92, sh = Math.min(6, S / wh * 2);
      const dx = Math.sin(y * .55 + t * 2.1) * (1 + q * 5) + Math.sin(y * .21 - t * 1.3) * q * 4;
      ctx.globalAlpha = (sparks ? .4 : .62) * (1 - q * .55);
      ctx.drawImage(sky, 0, Math.max(0, src) * dpr, W * dpr, sh * dpr, dx, S + y, W, 2);
    }
    ctx.globalAlpha = 1;
    if (sparks) {
      const k = sparks.canvas, y0 = k.height * S / H;
      ctx.globalCompositeOperation = "lighter"; ctx.drawImage(k, 0, y0, k.width, k.height - y0, 0, S, W, wh);
      ctx.globalCompositeOperation = "source-over";
    }
  }
  return { layout, draw, soften: () => { sharp = .6; layout(); } };
}

/* ---------- card ---------- */
const CSS = `
.fst{position:fixed;z-index:60;left:50%;top:50%;width:min(1120px,calc(100vw - 28px));
height:min(66vh,580px,128vw);min-height:230px;border-radius:22px;overflow:hidden;background:${THEME.sky[0]};color:${THEME.text};
box-shadow:0 2px 8px rgba(0,0,0,.2),0 24px 60px rgba(0,0,0,.34);opacity:0;transform:translate(-50%,-47%) scale(.97);
transition:opacity .55s ease,transform .7s cubic-bezier(.25,1,.5,1)}
.fst.is-on{opacity:1;transform:translate(-50%,-50%)}
.fst-dim{position:fixed;inset:0;z-index:59;background:rgba(6,8,14,.55);opacity:0;transition:opacity .55s ease}
.fst-dim.is-on{opacity:1}
.fst canvas{display:block;width:100%;height:100%}
.fst p{position:absolute;inset:clamp(14px,6%,26px) 60px auto;margin:0;max-width:none;text-align:center;color:inherit;
font:600 clamp(19px,3vw,36px)/1.15 ${THEME.font};letter-spacing:-.015em;text-wrap:balance;text-shadow:0 1px 14px rgba(0,0,0,.65)}
.fst p{opacity:0;transition:opacity 1.2s ease}.fst p.is-on{opacity:1}
.fst p span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.fst button{position:absolute;top:10px;right:10px;width:44px;height:44px;padding:0;border:0;border-radius:50%;cursor:pointer;
background:rgba(0,0,0,.42);color:inherit;display:grid;place-items:center}
.fst button:hover{background:rgba(0,0,0,.65)}
.fst button:focus-visible{outline:2px solid ${THEME.year};outline-offset:2px}
.fst svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
@media (prefers-reduced-motion:reduce){.fst,.fst.is-on,.fst-dim{transition:none;transform:none}.fst,.fst.is-on{transform:translate(-50%,-50%)}}
@media print{.fst,.fst-dim{display:none}}`;

async function show() {
  try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const words = greeting(today(), en);
  const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
  const card = document.createElement("aside");
  card.className = "fst"; card.setAttribute("aria-label", en ? "Season's greetings" : "Saludo de fin de año");
  const canvas = document.createElement("canvas"); canvas.setAttribute("aria-hidden", "true");
  const text = document.createElement("p"); text.textContent = words.line + (en ? " " : " año ");
  if (en) text.textContent = words.line + " New Year ";
  const y = document.createElement("span"); y.textContent = words.year; text.append(y);
  const close = document.createElement("button"); close.type = "button";
  close.setAttribute("aria-label", en ? "Close the greeting" : "Cerrar el saludo");
  close.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2 2 10"/></svg>';
  card.append(canvas, text, close);
  const dim = document.createElement("div"); dim.className = "fst-dim"; dim.setAttribute("aria-hidden", "true");
  const opener = document.activeElement;
  document.body.append(dim, card);
  try { await Promise.race([document.fonts.load(`700 80px ${THEME.font}`, words.year), new Promise((r) => setTimeout(r, 700))]); } catch (e) {}

  let sparks = null;
  try { sparks = (await import("./sparks.js?v=20261221b")).createSparks(); } catch (e) { sparks = null; }
  const scene = makeScene(canvas, words, sparks);
  let t = still ? 6.4 : 0, slow = 0, frames = 0, last = 0, raf = 0, held = false, done = false, timer = 0, start = 0, softened = false;
  const render = () => scene.draw(t);
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? (now - last) / 1000 : 0; last = now;
    /* real time, not frame time: a slow device sees fewer frames, not a longer show */
    if (!held) t = (performance.now() - start) / 1000;
    /* slow device: after a second or so of heavy frames, draw the sparks at a lower resolution, once */
    if (sparks && !softened) { slow += dt; if (++frames >= 8 && slow > 1 && slow / frames > .033) { softened = true; scene.soften(); } }
    text.classList.toggle("is-on", t > YEAR_GPU + .2);
    render();
    if (t >= END) finish();
  };
  function finish() {
    if (done) return; done = true;
    clearTimeout(timer); removeEventListener("resize", resize); document.removeEventListener("keydown", finish);
    for (const e of SCROLL) removeEventListener(e, finish);
    cancelAnimationFrame(raf); /* no more heavy frames while it fades */
    if (card.contains(document.activeElement)) { /* give the focus back, without scrolling */
      document.activeElement.blur(); if (opener && opener !== document.body) opener.focus({ preventScroll: true });
    }
    card.classList.remove("is-on"); dim.classList.remove("is-on");
    setTimeout(() => { if (sparks) sparks.free(); card.remove(); dim.remove(); style.remove(); over(); }, still ? 0 : 600);
  }
  const resize = () => { scene.layout(); render(); };
  /* The visitor moves on: the first scroll or key closes the card. */
  const SCROLL = ["wheel", "touchmove", "scroll"];
  close.addEventListener("click", finish); dim.addEventListener("click", finish); addEventListener("resize", resize); document.addEventListener("keydown", finish);
  for (const e of SCROLL) addEventListener(e, finish, { passive: true });
  scene.layout(); render();
  requestAnimationFrame(() => { card.classList.add("is-on"); dim.classList.add("is-on"); });
  if (still) text.classList.add("is-on");
  close.focus({ preventScroll: true }); /* keyboard and screen readers meet the way out first */
  start = performance.now();
  timer = setTimeout(finish, still ? 5000 : LIMIT);
  if (!still) raf = requestAnimationFrame(frame);
  /* Test hook: freeze the clock on a moment for screenshots (the 8 s timer is dropped). */
  window.__fiestasCard = { finish, time: () => t, hold: (v) => { clearTimeout(timer); t = v; held = true; render(); }, resume: () => { start = performance.now() - t * 1000; held = false; } };
}

/* It is the first thing the visitor sees. The robot of beanters.com waits for this signal. */
function over() { cfg.done = true; window.dispatchEvent(new Event("fiestas:end")); }

let seen = false; try { seen = sessionStorage.getItem(KEY) === "1"; } catch (e) {}
if (seen && !param) over(); else show().catch(over);
