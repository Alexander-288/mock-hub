// The lens: draws the rendered scenes with real focus blur and glass shutter blades.
const LENS_SHADER = `#version 300 es
precision highp float;
uniform sampler2D A, B;
uniform vec2 res, center;
uniform float side, turn, radius, reach, glass, fade;
uniform vec4 lensA, lensB; // zoom, focus distance, blur amount, exposure
uniform float seed;
out vec4 frag;
const float TAU = 6.2831853;
const float N = 7.;       // blades
const int TAPS = 72;

// Un-squash highlights so blurred lights bloom like on film
vec3 expand(vec3 c) { return c / (1.06 - c); }
vec3 squash(vec3 c) { return 1.06 * c / (1. + c); }

float blurAt(float a, vec4 lens) {
  float d = 4. + 8. * a;
  return min(lens.z * abs(1. - lens.y / d), .045);
}

vec3 look(sampler2D t, vec2 p, vec4 lens) {
  float s = side * lens.x;
  vec2 uv = .5 + p / s;
  float base = max(0., log2(float(textureSize(t, 0).x) / s) - .25);
  vec4 mid = textureLod(t, uv, base);
  if (lens.z < .0005) return expand(mid.rgb) * lens.w;

  float c0 = blurAt(mid.a, lens);
  float big = max(c0, lens.z * .3);
  big = min(big, .045);
  float lod = max(base, log2(max(1., big * float(textureSize(t, 0).x) / lens.x * 1.6 / sqrt(float(TAPS)))));
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * TAU * .12;
  vec3 sum = expand(mid.rgb) * .02;
  float w = .02;
  for (int i = 0; i < TAPS; i++) {
    float r = sqrt((float(i) + .5) / float(TAPS));
    float a = float(i) * 2.3999632 + spin;
    // Blade-shaped blur
    float k = cos(3.14159 / N) / cos(mod(a - turn, TAU / N) - 3.14159 / N);
    vec2 o = vec2(cos(a), sin(a)) * r * k;
    float dist = r * big;
    // Small offsets read the sharp level, big ones the soft level
    vec4 q = textureLod(t, uv + o * big / lens.x, lod);
    float c = blurAt(q.a, lens);
    if (q.a > mid.a + .02) c = min(c, max(c0, .0005) * 1.05);
    float soft = big * .16 + .0004;
    float f = smoothstep(dist - soft, dist + soft, c) / (c * c + .00002);
    sum += expand(q.rgb) * f;
    w += f;
  }
  vec3 blurred = sum / w;
  // Keep in-focus parts at full sharpness
  float sharp = smoothstep(.0022, .0004, c0);
  return mix(blurred, expand(mid.rgb), sharp) * lens.w;
}

vec3 toScreen(vec3 c) {
  c = squash(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
  return c + (n - .5) / 200.;
}

void main() {
  vec2 p = gl_FragCoord.xy - center;
  if (radius >= reach) {
    vec3 c = look(A, p, lensA);
    if (fade > 0.) c = mix(c, look(B, p, lensB), fade);
    frag = vec4(toScreen(c), 1);
    return;
  }
  if (radius <= 0. && glass <= .001) { frag = vec4(toScreen(look(B, p, lensB)), 1); return; }

  // Bend space a little so the blade edges curve like real ones
  float bend = .42 * length(p) / reach;
  vec2 q = mat2(cos(bend), -sin(bend), sin(bend), cos(bend)) * p;

  float inner = 1e9, own = 0., next = 0., prevS = 0., prevAlong = 0.;
  vec2 n = vec2(0), nPrev = vec2(0);
  float step_ = TAU / N;
  for (float k = -1.; k < N; k++) {
    float a = turn + k * step_;
    vec2 v = vec2(cos(a), sin(a)) * radius;
    vec2 nk = vec2(cos(a + step_ * .5), sin(a + step_ * .5));
    float s = dot(q - v, nk);
    if (k >= 0.) {
      inner = min(inner, -s);
      if (s > 0. && prevS <= 0.) { own = s; next = -prevS; n = nk; nPrev = vec2(0); }
    }
    prevS = s;
  }
  float unit = min(res.x, res.y);
  float open = radius > 0. ? smoothstep(-.8, .8, inner) : 0.;

  vec3 col = vec3(0);
  if (open > 0.) {
    vec3 a = look(A, p, lensA);
    // Soft shadow the blades drop on the old picture
    a *= 1. - .34 * glass * exp(-max(inner, 0.) / (unit * .035));
    col += a * open;
  }
  if (open < 1.) {
    // Turn the blade direction back into screen space
    vec2 dir = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * n;
    float bevel = exp(-own / (unit * .012));
    vec2 shift = dir * glass * unit * (.030 + .055 * bevel);
    vec3 b = look(B, p - shift, lensB);
    float light = .5 + .5 * dot(dir, normalize(vec2(-.7, .7)));
    b *= mix(1., mix(.74, 1.04, light), glass);
    b *= 1. - .30 * glass * exp(-next / (unit * .045));          // shadow from the blade above
    b += vec3(1., .98, .95) * glass * mix(.10, .75, light * light) * exp(-own / (unit * .0016)); // lit glass edge
    b += .05 * glass * light * exp(-own / (unit * .05));
    col += b * (1. - open);
  }
  frag = vec4(toScreen(col), 1);
}`;

