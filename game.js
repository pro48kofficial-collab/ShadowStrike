'use strict';
(function () {
const $ = id => document.getElementById(id);
const GOAL = 100, EYE = 1.6, R = 0.35, H = 1.8;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255);

/* ---------- матриці ---------- */
const M = {
  id: () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3]; return o; },
  t: (x,y,z) => [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1],
  s: (x,y,z) => [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1],
  rx: a => { const c=Math.cos(a), s=Math.sin(a); return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]; },
  ry: a => { const c=Math.cos(a), s=Math.sin(a); return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]; },
  rz: a => { const c=Math.cos(a), s=Math.sin(a); return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]; },
  persp(fov, asp, n, f) { const t = 1/Math.tan(fov/2); return [t/asp,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]; },
  chain(...m) { return m.reduce((a, b) => M.mul(a, b)); }
};

/* ---------- карта (власне планування) ---------- */
const solids = [], decor = [];
const WHITE='#d9d6cc', ORANGE='#d99125', GREY='#8f9296', WOOD='#a9611f', METAL='#a4a8ab';
function box(list, x1, y1, z1, x2, y2, z2, col, kind) { list.push({a:[x1,y1,z1], b:[x2,y2,z2], c:hex(col), k:kind}); }
function wall(x1, z1, x2, z2, h) { // двоколірна цегляна стіна
  box(solids, x1,0,z1, x2,Math.min(h,1.5),z2, ORANGE, 1);
  if (h > 1.5) box(solids, x1,1.5,z1, x2,h,z2, WHITE, 1);
}
function crate(x, z, y, s, col) { box(solids, x-s/2,y,z-s/2, x+s/2,y+s,z+s/2, col, 2); }
// зовнішні стіни
wall(-25,-19,25,-18,5); wall(-25,18,25,19,5); wall(-25,-18,-24,18,5); wall(24,-18,25,18,5);
for (const m of [-1, 1]) {
  const W = (x1,z1,x2,z2,h) => wall(Math.min(m*x1,m*x2), z1, Math.max(m*x1,m*x2), z2, h);
  W(16,-4,17,4,2.2);          // укриття біля спавну
  W(11,-13,14,-11.8,1.2);     // низькі стінки
  W(11,11.8,14,13,1.2);
  W(10,-3,11.2,2,1.2);
  W(20,9,24,10,3);
  W(19,-11,20,-8,2);
}
// два центральні блоки з проходом між ними
wall(-7,-10,7,-2.4,4.2); wall(-7,2.4,7,10,4.2);
// ящики
for (const [x,z] of [[-8,4],[8,-4],[-3,14],[3,-14],[-18,-14],[18,14],[-13,5],[13,-6]]) crate(x,z,0,1.2,METAL);
for (const [x,z] of [[-8,5.2],[8,-5.2],[0,13.5],[0,-13.5]]) crate(x,z,0,1.2,WOOD);
crate(-8,4,1.2,1,WOOD); crate(8,-4,1.2,1,WOOD);
crate(-2,-1.7,0,1.2,WOOD); crate(2,1.7,0,1.2,METAL);
// підлога, дахи, лампи (без колізій)
box(decor,-25,-1,-19, 25,0,19, '#c9bfa8', 3);
box(decor,-7,4.2,-2.4, 7,4.6,2.4, '#9c8a68', 1);
box(decor,-24,5,-18, 24,5.4,-14, '#9c8a68', 1); box(decor,-24,5,14, 24,5.4,18, '#9c8a68', 1);
for (let x=-20;x<=20;x+=8) { box(decor,x-.5,3.6,-18, x+.5,3.9,-17.9, '#fffbe6', 4); box(decor,x-.5,3.6,17.9, x+.5,3.9,18, '#fffbe6', 4); }
for (const x of [-4,0,4]) box(decor,x-.8,4.14,-.2, x+.8,4.2,.2, '#fffbe6', 4);
// кольорові смуги команд
box(decor,-23.98,1.8,-8, -23.9,2.6,8, '#2f7de1', 4); box(decor,23.9,1.8,-8, 23.98,2.6,8, '#e0343f', 4);

