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
console.log("Soft Tissue: vocal loop, signal response, touch, release and pinned edges passed");
