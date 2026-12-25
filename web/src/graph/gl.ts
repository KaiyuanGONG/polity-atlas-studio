/* 三种批量画法：点、线、底。每种一次画完，数据每帧整块上传。 */
import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader, Texture, UniformGroup } from 'pixi.js';
import { rng, type RGB } from './base';

export const enum S { Star, Ring, Dashed, Office, Body, Chamber, Group, Procedure, Diamond, Arrow, Focus, Blob, Hex, Double, Speck }

const FLOAT = 'precision highp float;\n';

const DOT_V = FLOAT + `
attribute vec2 aCorner; attribute vec4 aPos; attribute vec4 aCol; attribute vec4 aMix;
uniform mat3 uProjectionMatrix; uniform vec4 uCam; uniform vec4 uEnv;
varying vec2 vP; varying vec4 vCol; varying vec4 vMix; varying float vExt;
void main(){
  float beat = sin(uEnv.x * (.7 + fract(aMix.z * 7.3) * .8) + aMix.z * 6.2832) * uEnv.z;
  float r = aPos.z * uCam.w * (1. + beat * .05);
  float ext = r * 1.35 + 2.5 + r * aMix.y * 6.;
  vP = aCorner * ext; vExt = ext;
  float c = cos(aPos.w), s = sin(aPos.w);
  vec2 q = vec2(vP.x * c - vP.y * s, vP.x * s + vP.y * c);
  vCol = vec4(aCol.rgb, aCol.a * uEnv.y * (1. + beat * .12)); vMix = vec4(aMix.x, aMix.y, r, aMix.w);
  gl_Position = vec4((uProjectionMatrix * vec3(aPos.xy * uCam.x + uCam.yz + q, 1.)).xy, 0., 1.);
}`;

const DOT_F = FLOAT + `
varying vec2 vP; varying vec4 vCol; varying vec4 vMix; varying float vExt; uniform vec4 uEnv;
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
void main(){
  float sh = vMix.x, g = vMix.y, r = vMix.z, k = vMix.w, px = uEnv.w, d = length(vP), a = vCol.a; vec3 c = vCol.rgb;
  float f = max(0., 1. - d / vExt), halo = (f * f * f * .5 + exp(-d / (r * 1.15 + .6)) * f * .62) * g;
  vec3 light = mix(c, vec3(1.), .55);
  if (sh < .5 || sh > 13.5) {
    float body = 1. - smoothstep(r * .5, r + px * .6, d), hot = 1. - smoothstep(r * .1, r * .92, d);
    vec2 q = abs(vP); float ray = (exp(-q.x * 2.2 / max(1., r * .22)) * exp(-q.y / (r * 1.5)) + exp(-q.y * 2.2 / max(1., r * .22)) * exp(-q.x / (r * 1.5))) * f * k;
    vec3 core = mix(c, vec3(1., .985, .95), hot * .82);
    gl_FragColor = vec4((core * body + c * halo + light * ray * .6) * a, body * a); return;
  }
  float e, w = 1.5, fill = .16;
  if (sh < 1.5) e = d - r;
  else if (sh < 2.5) { e = d - r; }
  else if (sh < 3.5) { e = d - r; float dotIn = 1. - smoothstep(r * .42, r * .42 + 1.2 * px, d); halo += dotIn * .9; }
  else if (sh < 4.5) { vec2 q = abs(vP) - vec2(r * .62); e = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r * .24; }
  else if (sh < 5.5) { vec2 p = vP - vec2(0., r * .34); float ro = d, l = length(p); e = max(l - r * 1.12, p.y); float in1 = max(abs(l - r * .56) - .6, p.y + .6); halo += 1. - smoothstep(0., px * 1.4, in1); }
  else if (sh < 6.5) { float s = r * .44; e = min(min(length(vP - vec2(0., -r * .56)), length(vP - vec2(-r * .6, r * .42))), length(vP - vec2(r * .6, r * .42))) - s; fill = .5; }
  else if (sh < 7.5) { vec2 p = vP + vec2(r * .12, 0.); float t = max(p.x * .5 + abs(p.y) * .866, -p.x) - r * .56; e = max(t, d - r * 1.04); }
  else if (sh < 8.5) { vec2 q = abs(vP); e = (q.x + q.y - r * 1.08) * .7071; }
  else if (sh < 9.5) { vec2 p = vP; float t = max(p.x * .52 + abs(p.y) * .86, -p.x - r * .4 + abs(p.y) * .35) - r * .5; float b = 1. - smoothstep(-px * .5, px, t); gl_FragColor = vec4(c * b * a, b * a); return; }
  else if (sh < 10.5) { float t = atan(vP.y, vP.x), arc = smoothstep(.1, .16, abs(fract(t / 1.5708 + uEnv.x * .05) - .5)); float b = (1. - smoothstep(.6, .6 + px, abs(d - r) - .4)) * arc; gl_FragColor = vec4((c * b + c * exp(-abs(d - r) * .35) * .25) * a, b * a); return; }
  else if (sh < 12.5) { vec2 q = abs(vP); e = max(q.x * .866 + q.y * .5, q.y) - r * .9; }
  else { e = d - r; halo += (1. - smoothstep(.5, .5 + px, abs(d - r * .56) - .2)) * .8; }
  float edge = 1. - smoothstep(w * .5 - px * .5, w * .5 + px * .5, abs(e + w * .5)), inside = 1. - smoothstep(-px, 0., e);
  if (sh > 1.5 && sh < 2.5) { float t = fract(atan(vP.y, vP.x) / 6.2832 * floor(r * .9 + 5.)); edge *= smoothstep(.22, .3, abs(t - .5)); fill = .04; }
  vec3 night = vec3(.055, .05, .12); float cover = inside * .86;
  vec3 col = night * cover * (1. - edge) + c * inside * (fill + k * .5) + light * edge + c * halo * (inside > .5 ? .55 : 1.);
  gl_FragColor = vec4(col * a, max(cover, edge) * a);
}`;

