/* 画图：一次交给显卡全部面片，每帧只换矩阵。
   一帧的次序：影子图 → 面片 → 桌面书页 → 折痕白边 → 半透明的纸 → 灯晕 → 线 → 放大镜。 */
import { type V3, clamp, cross, hex, lerp3, norm } from "./math";
import { type Face, triangulate } from "./geom";
import { type Glow, type Node, type Scene, type Stroke } from "./scene";
import { Atlas, PAD, PAGE } from "./atlas";
import { type Palette, DARK, PALE, WARM } from "./tone";

export interface Cam { el: number; s: number; cx: number; cy: number }
export interface View {
  w: number; h: number; dpr: number; cam: Cam;
  /** 0 夜，1 昼 */
  day: number;
  /** 灯照在屏幕哪里、照多大（夜里） */
  lamp: { x: number; y: number; r: number };
  /** 光从哪来，指向光源 */
  sun: V3;
  strokes: Stroke[]; glows: Glow[];
  lens?: { x: number; y: number; r: number; cam: Cam } | null;
}

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
`;
const NODE = `
uniform highp sampler2D uN;
vec4 nx(int id,int k){ return texelFetch(uN, ivec2((id&255)*5+k, id>>8), 0); }
vec3 put(int id, vec3 p){ vec4 q=vec4(p,1.); return vec3(dot(nx(id,0),q),dot(nx(id,1),q),dot(nx(id,2),q)); }
vec3 turn(int id, vec3 p){ return vec3(dot(nx(id,0).xyz,p),dot(nx(id,1).xyz,p),dot(nx(id,2).xyz,p)); }
`;
const CAM = `
uniform vec4 uCam; uniform vec2 uRes;
vec4 proj(vec3 p){ float c=cos(uCam.w), s=sin(uCam.w); vec2 q=vec2(uCam.x+uCam.z*p.x, uCam.y-uCam.z*(p.y*c-p.z*s)); float d=p.y*s+p.z*c; return vec4(q.x/uRes.x*2.-1., 1.-q.y/uRes.y*2., -d/140., 1.); }
`;
/* 白天从右上角漫过来：离角近的先亮 */
const DAWN = `
uniform float uDay;
float nightAt(vec2 px){ if(uDay<=0.) return 1.; if(uDay>=1.) return 0.; float R=150.*uDay; float q=distance(px/uRes*vec2(96.,60.), vec2(100.,-6.)); return clamp((q-(R-42.))/42.,0.,1.); }
`;
const FACE_V = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aNr; layout(location=2) in vec2 aUV; layout(location=3) in uvec4 aA; layout(location=4) in uvec2 aB;
` + NODE + CAM + `
uniform sampler2D uPal; uniform vec3 uSun; uniform vec3 uLU, uLV; uniform vec4 uLB; uniform vec2 uLD;
invariant gl_Position;
flat out vec3 vDay, vNight; flat out vec4 vK; flat out vec4 vS; flat out int vPage; out vec2 vUV; out vec3 vL; flat out float vFlag; out vec3 vN; flat out int vRow; flat out int vLit;
vec3 pal(int row, float t){ int i=int(floor(t)); return mix(texelFetch(uPal,ivec2(i,row),0).rgb, texelFetch(uPal,ivec2(min(i+1,3),row),0).rgb, t-float(i)); }
float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
/* 一整面一个明暗，四档。转盘转动时在两档之间很快地过渡，不会跳 */
float tone(vec3 n){ vec2 L=normalize(uSun.xz); float h=dot(n.xz,L), v=h+n.y*.55;
  float side=1.+(1.-ss(.3,.5,h))+(1.-ss(-.42,-.2,h)), slope=(1.-ss(.85,1.05,v))+(1.-ss(.28,.48,v))+(1.-ss(-.3,-.1,v));
  return mix(mix(side,slope,ss(.1,.3,n.y)),0.,ss(.9,.97,n.y)); }
void main(){
  int id=int(aB.x); vec4 A=nx(id,3), B=nx(id,4); vec3 p=put(id,aP); uint fl=aA.z;
  if((fl&1u)!=0u && A.z<.25) p=vec3(0.,-900.,0.);
  gl_Position=proj(p); vec3 n=normalize(turn(id,aNr)+vec3(1e-6));
  /* 朝里的一面翻过来算明暗 */
  float fc=n.y*sin(uCam.w)+n.z*cos(uCam.w); vec3 m=fc<0.?-n:n;
  float t=(fl&4u)!=0u?0.:tone(m); int row=int(aA.y)*4; float dim=A.x;
  /* 立好以后背面是没印花的素纸；摊开时两面都看得到花纹，刀版图才好看 */
  bool print=!(fc<0. && (fl&2u)==0u && A.z<.02); if(!print) row=4;
  vDay=mix(pal(row,t),pal(row+1,t),dim); vNight=mix(pal(row+2,t),pal(row+3,t),dim);
  vec4 d4=vec4(0.,.05,.2,.34), n4=vec4(0.,.07,.3,.5); int i=int(floor(t)), j=min(i+1,3); float f=t-float(i);
  vS=(fl&8u)!=0u?vec4(mix(d4[i],d4[j],f)*mix(1.,.4,dim), mix(n4[i],n4[j],f)+dim*.3, mix(1.,.3,dim), mix(1.,.85,dim)):vec4(0.,0.,1.,1.);
  if(!print) vS=vec4(0.);
  vPage=print?int(aA.x):-1; vUV=aUV+vec2(0.,A.w*float(aB.y)/${PAGE}.); vFlag=(fl&4u)!=0u?1.:0.;
  vN=n; vRow=(fl&32u)!=0u?row:-1; vLit=print?int(fl&64u):0;
  float face=dot(m,uSun); vK=vec4(ss(.02,.22,face), A.y, dim, float(aA.w)/255.*B.x);
  vec3 q=p+m*.07; vL=vec3((dot(q,uLU)-uLB.x)*uLB.y, (dot(q,uLV)-uLB.z)*uLB.w, (uLD.x-dot(q,uSun))*uLD.y);
}`;
const FACE_F = HEAD + CAM.replace(/vec4 proj[^]*$/, "") + DAWN + `
uniform sampler2DArray uInk, uLit; uniform sampler2DShadow uShadow; uniform sampler2D uSky; uniform float uTexel; uniform vec3 uLamp; uniform vec3 uWin[4]; uniform float uSoft; uniform float uDpr;
flat in vec3 vDay, vNight; flat in vec4 vK; flat in vec4 vS; flat in int vPage; in vec2 vUV; in vec3 vL; flat in float vFlag; in vec3 vN; flat in int vRow; flat in int vLit; uniform sampler2D uPal;
out vec4 o;
/* 先看四个角，全亮或全暗就不用再细看 */
float shade(){ vec3 q=vec3(vL.xy,vL.z-.0009); if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.) return 0.; float r=uTexel*uSoft, e=r*.7;
  float s=textureLod(uShadow,q+vec3(e,e,0.),0.)+textureLod(uShadow,q-vec3(e,e,0.),0.)+textureLod(uShadow,q+vec3(e,-e,0.),0.)+textureLod(uShadow,q+vec3(-e,e,0.),0.);
  if(s<.001) return 1.; if(s>3.999) return 0.;
  s+=textureLod(uShadow,q,0.)*2.+textureLod(uShadow,q+vec3(r,0.,0.),0.)+textureLod(uShadow,q-vec3(r,0.,0.),0.)+textureLod(uShadow,q+vec3(0.,r,0.),0.)+textureLod(uShadow,q-vec3(0.,r,0.),0.); return 1.-s/10.; }
vec3 skyAt(vec3 c, vec2 px, float N, float gl){
  if(N>0.){ float R=max(10.,uLamp.z/.2); vec4 a=textureLod(uSky,vec2(clamp((px.x-uLamp.x)/R*.5+.5,0.,1.)*.496+.001, clamp((px.y-uLamp.y)/R*.5+.5,0.,1.)),0.); vec3 n=c*(1.-a.a*(1.-gl*.6))+a.rgb*(1.-gl*.6); if(N>=1.) return n;
    vec4 b=textureLod(uSky,vec2(.502+px.x/uRes.x*.496, px.y/uRes.y),0.); return mix(c*(1.-b.a)+b.rgb,n,N); }
  vec4 b=textureLod(uSky,vec2(.502+px.x/uRes.x*.496, px.y/uRes.y),0.); return c*(1.-b.a)+b.rgb; }
/* 圆球：一块亮、一弯暗、一圈边，都按看到的圆来切 */
vec3 orb(int row, vec3 k){ vec3 q=texelFetch(uPal,ivec2(1,row),0).rgb; q=mix(q,texelFetch(uPal,ivec2(0,row),0).rgb,k.x); q=mix(q,texelFetch(uPal,ivec2(2,row),0).rgb,k.y); return mix(q,texelFetch(uPal,ivec2(4,row),0).rgb,k.z); }
void main(){
  vec2 px=vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y); float N=nightAt(px); vec3 c=mix(vDay,vNight,N);
#ifdef GROUND
  /* 桌布和书页占了大半个画面，只留用得着的几步 */
  if(vPage>=0){ vec4 ink=texture(uInk,vec3(vUV,float(vPage))); c=c*(1.-ink.a)+ink.rgb; }
  float sh=vK.x>0.?shade()*vK.x:0.; if(sh>0.) c=mix(c, mix(vec3(.18,.19,.25),vec3(.04,.036,.07),N), sh*mix(.38,.55,N));
  o=vec4(skyAt(c,px,N,0.),1.);
#else
  if(vRow>=0){ vec3 n=normalize(vN); vec2 v=vec2(n.x, n.y*cos(uCam.w)-n.z*sin(uCam.w)); float a=max(max(fwidth(v.x),fwidth(v.y))*.7,.004);
    vec3 k=vec3(1.-smoothstep(.4-a,.4+a,distance(v,vec2(-.27,.22))), smoothstep(.95-a,.95+a,distance(v,vec2(-.2,.2))), smoothstep(.965-a,.965+a,length(v)));
    c=mix(mix(orb(vRow,k),orb(vRow+1,k),vK.z), mix(orb(vRow+2,k),orb(vRow+3,k),vK.z), N); }
  vec4 ink=vec4(0.); float lit=0.;
  if(vPage>=0) ink=texture(uInk,vec3(vUV,float(vPage)));
  if(vLit!=0){ lit=texture(uLit,vec3(vUV,float(vPage))).r; c=mix(c, mix(mix(uWin[0],uWin[1],vK.z), mix(uWin[2],uWin[3],vK.z), N), lit); } float ia=mix(vS.z,vS.w,N); c=c*(1.-ink.a*ia)+ink.rgb*ia;
  c=mix(c, mix(vec3(.235,.263,.345),vec3(.078,.098,.149),N), mix(vS.x,vS.y,N)*(1.-lit*.85*N));
  float sh=vK.x>0.?shade()*vK.x:0.;
  c=mix(c, mix(vec3(.18,.19,.25),vec3(.04,.036,.07),N), sh*mix(.33,.44,N)*(1.-lit*.6*N));
  c=mix(c, vec3(1.,.82,.5), vK.y*mix(.35,.55,N));
  /* 罩光：夜里只有灯照到的一圈亮，白天从左上到右下很淡的一道 */
  o=vec4(skyAt(c,px,N,lit*N*(1.-vK.z*.7)), 1.);
#endif
#ifdef GLASS
  float al=clamp(max(vK.w*mix(1.,mix(.5,1.,step(.3,vK.w)),N), ink.a*step(.35,vK.w)),0.,1.); o=vec4(o.rgb*al, al);
#endif
}`;
const SHADOW_V = HEAD + `
layout(location=0) in vec3 aP; layout(location=3) in uvec4 aA; layout(location=4) in uvec2 aB;
` + NODE + `
uniform vec3 uSun, uLU, uLV; uniform vec4 uLB; uniform vec2 uLD;
void main(){ int id=int(aB.x); vec3 p=put(id,aP); if((aA.z&1u)!=0u && nx(id,3).z<.25) p=vec3(0.,-900.,0.); if((aA.z&16u)!=0u) p=vec3(0.,-900.,0.);
  gl_Position=vec4(((dot(p,uLU)-uLB.x)*uLB.y)*2.-1., ((dot(p,uLV)-uLB.z)*uLB.w)*2.-1., ((uLD.x-dot(p,uSun))*uLD.y)*2.-1., 1.); }`;