const MERGE_SHADER = `#version 300 es
precision highp float;
uniform sampler2D color, depth;
out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(color, 0));
  vec3 c = texture(color, uv).rgb;
  frag = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), texture(depth, uv).r);
}`;

function createLens(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = source => {
    const p = gl.createProgram();
    const vertex = `#version 300 es
      void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  };
  const main = program(LENS_SHADER), merge = program(MERGE_SHADER);
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(main, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(main, i);
    at[name] = gl.getUniformLocation(main, name);
  }

  const picture = async url => {
    const blob = await (await fetch(url)).blob();
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, size: bitmap.width };
  };

  return {
    // Packs colour and distance into one texture
    async load(colorUrl, depthUrl) {
      const [c, d] = await Promise.all([picture(colorUrl), picture(depthUrl)]);
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(c.size)) + 1, gl.SRGB8_ALPHA8, c.size, c.size);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.viewport(0, 0, c.size, c.size);
      gl.useProgram(merge);
      gl.uniform1i(gl.getUniformLocation(merge, 'color'), 0);
      gl.uniform1i(gl.getUniformLocation(merge, 'depth'), 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, d.t);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, c.t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(f);
      gl.deleteTexture(c.t);
      gl.deleteTexture(d.t);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    },

    // s: { a, b, lensA, lensB, iris (1 open, 0 shut), glass, fade }
    draw(s) {
      const dpr = Math.min(devicePixelRatio, 2);
      const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const cx = w / 2, cy = h * .53;
      const reach = Math.hypot(w / 2, Math.max(cy, h - cy)) / Math.cos(Math.PI / 7);
      gl.viewport(0, 0, w, h);
      gl.useProgram(main);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, s.b);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.a);
      gl.uniform1i(at.A, 0);
      gl.uniform1i(at.B, 1);
      gl.uniform2f(at.res, w, h);
      gl.uniform2f(at.center, cx, cy);
      gl.uniform1f(at.side, Math.max(w, h * 1.07, Math.min(h * 1.7, w * 2.3)));
      gl.uniform1f(at.reach, reach);
      gl.uniform1f(at.radius, s.iris >= 1 ? reach : s.iris * reach);
      gl.uniform1f(at.turn, .5 + (1 - s.iris) * 1.25);
      gl.uniform1f(at.glass, s.glass);
      gl.uniform1f(at.fade, s.fade);
      gl.uniform1f(at.seed, 1);
      gl.uniform4fv(at.lensA, s.lensA);
      gl.uniform4fv(at.lensB, s.lensB);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