/* ---------- промені та колізії ---------- */
function rayBox(o, d, a, b) {
  let t0 = 0, t1 = 1e9;
  for (let i = 0; i < 3; i++) {
    const inv = 1 / (d[i] || 1e-9); let n = (a[i]-o[i])*inv, f = (b[i]-o[i])*inv;
    if (n > f) { const q = n; n = f; f = q; }
    if (n > t0) t0 = n; if (f < t1) t1 = f; if (t0 > t1) return null;
  }
  return t0;
}
function rayWorld(o, d, max) {
  let best = max; for (const s of solids) { const t = rayBox(o,d,s.a,s.b); if (t !== null && t < best) best = t; }
  if (d[1] < 0) best = Math.min(best, -o[1]/d[1]);
  return best;
}
function visible(a, b) {
  const d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], l = Math.hypot(...d);
  return rayWorld(a, d.map(v => v/l), l) >= l - .01;
}
function hits(x, y, z) {
  for (const s of solids) if (x+R > s.a[0] && x-R < s.b[0] && z+R > s.a[2] && z-R < s.b[2] && y+H > s.a[1] && y < s.b[1]) return s;
  return null;
}
function move(e, dx, dz, dt) {
  if (!hits(e.x+dx, e.y, e.z)) e.x += dx;
  if (!hits(e.x, e.y, e.z+dz)) e.z += dz;
  e.vy -= 16*dt; let ny = e.y + e.vy*dt;
  const s = hits(e.x, ny, e.z);
  if (s) { if (e.vy < 0) { ny = s.b[1]; e.ground = true; } else ny = e.y; e.vy = 0; } else e.ground = false;
  if (ny <= 0) { ny = 0; e.vy = 0; e.ground = true; }
  e.y = ny;
}

/* ---------- навігація ботів (A* по клітинках) ---------- */
const GW = 48, GD = 36;
const blocked = new Uint8Array(GW*GD);
for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) blocked[j*GW+i] = hits(i-23.5, .05, j-17.5) ? 1 : 0;
const cellOf = (x, z) => clamp(Math.floor(z+18),0,GD-1)*GW + clamp(Math.floor(x+24),0,GW-1);
const cellPos = c => [c%GW - 23.5, Math.floor(c/GW) - 17.5];
function nearestFree(c) {
  if (!blocked[c]) return c;
  for (let r = 1; r < 6; r++) for (let dj=-r; dj<=r; dj++) for (let di=-r; di<=r; di++) {
    const i = c%GW+di, j = Math.floor(c/GW)+dj;
    if (i>=0 && i<GW && j>=0 && j<GD && !blocked[j*GW+i]) return j*GW+i;
  }
  return c;
}
function findPath(from, to) {
  from = nearestFree(from); to = nearestFree(to);
  const prev = new Int32Array(GW*GD).fill(-1), q = [from]; prev[from] = from;
  for (let h = 0; h < q.length && prev[to] < 0; h++) {
    const c = q[h], i = c%GW, j = (c/GW)|0;
    for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const x=i+di, z=j+dj; if (x<0||x>=GW||z<0||z>=GD) continue;
      const n = z*GW+x; if (prev[n] >= 0 || blocked[n]) continue;
      if (di && dj && (blocked[j*GW+x] || blocked[z*GW+i])) continue;
      prev[n] = c; q.push(n);
    }
  }
  if (prev[to] < 0) return [];
  const path = []; for (let c = to; c !== from; c = prev[c]) path.push(cellPos(c));
  return path.reverse();
}

/* ---------- WebGL ---------- */
let gl, prog, loc, cube, mapMesh = [];
const VS = `attribute vec3 p; attribute vec3 n; uniform mat4 vp, m; uniform mediump vec3 size;
varying vec3 w, nn, lp;
void main(){ vec4 q = m*vec4(p,1.0); w=q.xyz; nn=normalize(mat3(m)*n); lp=p*size; gl_Position=vp*q; }`;
const FS = `precision mediump float; uniform vec3 col; uniform mediump vec3 size; uniform float kind, fog; varying vec3 w, nn, lp;
void main(){
  float l = 0.66 + 0.38*max(dot(nn, normalize(vec3(0.35,0.85,0.4))),0.0) + 0.10*abs(nn.x);
  vec3 c = col; vec3 a = abs(nn);
  if(kind>0.5 && kind<1.5){ vec2 u = a.y>0.5 ? w.xz : (a.x>0.5 ? w.zy : w.xy);
    float row = floor(u.y/0.5); float bx = fract(u.x/1.1 + mod(row,2.0)*0.5);
    if(fract(u.y/0.5)<0.06 || bx<0.03) c*=0.78; }
  else if(kind>1.5 && kind<2.5){ vec2 u = a.y>0.5 ? lp.xz/size.xz : (a.x>0.5 ? lp.zy/size.zy : lp.xy/size.xy);
    vec2 e = abs(u); if(max(e.x,e.y)>0.39 || abs(u.x-u.y)<0.07) c*=1.28; else c*=0.82; }
  else if(kind>2.5 && kind<3.5){ vec2 g=fract(w.xz); if(g.x<0.03||g.y<0.03) c*=0.82; }
  if(kind>3.5) l = 1.1;
  vec3 o = c*l;
  o = mix(o, vec3(0.55,0.74,0.86), clamp((length(gl_FragCoord.z/gl_FragCoord.w)-30.0)/60.0,0.0,0.5)*fog);
  gl_FragColor = vec4(o,1.0); }`;