/* 簇底下的光晕铺得很大，单用一段最短的程序，省显卡 */
const BLOB_V = FLOAT + `
attribute vec2 aCorner; attribute vec4 aPos; attribute vec4 aCol;
uniform mat3 uProjectionMatrix; uniform vec4 uCam; uniform vec4 uEnv; varying vec2 vP; varying vec3 vCol;
void main(){
  vP = aCorner; vCol = aCol.rgb * aCol.a * uEnv.y;
  gl_Position = vec4((uProjectionMatrix * vec3(aPos.xy * uCam.x + uCam.yz + aCorner * aPos.z * uCam.w, 1.)).xy, 0., 1.);
}`;
const BLOB_F = FLOAT + `
varying vec2 vP; varying vec3 vCol;
void main(){ float f = max(0., 1. - length(vP)); gl_FragColor = vec4(vCol * f * f, 0.); }`;

const LINE_V = FLOAT + `
attribute vec2 aT; attribute vec4 aA; attribute vec4 aB; attribute vec4 aC0; attribute vec4 aC1; attribute vec4 aD;
uniform mat3 uProjectionMatrix; uniform vec4 uCam; uniform vec4 uEnv;
varying vec4 vC; varying vec4 vL; varying vec2 vF;
void main(){
  float t = mix(aB.z, aB.w, aT.x), u = 1. - t; vec2 a = aA.xy * uCam.x, b = aA.zw * uCam.x, c = aB.xy * uCam.x;
  vec2 p = u * u * a + 2. * u * t * c + t * t * b, v = 2. * (u * (c - a) + t * (b - c)); float l = max(length(v), 1e-4);
  float w = aD.x * .5 + 1.; vec2 n = vec2(-v.y, v.x) / l;
  vC = mix(aC0, aC1, aT.x); vC.a *= uEnv.y; float len = (distance(a, c) + distance(c, b) + distance(a, b)) * .5 * (aB.w - aB.z);
  vL = vec4(aT.y * w, aD.x * .5, aT.x * len, aD.y); vF = vec2(fract(uEnv.x * 62. / max(len, 90.) + aD.z) * (len + 60.) - 30., aD.w);
  gl_Position = vec4((uProjectionMatrix * vec3(p + uCam.yz + n * aT.y * w, 1.)).xy, 0., 1.);
}`;

const LINE_F = FLOAT + `
varying vec4 vC; varying vec4 vL; varying vec2 vF; uniform vec4 uEnv;
void main(){
  float e = 1. - smoothstep(vL.y - uEnv.w * .5, vL.y + uEnv.w * .5 + .25, abs(vL.x));
  if (vL.w > .5) e *= smoothstep(.2, .32, abs(fract(vL.z / vL.w) - .5) * 1.0 + .06);
  float d = (vL.z - vF.x) / 13., pulse = vF.y * exp(-d * d);
  float a = vC.a * e; vec3 c = mix(vC.rgb, vec3(1., .97, .9), min(1., pulse) * .7);
  a = min(1., a + pulse * e * uEnv.y); gl_FragColor = vec4(c * a, a * .75);
}`;

