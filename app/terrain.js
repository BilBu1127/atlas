// ATLAS 지형 엔진 — 산업 = 봉우리. 높이는 수급 긴장도(티어), 색은 온도. 외부 라이브러리 없이 WebGL2로 그린다.
const HEIGHT = { HEAT: .46, WARM: .25, NEUTRAL: .11, COLD: -.09, FROZEN: -.13 };
const TEMP = { HEAT: 1, WARM: .62, NEUTRAL: .32, COLD: 0, FROZEN: 0 };
const W = 4.3, D = 2.5, NX = 260, NZ = 152, SIG = .125;

const VS = `#version 300 es
in vec3 p;in vec3 n;in vec3 a;uniform mat4 M;out vec3 vP,vN,vA;
void main(){vP=p;vN=n;vA=a;gl_Position=M*vec4(p,1.);}`;
const FS = `#version 300 es
precision highp float;in vec3 vP,vN,vA;out vec4 o;
uniform vec3 land,deep,hot,warm,cold,ink,bg,eye;uniform float night,time;uniform vec4 focus;
float line(float f,float px){float w=fwidth(f);return 1.-smoothstep(px*w*.5,px*w*.5+w,abs(fract(f-.5)-.5));}
void main(){
  vec3 N=normalize(vN),L=normalize(vec3(-.55,.62,-.45));
  float dif=max(dot(N,L),0.),sh=vA.z;
  float h=vP.y,t=vA.x,k=vA.y;
  vec3 tint=t<.32?mix(cold,land,smoothstep(.02,.3,t)):t<.62?mix(land,warm,smoothstep(.34,.62,t)):mix(warm,hot,smoothstep(.62,.95,t));
  float amt=clamp(k,0.,1.)*mix(.62,.78,night);
  amt*=t>.32?smoothstep(.02,.34,h):.8;
  vec3 c=mix(mix(deep,land,smoothstep(-.12,.1,h)),tint,amt);
  float lit=mix(mix(.62,1.06,dif)*mix(.72,1.,sh),mix(.34,1.25,dif)*mix(.5,1.,sh),night);
  c*=lit;
  c+=hot*night*smoothstep(.22,.5,h)*smoothstep(.6,1.,t)*.55;
  float m=line(h*34.,1.),M5=line(h*6.8,1.6);
  vec3 lc=mix(ink,mix(ink,tint,.75),night);
  c=mix(c,lc,m*mix(.13,.2,night)+M5*mix(.2,.3,night));
  if(focus.w>0.){float d=distance(vP.xz,focus.xy);float r=abs(d-focus.z*fract(time*.35));c=mix(c,hot,focus.w*(1.-smoothstep(.0,.014,r))*(1.-fract(time*.35))*.9);}
  vec2 q=vP.xz/vec2(${(W / 2).toFixed(2)},${(D / 2).toFixed(2)});
  float edge=1.-smoothstep(.72,1.,pow(pow(abs(q.x),3.)+pow(abs(q.y),3.),.3333));
  float fog=smoothstep(3.6,6.6,distance(eye,vP));
  o=vec4(mix(c,bg,fog*.55),1.)*edge;
}`;
const AV = `#version 300 es
in vec3 p;in vec3 q;in vec2 s;in vec4 c;uniform mat4 M;uniform vec2 res;out vec2 vS;out vec4 vC;
void main(){vec4 a=M*vec4(p,1.),b=M*vec4(q,1.);vec2 d=normalize((b.xy/b.w-a.xy/a.w)*res+1e-5);
a.xy+=vec2(-d.y,d.x)*s.y/res*a.w*2.;vS=s;vC=c;gl_Position=a;}`;
const AF = `#version 300 es
precision highp float;in vec2 vS;in vec4 vC;uniform float time;out vec4 o;
void main(){float d=fract(vS.x*2.-time*.45);float pulse=smoothstep(.0,.35,d)*smoothstep(1.,.86,d);
float a=vC.a*(.28+.72*pulse)*smoothstep(0.,.06,vS.x)*smoothstep(1.,.94,vS.x);o=vec4(vC.rgb*a,a);}`;

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

