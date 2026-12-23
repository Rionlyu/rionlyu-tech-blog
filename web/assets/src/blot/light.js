import { SIDE } from "./membrane.js";

// Each illustration has its own depth. As the cloth stretches, the planes
// slide past each other and a different set of fibers catches the light.
const mesh = `#version 300 es
layout(location = 0) in vec2 uv;
layout(location = 1) in vec2 displacement;
uniform vec4 meters;
uniform vec3 clock;
out vec2 core;
out vec2 stem;
out vec2 membrane;
out float light;
out float fade;
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
void main() {
  float t = clock.x, score = clock.y, hold = clock.z;
  float voice = meters.x, air = meters.y, breath = meters.z, strain = meters.w;
  vec2 p = uv - .5;
  float radius = length(p);
  float swell = sin(t*.67 + 7.*p.y + 2.*p.x);
  float wave = cos(t*.48 - 5.*p.x + 3.*p.y);
  float striation = sin(27.*radius + 12.*p.y - t*1.67);
  float angle = .18 + .034*sin(t*.4) + strain*.08*wave;
  vec2 bend = vec2(wave, swell)*(.007 + .017*strain) + displacement*.22;
  vec2 back = turn(-angle + .065*swell) * (p + bend);
  core = back*(1. - .096*voice - .08*hold + .061*breath) + .5;
  stem = turn(-angle) * p + .5;
  membrane = turn(-angle - .033*wave)*(p - bend) + .5;
  membrane += .009 * sin(18.*p.yx + t*1.7) * (air + .72*strain);
  // Carry light along the same diagonal as the bend in the Blood mesh.
  float along = dot(p, vec2(.83, -.56));
  float crest = .5 + .5*sin(6.283185*(t/1.46 - 1.45*along));
  light = .94 + .079*swell + .065*wave + .06*striation + (.08 + .19*crest)*voice;
  // The deepest layer swells past the pinned border on the loudest notes.
  fade = 1. - smoothstep(.405, .496, max(abs(p.x), abs(p.y)));
  float rise = .009*breath * (1.-smoothstep(.38,.5,radius));
  float closing = smoothstep(66.,72.,score) * (1.-smoothstep(.38,.5,radius)) * (1.-hold);
  vec2 pos = p + displacement + vec2(.003*wave, rise + .038*closing);
  gl_Position = vec4(pos * vec2(2.,-2.), 0, 1);
}`;

const dye = `#version 300 es
precision highp float;
uniform sampler2D marrow, muscle, veil;
uniform vec4 meters;
uniform vec3 clock;
in vec2 core;
in vec2 stem;
in vec2 membrane;
in float light;
in float fade;
out vec4 outColor;
void main() {
  float fear = meters.w;
  float still = smoothstep(39.1,39.94,clock.y) * (1. - smoothstep(40.9,42.9,clock.y));
  float spent = smoothstep(52.,71.,clock.y) * (1. - .89*clock.z);
  vec3 red = texture(marrow, core).rgb;
  vec3 flesh = texture(muscle, stem).rgb;
  vec3 silk = texture(veil, membrane).rgb;
  red *= .69 + meters.x*.45 + fear*.32;
  flesh *= light * vec3(.91,1.08,1.11);
  silk *= light * (1.04 + .23 * meters.y);
  vec3 color = 1. - (1.-min(red,1.))*(1.-min(flesh,1.))*(1.-min(silk,1.));
  // Keep the finest filaments almost white as the underlying tissue bruises.
  float bruise = fear * (1. - .73*smoothstep(.26,.9,silk.g));
  color *= vec3(1.02 - .13*bruise,1. - bruise*.83,1. - bruise*.67);
  color = mix(color, vec3(dot(color,vec3(.39,.46,.15)))*vec3(.76,.80,.91), .81*spent);
  color *= fade * (1. - still*.86) * (1.-spent*.46);
  outColor = vec4(color,1.);
}`;

// One quadratic path per instance, drawn from the cloth to the fingertip.
// The measured length keeps tiny strands from turning into bright knots.
const nerve = `#version 300 es
layout(location = 0) in vec4 root;
layout(location = 1) in vec4 tip;
uniform vec3 clock;
uniform float scale;
out float power;
void main() {
  float t = float(gl_VertexID)/319.;
  float i = float(gl_InstanceID);
  float phase = clock.x*1.95 + i*7.7;
  vec2 p = mix(mix(root.xy,root.zw,t),mix(root.zw,tip.xy,t),t);
  vec2 ripple = vec2(sin(phase + 14.*t),cos(phase - 23.*t));
  p += .0038 * ripple * sin(3.14159*t);
  gl_Position = vec4((p-.5)*vec2(2.,-2.),0.,1.);
  float bead = 1. - smoothstep(.0,.049,abs(t-tip.w));
  float lace = .5 + .5*sin(phase + 52.*t);
  float weight = smoothstep(0.,.26,t) * (1.-smoothstep(.75,1.,t));
  gl_PointSize = max(1., (1.62 + bead*1.25)*scale);
  power = clock.z * weight * (.19 + .13*lace + .42*bead) * min(1.,tip.z*3.) * scale;
}`;

