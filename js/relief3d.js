/* Тәуелсіздік шежіресі — басты экрандағы үш өлшемді шартты рельеф.
   Таза WebGL2, кітапхана жоқ. Жер бедері — абстрактілі: нақты географиялық карта емес.
   Биіктік белдеулері шежіренің бес кезеңіне сәйкес; қою көк жол — 1991 жылдан 2026 жылға дейінгі траверс.
   WebGL2 жоқ не контекст жоғалса, сайт CSS-көлбеу SVG рельефіне қайтады (main.js бәрін сол күйде орналастырады). */
(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var tStart = performance.now();
  if (!stage) return;
  var view = stage.querySelector('.view');
  var canvas = view && view.querySelector('.relief3d');
  if (!canvas) return;

  var API = window.Relief3D = { active: false, onMove: null, onReady: null, onFail: null, points: function () { return pts; }, focus: function () {} };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var small = window.matchMedia('(max-width: 767px)').matches;
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return;

  /* ---------- Тұрақтылар ---------- */
  var HMAX = 0.7;          // 1.0 деңгейдің әлемдік биіктігі
  var BASE = 0.07;          // блоктың түбі: y = -BASE
  var SLAB_T = 0.035;       // тақтайдың қалыңдығы
  var HX = 0.80, HZ = 0.50; // жер бедерінің жартылай өлшемі
  var SX = 0.88, SZ = 0.58; // тақтайдың жартылай өлшемі
  var KEY = [1991, 1996, 2006, 2016, 2022, 2026];
  var POLE = 0.1;
  var LIGHT = norm3([-0.70, 0.42, 0.52]);

  /* ---------- Матрица көмекшілері (бағанамен) ---------- */
  function norm3(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var s = 0;
      for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }
  function perspective(fy, asp, n, f) {
    var t = 1 / Math.tan(fy / 2), m = new Float32Array(16);
    m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f);
    return m;
  }
  function lookAt(e, t, up) {
    var z = norm3([e[0] - t[0], e[1] - t[1], e[2] - t[2]]);
    var x = norm3([up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]);
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    var m = new Float32Array(16);
    m[0] = x[0]; m[4] = x[1]; m[8] = x[2];
    m[1] = y[0]; m[5] = y[1]; m[9] = y[2];
    m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
    m[12] = -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]);
    m[13] = -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]);
    m[14] = -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]);
    m[15] = 1;
    return m;
  }
  function clipOf(m, x, y, z) {
    var w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w];
  }

  /* ---------- Жер бедері: детерминді шу ---------- */
  function hash(ix, iz) {
    var h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function vnoise(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z, oct) {
    var s = 0, a = 0.5, f = 1, n = 0;
    for (var i = 0; i < oct; i++) { s += a * vnoise(x * f + i * 17.3, z * f - i * 9.1); n += a; f *= 2.03; a *= 0.5; }
    return s / n;
  }
  function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // Жол: S-тәрізді қисық, оңтүстік-батыстан (1991) солтүстік-шығысқа (2026)
  function pathAt(s) { return [-0.66 + 1.32 * s, 0.30 - 0.60 * s + 0.085 * Math.sin(2 * Math.PI * s)]; }
  var PATH_N = 160, pathXZ = [];
  for (var pi = 0; pi <= PATH_N; pi++) pathXZ.push(pathAt(pi / PATH_N));

  // Кезең шектері жылдарға сәйкес: деңгей 0.2/0.4/0.6/0.8 — 1996/2006/2016/2022 басында
  var SK = [0, 4.5 / 35, 14.5 / 35, 24.5 / 35, 30.5 / 35, 1];
  var LV = [0.07, 0.2, 0.4, 0.6, 0.8, 0.97];
  function levelAt(s) {
    if (s <= 0) return LV[0] + s * 0.6;
    if (s >= 1) return Math.min(1.07, LV[5] + (s - 1) * 0.35);
    for (var i = 1; i < SK.length; i++) if (s <= SK[i]) return LV[i - 1] + (LV[i] - LV[i - 1]) * (s - SK[i - 1]) / (SK[i] - SK[i - 1]);
    return LV[5];
  }

  var AX = -0.66, AZ = 0.30, DX = 1.32, DZ = -0.60, DD = DX * DX + DZ * DZ;
  function level(x, z) {
    var wx = (fbm(x * 1.7 + 3.1, z * 1.7 - 1.7, 3) - 0.5) * 0.22;
    var u = ((x - AX) * DX + (z - AZ) * DZ) / DD + wx;
    var big = (fbm(x * 2.1 + 11.0, z * 2.1 + 5.0, 5) - 0.5) * 2;
    var e = levelAt(u) + big * 0.17 * (0.5 + 0.5 * smooth(0.0, 0.5, u));
    // жол дәлізінде жер бедері жолды дәл ұстайды (кезең түстері жылдармен сәйкес)
    var best = 1e9, bi = 0, i, j;
    for (i = 0; i <= PATH_N; i += 4) {
      var dx = x - pathXZ[i][0], dz = z - pathXZ[i][1], d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    if (best < 0.026) {
      var lo = Math.max(0, bi - 4), hi = Math.min(PATH_N, bi + 4);
      best = 1e9;
      for (j = lo; j <= hi; j++) {
        var ex = x - pathXZ[j][0], ez = z - pathXZ[j][1], dj = ex * ex + ez * ez;
        if (dj < best) { best = dj; bi = j; }
      }
      var w = 1 - smooth(0.022, 0.13, Math.sqrt(best));
      var clean = levelAt(bi / PATH_N) + (fbm(x * 9, z * 9, 2) - 0.5) * 0.015;
      e = e + (clean - e) * w;
    }
    return e;
  }

  /* ---------- Тор, биіктіктер, көлеңке, AO ---------- */
  var NX = small ? 113 : 177, NZ = Math.round((NX - 1) * HZ / HX) + 1;
  var DXC = 2 * HX / (NX - 1), DZC = 2 * HZ / (NZ - 1);
  var H = new Float32Array(NX * NZ);
  (function () {
    for (var j = 0; j < NZ; j++) for (var i = 0; i < NX; i++) H[j * NX + i] = level(-HX + i * DXC, -HZ + j * DZC) * HMAX;
  })();

  function hAt(x, z) {
    var fx = (x + HX) / DXC, fz = (z + HZ) / DZC;
    if (fx < 0 || fz < 0 || fx > NX - 1 || fz > NZ - 1) return -9;
    var i = Math.min(NX - 2, Math.floor(fx)), j = Math.min(NZ - 2, Math.floor(fz));
    var tx = fx - i, tz = fz - j, o = j * NX + i;
    var a = H[o], b = H[o + 1], c = H[o + NX], d = H[o + NX + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  function land(x, z) { return Math.max(0, hAt(x, z)); }

  var PIN_S = KEY.map(function (y) { return (y - 1991) / 35; });
  var pinPos = PIN_S.map(function (s) { var p = pathAt(s); return [p[0], land(p[0], p[1]), p[1]]; });

  var mesh = new Float32Array(NX * NZ * 7);
  (function bake() {
    var n = NX * NZ, sh = new Float32Array(n), ao = new Float32Array(n);
    var Lx = LIGHT[0], Ly = LIGHT[1], Lz = LIGHT[2];
    var DIRS = 8, RADII = [0.025, 0.06, 0.12, 0.22];
    var i, j, k, d, r;
    for (j = 0; j < NZ; j++) for (i = 0; i < NX; i++) {
      var x = -HX + i * DXC, z = -HZ + j * DZC, h0 = Math.max(0, H[j * NX + i]) + 0.004;
      var res = 1;
      for (k = 1; k <= 30; k++) {
        var t = 0.012 * k * (1 + k * 0.045);
        var hh = hAt(x + Lx * t, z + Lz * t);
        if (hh < -8) break;
        var v = 7 * (h0 + Ly * t - Math.max(0, hh)) / t;
        if (v < res) res = v;
        if (res <= 0) break;
      }
      sh[j * NX + i] = Math.max(0, Math.min(1, res));
      var occ = 0;
      for (d = 0; d < DIRS; d++) {
        var a = d / DIRS * 6.2831853, cx = Math.cos(a), cz = Math.sin(a);
        for (r = 0; r < RADII.length; r++) {
          var hs = hAt(x + cx * RADII[r], z + cz * RADII[r]);
          if (hs < -8) continue;
          occ += Math.max(0, Math.min(1, (Math.max(0, hs) - h0 + 0.004) / (RADII[r] * 0.9)));
        }
      }
      ao[j * NX + i] = 1 - 0.55 * occ / (DIRS * RADII.length);
    }
    // тіректердің көлеңкесі жер бедеріне түседі
    pinPos.forEach(function (p) {
      for (var t = 0; t <= 1.001; t += 0.1) {
        var cx = p[0] - Lx / Ly * POLE * t, cz = p[2] - Lz / Ly * POLE * t;
        var ci = Math.round((cx + HX) / DXC), cj = Math.round((cz + HZ) / DZC);
        for (var dj = -2; dj <= 2; dj++) for (var di = -2; di <= 2; di++) {
          var ii = ci + di, jj = cj + dj;
          if (ii < 0 || jj < 0 || ii >= NX || jj >= NZ) continue;
          var dd = Math.hypot(ii * DXC - HX - cx, jj * DZC - HZ - cz);
          if (dd < 0.014) sh[jj * NX + ii] *= 0.62 + 0.38 * dd / 0.014;
        }
      }
    });
    for (j = 0; j < NZ; j++) for (i = 0; i < NX; i++) {
      var id = j * NX + i, o = id * 7;
      var im = Math.max(0, i - 1), ip = Math.min(NX - 1, i + 1), jm = Math.max(0, j - 1), jp = Math.min(NZ - 1, j + 1);
      mesh[o] = -HX + i * DXC; mesh[o + 1] = H[id]; mesh[o + 2] = -HZ + j * DZC;
      mesh[o + 3] = (H[j * NX + ip] - H[j * NX + im]) / ((ip - im) * DXC);
      mesh[o + 4] = (H[jp * NX + i] - H[jm * NX + i]) / ((jp - jm) * DZC);
      mesh[o + 5] = sh[id]; mesh[o + 6] = ao[id];
    }
  })();

  var tIdx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  (function () {
    var q = 0;
    for (var j = 0; j < NZ - 1; j++) for (var i = 0; i < NX - 1; i++) {
      var a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
      tIdx[q++] = a; tIdx[q++] = c; tIdx[q++] = b; tIdx[q++] = b; tIdx[q++] = c; tIdx[q++] = d;
    }
  })();

  // Қабырғалар: төрт жиек бойымен тігінен тілінген қима
  var wall = [];
  function wallV(x, h, z, t, nx, nz) { wall.push(x, h, z, t, nx, nz); }
  function wallQuad(i0, j0, i1, j1, nx, nz) {
    var x0 = -HX + i0 * DXC, z0 = -HZ + j0 * DZC, x1 = -HX + i1 * DXC, z1 = -HZ + j1 * DZC;
    var h0 = H[j0 * NX + i0], h1 = H[j1 * NX + i1];
    wallV(x0, h0, z0, 1, nx, nz); wallV(x1, h1, z1, 1, nx, nz); wallV(x0, h0, z0, 0, nx, nz);
    wallV(x1, h1, z1, 1, nx, nz); wallV(x1, h1, z1, 0, nx, nz); wallV(x0, h0, z0, 0, nx, nz);
  }
  (function () {
    var i, j;
    for (i = 0; i < NX - 1; i++) { wallQuad(i, 0, i + 1, 0, 0, -1); wallQuad(i, NZ - 1, i + 1, NZ - 1, 0, 1); }
    for (j = 0; j < NZ - 1; j++) { wallQuad(0, j, 0, j + 1, -1, 0); wallQuad(NX - 1, j, NX - 1, j + 1, 1, 0); }
  })();
  var wallBuf = new Float32Array(wall);

  /* ---------- Траверс таспасы ---------- */
  var RIB_N = 420, ribbon = new Float32Array((RIB_N + 1) * 2 * 5);
  (function () {
    for (var i = 0; i <= RIB_N; i++) {
      var s = i / RIB_N, p = pathAt(s), p2 = pathAt(Math.min(1, s + 0.002)), p1 = pathAt(Math.max(0, s - 0.002));
      var tx = p2[0] - p1[0], tz = p2[1] - p1[1], l = Math.hypot(tx, tz);
      var nx = -tz / l, nz = tx / l, w = 0.016;
      for (var k = 0; k < 2; k++) {
        var side = k ? 1 : -1, x = p[0] + nx * w * side, z = p[1] + nz * w * side, o = (i * 2 + k) * 5;
        ribbon[o] = x; ribbon[o + 1] = land(x, z); ribbon[o + 2] = z; ribbon[o + 3] = s; ribbon[o + 4] = side;
      }
    }
  })();

  /* ---------- Тақтай, көлеңке, тіректер (бір «lit» торы) ---------- */
  // Тәртібі: [0,6) еден көлеңкесі, [6,36) тақтай, [36,…) бекеттер мен реперлер
  var lit = [];
  function lv(x, y, z, nx, ny, nz, c, base, s, id, kind) { lit.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], base, s, id, kind); }
  function tri(a, b, c, col, base, s, id, kind) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var n = norm3([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
    [a, b, c].forEach(function (p) { lv(p[0], p[1], p[2], n[0], n[1], n[2], col, base, s, id, kind); });
  }
  function quad(a, b, c, d, col, base, s, id, kind) { tri(a, b, c, col, base, s, id, kind); tri(a, c, d, col, base, s, id, kind); }
  function cyl(cx, cz, y0, r, h, seg, col, topCol, base, s, id) {
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * 6.2831853, a1 = (i + 1) / seg * 6.2831853;
      var x0 = Math.cos(a0), z0 = Math.sin(a0), x1 = Math.cos(a1), z1 = Math.sin(a1);
      [[x0, z0, y0], [x1, z1, y0], [x1, z1, y0 + h], [x0, z0, y0], [x1, z1, y0 + h], [x0, z0, y0 + h]].forEach(function (v) {
        lv(cx + v[0] * r, v[2], cz + v[1] * r, v[0], 0, v[1], col, base, s, id, 0);
      });
      tri([cx, y0 + h, cz], [cx + x1 * r, y0 + h, cz + z1 * r], [cx + x0 * r, y0 + h, cz + z0 * r], topCol, base, s, id, 0);
    }
  }
  function octa(cx, cy, cz, r, col, base, s, id) {
    var T = [cx, cy + r * 1.25, cz], B = [cx, cy - r * 1.25, cz];
    var E = [[cx + r, cy, cz], [cx, cy, cz + r], [cx - r, cy, cz], [cx, cy, cz - r]];
    for (var i = 0; i < 4; i++) {
      tri(T, E[(i + 1) % 4], E[i], col, base, s, id, 0);
      tri(B, E[i], E[(i + 1) % 4], col, base, s, id, 0);
    }
  }
  var NAVY = [0.039, 0.239, 0.341], GOLD = [0.996, 0.773, 0.047], GOLD2 = [1, 0.86, 0.35], PAPER = [0.953, 0.973, 0.98];
  var slabY = -BASE;

  var FY = slabY - SLAB_T - 0.002, FS = 1.7;
  quad([-FS, FY, FS], [FS, FY, FS], [FS, FY, -FS], [-FS, FY, -FS], [0, 0, 0], 0, -1, -1, 2);
  // тақтай беті (баспа-жиек шейдерде) және қабырғалары
  quad([-SX, slabY, SZ], [SX, slabY, SZ], [SX, slabY, -SZ], [-SX, slabY, -SZ], PAPER, 0, -1, -1, 1);
  var SC = [0.82, 0.88, 0.9], SD = [0.7, 0.78, 0.81];
  quad([-SX, slabY - SLAB_T, SZ], [SX, slabY - SLAB_T, SZ], [SX, slabY, SZ], [-SX, slabY, SZ], SC, 0, -1, -1, 0);
  quad([SX, slabY - SLAB_T, SZ], [SX, slabY - SLAB_T, -SZ], [SX, slabY, -SZ], [SX, slabY, SZ], SD, 0, -1, -1, 0);
  quad([SX, slabY - SLAB_T, -SZ], [-SX, slabY - SLAB_T, -SZ], [-SX, slabY, -SZ], [SX, slabY, -SZ], SC, 0, -1, -1, 0);
  quad([-SX, slabY - SLAB_T, -SZ], [-SX, slabY - SLAB_T, SZ], [-SX, slabY, SZ], [-SX, slabY, -SZ], SD, 0, -1, -1, 0);
  var SLAB_END = lit.length / 13;

  // 36 бекет: кілт жылдардан басқасы — аласа алтын тұғыр
  (function () {
    for (var k = 0; k <= 35; k++) {
      var year = 1991 + k;
      if (KEY.indexOf(year) !== -1) continue;
      var pp = pathAt(k / 35), by = land(pp[0], pp[1]);
      cyl(pp[0], pp[1], 0.003, 0.0112, 0.004, 14, NAVY, NAVY, by, k / 35, -1);
      cyl(pp[0], pp[1], 0.007, 0.0078, 0.006, 14, GOLD, GOLD2, by, k / 35, -1);
    }
    // 6 кілт репер: тірек + алмаз-бас
    KEY.forEach(function (year, n) {
      var p = pinPos[n], now = year === 2026, s = PIN_S[n];
      cyl(p[0], p[2], 0.003, 0.0185, 0.005, 18, NAVY, NAVY, p[1], s, n);
      cyl(p[0], p[2], 0.008, 0.0125, 0.006, 18, GOLD, GOLD2, p[1], s, n);
      cyl(p[0], p[2], 0.014, 0.0042, POLE - 0.014, 10, NAVY, NAVY, p[1], s, n);
      octa(p[0], POLE + (now ? 0.03 : 0.022), p[2], now ? 0.03 : 0.022, now ? GOLD : [0.99, 0.8, 0.12], p[1], s, n);
    });
  })();
  var litBuf = new Float32Array(lit);
  var litCount = litBuf.length / 13;

  /* ---------- Шейдерлер ---------- */
  var NOISE = [
    'float hsh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p*=2.02;a*=.5;}return s;}'
  ].join('\n');
  var HYPSO = [
    'vec3 hypso(float l){',
    ' vec3 c=vec3(.769,.925,.953);float e=.011;',
    ' c=mix(c,vec3(.804,.933,.871),smoothstep(.2-e,.2+e,l));',
    ' c=mix(c,vec3(.890,.937,.725),smoothstep(.4-e,.4+e,l));',
    ' c=mix(c,vec3(.984,.914,.651),smoothstep(.6-e,.6+e,l));',
    ' c=mix(c,vec3(.996,.851,.416),smoothstep(.8-e,.8+e,l));',
    ' c=mix(c,vec3(.996,.773,.047),smoothstep(1.-e,1.+e,l));',
    ' return c;}'
  ].join('\n');
  var HEAD = '#version 300 es\nprecision highp float;\n';
  var INK = 'vec3(.039,.239,.341)';
  var PAPERC = 'vec3(.953,.973,.98)';

  var TERRAIN_VS = HEAD + [
    'in vec3 aP;in vec2 aSl;in vec2 aBk;',
    'uniform mat4 uVP;uniform float uRise;',
    'out vec3 vW;out float vH;out vec2 vSl;out vec2 vBk;',
    'void main(){',
    ' float h=aP.y>0.?aP.y*uRise:aP.y;',
    ' vW=vec3(aP.x,max(h,0.),aP.z);vH=h;vSl=aSl;vBk=aBk;',
    ' gl_Position=uVP*vec4(vW,1.);}'
  ].join('\n');

  var TERRAIN_FS = HEAD + [
    'in vec3 vW;in float vH;in vec2 vSl;in vec2 vBk;',
    'uniform vec3 uEye;uniform vec3 uL;uniform float uTime,uRise,uHmax;',
    'out vec4 o;',
    NOISE, HYPSO,
    'vec3 lin(vec3 c){return pow(c,vec3(2.2));}',
    'void main(){',
    ' float lv=vH/(uHmax*uRise+1e-4);',
    ' vec3 V=normalize(uEye-vW);',
    ' float sh=mix(1.,vBk.x,uRise),ao=mix(1.,vBk.y,uRise);',
    ' float cl=smoothstep(.52,.78,fbm(vW.xz*1.5+vec2(uTime*.016,uTime*.010)));',
    ' vec3 sunC=vec3(1.,.93,.80)*1.0;',
    ' vec3 col;',
    ' if(vH<0.){',
    '  float depth=clamp(-vH/(uHmax*.30),0.,1.);',
    '  vec2 p=vW.xz*30.;',
    '  vec2 w=vec2(sin(p.x*1.3+uTime*.9+sin(p.y*.7)),cos(p.y*1.1-uTime*.7+sin(p.x*.5)))*.045+vec2(sin(p.x*2.7-uTime*1.4),cos(p.y*2.3+uTime*1.1))*.02;',
    '  vec3 n=normalize(vec3(w.x,1.,w.y));',
    '  vec3 wc=mix(vec3(.60,.87,.93),vec3(.13,.47,.60),pow(depth,.7));',
    '  float fr=pow(1.-max(dot(n,V),0.),3.);',
    '  vec3 sky=vec3(.80,.93,.98);',
    '  float sp=pow(max(dot(reflect(-uL,n),V),0.),80.)*(1.-.6*cl);',
    '  float foam=smoothstep(.07,0.,depth)*(.55+.45*sin(uTime*1.3+vW.x*38.+vW.z*21.));',
    '  col=lin(mix(wc,sky,fr*.5))*(.55+.5*max(dot(n,uL),0.)*(1.-.3*cl))+sunC*sp*.9;',
    '  col=mix(col,lin(vec3(.97,.99,1.)),foam*.5);',
    ' }else{',
    '  vec3 n=normalize(vec3(-vSl.x*uRise,1.,-vSl.y*uRise));',
    '  vec3 hc=hypso(lv);vec3 alb=lin(mix(vec3(dot(hc,vec3(.3,.59,.11))),hc,1.35))*(.94+.1*vn(vW.xz*90.));',
    '  float sun=max(dot(n,uL),0.)*sh*(1.-.30*cl);',
    '  vec3 sky=mix(vec3(.09,.12,.17),vec3(.30,.44,.62),n.y*.5+.5);',
    '  vec3 bounce=vec3(.55,.42,.16)*.10*(1.-n.y);',
    '  col=alb*(sunC*sun*1.7+(sky*.75+bounce)*ao);',
    '  float c1=lv*20.,f1=fwidth(c1)+1e-4,d1=abs(fract(c1-.5)-.5);',
    '  float minor=(1.-smoothstep(0.,1.1*f1,d1))*(1.-smoothstep(.45,.9,f1));',
    '  float c2=lv*5.,f2=fwidth(c2)+1e-4,d2=abs(fract(c2-.5)-.5);',
    '  float major=(1.-smoothstep(0.,1.7*f2,d2))*(1.-smoothstep(.6,1.,f2));',
    '  col=mix(col,lin(' + INK + ')*(.6+.6*sun),clamp(minor*.20+major*.50,0.,1.));',
    '  float shore=1.-smoothstep(0.,.0035,vH);',
    '  col=mix(col,lin(vec3(.97,.99,1.)),shore*.55);',
    ' }',
    ' float dist=length(uEye-vW);',
    ' col=mix(col,lin(' + PAPERC + '),smoothstep(1.6,3.4,dist)*.28);',
    ' o=vec4(pow(col/(1.+col*.12),vec3(1./2.2)),1.);}'
  ].join('\n');

  var WALL_VS = HEAD + [
    'in vec3 aP;in float aT;in vec2 aN;',
    'uniform mat4 uVP;uniform float uRise;uniform float uBase;',
    'out vec3 vW;out vec2 vN;',
    'void main(){',
    ' float top=max(aP.y,0.)*uRise;',
    ' float y=mix(-uBase,top,aT);',
    ' vW=vec3(aP.x,y,aP.z);vN=aN;gl_Position=uVP*vec4(vW,1.);}'
  ].join('\n');

  var WALL_FS = HEAD + [
    'in vec3 vW;in vec2 vN;',
    'uniform vec3 uL;uniform float uHmax;',
    'out vec4 o;',
    HYPSO,
    'vec3 lin(vec3 c){return pow(c,vec3(2.2));}',
    'void main(){',
    ' float lv=vW.y/uHmax;',
    ' vec3 c;',
    ' if(lv<0.){float d=clamp(-lv/.36,0.,1.);c=mix(vec3(.58,.84,.91),vec3(.10,.36,.48),d);}',
    ' else c=hypso(lv)*.86;',
    ' float s=lv*20.,fw=fwidth(s)+1e-4,dl=abs(fract(s-.5)-.5);',
    ' float line=1.-smoothstep(0.,1.3*fw,dl);',
    ' float maj=lv*5.,fm=fwidth(maj)+1e-4,dm=abs(fract(maj-.5)-.5);',
    ' float mline=1.-smoothstep(0.,1.6*fm,dm);',
    ' c=mix(c,' + INK + ',clamp(line*.16+mline*.34,0.,1.));',
    ' vec3 n=vec3(vN.x,0.,vN.y);',
    ' float dif=max(dot(n,uL),0.);float fill=max(dot(n,normalize(vec3(.75,.25,.6))),0.);',
    ' vec3 l=lin(c)*(vec3(1.,.93,.80)*1.3*dif+vec3(1.,.9,.75)*.55*fill+vec3(.30,.40,.55)*.7);',
    ' l*=.8+.2*smoothstep(-.12,.05,vW.y);',
    ' o=vec4(pow(l/(1.+l*.12),vec3(1./2.2)),1.);}'
  ].join('\n');

  var LIT_VS = HEAD + [
    'in vec3 aP;in vec3 aN;in vec3 aC;in vec4 aM;',
    'uniform mat4 uVP;uniform float uRise,uProg,uTime,uFocus,uFocusAmt;',
    'out vec3 vW;out vec3 vN;out vec3 vC;out float vF;out float vK;',
    'void main(){',
    ' vec3 p=aP;float f=0.;',
    ' if(aM.z>-.5||aM.y>=0.){',
    '  float vis=clamp((uProg-aM.y)/.05+.1,0.,1.);',
    '  f=(aM.z>-.5&&abs(aM.z-uFocus)<.5)?uFocusAmt:0.;',
    '  p.y=aM.x*uRise+aP.y*vis+f*.014*(.5+.5*sin(uTime*6.));',
    ' }',
    ' vW=p;vN=aN;vC=aC;vF=f;vK=aM.w;gl_Position=uVP*vec4(p,1.);}'
  ].join('\n');

  var LIT_FS = HEAD + [
    'in vec3 vW;in vec3 vN;in vec3 vC;in float vF;in float vK;',
    'uniform vec3 uL;uniform float uSX,uSZ;',
    'out vec4 o;',
    'vec3 lin(vec3 c){return pow(c,vec3(2.2));}',
    'float lineAt(float d,float w){float f=fwidth(d)+1e-5;return 1.-smoothstep(w-f,w+f,abs(d));}',
    'void main(){',
    ' if(vK>1.5){',
    '  vec2 q=abs(vW.xz-vec2(.07,-.05))-vec2(uSX,uSZ);',
    '  float sd=max(length(max(q,0.))+min(max(q.x,q.y),0.),0.);',
    '  float a=.16*exp(-pow(sd/.06,2.))+.18*exp(-pow(sd/.02,2.));',
    '  o=vec4(vec3(.055,.133,.192)*a,a);return;}',
    ' vec3 n=normalize(vN);',
    ' vec3 base=vC;',
    ' if(vK>.5){',
    '  vec2 e=vec2(uSX,uSZ)-abs(vW.xz);',
    '  float d=min(e.x,e.y);',
    '  float l1=lineAt(d-.016,.0016),l2=lineAt(d-.030,.0007);',
    '  float along=e.x<e.y?vW.z:vW.x;',
    '  float tk=abs(fract(along/.1+.5)-.5)*.1;',
    '  float tick=(1.-smoothstep(.0009,.0014,tk))*step(.0165,d)*step(d,.0295);',
    '  float tk2=abs(fract(along/.02+.5)-.5)*.02;',
    '  float tick2=(1.-smoothstep(.0004,.0008,tk2))*step(.0165,d)*step(d,.0225);',
    '  float pr=clamp(max(max(l1,l2),max(tick*.9,tick2*.6)),0.,1.)*step(0.,d);',
    '  base=mix(vec3(.918,.953,.965),' + INK + ',pr*.72);',
    ' }',
    ' float dif=max(dot(n,uL),0.);',
    ' vec3 l=lin(base)*(vec3(1.,.93,.80)*1.3*dif+vec3(.30,.40,.55)*(.65+.3*n.y));',
    ' l+=vec3(.9,.6,.05)*vF*.35;',
    ' o=vec4(pow(l/(1.+l*.12),vec3(1./2.2)),1.);}'
  ].join('\n');

  var RIB_VS = HEAD + [
    'in vec3 aP;in vec2 aS;',
    'uniform mat4 uVP;uniform float uRise;',
    'out float vS;out float vE;',
    'void main(){',
    ' vS=aS.x;vE=aS.y;',
    ' gl_Position=uVP*vec4(aP.x,aP.y*uRise+.0045,aP.z,1.);}'
  ].join('\n');

  var RIB_FS = HEAD + [
    'in float vS;in float vE;',
    'uniform float uProg,uTime,uAnim;',
    'out vec4 o;',
    'void main(){',
    ' float vis=1.-smoothstep(uProg-.01,uProg,vS);',
    ' if(vis<.01)discard;',
    ' float e=abs(vE);',
    ' float edge=smoothstep(.58,.74,e);',
    ' vec3 c=mix(' + INK + ',' + PAPERC + ',edge);',
    ' float p=mod(uTime*.13,1.25);',
    ' float g=exp(-pow((vS-p)*34.,2.))*step(vS,uProg)*uAnim;',
    ' float head=exp(-pow((vS-uProg)*70.,2.))*(1.-step(.999,uProg));',
    ' c=mix(c,vec3(.996,.78,.05),clamp(g+head,0.,1.)*(1.-edge)*.95);',
    ' float a=(1.-smoothstep(.9,1.,e))*vis;',
    ' o=vec4(c*a,a);}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {};
    for (var i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      var name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p: p, u: u };
  }
  function vao(prog, buf, layout, stride, idx) {
    var v = gl.createVertexArray();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    layout.forEach(function (l) {
      var loc = gl.getAttribLocation(prog.p, l[0]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, l[1], gl.FLOAT, false, stride * 4, l[2] * 4);
    });
    if (idx) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bindVertexArray(null);
    return v;
  }
  function buffer(data, target) {
    var b = gl.createBuffer();
    gl.bindBuffer(target || gl.ARRAY_BUFFER, b);
    gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }

  var P = {}, G = {};
  try {
    P.terrain = program(TERRAIN_VS, TERRAIN_FS);
    P.wall = program(WALL_VS, WALL_FS);
    P.lit = program(LIT_VS, LIT_FS);
    P.rib = program(RIB_VS, RIB_FS);
    G.terrain = vao(P.terrain, buffer(mesh), [['aP', 3, 0], ['aSl', 2, 3], ['aBk', 2, 5]], 7, buffer(tIdx, gl.ELEMENT_ARRAY_BUFFER));
    G.wall = vao(P.wall, buffer(wallBuf), [['aP', 3, 0], ['aT', 1, 3], ['aN', 2, 4]], 6);
    G.lit = vao(P.lit, buffer(litBuf), [['aP', 3, 0], ['aN', 3, 3], ['aC', 3, 6], ['aM', 4, 9]], 13);
    G.rib = vao(P.rib, buffer(ribbon), [['aP', 3, 0], ['aS', 2, 3]], 5);
  } catch (err) {
    if (window.console) console.warn('Relief3D: WebGL шейдері жиналмады, SVG рельефі қолданылады', err);
    return;
  }

  /* ---------- Камера ---------- */
  var FOV = 27 * Math.PI / 180;
  var YAW0 = 14 * Math.PI / 180, PITCH0 = 34 * Math.PI / 180;
  var cam = { yaw: YAW0, pitch: PITCH0, vyaw: 0, vpitch: 0, par: [0, 0], parT: [0, 0] };
  var drag = null, focusIdx = -1, focusAmt = 0, hovering = false;
  var BOX = [];
  [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) {
    BOX.push([sx * SX, slabY - SLAB_T, sz * SZ], [sx * HX, HMAX * 1.07, sz * HZ]);
  }); });
  BOX.push([0, HMAX * 1.07 + POLE, 0]);

  var cw = 0, ch = 0, dpr = 1, VP = null, pts = {}, eye = [0, 0, 1];
  function eyeOf(yaw, pitch, dist) {
    var cp = Math.cos(pitch);
    return [dist * Math.sin(yaw) * cp, 0.06 + dist * Math.sin(pitch), dist * Math.cos(yaw) * cp];
  }
  function viewMatrix(yaw, pitch, dist) { return lookAt(eyeOf(yaw, pitch, dist), [0, 0.06, 0], [0, 1, 0]); }
  // Модельдің кадрға толық сыюы үшін қашықтықты есептейді
  function fitDist(yaw, pitch, asp) {
    var proj = perspective(FOV, asp, 0.1, 20), d = 3, ty = 0;
    for (var it = 0; it < 5; it++) {
      var m = mul(proj, viewMatrix(yaw, pitch, d)), mx = 0, lo = 9, hi = -9;
      BOX.forEach(function (b) { var c = clipOf(m, b[0], b[1], b[2]); mx = Math.max(mx, Math.abs(c[0])); lo = Math.min(lo, c[1]); hi = Math.max(hi, c[1]); });
      d *= Math.max(mx / 0.86, (hi - lo) / 1.6);
      ty = -(hi + lo) / 2 - (small ? 0.02 : 0.07);
    }
    return { dist: d, ty: ty };
  }
  function buildVP(yaw, pitch, dist, ty) {
    var T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, ty, 0, 1]);
    return mul(T, mul(perspective(FOV, cw / ch, 0.1, 20), viewMatrix(yaw, pitch, dist)));
  }

  /* ---------- Кадр ---------- */
  var t0 = performance.now(), dirty = true, raf = 0, visible = true, ready = false, lost = false;
  var smoothDist = 0, smoothTy = 0, slow = 0, last = 0, lastDraw = 0;
  var INTRO = { rise: 1500, draw: 2000, delay: 500 };
  function ease(x) { x = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - x, 3); }

  function setup(prog, vp) { gl.useProgram(prog.p); gl.uniformMatrix4fv(prog.u.uVP, false, vp); }

  function draw(now) {
    var animated = !reduce.matches;
    var t = animated ? (now - t0) / 1000 : 2.0;
    var rise = 1, prog = 1;
    if (animated && now - t0 < INTRO.rise + INTRO.draw) {
      rise = ease((now - t0) / INTRO.rise);
      prog = ease((now - t0 - INTRO.delay) / INTRO.draw);
    }
    if (!ready && (!animated || now - t0 >= INTRO.delay + INTRO.draw)) { ready = true; if (API.onReady) API.onReady(); }

    // камера: инерция, қалқу, меңзер параллаксы
    if (!drag) {
      cam.yaw += cam.vyaw; cam.pitch += cam.vpitch;
      cam.vyaw *= 0.92; cam.vpitch *= 0.92;
      if (Math.abs(cam.vyaw) < 1e-5) cam.vyaw = 0;
      if (Math.abs(cam.vpitch) < 1e-5) cam.vpitch = 0;
    }
    cam.yaw = Math.max(-0.6, Math.min(0.55, cam.yaw));
    cam.pitch = Math.max(0.3, Math.min(0.95, cam.pitch));
    cam.par[0] += (cam.parT[0] - cam.par[0]) * 0.06; cam.par[1] += (cam.parT[1] - cam.par[1]) * 0.06;
    var intro = animated ? (1 - ease((now - t0) / 2400)) * -0.3 : 0;
    var sway = animated && !drag && !hovering ? 0.05 * Math.sin(t * 0.32) : 0;
    var yaw = cam.yaw + cam.par[0] + sway + intro;
    var pitch = cam.pitch + cam.par[1] + (animated ? 0.012 * Math.sin(t * 0.23) : 0);

    var fit = fitDist(yaw, pitch, cw / ch);
    if (!smoothDist) { smoothDist = fit.dist; smoothTy = fit.ty; }
    var settling = Math.abs(fit.dist - smoothDist) > 0.002 || Math.abs(fit.ty - smoothTy) > 0.002;
    smoothDist += (fit.dist - smoothDist) * 0.1; smoothTy += (fit.ty - smoothTy) * 0.1;
    VP = buildVP(yaw, pitch, smoothDist, smoothTy);
    eye = eyeOf(yaw, pitch, smoothDist);

    var want = focusIdx >= 0 ? 1 : 0;
    focusAmt += (want - focusAmt) * 0.18;
    var focusing = Math.abs(want - focusAmt) > 0.01;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    var pr = P.lit;
    setup(pr, VP);
    gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uProg, prog); gl.uniform1f(pr.u.uTime, t);
    gl.uniform1f(pr.u.uFocus, focusIdx); gl.uniform1f(pr.u.uFocusAmt, focusAmt);
    gl.uniform3fv(pr.u.uL, LIGHT); gl.uniform1f(pr.u.uSX, SX); gl.uniform1f(pr.u.uSZ, SZ);
    gl.bindVertexArray(G.lit);
    gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.depthMask(true);   // еден көлеңкесі
    gl.drawArrays(gl.TRIANGLES, 6, SLAB_END - 6);                                  // тақтай

    pr = P.terrain;
    setup(pr, VP);
    gl.uniform3fv(pr.u.uEye, eye); gl.uniform3fv(pr.u.uL, LIGHT);
    gl.uniform1f(pr.u.uTime, t); gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uHmax, HMAX);
    gl.bindVertexArray(G.terrain);
    gl.drawElements(gl.TRIANGLES, tIdx.length, gl.UNSIGNED_INT, 0);

    pr = P.wall;
    setup(pr, VP);
    gl.uniform3fv(pr.u.uL, LIGHT);
    gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uHmax, HMAX); gl.uniform1f(pr.u.uBase, BASE);
    gl.bindVertexArray(G.wall);
    gl.drawArrays(gl.TRIANGLES, 0, wallBuf.length / 6);

    pr = P.rib;
    setup(pr, VP);
    gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uProg, prog); gl.uniform1f(pr.u.uTime, t); gl.uniform1f(pr.u.uAnim, animated ? 1 : 0);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
    gl.bindVertexArray(G.rib);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, (RIB_N + 1) * 2);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.useProgram(P.lit.p);
    gl.bindVertexArray(G.lit);
    gl.drawArrays(gl.TRIANGLES, SLAB_END, litCount - SLAB_END);                    // бекеттер мен реперлер
    gl.bindVertexArray(null);

    // DOM-реперлерге арналған проекция
    KEY.forEach(function (y, n) {
      var p = pinPos[n], c = clipOf(VP, p[0], p[1] * rise + POLE + (y === 2026 ? 0.03 : 0.022), p[2]);
      pts[y] = { x: (c[0] + 1) / 2 * cw, y: (1 - c[1]) / 2 * ch };
    });
    return animated || !!drag || !!cam.vyaw || !!cam.vpitch || settling || focusing ||
      Math.abs(cam.parT[0] - cam.par[0]) > 1e-4 || Math.abs(cam.parT[1] - cam.par[1]) > 1e-4;
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || lost) return;
    // Баяу қозғалыс (су, бұлт көлеңкесі) үшін 30 кадр/с жеткілікті; сүйрегенде — толық жиілік
    if (!drag && !cam.vyaw && !cam.vpitch && now - lastDraw < 28) { schedule(); return; }
    lastDraw = now;
    var again;
    try { again = draw(now); } catch (e) { return fallback(); }
    if (API.onMove) API.onMove();
    // Баяу құрылғы: ажыратымдылықты кемітеміз
    if (last && now - last > 55) slow++; else slow = Math.max(0, slow - 1);
    last = again ? now : 0;
    if (slow > 40 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; resize(); }
    if (again || dirty) { dirty = false; schedule(); }
  }
  function resize() {
    var r = view.getBoundingClientRect();
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    dirty = true; schedule();
  }
  function fallback() {
    lost = true; API.active = false;
    stage.classList.remove('is-3d');
    if (API.onFail) API.onFail();
  }

  /* ---------- Іске қосу ---------- */
  dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
  (function () {
    var r = view.getBoundingClientRect();
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  })();
  try { draw(performance.now()); } catch (e) { if (window.console) console.warn('Relief3D', e); return; }

  stage.classList.add('is-3d');
  API.active = true;
  API.initMs = performance.now() - tStart;
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fallback(); });

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(view); else window.addEventListener('resize', resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { dirty = true; schedule(); } }).observe(view);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { dirty = true; schedule(); } });
  reduce.addEventListener('change', function () { dirty = true; schedule(); });
  schedule();

  /* ---------- Меңзер: сүйреп айналдыру, параллакс, реперді бөлектеу ---------- */
  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* тіркеу міндетті емес */ }
    canvas.classList.add('is-drag');
    cam.vyaw = cam.vpitch = 0;
  });
  canvas.addEventListener('pointermove', function (e) {
    if (drag && e.pointerId === drag.id) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      cam.yaw += dx * 0.0055; cam.vyaw = dx * 0.0044;
      if (e.pointerType === 'mouse') { cam.pitch += dy * 0.0045; cam.vpitch = dy * 0.0036; }
      dirty = true; schedule();
    } else if (e.pointerType === 'mouse' && !reduce.matches) {
      var r = canvas.getBoundingClientRect();
      cam.parT[0] = ((e.clientX - r.left) / r.width - 0.5) * 0.10;
      cam.parT[1] = ((e.clientY - r.top) / r.height - 0.5) * -0.06;
      hovering = true; schedule();
    }
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; canvas.classList.remove('is-drag'); dirty = true; schedule();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', function () { cam.parT[0] = cam.parT[1] = 0; hovering = false; schedule(); });
  canvas.addEventListener('dblclick', function () { cam.yaw = YAW0; cam.pitch = PITCH0; cam.vyaw = cam.vpitch = 0; dirty = true; schedule(); });

  function setFocus(year) { focusIdx = KEY.indexOf(year); dirty = true; schedule(); }
  API.focus = setFocus;
  function bmOf(e) { return e.target.closest && e.target.closest('.bm'); }
  stage.addEventListener('mouseover', function (e) { var b = bmOf(e); if (b) setFocus(+b.getAttribute('data-y')); });
  stage.addEventListener('mouseout', function (e) { if (bmOf(e)) setFocus(0); });
  stage.addEventListener('focusin', function (e) { var b = bmOf(e); if (b) setFocus(+b.getAttribute('data-y')); });
  stage.addEventListener('focusout', function (e) { if (bmOf(e)) setFocus(0); });
})();