function initGL(canvas) {
  gl = canvas.getContext('webgl', {antialias:true}); if (!gl) return false;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  loc = {}; for (const u of ['vp','m','size','col','kind','fog']) loc[u] = gl.getUniformLocation(prog, u);
  const v = [];
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax+1)%3, w = (ax+2)%3;
    for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
      const p=[0,0,0], n=[0,0,0]; p[ax]=s*.5; p[u]=a*.5; p[w]=b*.5; n[ax]=s; v.push(...p, ...n);
    }
  }
  cube = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cube); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  for (const [name, off] of [['p',0],['n',12]]) { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l,3,gl.FLOAT,false,24,off); }
  mapMesh = solids.concat(decor).map(s => {
    const size = [0,1,2].map(i => s.b[i]-s.a[i]), mid = [0,1,2].map(i => (s.a[i]+s.b[i])/2);
    return { m: M.mul(M.t(...mid), M.s(...size)), size, c: s.c, k: s.k };
  });
  gl.enable(gl.DEPTH_TEST);
  return true;
}
function drawRaw(m, size, c, k) {
  gl.uniformMatrix4fv(loc.m, false, m); gl.uniform3fv(loc.size, size); gl.uniform3fv(loc.col, c); gl.uniform1f(loc.kind, k);
  gl.drawArrays(gl.TRIANGLES, 0, 36);
}
const colorCache = {};
function part(base, x, y, z, w, h, d, color) {
  drawRaw(M.chain(base, M.t(x,y,z), M.s(w,h,d)), [w,h,d], colorCache[color] || (colorCache[color] = hex(color)), 0);
}

/* ---------- зброя ---------- */
const WEAPONS = [
  {name:'АВТОМАТ', mag:30, res:90, dmg:27, rate:.11, reload:2.2, spread:.014, kick:.022, auto:true},
  {name:'ПІСТОЛЕТ-КУЛЕМЕТ', mag:32, res:128, dmg:18, rate:.075, reload:1.7, spread:.03, kick:.014, auto:true},
  {name:'НІЖ', mag:0, res:0, dmg:55, rate:.55, reload:0, spread:0, kick:0, auto:true}
];
const DARK='#23242c', DARK2='#3a3c47', GREEN='#35f23a', SKIN='#c89a76', STEEL='#dfe3e6';
// mag — зсув магазина під час перезарядки
function drawGun(b, id, mag) {
  if (id === 0) {
    part(b, 0,0,0, .09,.12,.50, DARK);      part(b, 0,.005,-.02, .095,.03,.34, GREEN);
    part(b, 0,.01,-.37, .08,.09,.24, DARK2); part(b, 0,.03,-.60, .035,.035,.26, DARK);
    part(b, 0,.085,-.69, .025,.09,.025, DARK); part(b, 0,.08,.02, .03,.04,.07, DARK);
    part(b, 0,-.025,.37, .075,.11,.26, DARK); part(b, 0,-.05,.51, .08,.17,.04, GREEN);
    part(M.chain(b, M.t(0,-.12,.15), M.rx(-.35)), 0,0,0, .065,.16,.075, DARK2);
    const m = M.chain(b, M.t(0,-.13-mag,-.1), M.rx(.3));
    part(m, 0,0,0, .065,.2,.1, DARK2); part(m, 0,-.09,0, .07,.05,.105, GREEN);
  } else if (id === 1) {
    part(b, 0,0,-.02, .1,.13,.36, DARK2);   part(b, 0,.01,-.31, .065,.065,.24, DARK);
    part(b, 0,.01,-.21, .08,.08,.025, GREEN); part(b, 0,.075,.02, .05,.025,.2, DARK);
    part(b, .052,.01,.1, .006,.07,.07, GREEN); part(b, -.052,.01,.1, .006,.07,.07, GREEN);
    part(M.chain(b, M.t(0,-.12,.12), M.rx(-.3)), 0,0,0, .07,.16,.08, DARK);
    part(b, 0,-.17-mag,-.1, .06,.24,.075, GREEN); part(b, 0,-.075,-.1, .08,.05,.1, DARK);
  } else {
    part(b, 0,0,.1, .045,.07,.2, DARK2);    part(b, 0,0,-.015, .06,.11,.03, DARK);
    part(b, 0,.005,-.18, .018,.08,.30, STEEL);
    part(M.chain(b, M.t(0,.022,-.36), M.rx(.45)), 0,0,0, .018,.045,.1, STEEL);
  }
}
function hand(b, x, y, z, rx, ry) {
  const h = M.chain(b, M.t(x,y,z), M.ry(ry), M.rx(rx));
  part(h, 0,0,0, .1,.09,.12, SKIN); part(h, 0,-.01,.22, .11,.11,.34, '#24262e');
}

