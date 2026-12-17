/* Тәуелсіздік шежіресі — оқиғалардың шартты 3D-модельдері.
   Таза WebGL2, бір ғана контекст: холст экрандағы модельге көшеді, қалғандары оның суретін көрсетеді.
   Модельдер нақты нысандардың көшірмесі емес, жалпылама кескін (жазбада «шартты модель» деп көрсетілген).
   WebGL2 болмаса модель блоктары жасырын қалады, жазбаның мәтіні толық сақталады. */
(function () {
  'use strict';

  var figs = [].slice.call(document.querySelectorAll('.m3d[data-model]'));
  if (!figs.length || !window.IntersectionObserver) return;
  var canvas = document.createElement('canvas');
  canvas.className = 'm3d__cv';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Түстер (сайт палитрасы) ---------- */
  var NAVY = [0.039, 0.239, 0.341], GOLD = [0.996, 0.773, 0.047], SKY = [0, 0.686, 0.792],
    PAPER = [0.953, 0.973, 0.98], STEEL = [0.7, 0.75, 0.79], WHITE = [0.94, 0.95, 0.96],
    GLASS = [0.55, 0.82, 0.9], DARK = [0.16, 0.2, 0.24], RED = [0.78, 0.3, 0.24];

  /* ---------- Геометрия: үшбұрыштар (позиция, нормаль, түс) ---------- */
  function Mesh() { this.v = []; }
  Mesh.prototype.tri = function (a, b, c, col, na, nb, nc) {
    if (!na) {
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(n[0], n[1], n[2]) || 1;
      na = nb = nc = [n[0] / l, n[1] / l, n[2] / l];
    }
    var v = this.v;
    [[a, na], [b, nb], [c, nc]].forEach(function (p) { v.push(p[0][0], p[0][1], p[0][2], p[1][0], p[1][1], p[1][2], col[0], col[1], col[2]); });
  };
  Mesh.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  // Тік ось бойынша айналу денесі: prof = [[радиус, биіктік], ...]
  Mesh.prototype.lathe = function (prof, seg, col, off, flat) {
    off = off || [0, 0, 0];
    for (var i = 0; i < prof.length - 1; i++) {
      var r0 = prof[i][0], y0 = prof[i][1], r1 = prof[i + 1][0], y1 = prof[i + 1][1];
      var dr = r1 - r0, dy = y1 - y0, nl = Math.hypot(dr, dy) || 1, ny = -dr / nl, nr = dy / nl;
      for (var k = 0; k < seg; k++) {
        var a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
        var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        var p00 = [off[0] + r0 * c0, off[1] + y0, off[2] + r0 * s0], p01 = [off[0] + r0 * c1, off[1] + y0, off[2] + r0 * s1];
        var p10 = [off[0] + r1 * c0, off[1] + y1, off[2] + r1 * s0], p11 = [off[0] + r1 * c1, off[1] + y1, off[2] + r1 * s1];
        if (flat) { this.tri(p00, p10, p11, col); this.tri(p00, p11, p01, col); }
        else {
          var n0 = [nr * c0, ny, nr * s0], n1 = [nr * c1, ny, nr * s1];
          this.tri(p00, p10, p11, col, n0, n0, n1); this.tri(p00, p11, p01, col, n0, n1, n1);
        }
      }
    }
  };
  Mesh.prototype.box = function (c, h, col) {
    var x0 = c[0] - h[0], x1 = c[0] + h[0], y0 = c[1] - h[1], y1 = c[1] + h[1], z0 = c[2] - h[2], z1 = c[2] + h[2];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  };
  Mesh.prototype.sphere = function (c, r, col, seg) {
    seg = seg || 32;
    var prof = [];
    for (var i = 0; i <= seg / 2; i++) { var a = -Math.PI / 2 + i / (seg / 2) * Math.PI; prof.push([Math.cos(a) * r, Math.sin(a) * r]); }
    this.lathe(prof, seg, col, c);
  };
  // Екі нүкте арасындағы цилиндр (тірек, арқалық)
  Mesh.prototype.rod = function (a, b, r, col, seg) {
    seg = seg || 8;
    var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
    d = [d[0] / L, d[1] / L, d[2] / L];
    var t = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    var u = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], ul = Math.hypot(u[0], u[1], u[2]);
    u = [u[0] / ul, u[1] / ul, u[2] / ul];
    var w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    function ring(a0) { var c = Math.cos(a0), s = Math.sin(a0); return [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s]; }
    function at(o, n) { return [o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r]; }
    for (var k = 0; k < seg; k++) {
      var n0 = ring(k / seg * Math.PI * 2), n1 = ring((k + 1) / seg * Math.PI * 2);
      this.tri(at(a, n0), at(b, n0), at(b, n1), col, n0, n0, n1);
      this.tri(at(a, n0), at(b, n1), at(a, n1), col, n0, n1, n1);
    }
  };

  /* ---------- Модельдер (жалпылама кескін, мемлекеттік рәміздерсіз) ---------- */
  var BUILD = {
    yurt: function (m) {
      m.lathe([[.48,0],[.48,.35],[.39,.46],[.14,.61],[.12,.64]],48,PAPER);
      for (var i=0;i<24;i++) {
        var a=i*Math.PI/12;
        m.rod([.48*Math.sin(a),.35,.48*Math.cos(a)],[.12*Math.sin(a),.64,.12*Math.cos(a)],.008,GOLD,6);
      }
      m.lathe([[.49,.29],[.49,.33]],48,SKY);
      m.lathe([[.14,.61],[.14,.65],[.105,.65]],32,RED);
      m.box([0,.15,.48],[.106,.15,.02],NAVY);
    },
    rocket: function (m) {
      m.lathe([[.11,0],[.07,.12],[.10,.14],[.10,.86],[.14,.93],[.14,1.09],[0,1.33]],32,WHITE);
      m.lathe([[.102,.68],[.102,.77]],32,SKY);
      for(var i=0;i<4;i++){
        var off=[.18*Math.sin(i*Math.PI/2),0,.18*Math.cos(i*Math.PI/2)];
        m.lathe([[.085,0],[.06,.1],[.08,.13],[.08,.46],[0,.68]],24,STEEL,off);
        m.lathe([[.082,.12],[.082,.17]],24,RED,off);
      }
    },
    // Ашық кітап: мұқаба, беттер, түптеме, алтын өрнек жолақтары
    book: function (m) {
      var tilt = 0.16;
      for (var s = -1; s <= 1; s += 2) {
        var cx = s * 0.36, rot = function (p) { return [p[0], p[1] + Math.abs(p[0]) * tilt, p[2]]; };
        m.quad(rot([cx - 0.36, 0, 0.5]), rot([cx + 0.36, 0, 0.5]), rot([cx + 0.36, 0, -0.5]), rot([cx - 0.36, 0, -0.5]), NAVY);
        for (var k = 0; k < 6; k++) {
          var y = 0.012 + k * 0.008;
          m.quad(rot([cx - 0.34, y, 0.48]), rot([cx + 0.34, y, 0.48]), rot([cx + 0.34, y, -0.48]), rot([cx - 0.34, y, -0.48]), PAPER);
        }
        for (var l = 0; l < 9; l++) {
          var z = -0.36 + l * 0.08, w = l === 0 ? 0.18 : 0.26 - (l % 3) * 0.04, yy = 0.062;
          m.quad(rot([cx - w, yy, z + 0.008]), rot([cx + w, yy, z + 0.008]), rot([cx + w, yy, z - 0.008]), rot([cx - w, yy, z - 0.008]), l === 0 ? GOLD : [0.62, 0.68, 0.74]);
        }
      }
      m.box([0, 0.01, 0], [0.02, 0.03, 0.5], NAVY);
      m.box([0, -0.02, 0], [0.76, 0.012, 0.52], NAVY);
      m.box([0, -0.005, 0.505], [0.74, 0.004, 0.006], GOLD);
    },
    // Тиын: жиегі бедерлі диск, ортасында ₸ белгісі (валюта белгісі, рәміз емес)
    coin: function (m) {
      var R = 0.5, T = 0.06, seg = 96, G2 = [1, 0.86, 0.36];
      function p(a, r, y) { return [r * Math.cos(a), y, r * Math.sin(a)]; }
      for (var k = 0; k < seg; k++) {
        var a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, rr = k % 2 ? R : R * 0.98;
        m.quad(p(a0, rr, -T), p(a0, rr, T), p(a1, rr, T), p(a1, rr, -T), GOLD);
        m.tri([0, T, 0], p(a1, R, T), p(a0, R, T), GOLD);
        m.tri([0, -T, 0], p(a0, R, -T), p(a1, R, -T), GOLD);
      }
      for (var s = -1; s <= 1; s += 2) {
        m.lathe([[0.44, 0], [0.44, 0.014], [0.415, 0.014], [0.415, 0]], seg, G2, [0, s * T, 0], true);
        var y = s * (T + 0.012);
        m.box([0, y, -0.2], [0.22, 0.012, 0.035], G2);
        m.box([0, y, -0.08], [0.22, 0.012, 0.035], G2);
        m.box([0, y, 0.12], [0.038, 0.012, 0.17], G2);
      }
      // Тігінен қою: X осі бойынша 90°
      for (var i = 0; i < m.v.length; i += 9) {
        var yy = m.v[i + 1], zz = m.v[i + 2], ny = m.v[i + 4], nz = m.v[i + 5];
        m.v[i + 1] = -zz; m.v[i + 2] = yy; m.v[i + 4] = -nz; m.v[i + 5] = ny;
      }
    },
    // Сайлау жәшігі: мөлдір қорап, саңылау, бюллетень
    ballot: function (m) {
      m.box([0, 0.02, 0], [0.42, 0.02, 0.32], NAVY);
      m.box([0, 0.36, 0], [0.4, 0.32, 0.3], GLASS);
      m.box([0, 0.695, 0], [0.42, 0.018, 0.32], NAVY);
      m.box([0, 0.714, 0], [0.18, 0.003, 0.02], DARK);
      m.box([0, 0.84, 0], [0.15, 0.13, 0.004], PAPER);
      m.box([-0.03, 0.9, 0.005], [0.09, 0.006, 0.002], NAVY);
      m.box([-0.03, 0.86, 0.005], [0.09, 0.006, 0.002], NAVY);
      m.box([-0.06, 0.82, 0.005], [0.06, 0.006, 0.002], NAVY);
      m.box([0.1, 0.8, 0.005], [0.022, 0.022, 0.002], GOLD);
      m.box([0, 0.12, 0], [0.13, 0.004, 0.09], PAPER);
      m.box([0.06, 0.135, -0.05], [0.12, 0.004, 0.08], PAPER);
    },
    // Шар тәрізді павильон: шыны шар, алтын меридиандар мен параллельдер, тұғыр
    sphere: function (m) {
      m.lathe([[0.4, 0], [0.4, 0.05], [0.22, 0.08], [0.22, 0.2], [0, 0.2]], 48, STEEL, null, true);
      m.rod([0,.18,0],[0,1,0],.052,NAVY,16);
      for(var floor=1;floor<=6;floor++){
        var h=.22+floor*.11, radius=Math.sqrt(.41*.41-(h-.62)*(h-.62));
        m.lathe([[radius,h],[radius,h+.012],[0,h+.012]],32,STEEL);
      }
      var R = 0.447, i, k;
      for (i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2;
        for (k = 0; k < 16; k++) {
          var b0 = -Math.PI / 2 + k / 16 * Math.PI, b1 = -Math.PI / 2 + (k + 1) / 16 * Math.PI;
          m.rod([R * Math.cos(b0) * Math.cos(a), 0.62 + R * Math.sin(b0), R * Math.cos(b0) * Math.sin(a)],
            [R * Math.cos(b1) * Math.cos(a), 0.62 + R * Math.sin(b1), R * Math.cos(b1) * Math.sin(a)], 0.006, GOLD, 6);
        }
      }
      for (i = -2; i <= 2; i++) {
        var y = R * Math.sin(i * 0.5), r = Math.sqrt(R * R - y * y);
        for (k = 0; k < 32; k++) {
          var a0 = k / 32 * Math.PI * 2, a1 = (k + 1) / 32 * Math.PI * 2;
          m.rod([r * Math.cos(a0), 0.62 + y, r * Math.sin(a0)], [r * Math.cos(a1), 0.62 + y, r * Math.sin(a1)], 0.006, GOLD, 6);
        }
      }
      m.shell=m.v.length/9;
      m.sphere([0, 0.62, 0], 0.44, GLASS, 48);
    },
    // Теңіздегі мұнай платформасы: тіректер, палуба, мұнара, тікұшақ алаңы
    rig: function (m) {
      m.lathe([[0.5, -0.01], [0.5, 0], [0, 0]], 64, SKY, null, true);
      var L = [[-0.25, -0.18], [0.25, -0.18], [0.25, 0.18], [-0.25, 0.18]], i;
      L.forEach(function (q) { m.rod([q[0], 0, q[1]], [q[0], 0.34, q[1]], 0.035, GOLD, 14); });
      m.rod([L[0][0], 0.12, L[0][1]], [L[1][0], 0.22, L[1][1]], 0.01, STEEL);
      m.rod([L[2][0], 0.12, L[2][1]], [L[3][0], 0.22, L[3][1]], 0.01, STEEL);
      m.box([0, 0.37, 0], [0.34, 0.03, 0.25], DARK);
      m.box([0.12, 0.47, 0.06], [0.16, 0.07, 0.15], WHITE);
      m.box([0.12, 0.47, 0.212], [0.12, 0.012, 0.003], SKY);
      // Бұрғылау мұнарасы
      var b = 0.1, t = 0.025, h0 = 0.4, h1 = 0.95, cx = -0.16, cz = -0.06;
      var C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (i = 0; i < 4; i++) {
        var p = C[i], q = C[(i + 1) % 4];
        m.rod([cx + p[0] * b, h0, cz + p[1] * b], [cx + p[0] * t, h1, cz + p[1] * t], 0.008, RED);
        for (var k = 0; k < 4; k++) {
          var f0 = k / 4, f1 = (k + 1) / 4, w0 = b + (t - b) * f0, w1 = b + (t - b) * f1;
          m.rod([cx + p[0] * w0, h0 + (h1 - h0) * f0, cz + p[1] * w0], [cx + q[0] * w1, h0 + (h1 - h0) * f1, cz + q[1] * w1], 0.004, WHITE, 5);
        }
      }
      // Тікұшақ алаңы және кран
      m.rod([0.3, 0.4, -0.16], [0.42, 0.52, -0.16], 0.012, STEEL);
      m.lathe([[0.13, 0.52], [0.13, 0.535], [0, 0.535]], 32, NAVY, [0.42, 0, -0.16], true);
      m.lathe([[0.09, 0.536], [0.1, 0.536]], 32, GOLD, [0.42, 0, -0.16], true);
      m.rod([0.25, 0.4, 0.2], [0.25, 0.62, 0.2], 0.014, GOLD);
      m.rod([0.25, 0.62, 0.2], [-0.05, 0.7, 0.34], 0.01, GOLD);
    },
    // Салқындату мұнарасы: гиперболоид пішін, жолақ, қосалқы ғимарат
    tower: function (m) {
      m.lathe([[0.62, -0.01], [0.62, 0], [0, 0]], 64, [0.82, 0.86, 0.8], null, true);
      var prof = [], prof2 = [], i;
      for (i = 0; i <= 24; i++) {
        var y = i / 24, r = 0.17 + 0.16 * Math.pow(Math.abs(y - 0.72) / 0.72, 1.7) * (y < 0.72 ? 1 : 0.55);
        prof.push([r, 0.04 + y * 0.92]);
      }
      m.lathe(prof, 56, WHITE);
      for (i = 24; i >= 0; i--) prof2.push([prof[i][0] - 0.012, prof[i][1]]);
      m.lathe(prof2, 56, [0.55, 0.6, 0.64]);
      m.lathe([[prof[24][0], 0.96], [prof[24][0] - 0.012, 0.96]], 56, WHITE, null, true);
      var bi = 18;
      m.lathe([[prof[bi][0] + 0.003, prof[bi][1]], [prof[bi + 1][0] + 0.003, prof[bi + 1][1]]], 56, SKY);
      for (i = 0; i < 24; i++) {
        var a = i / 24 * Math.PI * 2, r0 = prof[0][0];
        m.rod([r0 * Math.cos(a), 0, r0 * Math.sin(a)], [r0 * Math.cos(a + 0.13), 0.06, r0 * Math.sin(a + 0.13)], 0.008, STEEL, 5);
      }
      m.box([0.42, 0.11, 0.1], [0.12, 0.11, 0.16], NAVY);
      m.box([0.42, 0.225, 0.1], [0.125, 0.008, 0.165], GOLD);
      m.box([0.28, 0.05, 0.3], [0.05, 0.05, 0.05], STEEL);
    }
  };

  /* ---------- Шейдер ---------- */
  var VS = '#version 300 es\nin vec3 aP;in vec3 aN;in vec3 aC;uniform mat4 uM,uVP;out vec3 vN;out vec3 vC;out vec3 vW;' +
    'void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vC=aC;gl_Position=uVP*w;}';
  var FS = '#version 300 es\nprecision highp float;in vec3 vN;in vec3 vC;in vec3 vW;uniform vec3 uEye;uniform float uAlpha;out vec4 o;' +
    'void main(){vec3 n=normalize(vN);vec3 v=normalize(uEye-vW);if(dot(n,v)<0.)n=-n;' +
    'vec3 L=normalize(vec3(-.55,.75,.6)),F=normalize(vec3(.7,.2,.4));vec3 c=pow(vC,vec3(2.2));' +
    'float d=max(dot(n,L),0.),f=max(dot(n,F),0.),sp=pow(max(dot(reflect(-L,n),v),0.),48.),rim=pow(1.-max(dot(n,v),0.),3.);' +
    'vec3 l=c*(vec3(1.,.95,.86)*1.35*d+vec3(.55,.68,.8)*.45*f+mix(vec3(.16,.2,.26),vec3(.42,.5,.6),n.y*.5+.5))+vec3(1.)*sp*.4+vec3(.6,.8,.9)*rim*.22;' +
    'o=vec4(pow(l/(1.+l*.1),vec3(1./2.2)),uAlpha);}';
  function sh(t, src) {
    var s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog, U = {};
  function init() {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));

  ['uM', 'uVP', 'uEye', 'uAlpha'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  }
  try {init();} catch(e){return;}
  var meshes = {};
  function meshOf(name) {
    if (meshes[name]) return meshes[name];
    var m = new Mesh(); BUILD[name](m);
    var data = new Float32Array(m.v), vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [['aP', 0], ['aN', 3], ['aC', 6]].forEach(function (a) {
      var loc = gl.getAttribLocation(prog, a[0]);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, a[1] * 4);
    });
    gl.bindVertexArray(null);
    var lo = [9, 9, 9], hi = [-9, -9, -9];
    for (var i = 0; i < data.length; i += 9) for (var k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], data[i + k]); hi[k] = Math.max(hi[k], data[i + k]); }
    return (meshes[name] = { vao: vao, shell:m.shell, n: data.length / 9, c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
      r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 });
  }

  /* ---------- Матрицалар ---------- */
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
  }
  function persp(f, asp, n, fr) { var t = 1 / Math.tan(f / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (fr + n) / (n - fr); m[11] = -1; m[14] = 2 * fr * n / (n - fr); return m; }
  function look(e, t) {
    var z = [e[0] - t[0], e[1] - t[1], e[2] - t[2]], zl = Math.hypot(z[0], z[1], z[2]); z = [z[0] / zl, z[1] / zl, z[2] / zl];
    var x = [z[2], 0, -z[0]], xl = Math.hypot(x[0], x[2]) || 1; x = [x[0] / xl, 0, x[2] / xl];
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], m = new Float32Array(16);
    m[0] = x[0]; m[4] = x[1]; m[8] = x[2]; m[1] = y[0]; m[5] = y[1]; m[9] = y[2]; m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
    m[12] = -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]); m[13] = -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]); m[14] = -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]); m[15] = 1;
    return m;
  }
  function rotY(a) { var m = new Float32Array(16), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; m[5] = 1; m[15] = 1; return m; }

  /* ---------- Сурет салу ---------- */
  var cur = null, raf = 0, last = 0;
  // Бастапқы көрініс [бұрылу, еңіс]: тиын бетімен, кітап жоғарыдан
  var VIEW = { coin: [0.25, 0.12], book: [0.35, 0.8] };
  // Өлшем ResizeObserver арқылы сақталады: айналдыру кезінде әр кадрда беттің орналасуы қайта сұралмайды
  function size(f) {
    if (f._wh) return f._wh;
    var r = f.querySelector('.m3d__stage').getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    return [Math.max(1, Math.round(r.width * dpr)), Math.max(1, Math.round(r.height * dpr))];
  }
  var ro = 'ResizeObserver' in window && new ResizeObserver(function (en) {
    en.forEach(function (e) {
      var f = e.target.closest('.m3d'), dpr = Math.min(window.devicePixelRatio || 1, 2), c = e.contentRect;
      f._wh = [Math.max(1, Math.round(c.width * dpr)), Math.max(1, Math.round(c.height * dpr))];
      if (f === cur) kick();
    });
  });
  // Суретті PNG-ге айналдыру ауыр: оны айналдыру тынған сәтке қалдырамыз
  var idle = window.requestIdleCallback ? function (fn) { requestIdleCallback(fn, { timeout: 800 }); } : function (fn) { setTimeout(fn, 120); };
  function draw(f) {
    var wh = size(f), w = wh[0], h = wh[1];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    var mesh = meshOf(f.getAttribute('data-model')), st = f._st;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.useProgram(prog);
    // Модель кадрға толық сыюы үшін қашықтық тар өлшемге қарай таңдалады
    var fov = 0.6, asp = w / h, half = Math.atan(Math.tan(fov / 2) * Math.min(1, asp)), d = mesh.r / Math.sin(half) * 1.04 / (st.zoom || 1);
    var e = [0, mesh.c[1] + d * Math.sin(st.pitch), d * Math.cos(st.pitch)];
    gl.uniformMatrix4fv(U.uVP, false, mul(persp(fov, asp, d * 0.1, d * 4), look(e, mesh.c)));
    gl.uniformMatrix4fv(U.uM, false, mul(rotY(st.yaw), (function () { var t = new Float32Array(16); t[0] = t[5] = t[10] = t[15] = 1; t[12] = -mesh.c[0]; t[14] = -mesh.c[2]; return t; })()));
    gl.uniform3fv(U.uEye, e);
    gl.bindVertexArray(mesh.vao);
    gl.uniform1f(U.uAlpha,1);
    gl.drawArrays(gl.TRIANGLES,0,mesh.shell || mesh.n);
    if(mesh.shell){
      if(!document.body.classList.contains('eco')){
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(U.uAlpha,.38);
        gl.enable(gl.CULL_FACE);
      }
      gl.drawArrays(gl.TRIANGLES,mesh.shell,mesh.n-mesh.shell);
      gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
    }
    gl.bindVertexArray(null);
  }
  function holder() { var p = canvas.parentNode; return p && p.closest('.m3d'); }
  // Модельдің суреті: холст басқа модельге көшкенде орнында қалады
  function poster(f) {
    draw(f);
    f.querySelector('.m3d__poster').src = canvas.toDataURL('image/png');
    var hf = holder();
    if (hf && hf !== f) draw(hf);
  }
  function frame(now) {
    raf = 0;
    if (!cur || !cur.isConnected || document.hidden) { last = 0; return; }
    var st = cur._st, dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (!st.drag) st.yaw += reduce.matches ? 0 : st.vy;
    st.vy *= Math.pow(0.9, dt * 60);
    if (Math.abs(st.vy) < 1e-4) st.vy = 0;
    draw(cur);
    if (!reduce.matches && st.vy && !st.drag) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function activate(f) {
    if (cur !== f) {
      var hf = holder();
      if (hf && hf !== f && hf.isConnected && hf.clientWidth) poster(hf);
      cur = f; last = 0;
      f.querySelector('.m3d__stage').appendChild(canvas);
    }
    kick();
  }

  function mount(f) {
    var v0 = VIEW[f.getAttribute('data-model')] || [0.6, 0.32];
    f._st = { yaw: v0[0], pitch: v0[1], vy: 0, drag: null };
    var stage = f.querySelector('.m3d__stage');
    if (ro) ro.observe(stage);
    stage.addEventListener('pointerdown', function (e) {
      activate(f);
      f._st.drag = { x: e.clientX, y: e.clientY }; f._st.vy = 0;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* міндетті емес */ }
    });
    stage.addEventListener('pointermove', function (e) {
      var st = f._st; if (!st.drag) return;
      var dx = e.clientX - st.drag.x, dy = e.clientY - st.drag.y;
      st.drag = { x: e.clientX, y: e.clientY };
      st.yaw += dx * 0.012; st.vy = dx * 0.002;
      if (e.pointerType !== 'touch') st.pitch = Math.max(-0.2, Math.min(1.1, st.pitch + dy * 0.006));
      kick();
    });
    function up() { f._st.drag = null; kick(); }
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    // Пернетақта: көрсеткілермен айналдыру
    stage.addEventListener('keydown', function (e) {
      var st = f._st, k = e.key;
      if (k === 'ArrowLeft') st.yaw -= 0.3;
      else if (k === 'ArrowRight') st.yaw += 0.3;
      else if (k === 'ArrowUp') st.pitch = Math.min(1.1, st.pitch + 0.15);
      else if (k === 'ArrowDown') st.pitch = Math.max(-0.2, st.pitch - 0.15);
      else return;
      e.preventDefault(); activate(f); draw(f);
    });
    stage.addEventListener('focus', function () { activate(f); });
    f.classList.add('is-on');
  }
  figs.forEach(mount);

  // Экранға шыққан модель «тірі» болады; алғаш жақындағанда оның суреті дайындалады
  var io = new IntersectionObserver(function (en) {
    en.forEach(function (e) {
      var f = e.target;
      if (e.isIntersecting) {
        if (!f._posted) { f._posted = true; idle(function () { if (holder() !== f) poster(f); }); }
        if (e.intersectionRatio >= 0.5 && !document.querySelector('dialog.atlas[open] .model')) activate(f);
      } else if (cur === f) { cur = null; }
    });
  }, { threshold: [0, 0.5], rootMargin: '200px 0px' });
  figs.forEach(function (f) { io.observe(f); });
  document.addEventListener('visibilitychange', kick);
  if (reduce.addEventListener) reduce.addEventListener('change', kick);
  var museum;
  var ro = new ResizeObserver(kick);
  window.showModel = function(f,action){
    if (!f) {
      ro.disconnect(); museum = null;
      if (cur && !cur.isConnected) cur = null;
      if (!canvas.isConnected) canvas.remove();
      return;
    }
    if(gl.isContextLost())return;
    if(museum!==f){
      ro.disconnect(); museum=f;

      ro.observe(f); mount(f);
    }
    var st=f._st;
    if(action==='reset'||action==='front'||action==='back'){
      var view=VIEW[f.dataset.model]||[.6,.32];
      st.yaw=action==='reset'?view[0]:action==='front'?0:Math.PI;
      st.pitch=action==='reset'?view[1]:action==='front'?.23:.88;
      st.zoom=action==='reset'?1:1.55; st.vy=0;
    }
    if(action==='in'||action==='out')st.zoom=Math.min(2.6,Math.max(.7,(st.zoom||1)*(action==='in'?1.25:.8)));
    if(action==='turn')st.yaw+=Math.PI/4;
    activate(f);draw(f);return canvas;
  };
  canvas.addEventListener('webglcontextrestored', function(){
    init();meshes={};
    figs.forEach(function(f){f.classList.add('is-on');f._posted=false;io.unobserve(f);io.observe(f);});
    if(museum && museum.isConnected)activate(museum);
  });
  canvas.addEventListener('webglcontextlost' , function (e) {
    e.preventDefault(); cur = null;
    figs.forEach(function (f) { if (!f.querySelector('.m3d__poster').getAttribute('src')) f.classList.remove('is-on'); });
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  });
})();
