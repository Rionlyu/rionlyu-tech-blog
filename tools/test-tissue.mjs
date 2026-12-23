import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { membrane, SIDE } from "../web/assets/src/blot/membrane.js";

// Exercise the exact module sent to browsers, including its slice ABI.
const dir = new URL("../web/assets/dist/", import.meta.url);
const assets = JSON.parse(await readFile(new URL("manifest.json", dir)));
const bytes = await readFile(new URL(assets["tissue.wasm"], dir));
assert.deepEqual(WebAssembly.Module.imports(await WebAssembly.compile(bytes)), []);
const body = await membrane(`data:application/wasm;base64,${bytes.toString("base64")}`);
const { voice, meters, vertices, threads } = body;
assert.equal(voice.length, 4 * 48000);
assert(voice.every(value => Number.isFinite(value) && Math.abs(value) < 1));
const rms = Math.sqrt(voice.reduce((sum, value) => sum + value * value, 0) / voice.length);
assert(rms > .05 && rms < .2);
assert(Math.abs(voice[0] - voice.at(-1)) < .02, "click at the loop boundary");

const hand = { x: .5, y: .5, dx: .2, dy: -.1, tipX: .7, tipY: .4, pressure: 1 };
const signal = { getFloatTimeDomainData: samples => samples.set(voice.subarray(0, samples.length)) };
for (let frame = 0; frame < 60; frame++) body.step(frame / 60, 1 / 60, 38, hand, signal);
assert(meters[0] > .4 && meters[3] > .9, "score or signal is not moving the grid");
const center = (SIDE * SIDE - 1) * 2;
assert(vertices[center] > .06 && vertices[center + 1] < -.025);
assert(threads.every(Number.isFinite));
for (let i = 0; i < threads.length; i += 8) {
  assert(Math.abs(threads[i + 4] - hand.tipX) < .02 && Math.abs(threads[i + 5] - hand.tipY) < .02);
  assert(threads[i + 6] > 0 && threads[i + 7] >= 0 && threads[i + 7] <= 1);
}
const released = { x: -1, y: -1, dx: 0, dy: 0, pressure: 0 };
for (let frame = 0; frame < 100; frame++) body.step(1 + frame / 20, .05, 72, released, null);
assert(meters[0] < .01 && meters[3] === 0);
assert(Math.abs(vertices[center]) < .02 && vertices.every(Number.isFinite));
for (let i = 0; i < SIDE * SIDE; i++) {
  const x = i % SIDE, y = Math.floor(i / SIDE);
  if (x === 0 || y === 0 || x === SIDE - 1 || y === SIDE - 1) {
    assert(vertices.subarray(i * 4, i * 4 + 4).every(n => n === 0), "unpinned edge");
  }
}

// As the voices overlap, the two neighbors of the stem should travel together.
const spacing = 1 / (SIDE - 1);
for (let frame = 0; frame < 120; frame++) {
  body.step(6 + frame / 60, 1 / 60, 38, released, signal);
  const width = 2 * spacing + vertices[center + 4] - vertices[center - 4];
  assert(width > spacing && width < 3 * spacing, "central fibers split or collapsed");
}

// Match the triangle order in light.js. A negative signed area means the
// mesh has folded over, a risk with a long drag against the pinned edges.
const u = i => (i % SIDE) * spacing + vertices[4 * i];
const v = i => Math.floor(i / SIDE) * spacing + vertices[4 * i + 1];
const area = (a, b, c) => (u(b) - u(a)) * (v(c) - v(a)) - (u(c) - u(a)) * (v(b) - v(a));
for (let frame = 0; frame < 180; frame++) {
  const dx = .27 * Math.cos(frame / 15), dy = .27 * Math.sin(frame / 15);
  const sweep = { x: .66, y: .53, dx, dy, tipX: .66 + dx, tipY: .53 + dy, pressure: 1 };
  body.step(8 + frame / 60, 1 / 60, 38, sweep, signal);
  for (let y = 0; y < SIDE - 1; y++) {
    for (let x = 0; x < SIDE - 1; x++) {
      const i = y * SIDE + x;
      assert(area(i, i + 1, i + SIDE) > 0 && area(i + SIDE, i + 1, i + SIDE + 1) > 0, "folded mesh");
    }
  }
}
console.log("Soft Tissue: vocal loop, signal response, touch, release, pinned edges and mesh strain passed");
