/* GPU fireworks: every spark is one instanced quad whose place, heat and size are computed in the
   vertex shader from the clock, so any moment can be drawn directly. Then bloom, then the lit water.
   Units: 1 = height of the sky, y down, x from a fraction of the card width. No dependencies. */

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 q;
layout(location=1) in vec4 a0; // fx, ox, oy, t0
layout(location=2) in vec4 a1; // vx, vy, drag, gravity
layout(location=3) in vec4 a2; // emission age (-1: the star itself), life, size, seed
layout(location=4) in vec4 a3; // rgb, kind: 0 trail, 1 star, 2 flash, 3 smoke, 4 year, 5 cooling thread
uniform float t, asp, tall, px, tEnd;
out vec2 uv; out vec3 col; flat out float kind;
float h(float n){ return fract(sin(n * 91.17) * 43758.55); }
void main(){
  float age = t - a0.w, te = max(a2.x, 0.), d = age - te, k = a1.z, g = a1.w, s = a2.w;
  kind = a3.w; uv = q; col = vec3(0.); gl_Position = vec4(2., 2., 0., 1.);
  if (d < 0. || d > a2.y) return;
  float a = a2.x < 0. ? age : a2.x, e = exp(-k * a);
  vec2 p = a1.xy * (1. - e) + vec2(0., g * (a - (1. - e) / k));
  vec2 v = a1.xy * k * e + vec2(0., g * (1. - e));
  float life = d / a2.y, len = 1., wid = 1., b = 1.;
  vec3 c = a3.rgb;
  float fl = .5 + .5 * sin(t * (13. + 11. * h(s)) + s * 40.);
  if (kind < .5 || kind > 4.5) {            // sparks shed by a star: they hang, sink and cool
    p += v * .05 * (1. - exp(-4. * d)) + vec2((h(s + 2.) - .5) * .012 * d, g * .16 * d);
    vec3 hot = vec3(1., .93, .78), red = vec3(.62, .13, .04);
    c = mix(hot, c, smoothstep(0., .22, life)); c = mix(c, red, smoothstep(.5, 1., life));
    b = pow(1. - life, 1.25) * (.35 + .65 * fl) * (kind > 4.5 ? 1.5 : 1.05);
    len = 2.5; wid = .62;
  } else if (kind < 1.5) {                  // burning star
    b = (1. - smoothstep(.62, 1., life)) * (life > .45 ? .45 + .9 * fl : 1.25);
    c = mix(c, vec3(1.), kind > 1.1 ? .06 : .45); len = wid = 1.9;
  } else if (kind < 2.5) { b = pow(1. - life, 2.); len = wid = 1.; v = vec2(1., 0.); }
  else if (kind < 3.5) { b = sin(3.1416 * sqrt(life)) * (1. - life); len = wid = .5 + life; v = vec2(1., 0.); }
  else {                                    // sparks that settle into the digits of the year
    float u = 1. - pow(1. - clamp(d / (1.1 + h(s) * .9), 0., 1.), 3.);
    p = a1.xy * (1. - u) + vec2(0., .05 * sin(3.1416 * u));
    float o = clamp((t - tEnd - h(s + 5.) * .5) / 1.1, 0., 1.);
    p.y += o * o * .3; b = 1.9 * (1. - o) * (.66 + .34 * fl) * (.35 + .65 * u); v = vec2(1., 0.); len = wid = 1.;
    c = mix(c, vec3(1.), .25 * fl);
  }
  float size = a2.z; vec2 dir = length(v) > 1e-5 ? normalize(v) : vec2(1., 0.);
  if (kind > .5 && kind < 1.5) dir = vec2(1., 0.);
  vec2 off = dir * q.x * max(size * len, px) + vec2(-dir.y, dir.x) * q.y * max(size * wid, px);
  vec2 w = vec2(a0.x * asp + a0.y, a0.z) + p + off;
  col = c * b; gl_Position = vec4(w.x / asp * 2. - 1., 1. - w.y / tall * 2., 0., 1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; in vec3 col; flat in float kind; out vec4 o;
void main(){
  float r = dot(uv, uv), m;
  if (kind > .5 && kind < 2.5) {
    float spike = exp(-abs(uv.y) * 26.) * exp(-abs(uv.x) * 3.6) + exp(-abs(uv.x) * 26.) * exp(-abs(uv.y) * 3.6);
    m = exp(-r * (kind < 1.5 ? 13. : 22.)) * 1.5 + spike * .5;
    m *= smoothstep(1., .5, max(abs(uv.x), abs(uv.y)));
  } else if (kind > 2.5 && kind < 3.5) m = exp(-r * 3.5) * smoothstep(1., .3, r);
  else m = exp(-r * 3.2) * smoothstep(1., .55, r);
  o = vec4(col * m, 1.);
}`;
const QUAD = `#version 300 es
layout(location=0) in vec2 q; out vec2 uv; void main(){ uv = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`;
const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 d;
void main(){ vec3 c = texture(a, uv).rgb * .1964; 
  c += (texture(a, uv + d * 1.41).rgb + texture(a, uv - d * 1.41).rgb) * .2969;
  c += (texture(a, uv + d * 3.29).rgb + texture(a, uv - d * 3.29).rgb) * .0945;
  c += (texture(a, uv + d * 5.18).rgb + texture(a, uv - d * 5.18).rgb) * .0104; o = vec4(c, 1.); }`;
const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a, b, c; uniform float sky;
void main(){ if (uv.y < sky) { o = vec4(0., 0., 0., 1.); return; }
  vec3 x = texture(a, uv).rgb * 1.25 + texture(b, uv).rgb * .95 + texture(c, uv).rgb * .8;
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5;
  o = vec4(1. - exp(-x * 1.25) + n / 255., 1.); }`;
/* glints on the water take their light from the blurred sky above them */
const WVS = `#version 300 es
precision highp float; layout(location=0) in vec2 q; layout(location=1) in vec4 w; // x, depth, seed, length
uniform float t, sky, asp; uniform sampler2D c; out vec3 col; out vec2 uv;
void main(){ uv = q; vec3 l = vec3(0.);
  float x = w.x + sin(t * 1.3 + w.z * 50.) * .004;
  for (int i = 0; i < 6; i++) l += texture(c, vec2(x + (fract(w.z * float(i + 3) * 7.3) - .5) * .07, mix(sky, 1., (float(i) + .5) / 6.))).rgb;
  float f = .5 + .5 * sin(t * (2. + 3. * w.z) + w.z * 90.);
  l = 1. - exp(-l * (.75 - .3 * w.y));
  col = l * (.18 + .82 * f * f) + vec3(.028, .034, .042) * f;
  float y = sky * (1. - w.y);
  gl_Position = vec4(vec2(x, y) * 2. - 1. + q * vec2(w.w, .0042 + .002 * w.y), 0., 1.); }`;
const WFS = `#version 300 es
precision highp float; in vec2 uv; in vec3 col; out vec4 o;
void main(){ o = vec4(col * smoothstep(1., .3, abs(uv.x)) * smoothstep(1., .2, abs(uv.y)), 1.); }`;

const hex = (s) => [1, 3, 5].map((i) => Math.pow(parseInt(s.slice(i, i + 2), 16) / 255, 1.6));

/* All the sparks of the show, as one flat list. */
function compose({ asp, shells, yearDots, yearAt, rand, lite }) {
  const out = [], R = rand(77), n = (v) => Math.round(v * (lite ? .6 : 1));
  const add = (...a) => { for (const v of a) out.push(v); };
  const ball = () => { const z = R() * 2 - 1, a = R() * 6.2832, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, Math.sin(a) * q]; };
  const place = (v, k, g, a) => { const e = 1 - Math.exp(-k * a); return [v[0] * e, v[1] * e + g * (a - e / k)]; };

  function rise(fx, y, at) { /* the climbing shell sheds embers until it slows and breaks */
    const T = 1.25, N = n(130), sway = (u) => Math.sin(u * 8) * .004;
    for (let i = 0; i < N; i++) {
      const u = i / N, Y = 1 - (1 - y) * (1 - (1 - u) * (1 - u));
      add(fx, sway(u) + (R() - .5) * .003, Y, at - T + u * T, (R() - .5) * .012, .02 * R(), 2, .1, 0, .22 + R() * .35, .0042, R(), 1, .62, .26, 0);
      if (i % 2 === 0) add(fx, sway(u), Y, at - T + u * T, 0, -.004, 2, .01, -1, .075, .009, R(), 1, .86, .6, 1);
    }
  }
  for (const s of shells) {
    const { x, y, at, r } = s, tint = hex(s.tint), big = s.big, k = big ? 1.15 : 1.7, g = big ? .085 : .1;
    rise(x, y, at);
    add(x, 0, y, at, 0, 0, 1, 0, -1, .34, r * (big ? .62 : .6), 0, .8, .74, .62, 2);
    for (let i = 0; i < (big ? 16 : 7); i++) { const b = ball(); add(x, 0, y, at + .1 + R() * .4, b[0] * r * .8, b[1] * r * .8, 1.2, .02, -1, 3.2 + R() * 2, r * (.45 + R() * .3), R(), tint[0] * .035, tint[1] * .032, tint[2] * .03, 3); }
    /* main sphere: stars with long dashed trails */
    const N = n(s.stars), M = big ? 24 : 15, stars = [];
    for (let i = 0; i < N; i++) {
      const d = ball(), f = r * (.93 + R() * .12), v = [d[0] * f, d[1] * f], life = (big ? 2.7 : 1.7) + R() * .7;
      stars.push({ v, life });
      add(x, 0, y, at, v[0], v[1], k, g, -1, life, .0072 + R() * .003, R(), 1, .93, .8, 1);
      for (let j = 0; j < M; j++) {
        const te = Math.pow((j + R() * .7) / M, 1.25) * life;
        add(x, 0, y, at, v[0], v[1], k, g, te, (big ? .9 : .55) + R() * (big ? 1.7 : .9), .0043 + R() * .0016, R(), ...tint, 0);
      }
    }
    /* coloured flowers inside */
    const P = s.pistils || 0;
    for (let i = 0; i < P; i++) {
      const d = ball(), o = [d[0] * r * .5, d[1] * r * .5], c = hex(s.colors[i % s.colors.length]), t0 = at + .42 + R() * .75;
      for (let j = 0, J = n(46); j < J; j++) {
        const b = ball(), f = r * (.15 + R() * .03);
        add(x, o[0], y + o[1], t0, b[0] * f, b[1] * f, 1.7, .05, -1, 1.5 + R() * .7, .0068, R(), c[0] * .95, c[1] * .95, c[2] * .95, 1.2);
      }
    }
    /* crackle: silver blooms where stars burn out */
    for (let i = 0; i < n(s.crackle || 0); i++) {
      const st = stars[Math.floor(R() * stars.length)], a = (big ? 1.5 : 1) + Math.pow(R(), 1.3) * (big ? 2.4 : .9), o = place(st.v, k, g, a), z = r * (.12 + R() * .1);
      add(x, o[0], y + o[1], at + a, 0, 0, 1, 0, -1, .3, z * .55, R(), .9, .9, .95, 2);
      for (let j = 0, J = n(30); j < J; j++) {
        const b = ball(), v = [b[0] * z, b[1] * z];
        for (let m = 0; m < 4; m++) add(x, o[0], y + o[1], at + a, v[0], v[1], 3.4, .06, .03 + m * .11 + R() * .05, .3 + R() * .5, .0034, R(), .95, .88, .75, 0);
      }
    }
    /* the willow: heavy threads that fall, whitest at the tip and red where they cool */
    for (let i = 0; i < n(s.willow || 0); i++) {
      const d = ball(), f = r * (.45 + R() * .6), v = [d[0] * f, d[1] * f * .8], t0 = at + 1, G = .105 + R() * .045, L = 4.8 + R() * 1.9, J = 52;
      add(x, 0, y, t0, v[0], v[1], 1.2, G, -1, L, .007, R(), 1, .95, .86, 1);
      for (let j = 0; j < J; j++) add(x, 0, y, t0, v[0], v[1], 1.2, G, .7 + (L - .7) * (j + R() * .6) / J, 1.3 + R() * 1.5, .0038, R(), 1, .6, .2, 5);
    }
    /* loose glitter that keeps winking on the way down */
    for (let i = 0; i < n(s.glitter || 0); i++) {
      const d = ball(), f = r * Math.sqrt(R()) * 1.02;
      add(x, 0, y, at + .9 + R() * 1.6, d[0] * f, d[1] * f, 2.4, .1 + R() * .05, -1, 1.6 + R() * 3, .0035 + R() * .0025, R(), 1, .74, .36, 1);
    }
  }
  for (const d of yearDots.list) add(.5, d[0], d[1], yearAt + R() * .5, (R() - .5) * asp * .55, -.15 + (R() - .5) * .8, 1, 0, -1, 60, yearDots.r, R(), ...hex(yearDots.color), 4);
  return new Float32Array(out);
}

export function createSparks(opts) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const hdr = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
  const prog = (v, f) => {
    const p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  };
  const P = prog(VS, FS), B = prog(QUAD, BLUR), F = prog(QUAD, FINAL), G = prog(WVS, WFS);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vao = (buf, count) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    if (buf) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < count; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, count * 16, i * 16); gl.vertexAttribDivisor(i + 1, 1); } }
    return v;
  };
  const sparkBuf = gl.createBuffer(), glintBuf = gl.createBuffer();
  const vS = vao(sparkBuf, 4), vG = vao(glintBuf, 1), vQ = vao(null, 0);
  let N = 0, K = 0, w = 0, h = 0, asp = 1, tall = 1.25, fb = [];

  function target(W, H) {
    const tex = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, f, W, H };
  }
  /* W, H: card in CSS pixels; S: sky height; scale: device pixels per CSS pixel */
  function size(W, H, S, scale) {
    w = canvas.width = Math.round(W * scale); h = canvas.height = Math.round(H * scale); asp = W / S; tall = H / S;
    for (const b of fb) { gl.deleteTexture(b.tex); gl.deleteFramebuffer(b.f); }
    const q = (n) => [Math.max(4, Math.round(w / n)), Math.max(4, Math.round(h / n))];
    fb = [target(w, h), target(...q(3)), target(...q(3)), target(...q(10)), target(...q(10))];
  }
  function fill(show) {
    const data = compose({ asp, ...show }); N = data.length / 16;
    gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const r = show.rand(9), g = []; K = Math.round(Math.min(3600, 1500 * asp));
    for (let i = 0; i < K; i++) { const d = Math.pow(r(), .85); g.push(r(), d, r(), (.004 + r() * .007) * (1 + d) * 2.2 / asp); }
    gl.bindBuffer(gl.ARRAY_BUFFER, glintBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
  }
  const tex = (i, t, loc) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, i); };
  const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.W : w, t ? t.H : h); };
  function blur(src, dst, x, y) { into(dst); gl.uniform2f(B.u.d, x / src.W, y / src.H); tex(0, src.tex, B.u.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function render(t, tEnd) {
    const sky = 1 - 1 / tall;
    into(fb[0]); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.p); gl.bindVertexArray(vS);
    gl.uniform1f(P.u.t, t); gl.uniform1f(P.u.asp, asp); gl.uniform1f(P.u.tall, tall); gl.uniform1f(P.u.px, .85 * tall / h * 1.0); gl.uniform1f(P.u.tEnd, tEnd);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
    gl.disable(gl.BLEND); gl.useProgram(B.p); gl.bindVertexArray(vQ);
    blur(fb[0], fb[1], 1.5, 0); blur(fb[1], fb[2], 0, 1); blur(fb[2], fb[1], 1, 0); blur(fb[1], fb[2], 0, 1);
    blur(fb[2], fb[3], 1.6, 0); blur(fb[3], fb[4], 0, 1.4); blur(fb[4], fb[3], 1.4, 0); blur(fb[3], fb[4], 0, 1.4);
    into(null); gl.useProgram(F.p); tex(0, fb[0].tex, F.u.a); tex(1, fb[2].tex, F.u.b); tex(2, fb[4].tex, F.u.c); gl.uniform1f(F.u.sky, sky); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.useProgram(G.p); gl.bindVertexArray(vG); tex(0, fb[4].tex, G.u.c); gl.uniform1f(G.u.t, t); gl.uniform1f(G.u.sky, sky);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, K);
  }
  return { canvas, size, fill, render, count: () => N, lost: () => gl.isContextLost(), free: () => { const e = gl.getExtension("WEBGL_lose_context"); if (e) e.loseContext(); } };
}