/* ---------- гравці ---------- */
const NAMES = [['Яструб','Вовк','Сокіл','Крук'], ['Тінь','Змій','Лис','Рись','Беркут']];
const SPAWN_Z = [-8,-4,0,4,8];
let ents = [], me, score, feed = [], tracers = [], state = 'off', clock = 0, endTimer = 0;
function spawn(e) {
  const side = e.team === 0 ? -1 : 1;
  // обираємо точку спавну, найдальшу від ворогів
  let best = null, bd = -1;
  for (const z of SPAWN_Z) {
    const x = side*21.5; let d = 999;
    for (const o of ents) if (o !== e && !o.dead) d = Math.min(d, Math.hypot(o.x-x, o.z-z) * (o.team === e.team ? 6 : 1));
    d += Math.random(); if (d > bd) { bd = d; best = [x, z]; }
  }
  Object.assign(e, {x:best[0], z:best[1], y:0, vy:0, hp:100, dead:false, protect:2, respawn:0,
    yaw: side < 0 ? -Math.PI/2 : Math.PI/2, pitch:0, path:[], think:0, target:null, react:0, cool:0, walk:0, flash:0});
  if (e === me) resetWeapons();
  else { e.gun = Math.random() < .65 ? 0 : 1; e.shots = WEAPONS[e.gun].mag; e.reloading = 0; }
}
function newMatch() {
  score = [0, 0]; feed = []; tracers = []; ents = [];
  for (let t = 0; t < 2; t++) for (let i = 0; i < 5; i++) {
    const isMe = t === 0 && i === 0;
    ents.push({team:t, name: isMe ? 'Player' : NAMES[t][t ? i : i-1], kills:0, deaths:0, dead:true, x:0, z:0});
  }
  me = ents[0]; ents.forEach(spawn); updateFeed();
}
function damage(v, amount, by) {
  if (v.dead || v.protect > 0 || v.team === by.team || state !== 'play') return false;
  v.hp -= amount;
  if (v === me) { $('hurt').style.opacity = .8; }
  if (v !== me && !v.target) { v.yaw = Math.atan2(v.x-by.x, v.z-by.z); }
  if (v.hp <= 0) {
    v.hp = 0; v.dead = true; v.deaths++; v.respawn = 3; by.kills++; score[by.team]++;
    feed.push({a:by, b:v, t:4}); if (feed.length > 4) feed.shift(); updateFeed();
    if (v === me) { $('deadBy').textContent = 'Тебе вбив ' + by.name; input.fire = false; }
    if (score[by.team] >= GOAL) finish(by.team);
  }
  return true;
}
const dirOf = (yaw, pitch) => [-Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw)*Math.cos(pitch)];
function shoot(from, d, range, dmg) {
  const o = [from.x, from.y+EYE, from.z];
  let dist = rayWorld(o, d, range), victim = null, head = false;
  for (const e of ents) {
    if (e.dead || e.team === from.team) continue;
    const t1 = rayBox(o, d, [e.x-.42,e.y,e.z-.42], [e.x+.42,e.y+1.35,e.z+.42]);
    const t2 = rayBox(o, d, [e.x-.28,e.y+1.35,e.z-.28], [e.x+.28,e.y+1.9,e.z+.28]);
    if (t2 !== null && t2 < dist) { dist = t2; victim = e; head = true; }
    if (t1 !== null && t1 < dist) { dist = t1; victim = e; head = false; }
  }
  const hit = victim ? damage(victim, head ? dmg*2 : dmg, from) : false;
  return {dist, hit, head, killed: hit && victim.dead, end:[o[0]+d[0]*dist, o[1]+d[1]*dist, o[2]+d[2]*dist]};
}