const SKY_V = FLOAT + `
attribute vec2 aCorner; uniform mat3 uProjectionMatrix; uniform vec4 uCam; varying vec2 vUv;
void main(){ vUv = aCorner * .5 + .5; gl_Position = vec4((uProjectionMatrix * vec3(vUv * uCam.xy, 1.)).xy, 0., 1.); }`;
/* 夜色的明暗差很小，8 位颜色会出现一圈圈的台阶，加一点点噪声抹掉 */
const SKY_F = FLOAT + `
varying vec2 vUv; uniform sampler2D uSky; uniform vec4 uCam;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 c = vUv - .5; vec3 s = texture2D(uSky, clamp(vUv * .9 + .05 + uCam.zw, .002, .998)).rgb;
  s *= 1. - dot(c, c) * .7; s += (h(gl_FragCoord.xy) - .5) / 170.; gl_FragColor = vec4(s, 1.);
}`;

const QUAD = new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), QUAD_I = new Uint16Array([0, 1, 2, 0, 2, 3]);
const programs: Record<string, GlProgram> = {};
const program = (name: string, vertex: string, fragment: string) => (programs[name] ??= GlProgram.from({ vertex, fragment, name }));

export interface View { k: number; ox: number; oy: number; size: number; time: number; alpha: number; motion: number; px: number }

const uniforms = () => new UniformGroup({ uCam: { value: new Float32Array([1, 0, 0, 1]), type: 'vec4<f32>' }, uEnv: { value: new Float32Array([0, 1, 1, 1]), type: 'vec4<f32>' } });

class Batch {
  readonly mesh: Mesh<Geometry, Shader>;
  protected data: Float32Array; protected buffer: Buffer; protected geo: Geometry; private group = uniforms(); private shader: Shader;
  n = 0;
  constructor(private stride: number, cap: number, base: Record<string, { buffer: Buffer; format: 'float32x2' }>, index: Uint16Array, names: string[], glProgram: GlProgram) {
    this.data = new Float32Array(stride * cap); this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    const attributes: Record<string, unknown> = { ...base };
    names.forEach((n, i) => { attributes[n] = { buffer: this.buffer, format: 'float32x4', stride: stride * 4, offset: i * 16, instance: true }; });
    this.geo = new Geometry({ attributes: attributes as never, indexBuffer: index, instanceCount: 0 });
    this.shader = new Shader({ glProgram, resources: { env: this.group } });
    this.mesh = new Mesh({ geometry: this.geo, shader: this.shader }); this.mesh.eventMode = 'none';
  }
  clear() { this.n = 0; }
  protected room() { const at = this.n++ * this.stride; if (at + this.stride > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; this.buffer.data = d; } return at; }
  flush(v: View) {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0 && v.alpha > 0.004; if (!this.mesh.visible) return;
    this.buffer.update(this.n * this.stride * 4); this.view(v);
  }
  view(v: View) {
    const c = this.group.uniforms.uCam as Float32Array, e = this.group.uniforms.uEnv as Float32Array;
    c[0] = v.k; c[1] = v.ox; c[2] = v.oy; c[3] = v.size; e[0] = v.time; e[1] = v.alpha; e[2] = v.motion; e[3] = v.px;
  }
  destroy() { this.mesh.destroy(); this.geo.destroy(true); this.shader.destroy(); }
}

export class Dots extends Batch {
  constructor(cap = 256, soft = false) { super(12, cap, { aCorner: { buffer: new Buffer({ data: QUAD.slice(), usage: BufferUsage.VERTEX }), format: 'float32x2' } }, QUAD_I.slice(), ['aPos', 'aCol', 'aMix'], soft ? program('blobs', BLOB_V, BLOB_F) : program('dots', DOT_V, DOT_F)); }
  /** r 是屏幕像素；glow 光晕多大；extra 对星是星芒，对别的形状是填色深浅 */
  add(x: number, y: number, r: number, shape: S, c: RGB, a: number, glow = 1, phase = 0, extra = 0, rot = 0) {
    const i = this.room(), d = this.data; d[i] = x; d[i + 1] = y; d[i + 2] = r; d[i + 3] = rot; d[i + 4] = c[0]; d[i + 5] = c[1]; d[i + 6] = c[2]; d[i + 7] = a; d[i + 8] = shape; d[i + 9] = glow; d[i + 10] = phase; d[i + 11] = extra;
  }
}

