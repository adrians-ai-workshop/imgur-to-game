/* Duskmere renderer: low-resolution WebGL2 scene, palette-dithered into violet pixel art. */
(function () {
  const DM = (window.DM = window.DM || {});

  // ---------- matrices (column-major) ----------
  const M4 = {
    ident: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++)
          o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    translate: (m, x, y, z) => M4.mul(m, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])),
    scale: (m, x, y, z) => M4.mul(m, new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1])),
    rotX(m, a) {
      const c = Math.cos(a), s = Math.sin(a);
      return M4.mul(m, new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]));
    },
    rotY(m, a) {
      const c = Math.cos(a), s = Math.sin(a);
      return M4.mul(m, new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]));
    },
    rotZ(m, a) {
      const c = Math.cos(a), s = Math.sin(a);
      return M4.mul(m, new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
    },
    perspective(fov, asp, n, f) {
      const t = 1 / Math.tan(fov / 2);
      return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
    },
    ortho: (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]),
    lookAt(e, c, u) {
      const z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]);
      const x = norm(cross(u, z));
      const y = cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
        -dot(x, e), -dot(y, e), -dot(z, e), 1]);
    },
    invert(m) {
      const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
      const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10,
        b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12,
        b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30,
        b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
      return new Float32Array([
        (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d,
        (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
        (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d,
        (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
        (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d,
        (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
        (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d,
        (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]);
    },
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };

  // ---------- geometry builder: pos3 normal3 shade1 mat1 ----------
  class Builder {
    constructor() { this.v = []; }
    tri(a, b, c, shade, mat, n) {
      n = n || norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
      for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], shade, mat);
    }
    quad(a, b, c, d, shade, mat, n) {
      this.tri(a, b, c, shade, mat, n);
      this.tri(a, c, d, shade, mat, n);
    }
    // box from base centre: width x, height y, depth z
    box(x, y, z, w, h, d, shade, mat = 0, yaw = 0) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const p = (lx, ly, lz) => [x + c * lx + s * lz, y + ly, z - s * lx + c * lz];
      const a = w / 2, b = d / 2;
      this.quad(p(-a, 0, b), p(a, 0, b), p(a, h, b), p(-a, h, b), shade, mat);
      this.quad(p(a, 0, -b), p(-a, 0, -b), p(-a, h, -b), p(a, h, -b), shade, mat);
      this.quad(p(a, 0, b), p(a, 0, -b), p(a, h, -b), p(a, h, b), shade, mat);
      this.quad(p(-a, 0, -b), p(-a, 0, b), p(-a, h, b), p(-a, h, -b), shade, mat);
      this.quad(p(-a, h, b), p(a, h, b), p(a, h, -b), p(-a, h, -b), shade, mat);
      this.quad(p(-a, 0, -b), p(a, 0, -b), p(a, 0, b), p(-a, 0, b), shade, mat);
    }
    cylinder(x, y, z, r, h, shade, mat = 0, seg = 8, r2 = r) {
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
        const p0 = [x + Math.sin(a) * r, y, z + Math.cos(a) * r], p1 = [x + Math.sin(b) * r, y, z + Math.cos(b) * r];
        const q0 = [x + Math.sin(a) * r2, y + h, z + Math.cos(a) * r2], q1 = [x + Math.sin(b) * r2, y + h, z + Math.cos(b) * r2];
        if (r2 > 0.001) {
          this.quad(p0, p1, q1, q0, shade, mat);
          this.tri([x, y + h, z], q0, q1, shade, mat);
        } else this.tri(p0, p1, [x, y + h, z], shade, mat);
      }
    }
    // gable roof, ridge along local x
    gable(x, y, z, w, h, d, shade, wallShade, yaw = 0) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const p = (lx, ly, lz) => [x + c * lx + s * lz, y + ly, z - s * lx + c * lz];
      const a = w / 2, b = d / 2, o = 0.35;
      this.quad(p(-a - o, -0.15, b + o), p(a + o, -0.15, b + o), p(a + o, h, 0), p(-a - o, h, 0), shade, 2);
      this.quad(p(a + o, -0.15, -b - o), p(-a - o, -0.15, -b - o), p(-a - o, h, 0), p(a + o, h, 0), shade, 2);
      this.tri(p(a, 0, b), p(a, 0, -b), p(a, h - 0.1, 0), wallShade, 8);
      this.tri(p(-a, 0, -b), p(-a, 0, b), p(-a, h - 0.1, 0), wallShade, 8);
    }
    // lumpy ellipsoid for foliage and rocks
    blob(x, y, z, rx, ry, rz, shade, mat, rnd, seg = 7, rings = 5) {
      const pts = [];
      for (let j = 0; j <= rings; j++) {
        const phi = (j / rings) * Math.PI, row = [];
        for (let i = 0; i < seg; i++) {
          const th = (i / seg) * Math.PI * 2, k = j === 0 || j === rings ? 1 : 0.8 + rnd() * 0.4;
          row.push([x + Math.sin(phi) * Math.sin(th) * rx * k, y - Math.cos(phi) * ry * k, z + Math.sin(phi) * Math.cos(th) * rz * k]);
        }
        pts.push(row);
      }
      for (let j = 0; j < rings; j++)
        for (let i = 0; i < seg; i++) {
          const n = (i + 1) % seg;
          if (j > 0) this.tri(pts[j][i], pts[j][n], pts[j + 1][n], shade, mat);
          if (j < rings - 1) this.tri(pts[j][i], pts[j + 1][n], pts[j + 1][i], shade, mat);
        }
    }
  }

  const SCENE_VS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aN; layout(location=2) in float aShade; layout(location=3) in float aMat;
  uniform mat4 uVP, uModel, uLightVP; uniform float uShade, uMat;
  out vec3 vW, vN; out float vShade, vMat; out vec4 vL;
  void main(){
    vec4 w = uModel * vec4(aPos,1.);
    vW = w.xyz; vN = mat3(uModel) * aN; vShade = aShade * uShade; vMat = aMat + uMat;
    vL = uLightVP * vec4(w.xyz + normalize(vN)*0.08, 1.);
    gl_Position = uVP * w;
  }`;

  const SCENE_FS = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 vW, vN; in float vShade, vMat; in vec4 vL;
  uniform sampler2DShadow uShadow;
  uniform vec3 uSunDir, uEye; uniform float uSun, uAmb, uNight, uTime, uFogTone, uFogNear, uFogFar, uFlash;
  uniform vec4 uLights[10];
  out vec4 o;
  float h21(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  void main(){
    vec3 n = normalize(vN);
    if(!gl_FrontFacing) n = -n;
    int m = int(vMat+.5);
    float a = vShade, emit = 0., accent = 0.;
    vec3 an = abs(n);
    vec2 uv = an.y > .7 ? vW.xz : (an.x > an.z ? vW.zy : vW.xy);
    if(m==1){ vec2 q = uv*vec2(1.3,2.6); q.x += .5*mod(floor(q.y),2.);
      vec2 f = fract(q); a *= .78 + .5*h21(floor(q)); if(f.x<.09 || f.y<.16) a *= .45; }
    else if(m==2){ vec2 q = vec2(uv.x*2.6, vW.y*3.4); q.x += .5*mod(floor(q.y),2.);
      a *= .8 + .45*h21(floor(q)); if(fract(q.y)<.22) a *= .5; }
    else if(m==3){ a *= .82 + .3*noise(vW.xz*.35) ; float s = h21(floor(vW.xz*5.)); if(s>.86) a *= 1.28; else if(s<.12) a *= .66; }
    else if(m==4){ vec2 q = vW.xz*1.7; q.x += .5*mod(floor(q.y),2.); vec2 f=fract(q);
      a *= .9 + .2*h21(floor(q)); if(f.x<.1||f.y<.1) a *= .76; }
    else if(m==5){ float r = noise(vec2(vW.x*1.1, vW.z*4.2 - uTime*2.2)) ; float r2 = noise(vec2(vW.x*3., vW.z*9. - uTime*3.1));
      float streak = step(.63, r*.65+r2*.45);
      float mid = 1. - smoothstep(0.,5., abs(vW.x - 4.*sin(vW.z/25.)));
      a = .36 + .2*mid + streak*(.22+.16*mid) - step(r,.28)*.1; emit = .0; }
    else if(m==6){ float s = h21(floor(vW.xz*4.)+floor(vW.y*4.)*7.); a *= .7 + .7*s; if(n.y>.45 && s>.6) a *= 1.35; }
    else if(m==7){ a *= .8 + .35*h21(vec2(floor(uv.x*4.),1.)); if(fract(uv.x*4.)<.1) a *= .55; }
    else if(m==8){ a *= .94 + .12*noise(uv*3.); }
    else if(m==9){ if(uNight>.35){ emit = .97; accent = 1.; } else a = .16 + .2*step(.5,fract(uv.x*1.4+uv.y*.6)); }
    else if(m==10){ emit = .95; accent = 1.; }
    else if(m==11){ emit = .85; accent = 2.; }
    else if(m==12){ emit = .7 + .3*step(.5, fract(uTime*1.3 + (vW.x+vW.y)*.8)); accent = 3.; }
    else if(m==13){ emit = .8 + .2*h21(floor(vW.xy*6.)+floor(uTime*9.)); accent = 1.; }

    float sh = 1.;
    vec3 p = vL.xyz/vL.w*.5+.5;
    if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.&&p.z<1.){
      float px = 1./2048.; sh = 0.;
      sh += texture(uShadow, vec3(p.xy+vec2(-px,-px), p.z-.0015));
      sh += texture(uShadow, vec3(p.xy+vec2( px,-px), p.z-.0015));
      sh += texture(uShadow, vec3(p.xy+vec2(-px, px), p.z-.0015));
      sh += texture(uShadow, vec3(p.xy+vec2( px, px), p.z-.0015));
      sh *= .25;
    }
    float lum = a * (uAmb + uSun*max(dot(n,uSunDir),0.)*sh + .08*n.y);
    for(int i=0;i<10;i++){
      vec4 L = uLights[i]; if(L.w==0.) continue;
      vec3 d = L.xyz - vW; float dist = length(d);
      float f = max(0., 1. - dist/abs(L.w)); if(f<=0.) continue;
      float g = f*f*(.35+.65*max(dot(n,d/max(dist,.001)),0.));
      if(L.w<0.){ lum += g*a*.45; continue; }
      lum += g*(.25+a*.9);
      if(g>.2 && accent==0.) accent = .5;
    }
    lum = mix(lum, emit, step(.01,emit));
    lum += uFlash;
    float fog = smoothstep(uFogNear, uFogFar, length(vW-uEye));
    lum = mix(lum, uFogTone, fog*(emit>0.?.5:.92));
    // muted hue family per material: foliage, grass, water, roof, wood, plaster
    int tint = m==6 ? 1 : m==3 ? 2 : m==5 ? 3 : m==2 ? 4 : m==7 ? 5 : m==8 ? 6 : 0;
    o = vec4(clamp(lum,0.,1.), accent/4., float(tint)/8., 1.-fog*.85);
  }`;

  const DEPTH_VS = `#version 300 es
  layout(location=0) in vec3 aPos; uniform mat4 uLightVP, uModel;
  void main(){ gl_Position = uLightVP * uModel * vec4(aPos,1.); }`;
  const DEPTH_FS = `#version 300 es
  precision mediump float; void main(){}`;

  const POST_VS = `#version 300 es
  out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p; gl_Position = vec4(p*2.-1.,0,1); }`;

  const POST_FS = `#version 300 es
  precision highp float;
  in vec2 uv; uniform sampler2D uColor, uDepth; uniform mat4 uInv; uniform vec3 uPal[7], uWarm[3], uSunDir;
  uniform float uSkyTone, uStars, uTime, uHurt; uniform vec2 uRes;
  out vec4 o;
  float h21(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  float lin(float d){ return (2.*.3*400.)/(400.3-(d*2.-1.)*399.7); }
  void main(){
    ivec2 px = ivec2(gl_FragCoord.xy);
    float b4[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
    float bay = (b4[(px.x&3) + (px.y&3)*4]+.5)/16.;
    vec4 c = texelFetch(uColor, px, 0);
    float d = texelFetch(uDepth, px, 0).r;
    float lum = c.r; int acc = int(c.g*4.+.5); bool half_ = c.g>.06 && c.g<.19;
    if(d >= .99999){
      vec4 w = uInv * vec4(uv*2.-1., 1., 1.); vec4 w0 = uInv * vec4(uv*2.-1., -1., 1.);
      vec3 ray = normalize(w.xyz/w.w - w0.xyz/w0.w);
      lum = uSkyTone + (1.-smoothstep(0.,.25,ray.y))*.05;
      // grainy banding along the top of the screen
      float top = 1. - uv.y;
      float band = smoothstep(.13,.0,top);
      float grain = h21(floor(vec2(gl_FragCoord.x/2., gl_FragCoord.y)));
      lum -= band*(.12 + .22*grain);
      if(top>.11 && top<.16 && grain>.93) lum -= .12;
      // thin drifting cloud wisps
      vec2 cp = ray.xz/max(ray.y+.12,.08);
      float cl = noise(cp*vec2(1.2,3.4)+vec2(uTime*.01,0.))*.65 + noise(cp*vec2(4.,11.))*.35;
      if(ray.y>.05 && cl>.68) lum += .09;
      float sd = dot(ray, uSunDir);
      acc = 0;
      if(sd > .9985){ lum = .99; if(uStars<.5) acc = 1; }
      else if(sd > .996) lum += .07;
      if(uStars>.01){
        vec2 sp = vec2(atan(ray.x,ray.z)*130., ray.y*130.);
        if(ray.y>.04 && h21(floor(sp)) > .985 && h21(floor(sp)+7.)<uStars) lum = .75 + .25*sin(uTime*2.+h21(floor(sp))*90.);
      }
    } else {
      // ink outline on silhouettes
      float z = lin(d), far = 0.;
      far = max(far, lin(texelFetch(uDepth, px+ivec2(1,0),0).r));
      far = max(far, lin(texelFetch(uDepth, px-ivec2(1,0),0).r));
      far = max(far, lin(texelFetch(uDepth, px+ivec2(0,1),0).r));
      if(far - z > .7 + z*.09 && z < 90. && acc==0) lum *= .42;
    }
    // 13 tones (7 palette stops plus the steps between) with gentle dithering
    float t = clamp(lum,0.,1.)*12.;
    int i = int(clamp(floor(t + .5 + (bay-.5)*.65), 0., 12.));
    vec3 col = mix(uPal[i/2], uPal[(i+1)/2], .5);
    int tint = int(c.b*8.+.5);
    if(d < .99999 && tint>0 && acc==0){
      vec3 hues[6] = vec3[6](vec3(.42,.72,.62), vec3(.66,.78,.56), vec3(.45,.68,1.), vec3(1.,.48,.5), vec3(.98,.7,.5), vec3(1.,.9,.76));
      vec3 h = hues[tint-1];
      col = mix(col, col*h/dot(h, vec3(.3,.59,.11)), .58*c.a);
    }
    if(acc>0){
      vec3 ac = acc==1 ? uWarm[0] : acc==2 ? uWarm[1] : uWarm[2];
      col = mix(col, ac, clamp(lum*1.1,0.,1.));
    } else if(half_ && bay>.5) col = mix(col, uWarm[0], .4);
    vec2 q = uv-.5; float edge = dot(q,q);
    if(uHurt>0. && edge + bay*.12 > .42 - uHurt*.22) col = mix(col, uWarm[1], .75);
    o = vec4(col,1.);
  }`;

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  class Renderer {
    constructor(canvas) {
      const gl = (this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false }));
      if (!gl) throw new Error("WebGL2 is not available");
      this.canvas = canvas;
      this.scene = program(gl, SCENE_VS, SCENE_FS);
      this.depth = program(gl, DEPTH_VS, DEPTH_FS);
      this.post = program(gl, POST_VS, POST_FS);
      this.shadowTex = this.makeTex(2048, 2048, gl.DEPTH_COMPONENT24, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      this.shadowFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
      this.fbo = gl.createFramebuffer();
      this.emptyVao = gl.createVertexArray();
      this.w = this.h = 0;
    }
    makeTex(w, h, format, filter) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    }
    resize(w, h) {
      if (w === this.w && h === this.h) return;
      const gl = this.gl;
      this.w = this.canvas.width = w;
      this.h = this.canvas.height = h;
      if (this.colorTex) { gl.deleteTexture(this.colorTex); gl.deleteTexture(this.depthTex); }
      this.colorTex = this.makeTex(w, h, gl.RGBA8, gl.NEAREST);
      this.depthTex = this.makeTex(w, h, gl.DEPTH_COMPONENT24, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.colorTex, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depthTex, 0);
    }
    mesh(builder) {
      const gl = this.gl, vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.v), gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 1, 28]].forEach(([loc, size, off]) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, off);
      });
      gl.bindVertexArray(null);
      return { vao, count: builder.v.length / 8 };
    }
    // frame: { eye, target, env, draws: [{mesh, model, shade, mat}], time, hurt, focus }
    render(f) {
      const gl = this.gl, e = f.env;
      const proj = M4.perspective(f.fov || 0.98, this.w / this.h, 0.3, 400);
      const vp = M4.mul(proj, M4.lookAt(f.eye, f.target, [0, 1, 0]));
      const sun = norm(e.light);
      // snap the shadow frustum to whole texels to stop shimmering
      const range = 46, texel = (range * 2) / 2048;
      const view = M4.lookAt([sun[0] * 80, sun[1] * 80, sun[2] * 80], [0, 0, 0], [0, 0, 1]);
      const fx = view[0] * f.focus[0] + view[4] * f.focus[1] + view[8] * f.focus[2];
      const fy = view[1] * f.focus[0] + view[5] * f.focus[1] + view[9] * f.focus[2];
      const fz = view[2] * f.focus[0] + view[6] * f.focus[1] + view[10] * f.focus[2] + view[14];
      const sx = Math.round(fx / texel) * texel, sy = Math.round(fy / texel) * texel;
      const lightVP = M4.mul(M4.ortho(range, -fz - 90, -fz + 90), M4.translate(M4.ident(), -sx, -sy, 0));
      const lvp = M4.mul(lightVP, view);

      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, 2048, 2048);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p);
      gl.uniformMatrix4fv(this.depth.u.uLightVP, false, lvp);
      for (const d of f.draws) {
        if (d.noShadow) continue;
        gl.uniformMatrix4fv(this.depth.u.uModel, false, d.model);
        gl.bindVertexArray(d.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, d.mesh.count);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, this.w, this.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const s = this.scene;
      gl.useProgram(s.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(s.u.uShadow, 0);
      gl.uniformMatrix4fv(s.u.uVP, false, vp);
      gl.uniformMatrix4fv(s.u.uLightVP, false, lvp);
      gl.uniform3fv(s.u.uSunDir, sun);
      gl.uniform3fv(s.u.uEye, f.eye);
      gl.uniform1f(s.u.uSun, e.sun);
      gl.uniform1f(s.u.uAmb, e.amb);
      gl.uniform1f(s.u.uNight, e.night);
      gl.uniform1f(s.u.uTime, f.time);
      gl.uniform1f(s.u.uFogTone, e.sky - 0.04);
      gl.uniform1f(s.u.uFogNear, 35);
      gl.uniform1f(s.u.uFogFar, 210);
      const lights = new Float32Array(40);
      f.lights.slice(0, 10).forEach((l, i) => lights.set(l, i * 4));
      gl.uniform4fv(s.u.uLights, lights);
      for (const d of f.draws) {
        gl.uniformMatrix4fv(s.u.uModel, false, d.model);
        gl.uniform1f(s.u.uShade, d.shade === undefined ? 1 : d.shade);
        gl.uniform1f(s.u.uMat, d.mat || 0);
        gl.uniform1f(s.u.uFlash, d.flash || 0);
        gl.bindVertexArray(d.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, d.mesh.count);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      const p = this.post;
      gl.useProgram(p.p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
      gl.uniform1i(p.u.uColor, 1);
      gl.uniform1i(p.u.uDepth, 2);
      gl.uniformMatrix4fv(p.u.uInv, false, M4.invert(vp));
      gl.uniform3fv(p.u.uPal, e.palette);
      gl.uniform3fv(p.u.uWarm, e.warm);
      gl.uniform3fv(p.u.uSunDir, sun);
      gl.uniform1f(p.u.uSkyTone, e.sky);
      gl.uniform1f(p.u.uStars, e.stars);
      gl.uniform1f(p.u.uTime, f.time);
      gl.uniform1f(p.u.uHurt, f.hurt || 0);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // unbind render targets so next frame has no feedback loop
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return vp;
    }
  }

  DM.M4 = M4;
  DM.Builder = Builder;
  DM.Renderer = Renderer;
})();