/** 관계가 있는 산업끼리 가깝게 놓는 결정적 배치. 같은 데이터면 항상 같은 지도가 나온다. */
export function layout(inds, edges, chains) {
  const P = {}, ids = inds.map(i => i.id);
  chains.forEach((c, r) => c.cells.forEach((cell, col) => cell.forEach((id, k) => {
    P[id] = [(col - 1.5) * .92 + (k % 2 ? .16 : -.16) + (hash(r, k + col) - .5) * .2, (r - (chains.length - 1) / 2) * .3 + (k - (cell.length - 1) / 2) * .13];
  })));
  ids.forEach((id, n) => P[id] ??= [Math.cos(n) * 1.2, Math.sin(n) * .7]);
  const E = edges.filter(e => P[e.from] && P[e.to]);
  for (let it = 0; it < 420; it++) {
    const a = 1 - it / 420;
    for (const e of E) { const p = P[e.from], q = P[e.to], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, f = (d - .42) * .006 * a; p[0] += dx / d * f; p[1] += dy / d * f; q[0] -= dx / d * f; q[1] -= dy / d * f; }
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const p = P[ids[i]], q = P[ids[j]], dx = (q[0] - p[0]) * .82, dy = q[1] - p[1], d = Math.hypot(dx, dy) || .01;
      if (d < .3) { const f = (.3 - d) * .5; p[0] -= dx / d * f; q[0] += dx / d * f; p[1] -= dy / d * f; q[1] += dy / d * f; }
    }
    for (const id of ids) { const p = P[id]; p[0] = Math.max(-1.78, Math.min(1.78, p[0])); p[1] = Math.max(-.98, Math.min(.98, p[1])); }
  }
  return P;
}