const strips: Record<number, { t: Float32Array; i: Uint16Array }> = {};
const strip = (n: number) => (strips[n] ??= (() => { const t = new Float32Array((n + 1) * 4), i = new Uint16Array(n * 6); for (let k = 0; k <= n; k++) t.set([k / n, -1, k / n, 1], k * 4); for (let k = 0; k < n; k++) i.set([0, 1, 2, 2, 1, 3].map((q) => q + k * 2), k * 6); return { t, i }; })());

export class Lines extends Batch {
  constructor(cap = 256, segments = 14) { const s = strip(segments); super(20, cap, { aT: { buffer: new Buffer({ data: s.t.slice(), usage: BufferUsage.VERTEX }), format: 'float32x2' } }, s.i.slice(), ['aA', 'aB', 'aC0', 'aC1', 'aD'], program('lines', LINE_V, LINE_F)); }
  /** 二次曲线，(cx, cy) 是弯折点；t0、t1 是两头各让开多少；flow 大于 0 时有光点从头走到尾 */
  add(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, t0: number, t1: number, c0: RGB, a0: number, c1: RGB, a1: number, w = 1, dash = 0, phase = 0, flow = 0) {
    const i = this.room(), d = this.data;
    d[i] = x0; d[i + 1] = y0; d[i + 2] = x1; d[i + 3] = y1; d[i + 4] = cx; d[i + 5] = cy; d[i + 6] = t0; d[i + 7] = t1;
    d[i + 8] = c0[0]; d[i + 9] = c0[1]; d[i + 10] = c0[2]; d[i + 11] = a0; d[i + 12] = c1[0]; d[i + 13] = c1[1]; d[i + 14] = c1[2]; d[i + 15] = a1; d[i + 16] = w; d[i + 17] = dash; d[i + 18] = phase; d[i + 19] = flow;
  }
}

/** 夜空的底只算一次，画成一张小图再铺开 */
function paintSky(): HTMLCanvasElement {
  const W = 400, H = 250, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, im = g.createImageData(W, H), rand = rng(20);
  const N = 64, lattice = Float32Array.from({ length: N * N }, rand);
  const noise = (x: number, y: number) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), at = (i: number, j: number) => lattice[((iy + j) & 63) * N + ((ix + i) & 63)]; return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v; };
  const fbm = (x: number, y: number) => { let s = 0, a = 0.5; for (let o = 0; o < 5; o++) { s += noise(x, y) * a; x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; a *= 0.5; } return s; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, warp = fbm(u * 3 + 4, v * 2.2 + 9), band = v - (0.86 - u * 0.62) + (warp - 0.5) * 0.42, river = Math.exp(-band * band * 11), dust = fbm(u * 7 + warp * 2.4, v * 5 + 3), dark = Math.max(0, fbm(u * 9 + 20, v * 7 + warp * 3) - 0.47) * 2.4;
    const glow = river * Math.pow(dust, 1.6) * 1.9 * (1 - Math.min(0.8, dark * river * 1.3)), haze = Math.pow(warp, 2) * 0.55, i = (y * W + x) * 4;
    im.data[i] = 9 + glow * 40 + haze * 13; im.data[i + 1] = 9 + glow * 31 + haze * 10 + v * 1.5; im.data[i + 2] = 23 + glow * 62 + haze * 30 + v * 5; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return cv;
}

export class Backdrop {
  readonly mesh: Mesh<Geometry, Shader>;
  private tex = Texture.from({ resource: paintSky(), scaleMode: 'linear', addressMode: 'clamp-to-edge' }, true); private group = new UniformGroup({ uCam: { value: new Float32Array(4), type: 'vec4<f32>' } }); private geo: Geometry; private shader: Shader;
  constructor() {
    this.geo = new Geometry({ attributes: { aCorner: { buffer: new Buffer({ data: QUAD.slice(), usage: BufferUsage.VERTEX }), format: 'float32x2' } }, indexBuffer: QUAD_I.slice() });
    this.shader = new Shader({ glProgram: program('sky', SKY_V, SKY_F), resources: { env: this.group, uSky: this.tex.source } });
    this.mesh = new Mesh({ geometry: this.geo, shader: this.shader }); this.mesh.eventMode = 'none';
  }
  view(w: number, h: number, dx: number, dy: number) { const c = this.group.uniforms.uCam as Float32Array; c[0] = w; c[1] = h; c[2] = dx; c[3] = dy; }
  destroy() { this.mesh.destroy(); this.geo.destroy(true); this.shader.destroy(); this.tex.destroy(true); }
}
