// Draws the table and everything on it with WebGL. World: x right, y up the table, z towards you.
const glCanvas = document.getElementById('table');
const gl = glCanvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
const FOV = Math.tan(15 * Math.PI / 180), TILT = .2;
const SMALL = Math.min(screen.width, screen.height) < 600;
const LIGHT = norm([-.46, .52, .74]);
const cam = { pos: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], dist: 1, vp: null };

function norm(a) { const l = Math.hypot(...a); return a.map(v => v / l); }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
function view(r, u, f, p) { return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, p), -dot(u, p), dot(f, p), 1]); }
function ortho(e, n, f) { return new Float32Array([1 / e, 0, 0, 0, 0, 1 / e, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); }

// vh: how much table fits top to bottom. px, py: small camera drift
function aim(vh, aspect, px, py) {
  const D = cam.dist = vh / 2 / FOV, p = [px, -Math.sin(TILT) * D + py, Math.cos(TILT) * D];
  cam.pos = p; cam.fwd = norm(p.map(v => -v)); cam.right = norm(cross(cam.fwd, [0, 1, 0])); cam.up = cross(cam.right, cam.fwd); cam.aspect = aspect;
  const n = 60, f = D * 2.2;
  cam.vp = mul(new Float32Array([1 / FOV / aspect, 0, 0, 0, 0, 1 / FOV, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]), view(cam.right, cam.up, cam.fwd, p));
}
// Direction from the camera through a point on screen (-1 to 1)
function ray(nx, ny) { return cam.fwd.map((f, i) => f + cam.right[i] * nx * FOV * cam.aspect + cam.up[i] * ny * FOV); }
function onPlane(d, z) { const t = (z - cam.pos[2]) / d[2]; return [cam.pos[0] + d[0] * t, cam.pos[1] + d[1] * t]; }
function toScreen(x, y, z) { const m = cam.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w]; }
// Tilt around x, then y, then spin
function pose(x, y, z, rx, ry, r, k = 1) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(r), f = Math.sin(r);
  return new Float32Array([k * c * e, k * (a * f + b * d * e), k * (b * f - a * d * e), 0, -k * c * f, k * (a * e - b * d * f), k * (b * e + a * d * f), 0, k * d, -k * b * c, k * a * c, 0, x, y, z, 1]);
}