const mote = `#version 300 es
uniform vec4 meters;
uniform vec3 clock;
uniform float scale;
out float power;
float hash(float n) { return fract(sin(n * 516.283) * 2691.075); }
void main() {
  float id = float(gl_VertexID);
  float seed = hash(id + 4.);
  float t = clock.x * (.076 + seed * .12);
  float a = id * 1.457 + .061*sin(t) + meters.w*.34*seed;
  float r = .12 + .37*hash(id + 18.) + .041*cos(id + t);
  r *= 1. + meters.z*.045 + meters.x*.031 + meters.w*.09;
  vec2 p = vec2(sin(a),cos(a))*r;
  p += .027*vec2(sin(id + 1.87*t), cos(id + .67*t));
  gl_Position = vec4(2.*p,0,1);
  gl_PointSize = max(1., (1.15 + 3.2*pow(seed, 9.))*scale);
  power = (.21 + .23*sin(id*77. + t*6.)) * (.3+.7*seed);
  power *= (1.-smoothstep(.32,.49,r))*(.8 + meters.y + clock.z*.77);
}`;

const dust = `#version 300 es
precision highp float;
in float power;
out vec4 outColor;
void main(){
  float r = length(gl_PointCoord - .5);
  outColor = vec4(vec3(1.,.71,.56) * power * (1. - smoothstep(.08,.5,r)),1.);
}`;

function program(gl, vertex, fragment) {
  const result = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    throw new Error(`Light study: ${gl.getProgramInfoLog(result)}`);
  }
  const uniform = key => gl.getUniformLocation(result, key);
  const meters = uniform("meters");
  const clock = uniform("clock");
  return { uniform, use(values, elapsed, time, hold) {
    gl.useProgram(result);
    gl.uniform4fv(meters, values);
    gl.uniform3f(clock, elapsed, time, hold);
  } };
}

function surface(gl) {
  const uv = [];
  const indices = [];
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      uv.push(x / (SIDE - 1), y / (SIDE - 1));
      if (x + 1 === SIDE || y + 1 === SIDE) continue;
      const i = y * SIDE + x;
      indices.push(i, i + 1, i + SIDE, i + SIDE, i + 1, i + SIDE + 1);
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const offsets = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, offsets);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 0);
  gl.bindVertexArray(null);
  return vertices => {
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, offsets);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  };
}

function filaments(gl) {
  const vao = gl.createVertexArray();
  const paths = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, paths);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.bindVertexArray(null);
  return threads => {
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, paths);
    gl.bufferData(gl.ARRAY_BUFFER, threads, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.POINTS, 0, 320, threads.length / 8);
    gl.bindVertexArray(null);
  };
}

export function light(canvas, images) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const body = program(gl, mesh, dye);
  const motes = program(gl, mote, dust);
  const fibers = program(gl, nerve, dust);
  const scale = motes.uniform("scale");
  const density = fibers.uniform("scale");
  const drawCloth = surface(gl);
  const drawThreads = filaments(gl);
  body.use(new Float32Array(4), 0, 0, 0);
  images.forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(body.uniform(["marrow", "muscle", "veil"][i]), i);
  });
  gl.blendFunc(gl.ONE, gl.ONE);
  // Use one size through the cover-to-piece transition; reallocating a retina
  // drawing buffer on every frame puts substantial pressure on mobile GPUs.
  function resize() {
    const size = Math.min(1800, Math.round(Math.min(innerWidth * 1.3, innerHeight * 1.1) * devicePixelRatio));
    if (canvas.width === size) return;
    canvas.width = canvas.height = size;
    gl.viewport(0, 0, size, size);
  }
  resize();
  const controller = new AbortController();
  window.addEventListener("resize", resize, { signal: controller.signal });
  canvas.addEventListener("webglcontextlost", () => controller.abort(), { once: true });
  return (engine, elapsed, time, hold) => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    body.use(engine.meters, elapsed, time, hold);
    drawCloth(engine.vertices);
    motes.use(engine.meters, elapsed, time, hold);
    gl.uniform1f(scale, canvas.width / 1000);
    gl.enable(gl.BLEND);
    gl.drawArrays(gl.POINTS, 0, 2050);
    if (hold > .005) {
      fibers.use(engine.meters, elapsed, time, hold);
      gl.uniform1f(density, canvas.width / 1000);
      drawThreads(engine.threads);
    }
    gl.disable(gl.BLEND);
  };
}