const SHADOW_F = HEAD + `void main(){}`;
const LAMP_V = `
uniform sampler2D uSky; uniform vec3 uLamp;
vec3 lampAt(vec3 c, vec2 px, float N){ float R=max(10.,uLamp.z/.2); vec4 a=textureLod(uSky,vec2(clamp((px.x-uLamp.x)/R*.5+.5,0.,1.)*.496+.001, clamp((px.y-uLamp.y)/R*.5+.5,0.,1.)),0.); return mix(c,c*(1.-a.a)+a.rgb,N); }
`;
/* 折痕的白边：宽度按像素算，自己做边缘羽化 */
const LINE_V = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aQ; layout(location=2) in uvec2 aB; layout(location=3) in uvec2 aM;
` + NODE + CAM + DAWN + LAMP_V + `
uniform sampler2D uPal; uniform float uDpr;
out vec3 vC; out vec2 vE; flat out vec2 vG;
void main(){
  int id=int(aB.x); vec4 A=nx(id,3); int kind=int(aM.y); bool off=(kind==1&&A.z<.3)||(kind==2&&A.z<.25);
  vec4 a=proj(put(id,aP)), b=proj(put(id,aQ)); vec2 pa=a.xy*uRes*.5, pb=b.xy*uRes*.5, d=pb-pa; float l=length(d);
  if(off||l<.4||nx(id,4).y<.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
  d/=l; vec2 n=vec2(-d.y,d.x); float w=max(.75*uDpr,uCam.z*(kind==1?.05:.034)), h=w*.5+.6; vec2 c=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1)*2.-1.);
  vec2 p=mix(pa-d*w*.4,pb+d*w*.4,c.x)+n*c.y*h; gl_Position=vec4(p/uRes*2., mix(a.z,b.z,c.x)-.035/140.*2., 1.);
  int row=int(aM.x)*4; vec2 px=vec2(p.x+uRes.x*.5, uRes.y*.5-p.y); float N=nightAt(px);
  vC=kind==1?vec3(.19,.23,.3):mix(mix(texelFetch(uPal,ivec2(4,row),0).rgb,texelFetch(uPal,ivec2(4,row+1),0).rgb,A.x),mix(texelFetch(uPal,ivec2(4,row+2),0).rgb,texelFetch(uPal,ivec2(4,row+3),0).rgb,A.x),N); vC=lampAt(vC,px,N);
  vE=vec2(c.y*h, c.x*l); vG=vec2(w*.5, kind==1?uCam.z*.42:0.);
}`;
const LINE_F = HEAD + `
in vec3 vC; in vec2 vE; flat in vec2 vG; out vec4 o;
void main(){ float a=clamp(vG.x+.5-abs(vE.x),0.,1.)*min(1.,vG.x*2.); if(vG.y>0.&&fract(vE.y/vG.y)>.57) a=0.; o=vec4(vC,1.)*a; }`;
/* 放大镜的挡板：圆外面先占住最近的深度，后面画什么都不会漏出去 */
const MASK_V = HEAD + `void main(){ gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float((gl_VertexID>>1)&1)*4.-1.,-1.,1.); }`;
const MASK_F = HEAD + `uniform vec3 uClip; out vec4 o; void main(){ if(distance(gl_FragCoord.xy,uClip.xy)<uClip.z) discard; o=vec4(0.); }`;
const STROKE_V = HEAD + `
layout(location=0) in vec4 aS; layout(location=1) in vec4 aC; layout(location=2) in vec4 aW; layout(location=3) in float aO;
uniform vec2 uRes; flat out vec4 vC; flat out vec4 vS, vW; out vec2 vP; flat out float vO;
void main(){ vec2 d=aS.zw-aS.xy; float l=length(d); d=l<1e-4?vec2(1.,0.):d/l; float h=aW.x*.5+1.; vec2 c=vec2(float(gl_VertexID&1)*2.-1.,float((gl_VertexID>>1)&1)*2.-1.);
  vP=(c.x<0.?aS.xy:aS.zw)+d*c.x*h+vec2(-d.y,d.x)*c.y*h; vC=aC; vS=aS; vW=aW; vO=aO; gl_Position=vec4(vP.x/uRes.x*2.-1.,1.-vP.y/uRes.y*2.,0.,1.); }`;
const STROKE_F = HEAD + `
flat in vec4 vC; flat in vec4 vS, vW; in vec2 vP; flat in float vO; out vec4 o;
void main(){ vec2 d=vS.zw-vS.xy, q=vP-vS.xy; float L=dot(d,d), t=L<1e-6?0.:clamp(dot(q,d)/L,0.,1.); float a=clamp(vW.x*.5+.5-length(q-d*t),0.,1.);
  if(vW.y>0.){ float s=mod(vO+t*sqrt(L)+vW.w,vW.y+vW.z), e=min(s,vW.y-s); a*=clamp(e+.5,0.,1.); } a*=vC.a; o=vec4(vC.rgb*a,a); }`;
const GLOW_V = HEAD + `
layout(location=0) in vec4 aG; uniform vec2 uRes; out vec2 vP; flat out float vA;
void main(){ vP=vec2(float(gl_VertexID&1)*2.-1.,float((gl_VertexID>>1)&1)*2.-1.); vA=aG.w; vec2 p=aG.xy+vP*aG.z; gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.); }`;
const GLOW_F = HEAD + `
in vec2 vP; flat in float vA; out vec4 o;
void main(){ float r=length(vP); if(r>1.) discard; vec4 a=vec4(1.,.745,.376,1.), b=vec4(1.,.667,.33,.45), c=vec4(1.,.588,.275,0.); vec4 k=r<.3?mix(a,b,r/.3):mix(b,c,(r-.3)/.7); o=vec4(k.rgb*k.a*vA,0.); }`;

/** 罩光贴图：左半是夜里的灯，右半是白天的光（带一点窗格影子） */
const skyMap = () => {
  const n = 256, c = document.createElement("canvas"); c.width = n * 2; c.height = n; const x = c.getContext("2d")!, h = n / 2, g = x.createRadialGradient(h, h, 0, h, h, h);
  for (const [p, q, v] of [[0, "255,176,92", 0.13], [0.1, "236,150,80", 0.15], [0.17, "120,70,58", 0.24], [0.26, "46,30,52", 0.55], [0.4, "21,18,43", 0.82], [0.65, "13,12,32", 0.9], [1, "11,11,30", 0.93]] as const) g.addColorStop(p, `rgba(${q},${v})`);
  x.fillStyle = "rgba(11,11,30,.93)"; x.fillRect(0, 0, n, n); x.clearRect(0, 0, n, n); x.fillStyle = g; x.fillRect(0, 0, n, n);
  x.save(); x.beginPath(); x.rect(n, 0, n, n); x.clip(); x.translate(n, 0); const l = x.createLinearGradient(0, 0, n, n); l.addColorStop(0, "rgba(255,248,226,.2)"); l.addColorStop(0.4, "rgba(255,250,238,.05)"); l.addColorStop(1, "rgba(70,58,84,.1)"); x.fillStyle = l; x.fillRect(0, 0, n, n);
  x.scale(n / 200, n / 200); x.transform(1, 0.16, -0.62, 1, 78, -8); for (let d = 5; d >= 1; d--) { x.fillStyle = "rgba(70,60,84,.013)"; x.fillRect(-60, -30, 44 + d, 300); x.fillRect(118 - d, -30, 120, 300); x.fillRect(44 - d / 2, -30, 5 + d, 300); for (const y of [44, 112]) x.fillRect(-20, y - d / 2, 140, 5 + d); }
  x.restore(); return c;
};

type U = Record<string, WebGLUniformLocation | null>;
interface Prog { p: WebGLProgram; u: U }
const SHADOW = 2048, VS = 28, LS = 28, SS = 13;

export class Renderer {
  gl: WebGL2RenderingContext;
  private prog!: { face: Prog; ground: Prog; first: Prog; mask: Prog; glass: Prog; shadow: Prog; line: Prog; stroke: Prog; glow: Prog };
  private vao: Record<string, WebGLVertexArrayObject> = {};
  private bufs: WebGLBuffer[] = [];
  private texs: WebGLTexture[] = [];
  private tInk!: WebGLTexture; private tLit!: WebGLTexture; private tPal!: WebGLTexture; private tNode!: WebGLTexture; private tShadow!: WebGLTexture; private tSky!: WebGLTexture;
  private fbo!: WebGLFramebuffer; private bStroke!: WebGLBuffer; private bGlow!: WebGLBuffer;
  private n = { opaque: 0, ground: 0, glass: 0, line: 0, lineGlass: 0 };
  private data = new Float32Array(0);
  private bounds: { id: number; c: V3; r: number }[] = [];
  private mats: string[] = [];
  private pal!: Palette;
  private win: V3[] = [];
  /** 每次重建加一，还没画完的旧图集据此停下 */
  private gen = 0;
  scene: Scene | null = null;
  atlas: Atlas | null = null;
  /** 花纹都画好、传到显存了 */
  ready = false;
  canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false }); if (!gl) throw new Error("webgl2");
    this.gl = gl;
  }

  private compile(vs: string, fs: string, def = ""): Prog {
    const gl = this.gl, p = gl.createProgram()!, sh = (t: number, s: string) => { const h = gl.createShader(t)!; gl.shaderSource(h, def ? s.replace("#version 300 es\n", `#version 300 es\n#define ${def}\n`) : s); gl.compileShader(h); gl.attachShader(p, h); return h; };
    const a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error([gl.getProgramInfoLog(p), gl.getShaderInfoLog(a), gl.getShaderInfoLog(b)].filter(Boolean).join("\n"));
    gl.deleteShader(a); gl.deleteShader(b); const u: U = {}, n = (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number) || 0;
    for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i)!, k = q.name.replace("[0]", ""); u[k] = gl.getUniformLocation(p, q.name); }
    return { p, u };
  }
  private tex(target: number) { const t = this.gl.createTexture()!; this.texs.push(t); this.gl.bindTexture(target, t); return t; }
  private buf(target: number, data: BufferSource | null, use: number) { const gl = this.gl, b = gl.createBuffer()!; this.bufs.push(b); gl.bindBuffer(target, b); if (data) gl.bufferData(target, data, use); return b; }

  /** 换一座纸模：交形状、画花纹、传到显存。画完才返回；中途又换了就返回 false */
  async load(scene: Scene, pal: Palette, density: number, o: { slice?: number; tick?: (v: number) => void } = {}): Promise<boolean> {
    const gl = this.gl, g = ++this.gen; this.free(); this.scene = scene; this.pal = pal; this.ready = false; scene.seal();
    if (scene.size > 65535) throw new Error("节点太多");
    this.prog = { face: this.compile(FACE_V, FACE_F), ground: this.compile(FACE_V, FACE_F, "GROUND"), first: this.compile(FACE_V, SHADOW_F), mask: this.compile(MASK_V, MASK_F), glass: this.compile(FACE_V, FACE_F, "GLASS"), shadow: this.compile(SHADOW_V, SHADOW_F), line: this.compile(LINE_V, LINE_F), stroke: this.compile(STROKE_V, STROKE_F), glow: this.compile(GLOW_V, GLOW_F) };
    const at = (this.atlas = new Atlas(density)); this.geometry(scene, at);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const lv = 4, arr = (n: number, f: number) => { const t = this.tex(gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, f, n, n, at.pages); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const e = gl.getExtension("EXT_texture_filter_anisotropic"); if (e) gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
    this.tInk = arr(PAGE, gl.RGBA8); this.tLit = arr(PAGE / 2, gl.R8);
    this.tPal = this.palette();
    this.tNode = this.tex(gl.TEXTURE_2D); const rows = Math.ceil(scene.size / 256); this.data = new Float32Array(rows * 256 * 20); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1280, rows); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.tSky = this.tex(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skyMap()); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    this.tShadow = this.tex(gl.TEXTURE_2D); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tShadow, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    await at.paint((p, ink, lit) => {
      if (g !== this.gen || gl.isContextLost()) return; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tInk); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, p, PAGE, PAGE, 1, gl.RGBA, gl.UNSIGNED_BYTE, ink);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tLit); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, p, PAGE / 2, PAGE / 2, 1, gl.RED, gl.UNSIGNED_BYTE, lit);
    }, { slice: o.slice ?? 12, stop: () => g !== this.gen, tick: o.tick });
    if (g !== this.gen || gl.isContextLost()) return false;
    for (const t of [this.tInk, this.tLit]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    return (this.ready = true);
  }

  private palette() {
    const gl = this.gl, L = this.mats, d = new Uint8Array(L.length * 4 * 5 * 4), put = (row: number, i: number, c: V3) => { const k = (row * 5 + i) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; };
    L.forEach((m, j) => { const r = this.pal.colors[m]; if (!r) throw new Error(`纸色表里没有 ${m}`); for (let i = 0; i < 5; i++) { const c = hex(r[i]), n = r[5] ? hex(r[5 + i] || r[i]) : (c.map((v, q) => v * WARM[i][q]) as V3); put(j * 4, i, c); put(j * 4 + 1, i, lerp3(c, hex(i === 4 ? PALE[1] : PALE[0]), i === 4 ? 0.4 : 0.68)); put(j * 4 + 2, i, n); put(j * 4 + 3, i, lerp3(n, hex(DARK), [0.42, 0.45, 0.5, 0.52, 0.62][i])); } });
    const t = this.tex(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 5, L.length * 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.win = this.pal.win.map((c) => hex(c).map((v) => v / 255) as V3); return t;
  }

  /** 把全部纸片铺成一条顶点流。同时登记花纹 */
  private geometry(scene: Scene, at: Atlas) {
    const gl = this.gl; this.mats = ["core", "paper"]; const matId = (m: string) => { let i = this.mats.indexOf(m); if (i < 0) i = this.mats.push(m) - 1; if (i > 255) throw new Error("纸色太多"); return i; };
    interface Tri { n: Node; f: Face; fl: number; al: number; slot: ReturnType<Atlas["want"]> | null; tab?: V3[]; ctr?: V3 }
    const groups: Tri[][] = [[], [], []], lines: { n: Node; a: V3; b: V3; m: number; k: number }[][] = [[], []];
    this.bounds = [];
    for (const n of scene.nodes) {
      const all: V3[] = [];
      for (const { M, only } of n.pieces) {
        const g = M.alpha !== undefined ? 2 : M.ground ? 1 : 0, fl0 = (M.ground ? 4 : 0) | (M.noCast || M.alpha !== undefined || M.ground ? 16 : 0), seen = new Set<number>(), h = only === undefined ? null : M.net!.find((q) => q.i === only)!;
        M.f.forEach((f, i) => {
          if (only !== undefined && i !== only) return; const slot = f.ink ? at.want(f.ink, f.skins) : null;
          groups[g].push({ n, f, fl: fl0 | (f.two || only === undefined ? 2 : 0) | (f.ink && !M.ground ? 8 : 0) | (M.round ? 32 : 0) | ([f.ink, ...(f.skins || [])].some((q) => q?.lit.length) ? 64 : 0), al: M.alpha ?? 1, slot, ctr: M.round }); if (!M.ground && M.alpha === undefined && !M.noCast) all.push(...f.p);
          if (M.line === false || f.m === "core" || M.ground) return; const mt = matId(f.m);
          for (let j = 0; j < f.i.length; j++) { const u = f.i[j], v = f.i[(j + 1) % f.i.length], key = u < v ? u * 65536 + v : v * 65536 + u; if (seen.has(key)) continue; seen.add(key); lines[g === 2 ? 1 : 0].push({ n, a: f.p[j], b: f.p[(j + 1) % f.p.length], m: mt, k: 0 }); }
          if (h && h.par >= 0) lines[0].push({ n, a: M.v[h.e[0]], b: M.v[h.e[1]], m: mt, k: 1 });
          if (only !== undefined) for (const t of M.tabs || []) if (t.f === i) { const tf: Face = { i: [0, 1, 2, 3], p: t.p, n: f.n, m: f.m }; groups[0].push({ n, f: tf, fl: 1 | 16, al: 1, slot: null, tab: t.p }); for (const [p, q] of [[1, 2], [2, 3], [3, 0]]) lines[0].push({ n, a: t.p[p], b: t.p[q], m: mt, k: 2 }); }
        });
      }
      if (all.length) { const c: V3 = [0, 0, 0]; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of all) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } for (let k = 0; k < 3; k++) c[k] = (lo[k] + hi[k]) / 2; this.bounds.push({ id: n.id, c, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 }); }
    }
    at.pack(); let nv = 0; for (const g of groups) for (const t of g) nv += t.f.p.length;
    const vb = new ArrayBuffer(nv * VS), dv = new DataView(vb), idx: number[] = [], cnt: number[] = []; let v = 0; const LE = true;
    for (const g of groups) {
      const i0 = idx.length;
      for (const t of g) {
        const { f, slot } = t, P = f.ink?.P, mt = matId(f.m), tri = triangulate(f.p, f.n);
        for (const k of tri) idx.push(v + k);
        f.p.forEach((p, i) => {
          const o = v * VS, nn = t.ctr ? norm([p[0] - t.ctr[0], p[1] - t.ctr[1], p[2] - t.ctr[2]]) : f.n; dv.setFloat32(o, p[0], LE); dv.setFloat32(o + 4, p[1], LE); dv.setFloat32(o + 8, p[2], LE); for (let k = 0; k < 3; k++) dv.setInt8(o + 12 + k, Math.round(nn[k] * 127));
          const x = slot && P ? slot.x + PAD + P[i][0] * slot.d : 4, y = slot && P ? slot.y + PAD + P[i][1] * slot.d : 4; dv.setUint16(o + 16, Math.round((x / PAGE) * 65535), LE); dv.setUint16(o + 18, Math.round((y / PAGE) * 65535), LE);
          dv.setUint8(o + 20, slot ? slot.page : 0); dv.setUint8(o + 21, mt); dv.setUint8(o + 22, t.fl); dv.setUint8(o + 23, Math.round(t.al * 255)); dv.setUint16(o + 24, t.n.id, LE); dv.setUint16(o + 26, slot ? slot.step : 0, LE); v++;
        });
      }
      cnt.push(idx.length - i0);
    }
    this.n.opaque = cnt[0]; this.n.ground = cnt[1]; this.n.glass = cnt[2];
    const va = (k: string) => { const a = gl.createVertexArray()!; this.vao[k] = a; gl.bindVertexArray(a); };
    va("face"); this.buf(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW); this.buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VS, 0); gl.vertexAttribPointer(1, 3, gl.BYTE, true, VS, 12); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, VS, 16); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, VS, 20); gl.vertexAttribIPointer(4, 2, gl.UNSIGNED_SHORT, VS, 24);
    const L = [...lines[0], ...lines[1]], lb = new ArrayBuffer(Math.max(1, L.length) * LS), lv = new DataView(lb); this.n.line = lines[0].length; this.n.lineGlass = lines[1].length;
    L.forEach((q, i) => { const o = i * LS; [...q.a, ...q.b].forEach((k, j) => lv.setFloat32(o + j * 4, k, LE)); lv.setUint16(o + 24, q.n.id, LE); lv.setUint8(o + 26, q.m); lv.setUint8(o + 27, q.k); });
    va("line"); this.buf(gl.ARRAY_BUFFER, lb, gl.STATIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, LS, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, LS, 12); gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_SHORT, LS, 24); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_BYTE, LS, 26);
    va("stroke"); this.bStroke = this.buf(gl.ARRAY_BUFFER, null, 0); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i < 3 ? 4 : 1, gl.FLOAT, false, SS * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
    va("glow"); this.bGlow = this.buf(gl.ARRAY_BUFFER, null, 0); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(0, 1);
    va("none"); gl.bindVertexArray(null);
  }

  /** 影子图只需要罩住会投影的东西 */
  private light(sun: V3) {
    const u = norm(cross([0, 1, 0], sun)), v = cross(sun, u), D = this.data; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, e = 1e9, f = -1e9;
    for (const q of this.bounds) {
      const k = q.id * 20; if (D[k + 17] < 0.5) continue; const x = D[k] * q.c[0] + D[k + 1] * q.c[1] + D[k + 2] * q.c[2] + D[k + 3], y = D[k + 4] * q.c[0] + D[k + 5] * q.c[1] + D[k + 6] * q.c[2] + D[k + 7], z = D[k + 8] * q.c[0] + D[k + 9] * q.c[1] + D[k + 10] * q.c[2] + D[k + 11];
      const r = q.r * Math.max(Math.hypot(D[k], D[k + 4], D[k + 8]), Math.hypot(D[k + 1], D[k + 5], D[k + 9])), U = x * u[0] + y * u[1] + z * u[2], V = x * v[0] + y * v[1] + z * v[2], W = x * sun[0] + y * sun[1] + z * sun[2];
      a = Math.min(a, U - r); b = Math.max(b, U + r); c = Math.min(c, V - r); d = Math.max(d, V + r); e = Math.min(e, W - r); f = Math.max(f, W + r);
    }
    if (b < a) { a = c = e = -1; b = d = f = 1; } e = Math.min(e, -70); f += 0.5; const m = 0.3;
    return { u, v, b: [a - m, 1 / (b - a + 2 * m), c - m, 1 / (d - c + 2 * m)], d: [f, 1 / (f - e)], px: Math.max(b - a, d - c) };
  }

  /** 算好这一帧每个节点的位置。之后才能问“这一点在屏幕哪里”，再 draw */
  sync() { if (this.scene && this.data.length) this.scene.update(this.data); }

  draw(o: View) {
    const gl = this.gl; if (!this.scene || !this.ready || gl.isContextLost()) return; const k = o.dpr, W = this.canvas.width, H = this.canvas.height;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tNode); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1280, this.data.length / 5120, gl.RGBA, gl.FLOAT, this.data);
    const L = this.light(o.sun), P = this.prog;
    const sunU = (p: Prog) => { gl.uniform3fv(p.u.uSun, o.sun); gl.uniform3fv(p.u.uLU, L.u); gl.uniform3fv(p.u.uLV, L.v); gl.uniform4fv(p.u.uLB, L.b); gl.uniform2fv(p.u.uLD, L.d); };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    /* 影子图 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.shadow.p); gl.uniform1i(P.shadow.u.uN, 0); sunU(P.shadow);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); gl.bindVertexArray(this.vao.face); gl.drawElements(gl.TRIANGLES, this.n.opaque, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    /* 画面 */
    [[1, gl.TEXTURE_2D_ARRAY, this.tInk], [2, gl.TEXTURE_2D_ARRAY, this.tLit], [3, gl.TEXTURE_2D, this.tPal], [4, gl.TEXTURE_2D, this.tShadow], [5, gl.TEXTURE_2D, this.tSky]].forEach(([i, t, x]) => { gl.activeTexture(gl.TEXTURE0 + (i as number)); gl.bindTexture(t as number, x as WebGLTexture); });
    gl.viewport(0, 0, W, H); gl.clearColor(0.05, 0.04, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const pass = (cam: Cam, close: boolean) => {
      const com = (p: Prog) => { gl.useProgram(p.p); const u = p.u; gl.uniform1i(u.uN, 0); gl.uniform1i(u.uPal, 3); gl.uniform1i(u.uSky, 5); gl.uniform4f(u.uCam, cam.cx * k, cam.cy * k, cam.s * k, cam.el); gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uDay, o.day); gl.uniform1f(u.uDpr, k); gl.uniform3f(u.uLamp, o.lamp.x * k, o.lamp.y * k, close ? 1e5 : o.lamp.r * k); };
      const face = (p: Prog) => { com(p); const u = p.u; gl.uniform1i(u.uInk, 1); gl.uniform1i(u.uLit, 2); gl.uniform1i(u.uShadow, 4); gl.uniform1f(u.uTexel, 1 / SHADOW); gl.uniform1f(u.uSoft, clamp(((2.2 / (cam.s * k)) * SHADOW) / L.px, 1, 5)); gl.uniform3fv(u.uWin, this.win.flat()); sunU(p); };
      gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(this.vao.face);
      /* 先只记深浅，再上色：被挡住的纸片不白算 */
      gl.colorMask(false, false, false, false); face(P.first); gl.drawElements(gl.TRIANGLES, this.n.opaque, gl.UNSIGNED_INT, 0); gl.colorMask(true, true, true, true);
      face(P.face); gl.drawElements(gl.TRIANGLES, this.n.opaque, gl.UNSIGNED_INT, 0); face(P.ground); gl.drawElements(gl.TRIANGLES, this.n.ground, gl.UNSIGNED_INT, this.n.opaque * 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      com(P.line); gl.bindVertexArray(this.vao.line); if (this.n.line) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n.line);
      if (this.n.glass) { face(P.glass); gl.bindVertexArray(this.vao.face); gl.drawElements(gl.TRIANGLES, this.n.glass, gl.UNSIGNED_INT, (this.n.opaque + this.n.ground) * 4); }
      if (this.n.lineGlass) { com(P.line); gl.bindVertexArray(this.vao.line); this.lineFrom(this.n.line); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n.lineGlass); this.lineFrom(0); }
    };
    pass(o.cam, false);
    gl.disable(gl.DEPTH_TEST);
    if (o.glows.length) { const d = new Float32Array(o.glows.flatMap((g) => [g.x * k, g.y * k, g.r * k, g.a])); gl.useProgram(P.glow.p); gl.uniform2f(P.glow.u.uRes, W, H); gl.bindVertexArray(this.vao.glow); gl.bindBuffer(gl.ARRAY_BUFFER, this.bGlow); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.glows.length); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    this.lines(o.strokes, k, W, H);
    if (o.lens && o.lens.r > 1) {
      const { x, y, r } = o.lens, c: [number, number][] = [[x, y], [x, y]]; this.lines([{ P: c, w: r * 2 + 10, c: "#0A0C12", a: 0.4 }, { P: c, w: r * 2, c: "#3D4859" }], k, W, H);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor((x - r) * k), Math.floor(H - (y + r) * k), Math.ceil(r * 2 * k), Math.ceil(r * 2 * k)); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.colorMask(false, false, false, false); gl.useProgram(P.mask.p); gl.uniform3f(P.mask.u.uClip, x * k, H - y * k, r * k); gl.bindVertexArray(this.vao.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.colorMask(true, true, true, true); pass(o.lens.cam, true); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST);
      const ring = (q: number): [number, number][] => Array.from({ length: 65 }, (_, i) => [x + Math.cos((i / 64) * Math.PI * 2) * q, y + Math.sin((i / 64) * Math.PI * 2) * q]); this.lines([{ P: ring(r), w: Math.max(3, r * 0.05), c: "#F3EBDB" }, { P: ring(r * 0.965), w: 1, c: "#141822", a: 0.6 }], k, W, H);
    }
    gl.bindVertexArray(null);
  }
  private lineFrom(i: number) { const gl = this.gl, o = i * LS; gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[2]); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, LS, o); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, LS, o + 12); gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_SHORT, LS, o + 24); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_BYTE, LS, o + 26); }
  private lines(L: Stroke[], k: number, W: number, H: number) {
    if (!L.length) return; const gl = this.gl, d: number[] = [];
    for (const s of L) { const c = hex(s.c), a = s.a ?? 1; let t = 0; for (let i = 1; i < s.P.length; i++) { const p = s.P[i - 1], q = s.P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) * k; d.push(p[0] * k, p[1] * k, q[0] * k, q[1] * k, c[0] / 255, c[1] / 255, c[2] / 255, a, s.w * k, s.dash ? s.dash[0] * k : 0, s.dash ? s.dash[1] * k : 0, (s.off || 0) * k + 1e4, t); t += l; } }
    gl.useProgram(this.prog.stroke.p); gl.uniform2f(this.prog.stroke.u.uRes, W, H); gl.bindVertexArray(this.vao.stroke); gl.bindBuffer(gl.ARRAY_BUFFER, this.bStroke); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.length / SS);
  }

  /** 显存大约用了多少兆 */
  get memory() { const p = this.atlas?.pages || 0; return (p * PAGE * PAGE * 4 * 1.33 + p * (PAGE / 2) ** 2 * 1.33 + SHADOW * SHADOW * 4) / 1048576; }

  private free() {
    const gl = this.gl; for (const b of this.bufs) gl.deleteBuffer(b); for (const t of this.texs) gl.deleteTexture(t); for (const v of Object.values(this.vao)) gl.deleteVertexArray(v); if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.prog) for (const p of Object.values(this.prog)) gl.deleteProgram(p.p); this.bufs = []; this.texs = []; this.vao = {}; this.scene = null; this.atlas = null; this.ready = false;
  }
  /** 离开页面：删掉全部显存对象，再把上下文还给浏览器 */
  /** 画布丢了：旧东西已经没了，不能再删，忘掉就行 */
  lost() { this.gen++; this.bufs = []; this.texs = []; this.vao = {}; this.fbo = null!; this.prog = null!; this.scene = null; this.atlas = null; this.ready = false; }
  dispose() { this.gen++; this.free(); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); this.canvas.width = this.canvas.height = 1; }
}