const VERT = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec3 aSide;
uniform mat4 uM, uVP; uniform vec2 uBend;
out vec3 vP, vN, vT, vB; out vec2 vUv, vL; flat out float vPart;
void main(){
  vec3 p = aPos; p.z += uBend.x*p.x*p.x + uBend.y*p.y*p.y;
  vec2 s = 2.*uBend*p.xy; mat3 R = mat3(uM);
  vT = R*vec3(1,0,s.x); vB = R*vec3(0,1,s.y);
  vN = aSide.z > 1.5 ? R*vec3(aSide.xy,0) : R*vec3(-s,1);
  vec4 w = uM*vec4(p,1); vP = w.xyz; vUv = aUv; vL = aPos.xy; vPart = aSide.z; gl_Position = uVP*w;
}`;
const DEPTH = `#version 300 es
precision highp float; in vec2 vUv; flat in float vPart; uniform sampler2D uMap;
void main(){ if (vPart < 1.5 && texture(uMap, vUv).a < .5) discard; }`;
const LIGHTING = `
precision highp float; precision highp sampler2D;
uniform sampler2D uShadow, uTop; uniform mat4 uLVP, uTVP; uniform vec3 uCam, uL, uKey, uSky, uGround; uniform float uRange, uTexel, uGlow;
const float PI = 3.14159265;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float dither(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); }
vec2 disk(int i, float n, float a){ float r = sqrt((float(i)+.5)/n), t = float(i)*2.39996323 + a; return r*vec2(cos(t),sin(t)); }
// Soft shadow that gets blurrier the higher the thing above is
float shadow(vec3 p, vec3 n){
  vec3 q = (uLVP*vec4(p + n*.7, 1)).xyz*.5+.5;
  if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.;
  float a = dither()*6.2832, sum = 0., cnt = 0., bias = .35/uRange;
  for (int i=0;i<14;i++){ float d = texture(uShadow, q.xy + disk(i,14.,a)*26.*uTexel).r; if (d < q.z-bias){ sum += d; cnt++; } }
  if (cnt < .5) return 1.;
  float r = clamp((q.z - sum/cnt)*uRange*.17, .9, 46.), lit = 0.;
  for (int i=0;i<28;i++) lit += step(q.z - bias - r*.012/uRange, texture(uShadow, q.xy + disk(i,28.,a)*r*uTexel).r);
  return lit/28.;
}
// Darkening where things sit close to each other
float nook(vec3 p, vec3 n){
  vec3 q = (uTVP*vec4(p + n*.5, 1)).xyz*.5+.5;
  if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.;
  float a = dither()*6.2832, o = 0.;
  for (int i=0;i<16;i++){ vec2 s = disk(i,16.,a)*30.; float h = (q.z - texture(uTop, q.xy + s*uTexel).r)*uRange; if (h > .3) o += h/length(vec2(h, length(s)*.8))*smoothstep(110.,25.,h); }
  return 1. - .95*o/16.;
}
// The room: a tall window up and to the left, bright ceiling, darker floor
vec3 room(vec3 r, float rough){
  vec3 c = mix(uGround, uSky, smoothstep(-.3,1.,r.z));
  if (r.z > .02){
    vec2 q = r.xy/r.z - vec2(-.62,.66), e = vec2(.34,.42); float s = .025 + rough*.9;
    vec2 w = smoothstep(e+s, e-s, abs(q)); float bar = mix(smoothstep(.0,.03+s*.4,abs(q.x))*smoothstep(.0,.03+s*.4,abs(q.y+.08)), 1., clamp(rough*2.5,0.,1.));
    c += uKey*uGlow*w.x*w.y*bar/(1.+rough*rough*14.);
    vec2 k = r.xy/r.z - vec2(.95,-.3); c += uSky*1.6*smoothstep(.28+s,.28-s,abs(k.x))*smoothstep(.8+s,.8-s,abs(k.y));
  }
  return c;
}
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 finish(vec3 c){ c = mix(c, 1.-exp(-(c-.7)/.3)*.3, step(.7,c)); return pow(max(c,0.), vec3(1./2.2)) + (hash(gl_FragCoord.xy)-.5)/255.; }
`;
const THING = `#version 300 es
${LIGHTING}
in vec3 vP, vN, vT, vB; in vec2 vUv, vL; flat in float vPart; out vec4 o;
uniform sampler2D uFront, uBack, uMap; uniform vec3 uEdge; uniform vec4 uMat; uniform float uSeed, uFree;
void main(){
  vec4 m = texture(uMap, vUv); float alpha = 1., rough = uMat.x, metal = uMat.y; vec3 n = normalize(vN), c;
  if (vPart < 1.5){ alpha = clamp((m.a-.5)/max(fwidth(m.a),1e-4)+.5, 0., 1.); if (alpha < .02) discard; }
  if (vPart < .5){
    c = lin(texture(uFront, vUv).rgb); vec3 t = m.xyz*2.-1.004;
    if (uMat.z > 0.){ float g = noise(vL*2.7+uSeed)+.6*noise(vL*vec2(1.,6.)+uSeed); c *= 1. + (g-.8)*.09*uMat.z; t.xy += (vec2(noise(vL*2.+uSeed), noise(vL*2.+uSeed+40.))-.5)*.09*uMat.z; }
    else if (uMat.w > 0.) t.xy += (vec2(noise(vL*.045+uSeed), noise(vL*.045+uSeed+9.))-.5)*.05;
    n = normalize(normalize(vT)*t.x + normalize(vB)*t.y + n*t.z);
  } else if (vPart < 1.5){
    c = lin(texture(uBack, vec2(1.-vUv.x, vUv.y)).rgb); n = -n; rough = max(rough,.7); metal *= .6;
    c *= 1. + (noise(vL*2.7+uSeed)-.5)*.08;
  } else c = lin(uEdge);
  vec3 v = normalize(uCam-vP); if (vPart > 1.5) n = normalize(n + v*.15);
  float nl = max(dot(n,uL),0.), nv = max(dot(n,v),.02), sh = uFree > .5 ? 1. : shadow(vP, n), ao = uFree > .5 ? 1. : nook(vP, n);
  vec3 h = normalize(uL+v), f0 = mix(vec3(.045), c, metal); float a2 = pow(max(rough,.12),4.), nh = max(dot(n,h),0.);
  float d = a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); vec3 fr = f0 + (max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 amb = mix(uGround, uSky, n.z*.5+.5);
  // In the hand it also catches light from your side
  vec3 col = c*(1.-metal*.8)*(uKey*nl*sh + amb*ao + uFree*uKey*.42*nv*(1.-.6*nl)) + uKey*sh*nl*min(d*.25,6.)*fr*.6 + room(reflect(-v,n), rough)*(1.+metal*1.8)*fr*mix(.35,1.,ao*(.4+.6*sh));
  o = vec4(finish(col), alpha);
}`;
const FULL = `#version 300 es
out vec2 vUv; void main(){ vUv = vec2(gl_VertexID&1, gl_VertexID>>1)*2.; gl_Position = vec4(vUv*2.-1., .99999, 1); }`;
// A thick wool mat
const TABLE = `#version 300 es
${LIGHTING}
in vec2 vUv; out vec4 o; uniform vec3 uR, uU, uF, uWool; uniform vec2 uLens; uniform float uSpread;
float fibres(vec2 p){ float s = 0.; for (int i=0;i<4;i++){ float a = float(i)*.83+.3; vec2 q = mat2(cos(a),sin(a),-sin(a),cos(a))*p; q.y += 5.*noise(q*.05+float(i)*7.); s += noise(q*vec2(.09,.95)+float(i)*31.); } return s*.25; }
void main(){
  vec2 k = (vUv*2.-1.)*uLens; vec3 d = uF + uR*k.x + uU*k.y; vec3 p = uCam + d*(-uCam.z/d.z);
  float f = fibres(p.xy), e = fibres(p.xy+vec2(-.7,.7)), big = noise(p.xy*.012)*.6+noise(p.xy*.05)*.4;
  vec3 c = uWool*(.92 + (f-.5)*.4 + (big-.5)*.1), n = normalize(vec3((f-e)*vec2(-.45,.45),1));
  float sh = shadow(p, vec3(0,0,1)), ao = nook(p, vec3(0,0,1));
  float pool = 1.12 - .5*smoothstep(.1,1.25, length(p.xy - vec2(-.25,.3)*uSpread)/uSpread);
  o = vec4(finish(c*(uKey*max(dot(n,uL),0.)*sh*pool + uSky*ao*(.6+.4*pool))), 1);
}`;
const BLUR = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep;
void main(){ vec4 s = vec4(0); float t = 0.; for (int i=-6;i<=6;i++){ float w = exp(-float(i*i)/14.); s += texture(uTex, vUv+uStep*float(i))*w; t += w; } o = s/t; }`;
const MIX = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uSoft; uniform float uFocus; uniform vec3 uTint;
void main(){ vec3 c = mix(texture(uTex,vUv).rgb, texture(uSoft,vUv).rgb, smoothstep(0.,.3,uFocus)); o = vec4(mix(c, uTint, .5*uFocus), 1); }`;

function program(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}
function texture(w, h, inner, format, type, data, filter) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function printed(source, w, h) {
  const t = texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return t;
}
function rgb(css) { const g = canvas(1, 1).getContext('2d'); g.fillStyle = css; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255); }

let P, maps, room_, scene;
const MAP = SMALL ? 1536 : 2048;
function setupGL() {
  P = { depth: program(VERT, DEPTH), thing: program(VERT, THING), table: program(FULL, TABLE), blur: program(FULL, BLUR), mix: program(FULL, MIX), empty: gl.createVertexArray() };
  maps = [0, 1].map(() => {
    const tex = texture(MAP, MAP, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]);
    return { tex, fb };
  });
  theme();
}
function theme() {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  // Dark is a lamp in the evening, light is a window in the morning
  room_ = dark ? { wool: [.03, .092, .115], key: [1.2, 1.0, .76], sky: [.13, .175, .23], ground: [.06, .06, .07], glow: 5, tint: [.05, .13, .16] }
    : { wool: [.4, .525, .54], key: [.95, .89, .79], sky: [.27, .31, .35], ground: [.14, .15, .15], glow: 6, tint: [.72, .8, .81] };
}
function upload(t) {
  const s = t.shape, vao = gl.createVertexArray(), vbo = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, s.mesh, gl.STATIC_DRAW);
  for (const [i, n, o] of [[0, 3, 0], [1, 2, 12], [2, 3, 20]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); }
  gl.bindVertexArray(null);
  t.gpu = { vao, vbo, count: s.mesh.length / 8, front: printed(s.front, s.front.width, s.front.height), back: printed(s.back, s.back.width, s.back.height), map: printed(s.map, s.mw, s.mh) };
  t.edge = rgb(t.it.edge || t.it.fill); t.seed = Math.random() * 90;
  s.front = s.back = s.map = s.mesh = null;
}
function unload(t) { gl.deleteVertexArray(t.gpu.vao); gl.deleteBuffer(t.gpu.vbo); for (const k of ['front', 'back', 'map']) gl.deleteTexture(t.gpu[k]); }

function resizeGL(w, h) {
  glCanvas.width = w; glCanvas.height = h;
  if (scene) { gl.deleteFramebuffer(scene.fb); gl.deleteRenderbuffer(scene.color); gl.deleteRenderbuffer(scene.depth); for (const s of [scene.flat, ...scene.soft]) { gl.deleteFramebuffer(s.fb); gl.deleteTexture(s.tex); } }
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), buffer = (format, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; };
  const target = (w, h) => { const tex = texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fb, w, h }; };
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  scene = { fb, w, h, color: buffer(gl.RGBA8, gl.COLOR_ATTACHMENT0), depth: buffer(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT) };
  const sw = Math.max(1, w >> 2), sh = Math.max(1, h >> 2);
  scene.flat = target(w, h); scene.soft = [target(sw, sh), target(sw, sh)];
}
function bind(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }

// things: resting. front: hovered or carried, always seen on top. held: close to the camera, in focus
function render(things, front, held, focus, extent) {
  const range = 1400, back = LIGHT.map(v => v * 700), f = LIGHT.map(v => -v), r = norm(cross(f, [0, 1, 0]));
  const lvp = mul(ortho(extent, 0, range), view(r, cross(r, f), f, back)), tvp = mul(ortho(extent, 0, range), view([1, 0, 0], [0, 1, 0], [0, 0, -1], [0, 0, 700]));
  const all = [...things, ...front, ...(held ? [held] : [])];
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

  let { p, u } = P.depth;
  gl.useProgram(p); gl.viewport(0, 0, MAP, MAP);
  maps.forEach((m, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(u.uVP, false, i ? tvp : lvp);
    for (const t of all) { gl.uniformMatrix4fv(u.uM, false, t.m); gl.uniform2fv(u.uBend, t.bend); bind(0, t.gpu.map, u.uMap); gl.bindVertexArray(t.gpu.vao); gl.drawArrays(gl.TRIANGLES, 0, t.gpu.count); }
  });

  const lights = u => {
    bind(0, maps[0].tex, u.uShadow); bind(1, maps[1].tex, u.uTop);
    gl.uniformMatrix4fv(u.uLVP, false, lvp); gl.uniformMatrix4fv(u.uTVP, false, tvp);
    gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uL, LIGHT); gl.uniform3fv(u.uKey, room_.key); gl.uniform3fv(u.uSky, room_.sky); gl.uniform3fv(u.uGround, room_.ground);
    gl.uniform1f(u.uRange, range); gl.uniform1f(u.uTexel, .5 / extent); gl.uniform1f(u.uGlow, room_.glow);
  };
  const draw = (list, free) => {
    const { p, u } = P.thing; gl.useProgram(p); lights(u); gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const t of list) {
      const it = t.it, paper = !it.thick && it.rough > .3 ? 1 : 0;
      gl.uniformMatrix4fv(u.uM, false, t.m); gl.uniform2fv(u.uBend, t.bend); gl.uniform3fv(u.uEdge, t.edge);
      gl.uniform4f(u.uMat, it.rough, it.metal || 0, paper, it.kind === 'Photos' ? 1 : 0); gl.uniform1f(u.uSeed, t.seed); gl.uniform1f(u.uFree, free);
      bind(2, t.gpu.front, u.uFront); bind(3, t.gpu.back, u.uBack); bind(4, t.gpu.map, u.uMap);
      gl.bindVertexArray(t.gpu.vao); gl.drawArrays(gl.TRIANGLES, 0, t.gpu.count);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  };
  const cover = () => { gl.bindVertexArray(P.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb); gl.viewport(0, 0, scene.w, scene.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  draw(things, 0);
  ({ p, u } = P.table); gl.useProgram(p); lights(u);
  gl.uniform3fv(u.uR, cam.right); gl.uniform3fv(u.uU, cam.up); gl.uniform3fv(u.uF, cam.fwd); gl.uniform2f(u.uLens, FOV * cam.aspect, FOV); gl.uniform3fv(u.uWool, room_.wool); gl.uniform1f(u.uSpread, extent);
  cover();
  if (front.length) { gl.clear(gl.DEPTH_BUFFER_BIT); draw(front, 1); }

  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.flat.fb);
  gl.blitFramebuffer(0, 0, scene.w, scene.h, 0, 0, scene.w, scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST);
  const [a, b] = scene.soft;
  if (focus > .002) {
    ({ p, u } = P.blur); gl.useProgram(p); gl.viewport(0, 0, a.w, a.h);
    let from = scene.flat.tex; const s = focus * scene.h / 900;
    for (const k of [.5, 1.1]) for (const [to, x, y] of [[a, k, 0], [b, 0, k]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); bind(0, from, u.uTex); gl.uniform2f(u.uStep, x * s / a.w, y * s / a.h); cover(); from = to.tex; }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, scene.w, scene.h);
  ({ p, u } = P.mix); gl.useProgram(p); bind(0, scene.flat.tex, u.uTex); bind(1, b.tex, u.uSoft); gl.uniform1f(u.uFocus, focus); gl.uniform3fv(u.uTint, room_.tint); cover();
  if (held) { gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); draw([held], 1); }
}