/* ---------- гравець ---------- */
const input = {mx:0, mz:0, fire:false, jump:false, keys:{}};
const W = {cur:0, ammo:[], res:[], cool:0, reload:0, inspect:0, draw:0, swing:0, kick:0, flash:0};
function resetWeapons() {
  W.ammo = WEAPONS.map(w => w.mag); W.res = WEAPONS.map(w => w.res);
  Object.assign(W, {cur:0, cool:0, reload:0, inspect:0, draw:.35, swing:0, kick:0, flash:0});
}
function selectWeapon(i) { if (i !== W.cur && !me.dead) Object.assign(W, {cur:i, reload:0, inspect:0, draw:.35, swing:0, cool:.3}); }
function startReload() {
  const w = WEAPONS[W.cur];
  if (!me.dead && w.mag && !W.reload && W.ammo[W.cur] < w.mag && W.res[W.cur] > 0) { W.reload = w.reload; W.inspect = 0; }
}
const INSPECT = 3;
function startInspect() { if (!me.dead && !W.reload && !W.draw) W.inspect = INSPECT; }
function fire() {
  const w = WEAPONS[W.cur];
  if (W.cool > 0 || W.reload || W.draw > 0) return;
  if (w.mag && !W.ammo[W.cur]) { startReload(); return; }
  W.cool = w.rate; W.inspect = 0; me.protect = 0;
  const moving = Math.hypot(input.mx, input.mz) > .2 || !me.ground;
  const sp = w.spread * (moving ? 2 : 1);
  const r = shoot(me, dirOf(me.yaw + rnd(-sp,sp), me.pitch + rnd(-sp,sp)), w.mag ? 80 : 2.4, w.dmg);
  if (w.mag) { W.ammo[W.cur]--; W.kick = 1; W.flash = .045; me.pitch = clamp(me.pitch + w.kick*.45, -1.4, 1.4); beep(W.cur ? 190 : 130, .07, .12); }
  else { W.swing = .35; beep(500, .05, .04); }
  if (r.hit) { const h = $('hit'); h.style.opacity = 1; h.style.color = r.killed ? '#f43f5e' : r.head ? '#facc15' : '#fff'; hitT = .18; }
}
let hitT = 0, audio = null;
function beep(freq, len, vol) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = 'square'; o.frequency.setValueAtTime(freq, audio.currentTime); o.frequency.exponentialRampToValueAtTime(40, audio.currentTime+len);
  g.gain.setValueAtTime(vol, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime+len);
  o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime+len);
}
function updateMe(dt) {
  const k = input.keys;
  let mx = input.mx + (k.KeyD?1:0) - (k.KeyA?1:0), mz = input.mz + (k.KeyS?1:0) - (k.KeyW?1:0);
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const sp = (W.cur === 2 ? 6.2 : 5.1) * dt, s = Math.sin(me.yaw), c = Math.cos(me.yaw);
  if ((input.jump || k.Space) && me.ground) me.vy = 6.4;
  input.jump = false;
  move(me, (mx*c + mz*s)*sp, (-mx*s + mz*c)*sp, dt);
  me.walk += Math.min(l,1) * dt * 10;
  W.cool = Math.max(0, W.cool-dt); W.draw = Math.max(0, W.draw-dt); W.inspect = Math.max(0, W.inspect-dt);
  W.swing = Math.max(0, W.swing-dt); W.flash = Math.max(0, W.flash-dt); W.kick = Math.max(0, W.kick-dt*9);
  if (W.reload) {
    W.reload -= dt;
    if (W.reload <= 0) { W.reload = 0; const i = W.cur, n = Math.min(WEAPONS[i].mag - W.ammo[i], W.res[i]); W.ammo[i] += n; W.res[i] -= n; }
  }
  if (input.fire) fire();
}

/* ---------- боти ---------- */
function updateBot(e, dt) {
  e.think -= dt; e.cool -= dt; e.flash = Math.max(0, e.flash-dt);
  if (e.think <= 0) {
    e.think = rnd(.25,.45);
    let best = null, bd = 40; const eye = [e.x, e.y+EYE, e.z];
    for (const o of ents) {
      if (o.dead || o.team === e.team) continue;
      const d = Math.hypot(o.x-e.x, o.z-e.z);
      const facing = (-(o.x-e.x)*Math.sin(e.yaw) - (o.z-e.z)*Math.cos(e.yaw)) / (d||1);
      if (d < bd && (facing > -.2 || d < 7) && visible(eye, [o.x, o.y+1.2, o.z])) { bd = d; best = o; }
    }
    if (best !== e.target) { e.target = best; e.react = rnd(.35,.75); e.strafe = Math.random() < .5 ? -1 : 1; }
    if (!best && !e.path.length) {
      const foes = ents.filter(o => !o.dead && o.team !== e.team);
      const f = foes[(Math.random()*foes.length)|0];
      const goal = f && Math.random() < .7 ? cellOf(f.x, f.z) : cellOf(rnd(-22,22), rnd(-16,16));
      e.path = findPath(cellOf(e.x,e.z), goal);
    }
  }
  let dx = 0, dz = 0;
  const t = e.target;
  if (t && !t.dead) {
    const ax = t.x-e.x, az = t.z-e.z, d = Math.hypot(ax,az) || 1;
    turn(e, Math.atan2(-ax,-az), dt*7);
    if (Math.random() < dt*1.2) e.strafe = -e.strafe;
    const fwd = d > 14 ? .7 : d < 5 ? -.5 : 0;
    dx = (ax/d*fwd - az/d*e.strafe*.55) * 3.2; dz = (az/d*fwd + ax/d*e.strafe*.55) * 3.2;
    e.react -= dt;
    if (e.reloading <= 0 && e.react <= 0 && e.cool <= 0 && visible([e.x,e.y+EYE,e.z], [t.x,t.y+1.2,t.z])) {
      const w = WEAPONS[e.gun];
      e.cool = w.rate * rnd(1.8,3.2); e.flash = .06; e.protect = 0;
      const err = t === me ? .06 : .05;
      const ty = Math.atan2(t.y+1.05-(e.y+EYE), d);
      const r = shoot(e, dirOf(Math.atan2(-ax,-az)+rnd(-err,err), ty+rnd(-err,err)*.7), 60, w.dmg * (t === me ? .55 : .8));
      tracers.push({a:[e.x - Math.sin(e.yaw)*.8, e.y+1.15, e.z - Math.cos(e.yaw)*.8], b:r.end, t:.06});
      if (--e.shots <= 0) e.reloading = w.reload;
    }
    e.path = [];
  } else if (e.path.length) {
    const [px,pz] = e.path[0], ax = px-e.x, az = pz-e.z, d = Math.hypot(ax,az);
    if (d < .3) e.path.shift();
    else { dx = ax/d*3.8; dz = az/d*3.8; turn(e, Math.atan2(-ax,-az), dt*8); }
  }
  if (e.reloading > 0) { e.reloading -= dt; if (e.reloading <= 0) e.shots = WEAPONS[e.gun].mag; }
  const ox = e.x, oz = e.z;
  move(e, dx*dt, dz*dt, dt);
  const moved = Math.hypot(e.x-ox, e.z-oz);
  e.walk += moved*3;
  e.stuck = (dx || dz) && moved < dt*.5 ? (e.stuck||0) + dt : 0;
  if (e.stuck > .8) { e.path = []; e.strafe = -e.strafe; e.stuck = 0;
    const [cx,cz] = cellPos(nearestFree(cellOf(e.x,e.z))); e.path = [[cx,cz]]; }
}
function turn(e, to, k) { let d = ((to - e.yaw + Math.PI*3) % (Math.PI*2)) - Math.PI; e.yaw += d * Math.min(1,k); }