const hits = (a, u) => a[0] < u[2] && a[2] > u[0] && a[1] < u[3] && a[3] > u[1];
export class Terrain {
  constructor(canvas, host, opt = {}) {
    Object.assign(this, { canvas, host, opt, sel: null, arcs: null, t0: performance.now(), dead: false, visible: true });
    this.cam = { yaw: -.32, pitch: .72, dist: 3.5, x: 0, z: .05, ...opt.cam };
    this.goal = { ...this.cam };
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) { this.failed = true; return; }
    this.prog = this.link(VS, FS); this.aprog = this.link(AV, AF);
    gl.enable(gl.DEPTH_TEST);
    this.ro = new ResizeObserver(() => this.wake()); this.ro.observe(canvas);
    this.io = new IntersectionObserver(e => { this.visible = e[0].isIntersecting; this.wake(); }); this.io.observe(canvas);
    this.bind();
  }
  link(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); return p;
  }
  u(p, n) { return this.gl.getUniformLocation(p, n); }

  data(inds, pos) {
    this.inds = inds; this.pos = pos;
    if (this.failed) return this;
    const pts = inds.map(i => ({ x: pos[i.id][0], z: pos[i.id][1], h: HEIGHT[i.tier] + ({ UP: .035, DOWN: -.03 }[i.now?.pulse] || 0), t: TEMP[i.tier] }));
    const H = new Float32Array(NX * NZ), A = new Float32Array(NX * NZ * 3);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = (i / (NX - 1) - .5) * W, z = (j / (NZ - 1) - .5) * D, o = j * NX + i;
      let h = 0, w = 0, t = 0;
      for (const p of pts) { const d = ((p.x - x) ** 2 + (p.z - z) ** 2) / (SIG * SIG); if (d > 14) continue; const g = Math.exp(-d * .5), s = Math.exp(-Math.sqrt(d) * 1.9); h += p.h * (g * .55 + s * .45); w += g; t += g * p.t; }
      const n = noise(x * 3 + 9, z * 3 + 4) * .5 + noise(x * 7, z * 7) * .3 + noise(x * 17, z * 17) * .2;
      H[o] = h + (n - .42) * (.07 + Math.max(0, h) * .3);
      A[o * 3] = w > .001 ? t / w : .32; A[o * 3 + 1] = Math.min(1, w * 1.5);
    }
    const at = (i, j) => H[Math.max(0, Math.min(NZ - 1, j)) * NX + Math.max(0, Math.min(NX - 1, i))];
    this.h = (x, z) => at(Math.round((x / W + .5) * (NX - 1)), Math.round((z / D + .5) * (NZ - 1)));
    const V = new Float32Array(NX * NZ * 9), sx = W / (NX - 1), sz = D / (NZ - 1);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const o = j * NX + i, n = unit([(at(i - 1, j) - at(i + 1, j)) / (2 * sx), 1, (at(i, j - 1) - at(i, j + 1)) / (2 * sz)]);
      let s = 1; for (let k = 1; k < 26; k++) s = Math.min(s, 1 - Math.max(0, Math.min(1, (at(Math.round(i - k * 1.1), Math.round(j - k * .9)) - (H[o] + k * .0165)) * 14)));
      V.set([(i / (NX - 1) - .5) * W, H[o], (j / (NZ - 1) - .5) * D, ...n, A[o * 3], A[o * 3 + 1], s], o * 9);
    }
    const I = new Uint32Array((NX - 1) * (NZ - 1) * 6); let c = 0;
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const o = j * NX + i; I.set([o, o + NX, o + 1, o + 1, o + NX, o + NX + 1], c); c += 6; }
    const gl = this.gl; this.n = c; this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW);
    ['p', 'n', 'a'].forEach((k, q) => { const l = gl.getAttribLocation(this.prog, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, q * 12); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.top = Object.fromEntries(inds.map(i => { const [x, z] = pos[i.id]; return [i.id, [x, Math.max(this.h(x, z), -.05) + .012, z]]; }));
    this.labels(); document.fonts?.ready.then(() => { this.tags.forEach(t => t.w = 0); this.wake(); }); this.wake(); return this;
  }
  labels() {
    this.host.replaceChildren();
    const order = { HEAT: 0, WARM: 1, NEUTRAL: 2, COLD: 1.5, FROZEN: 3 };
    this.tags = [...this.inds].sort((a, b) => order[a.tier] - order[b.tier]).map(i => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'peak'; b.dataset.tier = i.tier; b.dataset.id = i.id;
      const n = document.createElement('span'); n.textContent = i.short || i.name; b.append(n);
      if (i.now && i.now.pulse !== 'FLAT') { const m = document.createElement('i'); m.dataset.p = i.now.pulse; m.textContent = i.now.pulse === 'UP' ? '▲' : '▼'; n.append(m); }
      b.onclick = e => { e.stopPropagation(); this.opt.pick?.(i.id); };
      b.onpointerenter = () => this.opt.hover?.(i.id); b.onpointerleave = () => this.opt.hover?.(null);
      this.host.append(b); return { id: i.id, el: b, w: 0 };
    });
  }
  /** edges: [{from,to,color,w,a}] 산업 id 또는 {x,y,z} */
  setArcs(edges) {
    if (this.failed) return; const gl = this.gl, S = 30, V = [];
    const P = k => typeof k === 'string' ? this.top[k] : k;
    for (const e of edges) {
      const a = P(e.from), b = P(e.to); if (!a || !b) continue;
      const d = Math.hypot(a[0] - b[0], a[2] - b[2]), m = Math.max(a[1], b[1]) + .1 + d * .26, c = [...hex(e.color), e.a ?? .9];
      const at = t => { const u = 1 - t; return [a[0] * u + b[0] * t, a[1] * u * u + 2 * m * u * t + b[1] * t * t, a[2] * u + b[2] * t]; };
      for (let s = 0; s < S; s++) { const p = at(s / S), q = at((s + 1) / S), n = at((s + 2) / S), v = (p, q, t, w) => V.push(...p, ...q, t, w, ...c); const w = e.w || 2;
        v(p, q, s / S, w); v(p, q, s / S, -w); v(q, n, (s + 1) / S, w); v(q, n, (s + 1) / S, w); v(p, q, s / S, -w); v(q, n, (s + 1) / S, -w); }
    }
    if (this.arcs) { gl.deleteBuffer(this.arcs.b); gl.deleteVertexArray(this.arcs.v); }
    if (!V.length) { this.arcs = null; return this.wake(); }
    const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
    [['p', 3, 0], ['q', 3, 12], ['s', 2, 24], ['c', 4, 32]].forEach(([k, n, o]) => { const l = gl.getAttribLocation(this.aprog, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, o); });
    gl.bindVertexArray(null); this.arcs = { v, b, n: V.length / 12 }; this.wake();
  }
  select(id, near) { this.sel = id; this.near = near; this.wake(); }
  fly(id, dist = 1.9) { const p = this.pos[id]; if (p) Object.assign(this.goal, { x: p[0], z: p[1], dist, pitch: .8 }); this.wake(); }
  home() { Object.assign(this.goal, { yaw: -.32, pitch: .72, dist: 3.5, x: 0, z: .05 }, this.opt.cam); this.wake(); }
  zoom(f) { this.goal.dist = Math.max(1.1, Math.min(5, this.goal.dist * f)); this.wake(); }
  colors(c) { this.pal = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v])); this.wake(); }

  bind() {
    const el = this.opt.surface || this.canvas, pts = new Map(); let moved = 0, pinch = 0;
    if (!this.opt.interactive) return;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); moved = 0; });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      const g = this.goal, k = g.dist / 900;
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(pinch / d); pinch = d; }
      if (pts.size === 2 || e.shiftKey || e.buttons === 2) { const c = Math.cos(g.yaw), s = Math.sin(g.yaw); g.x -= (dx * c - dy * s) * k; g.z -= (dy * c + dx * s) * k; }
      else { g.yaw -= dx * .005; g.pitch = Math.max(.28, Math.min(1.45, g.pitch + dy * .004)); }
      g.x = Math.max(-1.9, Math.min(1.9, g.x)); g.z = Math.max(-1.1, Math.min(1.1, g.z)); this.wake();
    });
    const up = e => { if (pts.delete(e.pointerId) && moved < 6 && e.type === 'pointerup') this.opt.pick?.(this.nearest(e)); pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
  }
  nearest(e) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, m = 34;
    for (const id in this.top) { const s = this.project(this.top[id]); const d = Math.hypot(s[0] - x, s[1] - y); if (s[2] > 0 && d < m) { m = d; b = id; } } return b;
  }
  project(p) { const m = this.M, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * this.cw, (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * this.ch, w]; }

  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(t => this.frame(t)); }
  frame(now) {
    this.raf = 0; if (this.dead || !this.visible || !this.pal || !this.vao || document.hidden) return;
    const { gl, canvas: cv, cam, goal } = this, dpr = Math.min(devicePixelRatio || 1, 2);
    const cw = this.cw = cv.clientWidth, ch = this.ch = cv.clientHeight; if (!cw || !ch) return;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const dt = Math.min(.05, (now - (this.last || now)) / 1000); this.last = now;
    if (this.opt.drift && !this.still) goal.yaw = (this.opt.cam?.yaw ?? -.32) + Math.sin((now - this.t0) / 14000) * .2;
    let far = 0; for (const k in cam) { const d = goal[k] - cam[k]; far += Math.abs(d); cam[k] += this.still ? d : d * (1 - Math.exp(-dt * 5)); }
    const asp = cw / ch, dist = cam.dist * Math.max(1, (this.opt.fit ?? 1.5) / asp), cp = Math.cos(cam.pitch);
    const tgt = [cam.x, .05, cam.z], eye = [tgt[0] + Math.sin(cam.yaw) * cp * dist, tgt[1] + Math.sin(cam.pitch) * dist, tgt[2] + Math.cos(cam.yaw) * cp * dist];
    const z = unit(sub(eye, tgt)), x = unit(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan(.36), n = .05, r = 20;
    const [ox, oy] = this.opt.offset?.(cw) || [0, 0];
    const Pm = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -ox, -oy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]);
    this.M = mul(Pm, new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]));
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const time = this.still ? 1 : (now - this.t0) / 1000, p = this.prog;
    gl.useProgram(p); gl.uniformMatrix4fv(this.u(p, 'M'), false, this.M);
    for (const k of ['land', 'deep', 'hot', 'warm', 'cold', 'ink', 'bg']) gl.uniform3fv(this.u(p, k), this.pal[k]);
    gl.uniform3fv(this.u(p, 'eye'), eye); gl.uniform1f(this.u(p, 'night'), this.pal.night); gl.uniform1f(this.u(p, 'time'), time);
    const s = this.sel && this.pos[this.sel]; gl.uniform4f(this.u(p, 'focus'), s ? s[0] : 0, s ? s[1] : 0, .34, s ? 1 : 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_INT, 0);
    if (this.arcs) { const q = this.aprog; gl.useProgram(q); gl.uniformMatrix4fv(this.u(q, 'M'), false, this.M); gl.uniform2f(this.u(q, 'res'), cv.width, cv.height); gl.uniform1f(this.u(q, 'time'), time); gl.depthMask(false); gl.bindVertexArray(this.arcs.v); gl.drawArrays(gl.TRIANGLES, 0, this.arcs.n); gl.depthMask(true); }
    gl.bindVertexArray(null); this.place();
    if (!this.still && (far > .002 || this.opt.drift || this.arcs || this.sel)) this.wake(); else if (far > .002) this.wake();
  }
  place() {
    const used = [], pad = this.opt.avoid?.() || [], near = this.near;
    const tags = this.sel ? [...this.tags].sort((a, b) => (b.id === this.sel) - (a.id === this.sel) || (near?.has(b.id) || 0) - (near?.has(a.id) || 0)) : this.tags;
    for (const t of tags) {
      t.w ||= t.el.firstChild.offsetWidth; const [x, y, w] = this.project(this.top[t.id]), l = 20;
      const b = [x - t.w / 2 - 1, y - l - 25, x + t.w / 2 + 1, y - l], pin = [x - 4, y - l, x + 4, y + 4];
      const on = w > 0 && b[0] > 0 && b[2] < this.cw && b[1] > 0 && y < this.ch && !(near && t.id !== this.sel && !near.has(t.id)) && ![...used, ...pad].some(u => hits(b, u) || hits(pin, u));
      if (on) used.push(b, pin);
      t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; t.el.classList.toggle('off', !on); t.el.tabIndex = on ? 0 : -1; t.el.classList.toggle('sel', t.id === this.sel);
    }
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.io?.disconnect(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.host.replaceChildren(); }
}
