/* Тәуелсіздік шежіресі — басты экрандағы үш өлшемді шартты рельеф.
   Таза WebGL2, кітапхана жоқ. Жер бедері — абстрактілі: нақты географиялық карта емес.
   Биіктік картасы видеокартада бір рет «пісіріледі» (2048 px), жарық пен нормаль әр пиксельде есептеледі,
   жол рельефке тікелей салынады (декаль), көлеңке мен AO да видеокартада пісіріледі.
   Биіктік белдеулері шежіренің бес кезеңіне сәйкес; қою көк жол — 1991 жылдан 2026 жылға дейінгі траверс.
   WebGL2 жоқ не контекст жоғалса, сайт CSS-көлбеу SVG рельефіне қайтады (main.js бәрін сол күйде орналастырады). */
(function () {
  'use strict';

  var tStart = performance.now();
  var stage = document.getElementById('stage');
  if (!stage) return;
  var view = stage.querySelector('.view');
  var canvas = view && view.querySelector('.relief3d');
  if (!canvas) return;
  var ctl = view.querySelector('.r3d-ctl');

  var pts = {};
  var API = window.Relief3D = {
    active: false, onMove: null, onReady: null, onFail: null, initMs: 0,
    points: function () { return pts; }, focus: function () {}
  };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var small = window.matchMedia('(max-width: 767px)').matches;
  var lowMem = !!(navigator.deviceMemory && navigator.deviceMemory < 4);
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return;

  /* ---------- Тұрақтылар ---------- */
  var HMAX = 0.7;           // 1.0 деңгейдің әлемдік биіктігі
  var BASE = 0.07;          // блоктың түбі: y = -BASE
  var SLAB_T = 0.035;       // тақтайдың қалыңдығы
  var HX = 0.80, HZ = 0.50; // жер бедерінің жартылай өлшемі
  var SX = 0.88, SZ = 0.58; // тақтайдың жартылай өлшемі
  var KEY = [1991, 1996, 2006, 2016, 2022, 2026];
  var POLE = 0.1;
  var LIGHT = norm3([-0.62, 0.58, 0.50]);
  // Бағдарламалық рендерер (видеокартасыз) — жеңіл сапа: пісіру мен кадр процессорда жүреді
  var dbg = gl.getExtension('WEBGL_debug_renderer_info');
  var soft = /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  var economy = false, fast = 0, selected = false;
  var hiq = !small && !lowMem && !soft && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
  var TW = soft ? 512 : hiq ? 2048 : 1024, TH = TW * 5 / 8;   // биіктік картасы
  var SW = TW / 2, SH = TH / 2;                  // көлеңке мен AO картасы
  var GX = soft ? 129 : hiq ? 641 : 321, GZ = (GX - 1) * 5 / 8 + 1; // тор төбелері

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
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w];
  }
  // Жол: S-тәрізді қисық, оңтүстік-батыстан (1991) солтүстік-шығысқа (2026). GLSL-дегі pathAt-пен бірдей.
  function pathAt(s) { return [-0.66 + 1.32 * s, 0.30 - 0.60 * s + 0.085 * Math.sin(2 * Math.PI * s)]; }

  /* ---------- Шейдерлер ---------- */
  var HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
  var COMMON = [
    'const float HX=' + HX.toFixed(3) + ',HZ=' + HZ.toFixed(3) + ',HMAX=' + HMAX.toFixed(3) + ';',
    'vec2 pathAt(float s){return vec2(-.66+1.32*s,.30-.60*s+.085*sin(6.2831853*s));}',
    'vec3 lin(vec3 c){return pow(c,vec3(2.2));}',
    'vec3 tone(vec3 l){return pow(l/(1.+l*.12),vec3(1./2.2));}'
  ].join('\n');
  // Оралған биіктік: R,G — 16 биттік деңгей; texelFetch арқылы ғана оқылады
  var HFETCH = [
    'uniform sampler2D uH;uniform vec2 uHRes;',
    'float hT(ivec2 i){vec4 c=texelFetch(uH,clamp(i,ivec2(0),ivec2(uHRes)-1),0);return((c.r*65280.+c.g*255.)/65535.*2.-.5)*HMAX;}',
    'vec2 uvOf(vec2 xz){return vec2((xz.x+HX)/(2.*HX),(xz.y+HZ)/(2.*HZ));}',
    'float hBil(vec2 uv){vec2 g=uv*(uHRes-1.);ivec2 i=ivec2(floor(g));vec2 f=g-floor(g);',
    ' return mix(mix(hT(i),hT(i+ivec2(1,0)),f.x),mix(hT(i+ivec2(0,1)),hT(i+ivec2(1,1)),f.x),f.y);}'
  ].join('\n');
  var HYPSO = [
    'vec3 hypso(float l){',
    ' vec3 c=vec3(.769,.925,.953);float e=.010;',
    ' c=mix(c,vec3(.804,.933,.871),smoothstep(.2-e,.2+e,l));',
    ' c=mix(c,vec3(.890,.937,.725),smoothstep(.4-e,.4+e,l));',
    ' c=mix(c,vec3(.984,.914,.651),smoothstep(.6-e,.6+e,l));',
    ' c=mix(c,vec3(.996,.851,.416),smoothstep(.8-e,.8+e,l));',
    ' c=mix(c,vec3(.996,.773,.047),smoothstep(1.-e,1.+e,l));',
    ' return c;}'
  ].join('\n');
  var VNOISE = [
    'float hsh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}',
    'float cloud(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.02+vec2(5.1,1.3);a*=.5;}return s;}'
  ].join('\n');
  var INK = 'vec3(.039,.239,.341)';
  var PAPERC = 'vec3(.953,.973,.98)';
  var GOLDC = 'vec3(.996,.773,.047)';

  var QUAD_VS = HEAD + 'in vec2 aP;void main(){gl_Position=vec4(aP,0.,1.);}';

  // 1-өту: биіктік + жолға дейінгі қашықтық (A) + жол параметрі s (B)
  var BAKE_H_FS = HEAD + [
    'uniform vec2 uRes;out vec4 o;',
    COMMON,
    'uint hash32(ivec2 p){uvec2 q=uvec2(p+ivec2(32768));uint h=q.x*374761393u+q.y*668265263u;h=(h^(h>>13u))*1274126177u;return h^(h>>16u);}',
    'vec2 grad(ivec2 p){float a=float(hash32(p))*(6.2831853/4294967295.);return vec2(cos(a),sin(a));}',
    'float gn(vec2 p){vec2 i=floor(p),f=p-i;vec2 u=f*f*f*(f*(f*6.-15.)+10.);ivec2 I=ivec2(i);',
    ' float a=dot(grad(I),f),b=dot(grad(I+ivec2(1,0)),f-vec2(1,0)),c=dot(grad(I+ivec2(0,1)),f-vec2(0,1)),d=dot(grad(I+ivec2(1,1)),f-vec2(1,1));',
    ' return mix(mix(a,b,u.x),mix(c,d,u.x),u.y)*1.42;}',
    'const mat2 RT=mat2(.8,.6,-.6,.8);',
    'float fbm(vec2 p,int n){float s=0.,a=.5,t=0.;for(int i=0;i<8;i++){if(i>=n)break;s+=a*gn(p);t+=a;p=RT*p*2.03+vec2(17.3,-9.1);a*=.5;}return s/t;}',
    'float ridged(vec2 p,int n){float s=0.,a=.5,t=0.,w=1.;for(int i=0;i<8;i++){if(i>=n)break;float r=1.-abs(gn(p));r*=r;s+=a*r*w;t+=a;w=clamp(r*1.5,0.,1.);p=RT*p*2.07+vec2(3.7,8.2);a*=.5;}return s/t;}',
    // Кезең шектері жылдарға сәйкес: 0.2/0.4/0.6/0.8 деңгейі — 1996/2006/2016/2022 басында
    'float lin1(float s){',
    ' if(s<=0.)return .07+s*.6;',
    ' if(s>=1.)return min(1.07,.97+(s-1.)*.35);',
    ' float SK[6]=float[6](0.,4.5/35.,14.5/35.,24.5/35.,30.5/35.,1.);',
    ' float LV[6]=float[6](.07,.2,.4,.6,.8,.97);',
    ' for(int i=1;i<6;i++)if(s<=SK[i])return mix(LV[i-1],LV[i],(s-SK[i-1])/(SK[i]-SK[i-1]));',
    ' return .97;}',
    'float levelS(float s){return(lin1(s-.025)+2.*lin1(s)+lin1(s+.025))*.25;}',
    'void main(){',
    ' vec2 t=(gl_FragCoord.xy-.5)/(uRes-1.);',
    ' vec2 p=vec2(-HX+t.x*2.*HX,-HZ+t.y*2.*HZ);',
    ' vec2 q=p+.11*vec2(fbm(p*1.6+vec2(3.1,-1.7),4),fbm(p*1.6+vec2(-5.3,7.7),4));',
    ' vec2 A=vec2(-.66,.30),D=vec2(1.32,-.60);',
    ' float u=dot(q-A,D)/dot(D,D);',
    ' float amp=.45+.55*smoothstep(0.,.55,u);',
    ' float hills=(ridged(q*2.4+vec2(11.,5.),6)-.42)*.30;',
    ' float soft=fbm(q*3.1+vec2(2.,9.),5)*.06;',
    ' float rough=fbm(q*13.+vec2(31.,7.),5)*.016+fbm(q*52.+vec2(-4.,13.),3)*.0045;',
    ' float e=levelS(u)+(hills+soft)*amp+rough;',
    // шетке қарай рельеф аласарады: блок қабырғалары қима сияқты оқылады, жазық қабырға болып көрінбейді
    ' float edge=min(HX-abs(p.x),HZ-abs(p.y));',
    ' e=mix(e*.6-.01,e,smoothstep(0.,.11,edge+fbm(p*9.,3)*.025));',
    // жолға ең жақын нүкте: дөрекі іздеу + алтын қима
    ' float best=1e9,bs=0.;',
    ' for(int i=0;i<=64;i++){float s=float(i)/64.;vec2 d=p-pathAt(s);float dd=dot(d,d);if(dd<best){best=dd;bs=s;}}',
    ' float lo=max(0.,bs-1./64.),hi=min(1.,bs+1./64.);',
    ' for(int k=0;k<16;k++){float m1=mix(lo,hi,.382),m2=mix(lo,hi,.618);vec2 d1=p-pathAt(m1),d2=p-pathAt(m2);if(dot(d1,d1)<dot(d2,d2))hi=m2;else lo=m1;}',
    ' float s=(lo+hi)*.5,d=length(p-pathAt(s));',
    // жол дәлізінде жер бедері жолды дәл ұстайды (кезең түстері жылдармен сәйкес)
    ' e=mix(e,levelS(s)+rough*.25,1.-smoothstep(.022,.13,d));',
    ' float v=floor(clamp((e+.5)*.5,0.,1.)*65535.+.5),hb=floor(v/256.);',
    ' o=vec4(hb/255.,(v-hb*256.)/255.,s,clamp(d/.06,0.,1.));}'
  ].join('\n');

  // 2-өту: жұмсақ көлеңке (күнге қарай сәуле) және қоршаған көлеңке (AO)
  var BAKE_S_FS = HEAD + [
    'uniform vec2 uRes;uniform vec3 uL;uniform vec2 uPins[6];uniform float uPole;out vec4 o;',
    COMMON, HFETCH,
    'float hN(vec2 xz){ivec2 i=ivec2(floor(uvOf(xz)*(uHRes-1.)+.5));return max(hT(i),0.);}',
    'bool inside(vec2 q){return abs(q.x)<=HX&&abs(q.y)<=HZ;}',
    'void main(){',
    ' vec2 t=(gl_FragCoord.xy-.5)/(uRes-1.);',
    ' vec2 p=vec2(-HX+t.x*2.*HX,-HZ+t.y*2.*HZ);',
    ' float h0=max(hBil(t),0.)+.003;',
    ' float res=1.,tt=.004;',
    ' for(int k=0;k<72;k++){vec2 q=p+uL.xz*tt;if(!inside(q))break;',
    '  res=min(res,9.*(h0+uL.y*tt-hN(q))/tt);if(res<0.)break;tt+=.003+tt*.055;}',
    ' res=clamp(res,0.,1.);',
    ' for(int i=0;i<6;i++){vec2 a=uPins[i],b=a-uL.xz/uL.y*uPole,pa=p-a,ba=b-a;',
    '  float hh=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);res*=1.-.5*(1.-smoothstep(.003,.009,length(pa-ba*hh)));}',
    ' float occ=0.;',
    ' for(int d=0;d<12;d++){float a=float(d)*.5235988;vec2 dir=vec2(cos(a),sin(a));',
    '  for(int r=0;r<5;r++){float rad=.008*exp2(float(r));vec2 q=p+dir*rad;if(!inside(q))continue;',
    '   occ+=clamp((hN(q)-h0+.003)/(rad*.9),0.,1.);}}',
    ' o=vec4(res,1.-.6*occ/60.,0.,1.);}'
  ].join('\n');

  var TERRAIN_VS = HEAD + [
    'in vec2 aUV;uniform mat4 uVP;uniform float uRise;',
    COMMON, HFETCH,
    'out vec2 vXZ;out vec3 vW;',
    'void main(){vec2 xz=vec2(-HX+aUV.x*2.*HX,-HZ+aUV.y*2.*HZ);float h=hBil(aUV);',
    ' vW=vec3(xz.x,max(h,0.)*uRise,xz.y);vXZ=xz;gl_Position=uVP*vec4(vW,1.);}'
  ].join('\n');

  var TERRAIN_FS = HEAD + [
    'in vec2 vXZ;in vec3 vW;out vec4 o;',
    'uniform sampler2D uS;uniform vec3 uEye,uL,uMark;uniform float uTime,uRise,uProg,uAnim;',
    COMMON, HFETCH, HYPSO, VNOISE,
    'float band(float x,float w){float f=fwidth(x)+1e-5;return 1.-smoothstep(w-f,w+f,x);}',
    'void main(){',
    ' vec2 uv=uvOf(vXZ);',
    // 4×4 көршілер: биіктік пен нормаль әр пиксельде (бикубтық емес, бірақ үзіліссіз градиент)
    ' vec2 g=uv*(uHRes-1.);ivec2 i0=ivec2(floor(g));vec2 f=g-floor(g);',
    ' float s[16];for(int j=0;j<4;j++)for(int i=0;i<4;i++)s[j*4+i]=hT(i0+ivec2(i-1,j-1));',
    ' float h=mix(mix(s[5],s[6],f.x),mix(s[9],s[10],f.x),f.y);',
    ' vec2 gA=vec2(s[6]-s[4],s[9]-s[1]),gB=vec2(s[7]-s[5],s[10]-s[2]),gC=vec2(s[10]-s[8],s[13]-s[5]),gD=vec2(s[11]-s[9],s[14]-s[6]);',
    ' vec2 dh=mix(mix(gA,gB,f.x),mix(gC,gD,f.x),f.y)*.5/(vec2(2.*HX,2.*HZ)/(uHRes-1.));',
    ' vec3 V=normalize(uEye-vW);',
    ' vec2 sa=texture(uS,uv).rg;',
    ' float sh=mix(1.,sa.x,uRise),ao=mix(1.,sa.y,uRise);',
    ' float cl=smoothstep(.52,.78,cloud(vXZ*1.5+vec2(uTime*.016,uTime*.010)));',
    ' vec3 sunC=vec3(1.,.93,.80);',
    ' vec3 col;float lit;',
    ' if(h<0.){',
    '  float depth=clamp(-h/(HMAX*.30),0.,1.);',
    '  vec2 p=vXZ*30.;',
    '  vec2 w=vec2(sin(p.x*1.3+uTime*.9+sin(p.y*.7)),cos(p.y*1.1-uTime*.7+sin(p.x*.5)))*.045+vec2(sin(p.x*2.7-uTime*1.4),cos(p.y*2.3+uTime*1.1))*.02;',
    '  vec3 n=normalize(vec3(w.x,1.,w.y));',
    '  vec3 wc=mix(vec3(.60,.87,.93),vec3(.13,.47,.60),pow(depth,.7));',
    '  float fr=pow(1.-max(dot(n,V),0.),3.);',
    '  float sp=pow(max(dot(reflect(-uL,n),V),0.),80.)*(1.-.6*cl);',
    '  float foam=smoothstep(.07,0.,depth)*(.55+.45*sin(uTime*1.3+vXZ.x*38.+vXZ.y*21.));',
    '  lit=.55+.5*max(dot(n,uL),0.)*(1.-.3*cl);',
    '  col=lin(mix(wc,vec3(.80,.93,.98),fr*.5))*lit+sunC*sp*.9;',
    '  col=mix(col,lin(vec3(.97,.99,1.)),foam*.5);',
    ' }else{',
    '  vec3 n=normalize(vec3(-dh.x*uRise,1.,-dh.y*uRise));',
    '  float lv=h/HMAX;',
    '  vec3 hc=hypso(lv);',
    '  vec3 alb=lin(mix(vec3(dot(hc,vec3(.3,.59,.11))),hc,1.6));',
    '  alb=mix(alb,alb*vec3(.80,.77,.72),smoothstep(.22,.6,1.-n.y)*.65);',   // тік беткейлер — жартас реңкі
    '  float sun=max(dot(n,uL),0.)*(.18+.82*sh)*(1.-.30*cl);',
    '  vec3 sky=mix(vec3(.09,.12,.17),vec3(.30,.44,.62),n.y*.5+.5);',
    '  vec3 bounce=vec3(.55,.42,.16)*.10*(1.-n.y);',
    '  col=alb*(sunC*sun*1.55+(sky*.62+bounce)*ao*ao);',
    '  lit=.55+.6*sun;',
    // горизонтальдар: әр 0.05 деңгей жіңішке, кезең шекарасы (0.2) қалың
    '  float c1=lv*20.,f1=fwidth(c1)+1e-4,d1=abs(fract(c1-.5)-.5);',
    '  float minor=(1.-smoothstep(0.,1.1*f1,d1))*(1.-smoothstep(.45,.9,f1));',
    '  float c2=lv*5.,f2=fwidth(c2)+1e-4,d2=abs(fract(c2-.5)-.5);',
    '  float major=(1.-smoothstep(0.,1.7*f2,d2))*(1.-smoothstep(.6,1.,f2));',
    '  col=mix(col,lin(' + INK + ')*lit,clamp(minor*.20+major*.50,0.,1.));',
    // түсіру торы: әр 0.1 бірлік (тақтайдағы бөліктермен бірдей)
    '  vec2 gg=abs(fract(vXZ/.1+.5)-.5)*.1,fw=fwidth(vXZ);',
    '  float grid=max(1.-smoothstep(0.,fw.x*1.1,gg.x),1.-smoothstep(0.,fw.y*1.1,gg.y));',
    '  col=mix(col,lin(' + INK + ')*lit,grid*.07);',
    '  col=mix(col,lin(vec3(.97,.99,1.)),(1.-smoothstep(0.,.0035,h))*.55);',   // жағалау
    ' }',
    // Жол — рельефке салынған декаль: ақ жиек, қою көк өзек, алтын импульс
    ' vec4 pt=texture(uH,uv);',
    ' float d=pt.a*.06,sp=pt.b;',
    ' float rev=1.-smoothstep(uProg-.006,uProg,sp);',
    ' float outl=band(d,.0128)*rev,core=band(d,.0086)*rev;',
    ' col=mix(col,lin(' + PAPERC + ')*(.75+.35*lit),outl*.95);',
    ' col=mix(col,lin(' + INK + ')*(.7+.5*lit),core);',
    ' float pp=mod(uTime*.13,1.25);',
    ' float glow=(exp(-pow((sp-pp)*34.,2.))*uAnim+exp(-pow((sp-uProg)*70.,2.))*(1.-step(.999,uProg)))*core;',
    ' col=mix(col,lin(' + GOLDC + ')*1.25,clamp(glow,0.,1.)*.95);',
    // 36 бекет: алтын нүкте, қою көк сақина
    ' float k=floor(sp*35.+.5);',
    ' float ds=length(vXZ-pathAt(k/35.));',
    ' float on=step(k/35.,uProg+.001)*step(pt.a,.99);',
    ' col=mix(col,lin(' + PAPERC + ')*(.8+.3*lit),band(ds,.0072)*on);',
    ' col=mix(col,lin(' + GOLDC + ')*(.85+.45*lit),band(ds,.0046)*on);',
    // «Сіз осындасыз» белгісі: шежіре оқылып жатқан жылдың жолдағы нүктесі
    ' if(uMark.z>0.){float dm=length(vXZ-uMark.xy);',
    '  float pr=.024+.007*sin(uTime*3.)*uAnim;',
    '  col=mix(col,lin(' + GOLDC + ')*(.9+.4*lit),band(abs(dm-pr),.003)*uMark.z);',
    '  col=mix(col,lin(' + INK + ')*(.7+.5*lit),band(dm,.011)*uMark.z);',
    '  col=mix(col,lin(' + GOLDC + ')*(.95+.4*lit),band(dm,.0072)*uMark.z);}',
    ' float dist=length(uEye-vW);',
    ' col=mix(col,lin(' + PAPERC + '),smoothstep(1.6,3.6,dist)*.25);',
    ' o=vec4(tone(col),1.);}'
  ].join('\n');

  var WALL_VS = HEAD + [
    'in vec3 aP;in vec2 aN;uniform mat4 uVP;uniform float uRise,uBase;',
    COMMON, HFETCH,
    'out vec3 vW;out vec2 vN;out float vTop;',
    'void main(){vec2 xz=aP.xy;float top=max(hBil(uvOf(xz)),0.)*uRise;',
    ' vW=vec3(xz.x,mix(-uBase,top,aP.z),xz.y);vN=aN;vTop=top;gl_Position=uVP*vec4(vW,1.);}'
  ].join('\n');

  var WALL_FS = HEAD + [
    'in vec3 vW;in vec2 vN;in float vTop;out vec4 o;uniform vec3 uL;',
    COMMON, HYPSO, VNOISE,
    'void main(){',
    ' float lv=vW.y/HMAX;vec3 c;',
    ' if(lv<0.){float d=clamp(-lv/.36,0.,1.);c=mix(vec3(.58,.84,.91),vec3(.10,.36,.48),d);}',
    ' else c=hypso(lv)*.86;',
    ' c*=.95+.1*vn(vec2(vW.x+vW.z,vW.y)*vec2(140.,700.));',   // қабат текстурасы
    ' float s=lv*20.,fw=fwidth(s)+1e-4,dl=abs(fract(s-.5)-.5);',
    ' float maj=lv*5.,fm=fwidth(maj)+1e-4,dm=abs(fract(maj-.5)-.5);',
    ' c=mix(c,' + INK + ',clamp((1.-smoothstep(0.,1.3*fw,dl))*.16+(1.-smoothstep(0.,1.6*fm,dm))*.34,0.,1.));',
    ' vec3 n=vec3(vN.x,0.,vN.y);',
    ' float dif=max(dot(n,uL),0.),fill=max(dot(n,normalize(vec3(.75,.25,.6))),0.);',
    ' vec3 l=lin(c)*(vec3(1.,.93,.80)*1.3*dif+vec3(1.,.9,.75)*.55*fill+vec3(.36,.46,.60)*1.05);',
    ' l*=.8+.2*smoothstep(-.12,.05,vW.y);',
    ' l*=.78+.22*smoothstep(0.,.014,vTop-vW.y);',   // үстіңгі жиектің астындағы көлеңке
    ' o=vec4(tone(l),1.);}'
  ].join('\n');

  var LIT_VS = HEAD + [
    'in vec3 aP;in vec3 aN;in vec3 aC;in vec4 aM;',
    'uniform mat4 uVP;uniform float uRise,uProg,uTime,uFocus,uFocusAmt;',
    'out vec3 vW;out vec3 vN;out vec3 vC;out float vF;out float vK;',
    'void main(){',
    ' vec3 p=aP;float f=0.;',
    ' if(aM.z>-.5){',
    '  float vis=clamp((uProg-aM.y)/.05+.1,0.,1.);',
    '  f=abs(aM.z-uFocus)<.5?uFocusAmt:0.;',
    '  p.y=aM.x*uRise+aP.y*vis+f*.014*(.5+.5*sin(uTime*6.));',
    ' }',
    ' vW=p;vN=aN;vC=aC;vF=f;vK=aM.w;gl_Position=uVP*vec4(p,1.);}'
  ].join('\n');

  var LIT_FS = HEAD + [
    'in vec3 vW;in vec3 vN;in vec3 vC;in float vF;in float vK;out vec4 o;',
    'uniform vec3 uL;uniform float uSX,uSZ;',
    COMMON,
    'float lineAt(float d,float w){float f=fwidth(d)+1e-5;return 1.-smoothstep(w-f,w+f,abs(d));}',
    'void main(){',
    ' if(vK>1.5){',
    '  vec2 q=abs(vW.xz-vec2(.07,-.05))-vec2(uSX,uSZ);',
    '  float sd=max(length(max(q,0.))+min(max(q.x,q.y),0.),0.);',
    '  float a=.16*exp(-pow(sd/.06,2.))+.18*exp(-pow(sd/.02,2.));',
    '  o=vec4(vec3(.055,.133,.192)*a,a);return;}',
    ' vec3 n=normalize(vN);vec3 base=vC;',
    ' if(vK>.5){',
    '  vec2 e=vec2(uSX,uSZ)-abs(vW.xz);',
    '  float d=min(e.x,e.y);',
    '  float l1=lineAt(d-.016,.0016),l2=lineAt(d-.030,.0007);',
    '  float along=e.x<e.y?vW.z:vW.x;',
    '  float tk=abs(fract(along/.1+.5)-.5)*.1,tk2=abs(fract(along/.02+.5)-.5)*.02;',
    '  float fa=fwidth(along)+1e-5;',
    '  float tick=(1.-smoothstep(.0009-fa,.0009+fa,tk))*step(.0165,d)*step(d,.0295);',
    '  float tick2=(1.-smoothstep(.0004-fa,.0004+fa,tk2))*step(.0165,d)*step(d,.0225);',
    '  float pr=clamp(max(max(l1,l2),max(tick*.9,tick2*.6)),0.,1.)*step(0.,d);',
    '  base=mix(vec3(.918,.953,.965),' + INK + ',pr*.72);',
    ' }',
    ' float dif=max(dot(n,uL),0.);',
    ' vec3 l=lin(base)*(vec3(1.,.93,.80)*1.3*dif+vec3(.30,.40,.55)*(.65+.3*n.y));',
    ' l+=vec3(.9,.6,.05)*vF*.35;',
    ' o=vec4(tone(l),1.);}'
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
  function buffer(data, target) {
    var b = gl.createBuffer();
    gl.bindBuffer(target || gl.ARRAY_BUFFER, b);
    gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }
  function vao(prog, buf, layout, stride, idx) {
    var v = gl.createVertexArray();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    layout.forEach(function (l) {
      var loc = gl.getAttribLocation(prog.p, l[0]);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, l[1], gl.FLOAT, false, stride * 4, l[2] * 4);
    });
    if (idx) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bindVertexArray(null);
    return v;
  }
  function texture(w, h) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(tex) {
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer');
    return f;
  }

  /* ---------- Пісіру: биіктік, жол, көлеңке ---------- */
  var P = {}, G = {}, texH, texS, hdata, pinPos, litCount, SLAB_END, idxCount, idxLoCount, wallCount;
  function hRaw(i, j) {
    i = i < 0 ? 0 : i >= TW ? TW - 1 : i; j = j < 0 ? 0 : j >= TH ? TH - 1 : j;
    var o = (j * TW + i) * 4;
    return ((hdata[o] * 256 + hdata[o + 1]) / 65535 * 2 - 0.5) * HMAX;
  }
  // Видеокартадағыдай екі сызықты биіктік (жол, тіректер, жазулардың көрінуі үшін)
  function hAt(x, z) {
    var gx = (x + HX) / (2 * HX) * (TW - 1), gz = (z + HZ) / (2 * HZ) * (TH - 1);
    var i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    var a = hRaw(i, j), b = hRaw(i + 1, j), c = hRaw(i, j + 1), d = hRaw(i + 1, j + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }
  function land(x, z) { return Math.max(0, hAt(x, z)); }

  function bake() {
    var quad = buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    texH = texture(TW, TH);
    var fb = target(texH), pr = program(QUAD_VS, BAKE_H_FS), v = vao(pr, quad, [['aP', 2, 0]], 2);
    gl.useProgram(pr.p); gl.uniform2f(pr.u.uRes, TW, TH);
    gl.bindVertexArray(v); gl.viewport(0, 0, TW, TH);
    // жолақтап салу: әлсіз видеокарта бір ұзақ команданы күтіп қалмайды
    gl.enable(gl.SCISSOR_TEST);
    for (var y = 0; y < TH; y += 160) { gl.scissor(0, y, TW, 160); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
    gl.disable(gl.SCISSOR_TEST);
    hdata = new Uint8Array(TW * TH * 4);
    gl.readPixels(0, 0, TW, TH, gl.RGBA, gl.UNSIGNED_BYTE, hdata);

    pinPos = KEY.map(function (yr) { var p = pathAt((yr - 1991) / 35); return [p[0], land(p[0], p[1]), p[1]]; });

    texS = texture(SW, SH);
    var fb2 = target(texS), ps = program(QUAD_VS, BAKE_S_FS), v2 = vao(ps, quad, [['aP', 2, 0]], 2);
    gl.useProgram(ps.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH);
    gl.uniform1i(ps.u.uH, 0); gl.uniform2f(ps.u.uHRes, TW, TH); gl.uniform2f(ps.u.uRes, SW, SH);
    gl.uniform3fv(ps.u.uL, LIGHT); gl.uniform1f(ps.u.uPole, POLE);
    var pins = new Float32Array(12);
    pinPos.forEach(function (p, n) { pins[n * 2] = p[0]; pins[n * 2 + 1] = p[2]; });
    gl.uniform2fv(ps.u['uPins[0]'], pins);
    gl.bindVertexArray(v2); gl.viewport(0, 0, SW, SH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb); gl.deleteFramebuffer(fb2);
    gl.deleteProgram(pr.p); gl.deleteProgram(ps.p);
  }

  /* ---------- Геометрия ---------- */
  function buildGeometry() {
    // жер бедерінің торы: тек uv, биіктікті шейдер текстурадан алады
    var uvs = new Float32Array(GX * GZ * 2), i, j, q = 0;
    for (j = 0; j < GZ; j++) for (i = 0; i < GX; i++) { uvs[q++] = i / (GX - 1); uvs[q++] = j / (GZ - 1); }
    var idx = new Uint32Array((GX - 1) * (GZ - 1) * 6);
    q = 0;
    for (j = 0; j < GZ - 1; j++) for (i = 0; i < GX - 1; i++) {
      var a = j * GX + i, b = a + 1, c = a + GX, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    idxCount = idx.length;
    var uvBuf = buffer(uvs);
    G.terrain = vao(P.terrain, uvBuf, [['aUV', 2, 0]], 2, buffer(idx, gl.ELEMENT_ARRAY_BUFFER));
    // шағын карта үшін сирек тор (сол uv-лер): бүйір терезеде толық тор пиксельден ұсақ, айналдыруды ғана баяулатады
    var st = (GX - 1) % 4 === 0 && (GZ - 1) % 4 === 0 ? 4 : 2, lo = new Uint32Array((GX - 1) * (GZ - 1) * 6 / (st * st));
    q = 0;
    for (j = 0; j < GZ - 1; j += st) for (i = 0; i < GX - 1; i += st) {
      a = j * GX + i; b = a + st; c = a + st * GX; d = c + st;
      lo[q++] = a; lo[q++] = c; lo[q++] = b; lo[q++] = b; lo[q++] = c; lo[q++] = d;
    }
    idxLoCount = q;
    G.terrainLo = vao(P.terrain, uvBuf, [['aUV', 2, 0]], 2, buffer(lo, gl.ELEMENT_ARRAY_BUFFER));

    // қабырғалар: төрт жиек бойымен тігінен тілінген қима (биіктік текстурадан)
    var wall = [], NWX = TW / 2, NWZ = TH / 2;
    function quadW(x0, z0, x1, z1, nx, nz) {
      wall.push(x0, z0, 1, nx, nz, x1, z1, 1, nx, nz, x0, z0, 0, nx, nz,
        x1, z1, 1, nx, nz, x1, z1, 0, nx, nz, x0, z0, 0, nx, nz);
    }
    for (i = 0; i < NWX; i++) {
      var xa = -HX + 2 * HX * i / NWX, xb = -HX + 2 * HX * (i + 1) / NWX;
      quadW(xa, -HZ, xb, -HZ, 0, -1); quadW(xa, HZ, xb, HZ, 0, 1);
    }
    for (j = 0; j < NWZ; j++) {
      var za = -HZ + 2 * HZ * j / NWZ, zb = -HZ + 2 * HZ * (j + 1) / NWZ;
      quadW(-HX, za, -HX, zb, -1, 0); quadW(HX, za, HX, zb, 1, 0);
    }
    var wb = new Float32Array(wall);
    wallCount = wb.length / 5;
    G.wall = vao(P.wall, buffer(wb), [['aP', 3, 0], ['aN', 2, 3]], 5);

    // тақтай, еден көлеңкесі, реперлер. Тәртібі: [0,6) көлеңке, [6,SLAB_END) тақтай, [SLAB_END,…) реперлер
    var lit = [];
    function lv(x, y, z, nx, ny, nz, c, base, s, id, kind) { lit.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], base, s, id, kind); }
    function tri(a, b, c, col, base, s, id, kind) {
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var n = norm3([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
      [a, b, c].forEach(function (p) { lv(p[0], p[1], p[2], n[0], n[1], n[2], col, base, s, id, kind); });
    }
    function quad(a, b, c, d, col, base, s, id, kind) { tri(a, b, c, col, base, s, id, kind); tri(a, c, d, col, base, s, id, kind); }
    function cyl(cx, cz, y0, r, h, seg, col, topCol, base, s, id) {
      for (var k = 0; k < seg; k++) {
        var a0 = k / seg * 6.2831853, a1 = (k + 1) / seg * 6.2831853;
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
      for (var k = 0; k < 4; k++) {
        tri(T, E[(k + 1) % 4], E[k], col, base, s, id, 0);
        tri(B, E[k], E[(k + 1) % 4], col, base, s, id, 0);
      }
    }
    var NAVY = [0.039, 0.239, 0.341], GOLD = [0.996, 0.773, 0.047], GOLD2 = [1, 0.86, 0.35], PAPER = [0.953, 0.973, 0.98];
    var Y = -BASE, FY = Y - SLAB_T - 0.002, FS = 1.7;
    quad([-FS, FY, FS], [FS, FY, FS], [FS, FY, -FS], [-FS, FY, -FS], [0, 0, 0], 0, -1, -1, 2);
    quad([-SX, Y, SZ], [SX, Y, SZ], [SX, Y, -SZ], [-SX, Y, -SZ], PAPER, 0, -1, -1, 1);
    var SC = [0.82, 0.88, 0.9], SD = [0.7, 0.78, 0.81], B2 = Y - SLAB_T;
    quad([-SX, B2, SZ], [SX, B2, SZ], [SX, Y, SZ], [-SX, Y, SZ], SC, 0, -1, -1, 0);
    quad([SX, B2, SZ], [SX, B2, -SZ], [SX, Y, -SZ], [SX, Y, SZ], SD, 0, -1, -1, 0);
    quad([SX, B2, -SZ], [-SX, B2, -SZ], [-SX, Y, -SZ], [SX, Y, -SZ], SC, 0, -1, -1, 0);
    quad([-SX, B2, -SZ], [-SX, B2, SZ], [-SX, Y, SZ], [-SX, Y, -SZ], SD, 0, -1, -1, 0);
    SLAB_END = lit.length / 13;
    KEY.forEach(function (year, n) {
      var p = pinPos[n], now = year === 2026, s = (year - 1991) / 35;
      cyl(p[0], p[2], 0.002, 0.0185, 0.005, 28, NAVY, NAVY, p[1], s, n);
      cyl(p[0], p[2], 0.007, 0.0125, 0.006, 28, GOLD, GOLD2, p[1], s, n);
      cyl(p[0], p[2], 0.013, 0.0042, POLE - 0.013, 16, NAVY, NAVY, p[1], s, n);
      octa(p[0], POLE + (now ? 0.03 : 0.022), p[2], now ? 0.03 : 0.022, now ? GOLD : [0.99, 0.8, 0.12], p[1], s, n);
    });
    var lb = new Float32Array(lit);
    litCount = lb.length / 13;
    G.lit = vao(P.lit, buffer(lb), [['aP', 3, 0], ['aN', 3, 3], ['aC', 3, 6], ['aM', 4, 9]], 13);
  }

  // Бет төмендегі бөлімге сілтемемен ашылса, рельеф оған жақындағанда ғана жиналады: айналдыру кідірмейді
  var target0 = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (target0 && !stage.contains(target0) && 'IntersectionObserver' in window) {
    var io0 = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { io0.disconnect(); start(); }
    }, { rootMargin: '300px 0px' });
    io0.observe(view);
  } else start();

  function initialize() {
    bake();
    P.terrain = program(TERRAIN_VS, TERRAIN_FS);
    P.wall = program(WALL_VS, WALL_FS);
    P.lit = program(LIT_VS, LIT_FS);
    buildGeometry();
  }
  function start() {
  try { initialize();
  } catch (err) {
    if (window.console) console.warn('Relief3D: WebGL рельефі жиналмады, SVG нұсқасы қолданылады', err);
    return;
  }

  /* ---------- Камера ---------- */
  var FOV = 27 * Math.PI / 180;
  var YAW0 = 14 * Math.PI / 180, PITCH0 = 34 * Math.PI / 180;
  var PITCH_MIN = 0.22, PITCH_MAX = 1.25, ZOOM_MIN = 0.42, ZOOM_MAX = 1.35;
  var cam = { yaw: YAW0, pitch: PITCH0, zoom: 1, yawT: YAW0, pitchT: PITCH0, zoomT: 1, vy: 0, par: [0, 0], parT: [0, 0] };
  var drag = null, pinch = null, pointers = {}, focusIdx = -1, focusAmt = 0, hovering = false;
  var BOX = [];
  [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) {
    BOX.push([sx * SX, -BASE - SLAB_T, sz * SZ], [sx * HX, HMAX * 1.07, sz * HZ]);
  }); });
  BOX.push([0, HMAX * 1.07 + POLE, 0]);

  var cw = 0, ch = 0, dpr = 1, VP = null, eye = [0, 0, 1];
  var CENTER = [0, 0.06, 0];
  function eyeOf(yaw, pitch, dist, tg) {
    var cp = Math.cos(pitch); tg = tg || CENTER;
    return [tg[0] + dist * Math.sin(yaw) * cp, tg[1] + dist * Math.sin(pitch), tg[2] + dist * Math.cos(yaw) * cp];
  }
  function viewMatrix(yaw, pitch, dist, tg) { return lookAt(eyeOf(yaw, pitch, dist, tg), tg || CENTER, [0, 1, 0]); }
  // Модель кадрға толық сыятын қашықтық (жазуларға үстінен орын қалдырып)
  function fitDist(yaw, pitch, asp) {
    var proj = perspective(FOV, asp, 0.05, 30), d = 3, ty = 0;
    for (var it = 0; it < 5; it++) {
      var m = mul(proj, viewMatrix(yaw, pitch, d)), mx = 0, lo = 9, hi = -9;
      BOX.forEach(function (b) { var c = clipOf(m, b[0], b[1], b[2]); mx = Math.max(mx, Math.abs(c[0])); lo = Math.min(lo, c[1]); hi = Math.max(hi, c[1]); });
      d *= Math.max(mx / 0.9, (hi - lo) / 1.62);
      ty = -(hi + lo) / 2 - (small ? 0.02 : 0.06);
    }
    return { dist: d, ty: ty };
  }
  function buildVP(yaw, pitch, dist, ty, tg) {
    var T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, ty, 0, 1]);
    return mul(T, mul(perspective(FOV, cw / ch, 0.02, 30), viewMatrix(yaw, pitch, dist, tg)));
  }
  // Репер басы көрінетінін тексеру: көзден нүктеге дейінгі сәуле рельефке соғылмауы керек
  function occluded(px, py, pz, rise) {
    for (var i = 2; i < 48; i++) {
      var t = i / 48, x = eye[0] + (px - eye[0]) * t, y = eye[1] + (py - eye[1]) * t, z = eye[2] + (pz - eye[2]) * t;
      if (Math.abs(x) > HX || Math.abs(z) > HZ) continue;
      if (land(x, z) * rise > y + 0.004) return true;
    }
    return false;
  }

  /* ---------- Кадр ---------- */
  var t0 = performance.now(), dirty = true, raf = 0, visible = true, ready = false, lost = false;
  var docked = false, followS = 0, folS = 0, folAmt = 0, host = view;
  var swayAmp = 0, lastFrame = 0, smoothDist = 0, smoothTy = 0, lastDraw = 0, slow = 0;
  var INTRO = { rise: 1500, draw: 2000, delay: 500 };
  function ease(x) { x = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - x, 3); }
  function interacting() {
    return !!drag || !!pinch || cam.vy !== 0 || Math.abs(cam.yawT - cam.yaw) > 1e-4 ||
      Math.abs(cam.pitchT - cam.pitch) > 1e-4 || Math.abs(cam.zoomT - cam.zoom) > 1e-4;
  }
  function scrollTilt() {
    if (reduce.matches) return 0;
    var r = stage.getBoundingClientRect();
    return Math.max(0, Math.min(1, -r.top / Math.max(1, r.height)));
  }

  function draw(now) {
    var animated = !reduce.matches && !soft;
    var t = animated ? (now - t0) / 1000 : 2.0;
    var rise = 1, prog = 1;
    if (animated && now - t0 < INTRO.rise + INTRO.draw) {
      rise = ease((now - t0) / INTRO.rise);
      prog = ease((now - t0 - INTRO.delay) / INTRO.draw);
    }
    if (!ready && (!animated || now - t0 >= INTRO.delay + INTRO.draw)) { ready = true; if (API.onReady) API.onReady(); }

    // камера: мақсатқа жұмсақ жақындау, инерция, параллакс
    // Жұмсақ өтулер кадр санына емес, уақытқа байланған: баяу видеокартада да бірдей жылдамдықпен аяқталады
    var dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 1 / 60; lastFrame = now;
    function fk(f) { return 1 - Math.pow(1 - f, dt * 60); }
    if (!drag && cam.vy) { cam.yawT += cam.vy * dt * 60; cam.vy *= Math.pow(0.93, dt * 60); if (Math.abs(cam.vy) < 2e-5) cam.vy = 0; }
    cam.pitchT = Math.max(PITCH_MIN, Math.min(PITCH_MAX, cam.pitchT));
    cam.zoomT = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.zoomT));
    var k = animated ? fk(drag || pinch ? 0.45 : 0.14) : 1;
    // Жақындау шексіз созылмасын: мақсатқа жеткенде мән дәл бекітіледі, жазулар дірілдемейді
    function ease1(v, to, f, eps) { var n = v + (to - v) * f; return Math.abs(to - n) < eps ? to : n; }
    cam.yaw = ease1(cam.yaw, cam.yawT, k, 2e-4);
    cam.pitch = ease1(cam.pitch, cam.pitchT, k, 2e-4);
    cam.zoom = ease1(cam.zoom, cam.zoomT, k, 2e-4);
    cam.par[0] = ease1(cam.par[0], cam.parT[0], animated ? fk(0.08) : 1, 2e-4);
    cam.par[1] = ease1(cam.par[1], cam.parT[1], animated ? fk(0.08) : 1, 2e-4);
    var intro = animated ? (1 - ease((now - t0) / 2400)) * -0.3 : 0;
    // Тербелу меңзер карта үстінде болғанда не басқарған кезде бәсеңдейді: жазуларды басу оңай болуы үшін
    swayAmp = ease1(swayAmp, 0, animated ? fk(0.06) : 1, 0.003);
    var sway = 0.05 * swayAmp * Math.sin(t * 0.32);
    var sc = scrollTilt();
    var yaw = cam.yaw + cam.par[0] + sway + intro + sc * 0.35;
    var pitch = Math.min(PITCH_MAX, cam.pitch + cam.par[1] + sc * 0.18 + 0.012 * swayAmp * Math.sin(t * 0.23));

    var fit = fitDist(yaw, pitch, cw / ch);
    if (!smoothDist) { smoothDist = fit.dist; smoothTy = fit.ty; }
    var settling = fit.dist !== smoothDist || fit.ty !== smoothTy;
    smoothDist = ease1(smoothDist, fit.dist, animated ? fk(0.12) : 1, 2e-4); smoothTy = ease1(smoothTy, fit.ty, animated ? fk(0.12) : 1, 2e-4);
    var dist = smoothDist * cam.zoom, ty = smoothTy * Math.min(1, cam.zoom), tg = CENTER;
    // Шежіре бойымен ұшу: камера жолдың ағымдағы жылына жақындап, жолды солдан оңға қарай көрсетеді
    folAmt = ease1(folAmt, docked || selected ? 1 : 0, animated ? fk(0.05) : 1, 1e-3);
    folS = ease1(folS, followS, animated ? fk(0.08) : 1, 1e-4);
    var following = folAmt !== (docked || selected ? 1 : 0) || folS !== followS;
    if (folAmt > 0) {
      var m = folAmt * folAmt * (3 - 2 * folAmt);
      var fp = pathAt(folS), fa = pathAt(Math.max(0, folS - 0.01)), fb = pathAt(Math.min(1, folS + 0.01));
      var yawF = Math.atan2(-(fb[1] - fa[1]), fb[0] - fa[0]) - 0.25;
      var dy = yawF - yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
      yaw += (dy + cam.par[0]) * m;
      pitch += (0.66 + cam.par[1] - pitch) * m;
      dist += (1.0 - dist) * m;
      ty *= 1 - m;
      tg = [fp[0] * m, CENTER[1] + (land(fp[0], fp[1]) * rise + 0.02 - CENTER[1]) * m, fp[1] * m];
    }
    VP = buildVP(yaw, pitch, dist, ty, tg);
    eye = eyeOf(yaw, pitch, dist, tg);

    var want = focusIdx >= 0 ? 1 : 0;
    focusAmt += (want - focusAmt) * (animated ? fk(0.18) : 1);
    var focusing = Math.abs(want - focusAmt) > 0.01;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texS);

    var pr = P.lit;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uVP, false, VP);
    gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uProg, prog); gl.uniform1f(pr.u.uTime, t);
    gl.uniform1f(pr.u.uFocus, focusIdx); gl.uniform1f(pr.u.uFocusAmt, focusAmt);
    gl.uniform3fv(pr.u.uL, LIGHT); gl.uniform1f(pr.u.uSX, SX); gl.uniform1f(pr.u.uSZ, SZ);
    gl.bindVertexArray(G.lit);
    gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.depthMask(true);   // еден көлеңкесі
    gl.drawArrays(gl.TRIANGLES, 6, SLAB_END - 6);                                  // тақтай

    pr = P.terrain;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uVP, false, VP);
    gl.uniform1i(pr.u.uH, 0); gl.uniform1i(pr.u.uS, 1); gl.uniform2f(pr.u.uHRes, TW, TH);
    gl.uniform3fv(pr.u.uEye, eye); gl.uniform3fv(pr.u.uL, LIGHT);
    gl.uniform1f(pr.u.uTime, t); gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uProg, prog);
    gl.uniform1f(pr.u.uAnim, animated ? 1 : 0);
    var mk = pathAt(folS);
    gl.uniform3f(pr.u.uMark, mk[0], mk[1], folAmt);
    var lod = docked && folAmt > 0.5;
    gl.bindVertexArray(lod ? G.terrainLo : G.terrain);
    gl.drawElements(gl.TRIANGLES, lod ? idxLoCount : idxCount, gl.UNSIGNED_INT, 0);

    pr = P.wall;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uVP, false, VP);
    gl.uniform1i(pr.u.uH, 0); gl.uniform2f(pr.u.uHRes, TW, TH);
    gl.uniform3fv(pr.u.uL, LIGHT); gl.uniform1f(pr.u.uRise, rise); gl.uniform1f(pr.u.uBase, BASE);
    gl.bindVertexArray(G.wall);
    gl.drawArrays(gl.TRIANGLES, 0, wallCount);

    gl.useProgram(P.lit.p);
    gl.bindVertexArray(G.lit);
    gl.drawArrays(gl.TRIANGLES, SLAB_END, litCount - SLAB_END);                    // реперлер
    gl.bindVertexArray(null);

    // DOM-жазуларға: проекция және көріну
    KEY.forEach(function (y, n) {
      var p = pinPos[n], py = p[1] * rise + POLE + (y === 2026 ? 0.03 : 0.022);
      var c = clipOf(VP, p[0], py, p[2]);
      var x = (c[0] + 1) / 2 * cw, yy = (1 - c[1]) / 2 * ch;
      var inFrame = c[2] > 0 && x > -4 && x < cw + 4 && yy > -4 && yy < ch + 4;
      var cb = clipOf(VP, p[0], p[1] * rise, p[2]);
      pts[y] = { x: x, y: yy, bx: (cb[0] + 1) / 2 * cw, by: (1 - cb[1]) / 2 * ch, vis: inFrame && !occluded(p[0], py, p[2], rise) };
    });
    if (API.studyYears) API.studyYears.forEach(function (year) {
      var v = pathAt((year - 1991) / 35);
      var projected = clipOf(VP, v[0], land(v[0], v[1]) * rise, v[1]);
      pts[year + '-study'] = { x: (1 + projected[0]) * cw / 2, y: (1 - projected[1]) * ch / 2 };
    });
    return (animated && !ready) || interacting() || cam.par[0] !== cam.parT[0] || cam.par[1] !== cam.parT[1] || settling || focusing || following;
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    if (!(visible || docked) || document.hidden || lost) return;
    var busy = interacting();
    // Баяу құрылғыда сапаны тез азайтып, тек тұрақты жиілікте көтеру.
    var dt = now - lastDraw;
    if (lastDraw && (busy || soft) && dt < 1000 && !economy) {
      slow = dt > 38 ? slow + 1 : 0;
      fast = dt < 19 ? fast + 1 : 0;
      if (slow >= (soft ? 3 : 8) && dpr > dprMin) { slow = 0; dpr = Math.max(dprMin, dpr - .25); resize(); }
      if (fast >= 120) { fast = 0; dpr = Math.min(pickDpr(), dpr + .25); resize(); }
    }
    lastDraw = now;
    var again;
    try { again = draw(now); } catch (e) { return fallback(); }
    if (API.onMove && !docked) API.onMove();
    if (again || dirty) { dirty = false; schedule(); }
  }
  var dprMin = 1;
  function pickDpr() {
    var native = window.devicePixelRatio || 1;
    var d = Math.min(native, economy ? 0.65 : soft ? .7 : small ? 1.5 : 2);
    var cap = Math.sqrt(4.6e6 / Math.max(1, cw * ch));   // жад пен жылдамдық шегі: ~4.6 Мпкс
    dprMin = Math.min(d, soft ? .5 : 1);
    return Math.min(d, cap);
  }
  function resize() {
    var r = host.getBoundingClientRect();
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    dirty = true; schedule();
  }
  function onResize() { var r = host.getBoundingClientRect(); cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height)); dpr = pickDpr(); resize(); }
  function fallback() {
    lost = true; API.active = false;
    stage.classList.remove('is-3d');
    if (API.onFail) API.onFail();
  }

  /* ---------- Іске қосу ---------- */
  (function () {
    var r = view.getBoundingClientRect();
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    dpr = pickDpr();
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  })();
  try { draw(performance.now()); } catch (e) { if (window.console) console.warn('Relief3D', e); return; }

  stage.classList.add('is-3d');
  API.active = true;
  API.initMs = performance.now() - tStart;
  API.select = function (year) {
    if (!year) return resetView();
    selected = true; followS = (year - 1991) / 35; cam.vy = 0; kick();
  };
  var initial = document.querySelector('#relief-event');
  if(initial && initial.value) API.select(+initial.value.slice(2,6));
  API.economy = function (value) { economy = value; onResize(); };
  canvas.addEventListener('webglcontextrestored', function () {
    try {
      initialize(); lost = false; API.active = true;
      stage.classList.add('is-3d'); onResize(); kick();
    } catch (err) { fallback(); }
  });
  canvas.addEventListener('webglcontextlost' , function (e) { e.preventDefault(); fallback(); });

  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(onResize); ro.observe(view);
    var dv = document.querySelector('.minimap__view'); if (dv) ro.observe(dv);
  } else window.addEventListener('resize', onResize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { dirty = true; schedule(); } }).observe(view);
  }
  document.addEventListener('visibilitychange', function () { lastFrame = lastDraw = 0; if (!document.hidden) { dirty = true; schedule(); } });
  reduce.addEventListener('change', clearParallax);
  window.addEventListener('scroll', function () { if (visible) { dirty = true; schedule(); } }, { passive: true });
  schedule();

  /* ---------- Басқару: сүйреу, екі саусақпен жақындату, Ctrl + дөңгелек, түймелер ---------- */
  function kick() { dirty = true; schedule(); }
  canvas.addEventListener('pointerdown', function (e) {
    selected = false;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* тіркеу міндетті емес */ }
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: cam.zoomT };
      drag = null;
    } else if (ids.length === 1) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType };
      canvas.classList.add('is-drag');
    }
    cam.vy = 0; kick();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (pointers[e.pointerId]) { pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY; }
    if (pinch) {
      var ids = Object.keys(pointers);
      if (ids.length === 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        cam.zoomT = pinch.zoom * pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1);
        kick();
      }
    } else if (drag && e.pointerId === drag.id) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      cam.yawT += dx * 0.006; cam.vy = dx * 0.006 * 0.6;
      if (drag.type !== 'touch') cam.pitchT += dy * 0.004;
      kick();
    } else if (e.pointerType === 'mouse' && !reduce.matches) {
      var r = canvas.getBoundingClientRect();
      cam.parT[0] = ((e.clientX - r.left) / r.width - 0.5) * 0.24;
      cam.parT[1] = ((e.clientY - r.top) / r.height - 0.5) * -0.14;
      kick();
    }
  });
  function endPointer(e) {
    delete pointers[e.pointerId];
    if (pinch && Object.keys(pointers).length < 2) pinch = null;
    if (drag && e.pointerId === drag.id) { drag = null; canvas.classList.remove('is-drag'); }
    if (reduce.matches) cam.vy = 0;
    kick();
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  function clearParallax() {
    cam.parT[0] = cam.parT[1] = 0;
    kick();
  }
  canvas.addEventListener('pointerleave', clearParallax);
  // The docked canvas ignores pointer events so the page stays scrollable.
  window.addEventListener('pointermove', function (e) {
    if (!docked || reduce.matches || e.pointerType !== 'mouse') return;
    cam.parT[0] = (e.clientX / window.innerWidth - 0.5) * 0.48;
    cam.parT[1] = (0.5 - e.clientY / window.innerHeight) * 0.24;
    kick();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', clearParallax);
  window.addEventListener('blur', clearParallax);
  stage.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hovering = true; kick(); } });
  stage.addEventListener('pointerleave', function () { hovering = false; kick(); });
  // Қарапайым дөңгелек бетті айналдырады; жақындату тек Ctrl/⌘ немесе тачпад шымшуымен
  canvas.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey) selected = false;
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    cam.zoomT *= Math.exp(e.deltaY * 0.0025);
    kick();
  }, { passive: false });
  function resetView() {
    selected = false;
    cam.yawT = YAW0 + Math.round((cam.yaw - YAW0) / (2 * Math.PI)) * 2 * Math.PI;
    cam.pitchT = PITCH0; cam.zoomT = 1; cam.vy = 0; kick();
  }
  canvas.addEventListener('dblclick', resetView);
  if (ctl) ctl.addEventListener('click', function (e) {
    var b = e.target.closest('.r3d-btn');
    if (!b) return;
    var act = b.getAttribute('data-act');
    selected = false; cam.vy = 0;
    if (act === 'left') cam.yawT += Math.PI / 6;
    else if (act === 'right') cam.yawT -= Math.PI / 6;
    else if (act === 'in') cam.zoomT /= 1.25;
    else if (act === 'out') cam.zoomT *= 1.25;
    else if (act === 'reset') return resetView();
    kick();
  });

  // Шежіре айналдырылғанда холст бүйірдегі шағын картаға көшеді (WebGL контексті сақталады, қайта пісірілмейді)
  var dockView = document.querySelector('.minimap__view');
  API.follow = function (s) {
    var want = s != null && !!dockView;
    if (want) followS = Math.max(0, Math.min(1, s));
    if (want !== docked) {
      clearParallax();
      docked = want;
      host = docked ? dockView : view;
      if (docked) dockView.appendChild(canvas); else view.insertBefore(canvas, view.firstChild);
      if (!docked && selected && initial && initial.value) followS = (+initial.value.slice(2,6)-1991)/35;
      if (docked && !folAmt) folS = followS;
      onResize();
    }
    kick();
  };
  function setFocus(year) { focusIdx = KEY.indexOf(year); kick(); }
  API.focus = setFocus;
  function bmOf(e) { return e.target.closest && e.target.closest('.bm'); }
  stage.addEventListener('mouseover', function (e) { var b = bmOf(e); if (b) setFocus(+b.getAttribute('data-y')); });
  stage.addEventListener('mouseout', function (e) { if (bmOf(e)) setFocus(0); });
  stage.addEventListener('focusin', function (e) { var b = bmOf(e); if (b) setFocus(+b.getAttribute('data-y')); });
  stage.addEventListener('focusout', function (e) { if (bmOf(e)) setFocus(0); });
  }
})();