function drawBot(e) {
  const shirt = e.team ? '#c72c3b' : '#2470c9', shade = e.team ? '#8e1d2b' : '#184f91';
  const base = M.mul(M.t(e.x,e.y,e.z), M.ry(e.yaw));
  const sw = Math.sin(e.walk*2) * .5;
  for (const s of [-1,1]) {
    const leg = M.chain(base, M.t(s*.15,.72,0), M.rx(sw*s));
    part(leg, 0,-.33,0, .24,.66,.26, '#33363d'); part(leg, 0,-.67,-.04, .26,.12,.34, '#1d1f24');
  }
  part(base, 0,1.04,0, .62,.66,.34, shirt); part(base, 0,1.02,0, .5,.46,.4, '#2c3038');
  part(base, 0,1.64,0, .46,.46,.46, SKIN);
  part(base, 0,1.86,0, .52,.14,.52, shade);                      // шолом
  part(base, 0,1.69,-.235, .48,.11,.02, '#15171d');              // окуляри
  part(base, -.11,1.69,-.248, .1,.05,.01, shirt); part(base, .11,1.69,-.248, .1,.05,.01, shirt);
  for (const s of [-1,1]) {
    const arm = M.chain(base, M.t(s*.38,1.26,0), M.ry(s*.35), M.rx(.1));
    part(arm, 0,0,-.13, .16,.18,.34, shade); part(arm, 0,0,-.38, .13,.13,.22, SKIN);
  }
  const gun = M.chain(base, M.t(.1,1.2,-.5));
  drawGun(gun, e.gun, e.reloading > 0 ? .14 : 0);
  if (e.flash > 0) part(gun, 0,.02, e.gun ? -.5 : -.8, .16,.16,.16, '#ffd54a');
  if (e.protect > 0) part(base, 0,2.2,0, .12,.12,.12, '#ffffff');
  if (e.team === me.team) part(base, 0,2.38,0, .18,.07,.07, '#4ade80'); // мітка союзника
}

const ease = x => x*x*(3-2*x);
function drawViewModel() {
  if (me.dead) return;
  const i = W.cur, w = WEAPONS[i];
  const bob = Math.sin(me.walk) * .012, draw = W.draw/.35;
  let x = .25, y = -.24 + Math.abs(bob) - draw*.4, z = -.74 + W.kick*.06, rx = W.kick*.08 + draw*-.6, ry = .06, rz = 0, mag = 0;
  let leftDown = 0;
  if (W.reload) {            // перезарядка: нахил, старий магазин униз, новий на місце
    const p = 1 - W.reload/w.reload;
    const tilt = ease(clamp(Math.min(p/.18, (1-p)/.18), 0, 1));
    rz = tilt*.65; rx += tilt*.28; x -= tilt*.07; y += tilt*.03;
    mag = p < .2 ? 0 : p < .45 ? (p-.2)/.25*.7 : p < .72 ? (.72-p)/.27*.7 : 0;
    if (p > .78 && p < .88) { z += .04; rx += .07; }
    leftDown = mag;
  }
  if (W.inspect) {           // огляд: показуємо обидва боки зброї
    const p = 1 - W.inspect/INSPECT;
    const k = ease(clamp(Math.min(p/.15, (1-p)/.15), 0, 1));
    const flip = ease(clamp((p-.42)/.18, 0, 1));
    x -= k*.2; y += k*.06; z -= k*.04;
    ry += k*(1.15 - flip*2.0); rz += k*(-.35 + flip*.85); rx += k*.12;
    if (i === 2) rz += ease(clamp((p-.62)/.22,0,1)) * Math.PI*2;
    leftDown = k*.6;
  }
  if (i === 2 && W.swing) { const p = 1 - W.swing/.35, s = Math.sin(p*Math.PI); x -= s*.3; z -= s*.18; ry += s*1.1; rz += s*.8; }
  const b = M.chain(M.t(x,y,z), M.ry(ry), M.rx(rx), M.rz(rz));
  drawGun(b, i, mag);
  hand(b, .02,-.13, i === 2 ? .12 : .17, -.15, .15);
  if (i !== 2) {
    if (leftDown > .02) hand(b, -.07, -.2 - leftDown*.6, -.12, .3, -.45);
    else hand(b, -.05,-.07, i ? -.1 : -.36, .3, -.55);
  }
  if (W.flash > 0) { part(b, 0,.03, i ? -.48 : -.78, .13,.13,.06, '#ffcf33'); part(b, 0,.03, i ? -.52 : -.82, .06,.06,.08, '#fff7c2'); }
}

