/* Начална сцена: белите плочки падат, оранжевата остава права.
   Чист WebGL2, без външни библиотеки. Без WebGL2 остава снимката. */
(function () {
  var root = document.querySelector('.nx-start'), cv = root && root.querySelector('canvas'), again = root && root.querySelector('.nx-again');
  if (!cv) return;
  var gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches, W = 1, H = 1.5, D = 0.34;

  var COMMON = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n';
  var PLACE = 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 a;layout(location=3) in vec4 b;' +
    'vec3 lean(vec3 v,float c,float s){return vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);}vec3 turn(vec3 v,float c,float s){return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s);}' +
    'vec3 place(){float c=cos(a.w),s=sin(a.w);vec3 q=vec3(p.xy,p.z-.17)*b.x;q=lean(q,c,s);q.z+=.17*b.x;return turn(q,cos(a.z),sin(a.z))+vec3(a.x,b.z,a.y);}';
  var LIGHT = 'uniform sampler2DShadow sm;uniform vec3 L;uniform float px;' +
    'float shade(vec4 s,float bias){vec3 q=s.xyz*.5+.5;if(q.x<.0||q.x>1.||q.y<.0||q.y>1.)return 1.;float r=0.;for(int i=0;i<12;i++){float t=float(i)*2.4,d=sqrt((float(i)+.5)/12.)*px;r+=texture(sm,vec3(q.xy+vec2(cos(t),sin(t))*d,q.z-bias));}return r/12.;}';
  function prog(v, f) {
    var g = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, COMMON + x[1]); gl.compileShader(s); gl.attachShader(g, s);
    });
    gl.linkProgram(g);
    if (!gl.getProgramParameter(g, gl.LINK_STATUS)) return null;
    var u = {}, n = gl.getProgramParameter(g, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var k = gl.getActiveUniform(g, i).name; u[k] = gl.getUniformLocation(g, k); }
    return { g: g, u: u };
  }
  var depth = prog(PLACE + 'uniform mat4 S;void main(){gl_Position=S*vec4(place(),1.);}', 'void main(){}');
  var tile = prog(PLACE + 'uniform mat4 V,S;out vec3 N,P,O,M;out vec4 Q;out float K;void main(){vec3 w=place();P=w;M=n;O=p;K=b.y;N=turn(lean(n,cos(a.w),sin(a.w)),cos(a.z),sin(a.z));Q=S*vec4(w,1.);gl_Position=V*vec4(w,1.);}',
    LIGHT + 'uniform vec3 E;uniform float R;in vec3 N,P,O,M;in vec4 Q;in float K;out vec4 o;void main(){vec3 n=normalize(N),v=normalize(E-P);' +
    'float d=max(dot(n,L),0.),s=d>0.?shade(Q,.0022):0.,f=pow(1.-max(dot(n,v),0.),3.);' +
    'float r=length(O.xy-vec2(0.,.8)),w=fwidth(r),mk=0.;if(abs(M.z)>.8)mk=max(smoothstep(.036+w,.036-w,abs(r-.255)-.012),smoothstep(w,-w,r-.105));' +
    'vec3 base=mix(vec3(.90,.88,.99),vec3(.98,.27,.10),K),ink=mix(vec3(.055,.065,.17),vec3(1.,.93,.90),K);base=mix(base,ink,mk);' +
    'vec3 amb=mix(vec3(.20,.17,.42),vec3(.46,.42,.74),n.y*.5+.5);amb=mix(amb,vec3(.62,.50,.52),K);' +
    'vec3 c=base*(amb+vec3(.86,.82,.80)*d*s);float h=pow(max(dot(n,normalize(L+v)),0.),48.)*s;c+=vec3(.20)*h+f*vec3(.10,.10,.24)*(1.-K);' +
    'float g=length(P.xz);c+=(1.-K)*vec3(1.,.36,.14)*(.5*exp(-g*g*.05)*max(dot(n,normalize(vec3(-P.x,.8,-P.z))),0.)*.5+.9*exp(-pow((g-R)*1.6,2.))*step(.01,R)*exp(-R*.12));' +
    'c=mix(vec3(.043,.059,.149),c,exp(-pow(g/13.,4.)));o=vec4(c,1.);}');
  var floor = prog('uniform mat4 V,S;layout(location=0) in vec3 p;out vec3 P;out vec4 Q;void main(){P=p*40.;Q=S*vec4(P,1.);gl_Position=V*vec4(P,1.);}',
    LIGHT + 'uniform float R;in vec3 P;in vec4 Q;out vec4 o;void main(){float g=length(P.xz),s=shade(Q,.0015);vec3 c=mix(vec3(.043,.059,.149),vec3(.105,.115,.31),exp(-g*g*.018));c*=mix(.34,1.,s);' +
    'c+=vec3(1.,.30,.10)*.16*exp(-g*g*.55);c+=vec3(1.,.55,.36)*step(.01,R)*exp(-R*.16)*(.75*exp(-pow((g-R)*7.,2.))+.22*exp(-pow((g-R)*1.5,2.)));o=vec4(c,1.);}');
  if (!depth || !tile || !floor) return;

  /* заоблена плочка */
  var verts = [], idx = [], half = [W / 2, H / 2, D / 2], rad = 0.055, steps = [-1, -0.62, -0.25, 0.25, 0.62, 1];
  function coord(h, i) { var a = [0, 0.4, 1]; return i < 3 ? -h + rad * a[i] : h - rad * a[5 - i]; }
  for (var ax = 0; ax < 3; ax++) for (var sg = -1; sg < 2; sg += 2) {
    var u = (ax + 1) % 3, v = (ax + 2) % 3, start = verts.length / 6;
    for (var i = 0; i < 6; i++) for (var j = 0; j < 6; j++) {
      var p = []; p[ax] = sg * half[ax]; p[u] = coord(half[u], i); p[v] = coord(half[v], j);
      var c = p.map(function (x, k) { return Math.max(-half[k] + rad, Math.min(half[k] - rad, x)); });
      var n = p.map(function (x, k) { return x - c[k]; }), l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(function (x) { return x / l; });
      verts.push(c[0] + n[0] * rad, c[1] + n[1] * rad + H / 2, c[2] + n[2] * rad, n[0], n[1], n[2]);
      if (i < 5 && j < 5) { var q = start + i * 6 + j, t = sg > 0 ? [q, q + 6, q + 1, q + 1, q + 6, q + 7] : [q, q + 1, q + 6, q + 1, q + 7, q + 6]; idx.push.apply(idx, t); }
    }
  }
  var T = [{ r: 0, x: 0, z: 0, a: 0, s: 1.22, k: 1 }];
  for (var ring = 0; ring < 7; ring++) {
    var r = 3.05 + ring * 1.36, count = Math.floor(2 * Math.PI * r / 1.5);
    for (var m = 0; m < count; m++) { var an = (m + (ring % 2) / 2) / count * 2 * Math.PI; T.push({ r: r, x: Math.sin(an) * r, z: Math.cos(an) * r, a: an, s: 1, k: 0, j: ((m * 7 + ring * 3) % 5) * 0.022, end: ring === 6 ? 1.5 : 1.3 }); }
  }
  var inst = new Float32Array(T.length * 8), ibuf = gl.createBuffer(), tv = gl.createVertexArray(), fv = gl.createVertexArray();
  function buf(kind, data) { gl.bindBuffer(kind, gl.createBuffer()); gl.bufferData(kind, data, gl.STATIC_DRAW); }
  gl.bindVertexArray(tv); buf(gl.ARRAY_BUFFER, new Float32Array(verts));
  [0, 1].forEach(function (k) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12); });
  buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx));
  gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  [2, 3].forEach(function (k) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, (k - 2) * 16); gl.vertexAttribDivisor(k, 1); });
  gl.bindVertexArray(fv); buf(gl.ARRAY_BUFFER, new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  var SM = 1024, st = gl.createTexture(), fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.drawBuffers([gl.NONE]);
  gl.enable(gl.DEPTH_TEST);

  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) for (var k = 0; k < 4; k++) o[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return o; }
  function look(e, t) { var z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; }
  var LD = norm([-0.55, 1, 0.42]), SZ = 10.5, S = mul([1 / SZ, 0, 0, 0, 0, 1 / SZ, 0, 0, 0, 0, -1 / 20, 0, 0, 0, 0, 1], look([LD[0] * 18, LD[1] * 18, LD[2] * 18], [0, 0, 0]));

  /* вълната: 0 = всички прави, расте с времето; посоката казва падат ли или стават */
  var SPEED = 7.5, wave = -1, dir = 1, waiting = 0, yaw = 0.0, spin = 0, scroll = 0, dragging = false, running = false, visible = true, last = 0, dpr = Math.min(devicePixelRatio || 1, 2), slow = 0, END = 12 / SPEED + 1.3;
  function fallAt(t, tau) {
    if (tau <= 0) return 0;
    var x = tau / 0.62; if (x < 1) return t.end * x * x * x;
    var y = (tau - 0.62) / 0.3; return y < 1 ? t.end - 0.1 * Math.sin(y * Math.PI) * (1 - y) : t.end;
  }
  function draw() {
    var w = cv.width, h = cv.height, wide = innerWidth >= 760, k = Math.min(1, Math.max(0, scroll));
    var el = (54 - 34 * k) * Math.PI / 180, fov = 0.30, asp = w / h, span = (wide ? 5.3 : 9.6) * (1 - 0.28 * k), dist = span / fov / (wide ? 1 : asp * 2) ;
    var E = [Math.sin(yaw) * Math.cos(el) * dist, Math.sin(el) * dist + 0.7, Math.cos(yaw) * Math.cos(el) * dist], n = 0.5, f = 90;
    var sx = wide ? 0.42 : 0, sy = wide ? 0.0 : 0.42;
    var V = mul([1 / (fov * asp), 0, 0, 0, 0, 1 / fov, 0, 0, -sx, -sy, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0], look(E, [0, 0.7, 0]));
    var tt = wave < 0 ? 0 : wave, hop = dir > 0 && tt > 0 && tt < 0.34 ? Math.sin(tt / 0.34 * Math.PI) * 0.34 : 0;
    T.forEach(function (t, i) {
      var th = t.k ? 0 : wave < 0 ? 0 : fallAt(t, tt - 0.3 - (t.r - 2.2) / SPEED - t.j), o = i * 8;
      inst[o] = t.x; inst[o + 1] = t.z; inst[o + 2] = t.k ? yaw : t.a; inst[o + 3] = th; inst[o + 4] = t.s; inst[o + 5] = t.k; inst[o + 6] = t.k ? hop : 0;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.g); gl.uniformMatrix4fv(depth.u.S, false, S); gl.bindVertexArray(tv); gl.drawElementsInstanced(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0, T.length);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0.043, 0.059, 0.149, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var R = dir > 0 && tt > 0.3 && tt < END ? (tt - 0.3) * SPEED + 0.4 : 0;
    [[floor, fv], [tile, tv]].forEach(function (x) {
      var g = x[0]; gl.useProgram(g.g); gl.uniformMatrix4fv(g.u.V, false, V); gl.uniformMatrix4fv(g.u.S, false, S);
      gl.uniform1i(g.u.sm, 0); if (g.u.L) gl.uniform3fv(g.u.L, LD); gl.uniform1f(g.u.px, 0.0062); gl.uniform1f(g.u.R, R); if (g.u.E) gl.uniform3fv(g.u.E, E);
      gl.bindVertexArray(x[1]);
      if (g === floor) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); else gl.drawElementsInstanced(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0, T.length);
    });
  }
  function size() { var b = cv.getBoundingClientRect(), w = Math.round(b.width * dpr), h = Math.round(b.height * dpr); if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; } }
  function tick(now) {
    if (!visible || document.hidden) { running = false; return; }
    var raw = last ? now - last : 16, dt = Math.min(raw, 40) / 1000; last = now;
    if (raw > 34 && raw < 200) { if (++slow > 14 && dpr > 1) { dpr = Math.max(1, dpr * 0.75); slow = 0; size(); } }
    var busy = dragging;
    if (waiting > 0) { waiting -= dt; busy = true; if (waiting <= 0) { dir = 1; wave = 0; } }
    else if (wave >= 0) {
      if (dir > 0 && wave < END) { wave += dt; busy = true; if (wave >= END) again.hidden = false; }
      else if (dir < 0) { wave -= dt * 1.9; busy = true; if (wave <= 0) { wave = -1; waiting = 0.35; } }
    }
    if (Math.abs(spin) > 0.0004) { if (!dragging) { yaw += spin; spin *= Math.pow(0.04, dt); } busy = true; }
    var y = still ? 0 : scrollY / (cv.clientHeight || 1); if (Math.abs(y - scroll) > 0.001) { scroll += (y - scroll) * Math.min(1, dt * 9); busy = true; }
    draw();
    if (busy) requestAnimationFrame(tick); else running = false;
  }
  function go() { if (!running && visible && !document.hidden) { running = true; last = 0; requestAnimationFrame(tick); } }
  function play() {
    if (still) { wave = wave < 0 ? END : -1; dir = 1; draw(); return; }
    if (waiting > 0 || dir < 0) return;
    if (wave < 0) { dir = 1; wave = 0; } else if (wave > 1) { wave = Math.min(wave, END); dir = -1; }
    go();
  }
  var x0 = 0, y0 = 0, xl = 0, moved = false;
  root.addEventListener('pointerdown', function (e) { if (e.target.closest('a,button') || still) return; dragging = true; moved = false; x0 = xl = e.clientX; y0 = e.clientY; spin = 0; go(); });
  addEventListener('pointermove', function (e) { if (!dragging) return; if (Math.abs(e.clientX - x0) > 6) moved = true; if (moved) { spin = -(e.clientX - xl) * 0.006; yaw += spin; } xl = e.clientX; });
  addEventListener('pointerup', function (e) { if (!dragging) return; dragging = false; if (!moved && Math.abs(e.clientY - y0) < 8) play(); go(); });
  addEventListener('pointercancel', function () { dragging = false; });
  again.addEventListener('click', play);
  addEventListener('scroll', function () { if (!still) go(); }, { passive: true });
  document.addEventListener('visibilitychange', go);
  new IntersectionObserver(function (en) { visible = en[0].isIntersecting; go(); }).observe(cv);
  new ResizeObserver(function () { size(); draw(); }).observe(cv);
  cv.addEventListener('webglcontextlost', function () { root.classList.remove('is-3d'); visible = false; });
  size(); draw(); root.classList.add('is-3d'); if (still) again.hidden = false;
  if (!still) { waiting = 1.1; go(); }
  root.scene3d = { set: function (w, y, s) { running = true; waiting = 0; wave = w; dir = 1; yaw = y || 0; scroll = s || 0; draw(); } };
})();
