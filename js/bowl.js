/* Glazed stoneware. The profile runs from the foot, over the lip and back down the inside. */
(() => {
  'use strict';
  const root = document.querySelector('.bowl');
  if (!root) return;
  const canvas = root.querySelector('canvas');
  const archive = document.querySelector('#archive-photo');
  const toggle = root.querySelector('.bowl__bar button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pi = Math.PI, sin = Math.sin, cos = Math.cos;

  function illustration() {
    const sheet = document.createElement('canvas');
    sheet.width = 1600; sheet.height = 800;
    const c = sheet.getContext('2d');
    c.scale(2, 2);
    const ink = '#281913';
    c.lineJoin = c.lineCap = 'round';
    function path(d, width, fill) {
      const p = new Path2D(d);
      if (fill) { c.fillStyle = fill; c.fill(p); }
      if (width) { c.strokeStyle = ink; c.lineWidth = width; c.stroke(p); }
    }
    function dot(x,y,w,h,fill,angle=0) {
      c.beginPath(); c.ellipse(x,y,w,h,angle,0,2*pi); c.fillStyle = fill; c.fill();
    }
    for (const side of [-1,1]) {
      c.save(); c.translate(400,0); c.scale(side,1);
      dot(94,119,22,23,ink);
      path('M 207 87 Q 244 72 302 73 M 207 121 Q 247 115 299 122',18);
      path('M 0 107 L 0 125 Q 2 145 24 138',19);
      c.restore();
    }
    for (const x of [375,400,425]) path('M '+x+' 14 v 22',20);
    path('M 308 231 Q 284 214 306 196 Q 307 169 334 176 Q 355 153 375 176 Z',15,'#c2d9df');
    path('M 314 282 C 280 233 344 168 398 178 C 460 182 497 223 487 284 Q 420 352 314 282 Z',18,'#d77d7f');
    for (const [x,y] of [[415,219],[365,251],[427,269]]) dot(x,y,7,13,'#ffe4d5',-.72);
    for (const side of [-1,1]) {
      c.save(); c.translate(400,0); c.scale(side,1);
      path('M 134 270 C 103 246 69 261 63 284 Q 54 325 100 298',18,'#c2a990');
      c.restore();
    }
    return sheet;
  }

  function mesh() {
    const rows = [];
    function ring(r,y,ear=0,inside=0) { rows.push([r,y,ear,inside]); }
    ring(.001,-.47); ring(.395,-.47); ring(.406,-.48); ring(.417,-.503);
    ring(.44,-.51); ring(.465,-.505); ring(.477,-.481); ring(.48,-.46);
    for (let i=0;i<=32;i++) {
      const t = i*pi/64;
      ring(.48+.502*sin(t), .035-.495*cos(t));
    }
    for (let i=1;i<=16;i++) {
      const t=i/16;
      ring(.982+.018*t, .035+.415*t,t*t*t);
    }
    for (let i=1;i<=16;i++) {
      const t=i*pi/16;
      ring(.969+.031*cos(t), .45+.031*sin(t),1,i/16);
    }
    for (let i=1;i<=16;i++) {
      const t=1-i/16;
      ring(.92+.018*t,.035+.415*t,t*t*t,1);
    }
    for (let i=1;i<=32;i++) {
      const t=(32-i)*pi/64;
      ring(.48+.44*sin(t), .035-.405*cos(t),0,1);
    }
    ring(.001,-.37,0,1);
    const n=240, vertices=[], indices=[];
    function point(j,i) {
      const [r,y,e] = rows[j], a=(i/n-.5)*2*pi;
      const d = Math.min(1,Math.abs(Math.abs(a)-.335)/.226);
      const bump = e * .211 * (.5+.5*cos(d*pi));
      return [r*sin(a),y+bump,r*cos(a)];
    }
    for (let j=0;j<rows.length;j++) for (let i=0;i<=n;i++) {
      const p=point(j,i);
      const left=point(j,i-1), below=point(Math.max(j-1,0),i);
      const u=point(j,i+1).map((v,k)=>v-left[k]);
      const v=point(Math.min(j+1,rows.length-1),i).map((h,k)=>h-below[k]);
      const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const len=Math.hypot(...normal);
      vertices.push(...p,...normal.map(x=>x/len), (i/n-.5)*pi+.5, .45-p[1],rows[j][3]);
      if (i<n && j+1<rows.length) {
        const a=j*(n+1)+i,b=a+n+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
    return {vertices:new Float32Array(vertices), indices:new Uint16Array(indices)};
  }

  function gpu(gl, geometry, art) {
    const program=gl.createProgram();
    function shader(kind,src) {
      const s=gl.createShader(kind);
      gl.shaderSource(s,src); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s); gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,`
      attribute vec3 pos,normal,uv;
      uniform vec4 rotation;
      uniform vec2 scale;
      varying vec3 N,T,P;
      vec3 turn(vec3 p) {
        vec4 r=rotation;
        float z=p.z*r.x-p.x*r.y;
        return vec3(p.x*r.x+p.z*r.y,p.y*r.z-z*r.w,p.y*r.w+z*r.z);
      }
      void main(){
        vec3 p=turn(pos);
        gl_Position=vec4(p.xy*scale-vec2(0.,.045),-p.z*.5,1.-.065*p.z);
        N=turn(normal); T=uv; P=pos;
      }`);
    shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec3 N,T,P;
      uniform sampler2D decal;
      float patch(vec3 n,vec3 dir,float power){
        return pow(max(0.,dot(n,normalize(dir))),power);
      }
      void main(){
        vec3 n=normalize(N);
        vec4 art=texture2D(decal,clamp(T.xy,0.,1.));
        vec3 clay=vec3(.789,.690,.59);
        vec3 base=mix(clay,art.rgb,art.a*(1.-T.z));
        float key=dot(n,normalize(vec3(-.52,.84,.68)));
        float ambient=.73+.11*n.y+.095*n.z;
        float occlusion=mix(1.,.68+.29*smoothstep(-.39,.54,P.y),T.z);
        vec3 color=base*(ambient+.28*key)*occlusion;
        float fresnel=pow(1.-max(n.z,0.),3.);
        color+=vec3(.97,.91,.83)*(.13*fresnel+.12*patch(n,vec3(-.48,.55,.68),13.)
          +.50*patch(n,vec3(-.41,.56,.72),230.)+.32*patch(n,vec3(.54,.52,.69),160.));
        color+=vec3(.93,.95,1.)*.13*patch(n,vec3(.91,.24,.32),19.);
        float windowLight=smoothstep(.86,.94,n.z)*(1.-smoothstep(.21,.36,abs(n.x+.31)));
        color+=.052*windowLight*smoothstep(-.16,.09,n.y);
        vec3 cell=floor(P*420.);
        float grain=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.54);
        gl_FragColor=vec4(color+(grain-.5)*.017,1.);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,geometry.vertices,gl.STATIC_DRAW);
    ['pos','normal','uv'].forEach((name,i)=>{
      const id=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(id);
      gl.vertexAttribPointer(id,3,gl.FLOAT,false,36,i*12);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,geometry.indices,gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D,wrap,gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);
    const rot=gl.getUniformLocation(program,'rotation'), scale=gl.getUniformLocation(program,'scale');
    return (yaw,pitch,size)=>{
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(rot,cos(yaw),sin(yaw),cos(pitch),sin(pitch));
      gl.uniform2f(scale,2*size/canvas.width,2*size/canvas.height);
      gl.drawElements(gl.TRIANGLES,geometry.indices.length,gl.UNSIGNED_SHORT,0);
    };
  }

  // Software z-buffer for devices without WebGL. Uses the same mesh and decal.
  function software(geometry,art) {
    const ctx=canvas.getContext('2d');
    const tex=art.getContext('2d').getImageData(0,0,art.width,art.height).data;
    const v=geometry.vertices, idx=geometry.indices, p=new Float32Array(v.length);
    let image,depth;
    return (yaw,pitch,size)=>{
      const w=canvas.width,h=canvas.height;
      if (!image || image.width!==w || image.height!==h) {
        image=ctx.createImageData(w,h); depth=new Float32Array(w*h);
      }
      const out=image.data;
      depth.fill(-2); out.fill(0);
      const c=cos(yaw),s=sin(yaw),a=cos(pitch),b=sin(pitch);
      for (let i=0;i<v.length;i+=9) {
        const z=v[i+2]*c-v[i]*s, nz=v[i+5]*c-v[i+3]*s;
        const nx=v[i+3]*c+v[i+5]*s, ny=v[i+4]*a-nz*b;
        p[i+2]=v[i+1]*b+z*a;
        const scale=size/(1-.065*p[i+2]);
        p[i]=w*.5+(v[i]*c+v[i+2]*s)*scale;
        p[i+1]=h*.5225-(v[i+1]*a-z*b)*scale;
        p[i+3]=(.83-.14*nx+.31*ny+.13*(v[i+4]*b+nz*a))*(1-v[i+8]*(.19-.3*v[i+1]));
        p[i+4]=Math.pow(Math.max(0,-.41*nx+.56*ny+.72*(v[i+4]*b+nz*a)),90)*90;
      }
      for (let t=0;t<idx.length;t+=3) {
        const i=idx[t]*9,j=idx[t+1]*9,k=idx[t+2]*9;
        const x=p[i],y=p[i+1],bx=p[j]-x,by=p[j+1]-y,cx=p[k]-x,cy=p[k+1]-y;
        const det=bx*cy-by*cx;
        if (det>=0) continue;
        const x0=Math.max(0,Math.ceil(Math.min(x,p[j],p[k]))),x1=Math.min(w-1,Math.max(x,p[j],p[k]));
        const y0=Math.max(0,Math.ceil(Math.min(y,p[j+1],p[k+1]))),y1=Math.min(h-1,Math.max(y,p[j+1],p[k+1]));
        for (let row=y0;row<=y1;row++) for(let col=x0;col<=x1;col++) {
          const u=((col-x)*cy-(row-y)*cx)/det,r=((row-y)*bx-(col-x)*by)/det,q=1-u-r;
          if (u<-.00001 || r<-.00001 || q<-.00001) continue;
          const d=row*w+col, z=q*p[i+2]+u*p[j+2]+r*p[k+2];
          if (depth[d]>=z) continue;
          depth[d]=z;
          const l=q*p[i+3]+u*p[j+3]+r*p[k+3], shine=q*p[i+4]+u*p[j+4]+r*p[k+4];
          const tx=(q*v[i+6]+u*v[j+6]+r*v[k+6])*art.width,ty=(q*v[i+7]+u*v[j+7]+r*v[k+7])*art.height;
          const m=((ty|0)*art.width+(tx|0))*4;
          const ink=!v[i+8] && tx>0 && tx<art.width && ty>0 && ty<art.height && tex[m+3]>120;
          out[d*4]=(ink?tex[m]:201)*l+shine;
          out[d*4+1]=(ink?tex[m+1]:176)*l+shine;
          out[d*4+2]=(ink?tex[m+2]:150)*l+shine;
          out[d*4+3]=255;
        }
      }
      ctx.putImageData(image,0,0);
    };
  }

  let yaw=0,pitch=.21,base=0,tilt=.21,dx=0,dy=0,drag=null,frame=0,last=0;
  let render,gl,visible=false;
  function draw(time) {
    frame=0;
    if (!visible || !render) return;
    const mix=reduced.matches?1:1-Math.exp(-Math.min(64,last?time-last:16)/(drag?45:100));
    last=time;
    const target=Math.max(-.35,Math.min(1.35,tilt+dy));
    yaw+=(base+dx-yaw)*mix;
    pitch+=(target-pitch)*mix;
    const delta=Math.abs(base+dx-yaw)+Math.abs(target-pitch);
    if (delta<.0005) { yaw=base+dx; pitch=target; last=0; }
    // Leave clearance for the ears when they rotate behind the far rim.
    const rise=.69*cos(pitch)+Math.abs(sin(pitch));
    const size=Math.min(canvas.width*.422,canvas.height*.582,canvas.height*.49/rise);
    render(yaw,pitch,size);
    if (last) schedule();
  }
  function schedule() { if (visible && !frame) frame=requestAnimationFrame(draw); }
  function resize() {
    const dpr=Math.min(devicePixelRatio||1,gl?2:1.35,(gl?1600:780)/Math.max(1,canvas.clientWidth));
    canvas.width=Math.max(1,Math.round(canvas.clientWidth*dpr));
    canvas.height=Math.max(1,Math.round(canvas.clientHeight*dpr));
    schedule();
  }
  function start() {
    if (!render) {
      const geometry=mesh(),art=illustration();
      gl=canvas.getContext('webgl',{alpha:true,antialias:true});
      render=gl?gpu(gl,geometry,art):software(geometry,art);
      resize();
    }
    schedule();
  }
  function reset() { base=dx=dy=0; tilt=.21; schedule(); }
  canvas.addEventListener('pointerdown',e=>{
    if (e.button!==0 || drag) return;
    base=yaw; tilt=pitch; dx=dy=0;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,base,tilt};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if (drag) {
      if (drag.id!==e.pointerId) return;
      base=drag.base+(e.clientX-drag.x)*pi*2/canvas.clientWidth;
      tilt=Math.max(-.35,Math.min(1.35,drag.tilt+(e.clientY-drag.y)*2/canvas.clientHeight));
    } else if (e.pointerType==='mouse' && !reduced.matches) {
      const r=canvas.getBoundingClientRect();
      dx=((e.clientX-r.left)/r.width-.5)*1.56;
      dy=(.5-(e.clientY-r.top)/r.height)*.55;
    }
    schedule();
  });
  canvas.addEventListener('lostpointercapture',()=>{ drag=null; });
  function leave() { dx=dy=0; schedule(); }
  canvas.addEventListener('pointerleave',leave);
  window.addEventListener('blur',leave);
  reduced.addEventListener('change',leave);
  canvas.addEventListener('keydown',e=>{
    switch(e.key) {
      case 'ArrowLeft': base-=pi/8; break;
      case 'ArrowRight': base+=pi/8; break;
      case 'ArrowUp': tilt=Math.min(1.35,tilt+.15); break;
      case 'ArrowDown': tilt=Math.max(-.35,tilt-.15); break;
      case 'Home': reset(); break;
      default: return;
    }
    e.preventDefault(); schedule();
  });
  root.querySelector('.bowl__reset').onclick=reset;
  canvas.ondblclick=reset;
  toggle.onclick=()=>{
    archive.hidden=!archive.hidden;
    toggle.setAttribute('aria-expanded',String(!archive.hidden));
  };
  canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); render=null; });
  canvas.addEventListener('webglcontextrestored',start);
  archive.hidden=true;
  root.hidden=false;
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if (visible) start();
  },{rootMargin:'300px'}).observe(canvas);
})();