function render() {
  const c = $('view'), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = Math.round(innerWidth*dpr), h = Math.round(innerHeight*dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  gl.viewport(0,0,w,h); gl.clearColor(.53,.76,.9,1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const camY = me.y + (me.dead ? .5 : EYE);
  const view = M.chain(M.rx(-me.pitch), M.ry(-me.yaw), M.t(-me.x,-camY,-me.z));
  gl.uniformMatrix4fv(loc.vp, false, M.mul(M.persp(1.22, w/h, .08, 120), view)); gl.uniform1f(loc.fog, 1);
  for (const o of mapMesh) drawRaw(o.m, o.size, o.c, o.k);
  for (const e of ents) if (e !== me && !e.dead) drawBot(e);
  for (const t of tracers) {
    const d = [0,1,2].map(i => t.b[i]-t.a[i]), l = Math.hypot(...d);
    part(M.chain(M.t(...t.a), M.ry(Math.atan2(-d[0],-d[2])), M.rx(Math.asin(d[1]/(l||1)))), 0,0,-l/2, .02,.02,l, '#ffe27a');
  }
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(loc.vp, false, M.persp(1.05, w/h, .03, 10)); gl.uniform1f(loc.fog, 0);
  drawViewModel();
}

/* ---------- HUD ---------- */
function updateFeed() {
  $('feed').textContent = '';
  for (const f of feed) {
    const row = document.createElement('div');
    for (const [txt, cls] of [[f.a.name,'t'+f.a.team], [' ➤ ',''], [f.b.name,'t'+f.b.team]]) {
      const s = document.createElement('span'); s.textContent = txt; s.className = cls; row.appendChild(s);
    }
    $('feed').appendChild(row);
  }
}
function text(id, v) { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; }
function hud(dt) {
  text('s0', score[0]); text('s1', score[1]);
  $('b0').style.width = score[0]/GOAL*100 + '%'; $('b1').style.width = score[1]/GOAL*100 + '%';
  text('hp', Math.ceil(me.hp)); text('kd', 'Кіли ' + me.kills + ' · Смерті ' + me.deaths);
  const w = WEAPONS[W.cur];
  text('wname', W.reload ? 'ПЕРЕЗАРЯДКА…' : w.name); text('ammo', w.mag ? W.ammo[W.cur] + ' / ' + W.res[W.cur] : '—');
  document.querySelectorAll('.slot').forEach((el,i) => el.classList.toggle('on', i === W.cur));
  $('dead').style.display = me.dead && state === 'play' ? 'flex' : 'none';
  if (me.dead) text('resp', 'Відродження через ' + Math.ceil(Math.max(0, me.respawn)));
  hitT -= dt; if (hitT <= 0) $('hit').style.opacity = 0;
  $('hurt').style.opacity = Math.max(0, +$('hurt').style.opacity - dt*2);
  const n = feed.length; feed.forEach(f => f.t -= dt); feed = feed.filter(f => f.t > 0); if (feed.length !== n) updateFeed();
}

/* ---------- цикл матчу ---------- */
function update(dt) {
  for (const e of ents) {
    if (e.dead) { e.respawn -= dt; if (e.respawn <= 0) spawn(e); continue; }
    e.protect = Math.max(0, e.protect-dt);
    if (e === me) updateMe(dt); else updateBot(e, dt);
    if (state !== 'play') return;
  }
  tracers.forEach(t => t.t -= dt); tracers = tracers.filter(t => t.t > 0);
}
function frame(now) {
  if (state === 'off') return;
  const dt = Math.min(.05, Math.max(0, (now-clock)/1000)); clock = now;
  if (state === 'play') update(dt);
  else if (state === 'end') { endTimer -= dt; text('endT', 'Повернення в меню через ' + Math.ceil(Math.max(0,endTimer))); }
  if (state === 'end' && endTimer <= 0) { quit(); return; }
  render(); hud(dt);
  requestAnimationFrame(frame);
}
function finish(team) {
  state = 'end'; endTimer = 8; releaseInput();
  $('endTitle').textContent = team === me.team ? 'ПЕРЕМОГА' : 'ПОРАЗКА';
  $('endTitle').style.color = team === me.team ? '#4ade80' : '#f43f5e';
  $('endScore').textContent = score[0] + ' : ' + score[1];
  const rows = ents.slice().sort((a,b) => b.kills-a.kills);
  $('table').textContent = '';
  for (const e of rows) {
    const tr = document.createElement('tr'); tr.className = 't' + e.team;
    for (const v of [e.name, e.kills, e.deaths]) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); }
    $('table').appendChild(tr);
  }
  $('end').style.display = 'flex'; $('pad').style.display = 'none'; $('dead').style.display = 'none';
}
function releaseInput() {
  input.mx = input.mz = 0; input.fire = input.jump = false; input.keys = {}; touches.clear();
  $('stick').style.transform = '';
}
function start() {
  if (!gl && !initGL($('view'))) { alert('Пристрій не підтримує WebGL'); return; }
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {}
  releaseInput(); newMatch(); state = 'play';
  $('modes').style.display = 'none'; $('stage').style.display = 'none'; $('game').style.display = 'block';
  $('pad').style.display = 'block'; $('end').style.display = 'none'; $('pause').style.display = 'none'; $('hurt').style.opacity = 0;
  clock = performance.now(); requestAnimationFrame(frame);
}
function quit() {
  state = 'off'; releaseInput(); $('game').style.display = 'none'; $('stage').style.display = 'block';
}

/* ---------- керування ---------- */
const touches = new Map();
function look(dx, dy) { if (!me.dead) { const k = 4.2 / innerWidth; me.yaw -= dx*k; me.pitch = clamp(me.pitch - dy*k, -1.4, 1.4); } }
const pad = $('pad');
pad.addEventListener('pointerdown', e => {
  e.preventDefault(); if (state !== 'play') return;
  const btn = e.target.closest('[data-a]'), a = btn ? btn.dataset.a : null;
  try { pad.setPointerCapture(e.pointerId); } catch (x) {}
  let type = 'look';
  if (a === 'fire') { type = 'fire'; input.fire = true; }
  else if (a === 'jump') { input.jump = true; type = 'none'; }
  else if (a === 'reload') { startReload(); type = 'none'; }
  else if (a === 'inspect') { startInspect(); type = 'none'; }
  else if (a && a[0] === 'w') { selectWeapon(+a[1]); type = 'none'; }
  else if (e.clientX < innerWidth*.4 && e.clientY > innerHeight*.35 && ![...touches.values()].some(t => t.type === 'move')) type = 'move';
  touches.set(e.pointerId, {type, x:e.clientX, y:e.clientY, sx:e.clientX, sy:e.clientY});
  if (type === 'move') { const j = $('joy'); j.style.left = e.clientX+'px'; j.style.top = e.clientY+'px'; j.style.bottom = 'auto'; }
});
pad.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId); if (!t) return;
  if (t.type === 'move') {
    const max = Math.min(innerWidth, innerHeight)*.13; let dx = e.clientX-t.sx, dy = e.clientY-t.sy; const l = Math.hypot(dx,dy);
    if (l > max) { dx *= max/l; dy *= max/l; }
    input.mx = dx/max; input.mz = dy/max; $('stick').style.transform = `translate(${dx}px,${dy}px)`;
  } else if (t.type === 'look' || t.type === 'fire') look(e.clientX-t.x, e.clientY-t.y);
  t.x = e.clientX; t.y = e.clientY;
});
function up(e) {
  const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId);
  if (t.type === 'move') { input.mx = input.mz = 0; $('stick').style.transform = ''; const j = $('joy'); j.style.left = j.style.top = j.style.bottom = ''; }
  if (t.type === 'fire') input.fire = [...touches.values()].some(o => o.type === 'fire');
}
pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
addEventListener('keydown', e => {
  if (state !== 'play') return; input.keys[e.code] = true;
  if (e.code === 'KeyR') startReload(); if (e.code === 'KeyF') startInspect();
  if (/^Digit[123]$/.test(e.code)) selectWeapon(+e.code[5]-1);
});
addEventListener('keyup', e => { input.keys[e.code] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(true); });
function pause(on) {
  if (on && state === 'play') { state = 'pause'; releaseInput(); $('pause').style.display = 'flex'; }
  else if (!on && state === 'pause') { state = 'play'; $('pause').style.display = 'none'; }
}

$('play').onclick = () => $('modes').style.display = 'flex';
$('modeClose').onclick = () => $('modes').style.display = 'none';
$('modeTdm').onclick = start;
$('pauseBtn').onclick = () => pause(true);
$('resume').onclick = () => pause(false);
$('leave').onclick = quit;
$('toMenu').onclick = quit;

// для автоматичних тестів
window.__game = { start, update, finish, selectWeapon, startReload, startInspect,
  get s() { return {state, score, ents, me, W, input}; } };
})();
