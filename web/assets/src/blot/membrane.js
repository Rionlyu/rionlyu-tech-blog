// One allocation for the life of the piece. Keep the 48 kHz voice at its
// native sample rate; Web Audio resamples it for the output device.
export const SIDE = 33;
const GRID = 4 + SIDE * SIDE * 4;
const WINDOW = 1024;
const HUM = 48000 * 4;
const THREADS = 72 * 8;

export async function membrane(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Missing tissue engine");
  const { instance } = await WebAssembly.instantiateStreaming(response);
  const e = instance.exports;
  e.__wasm_call_ctors?.();
  const base = e.blood_alloc((GRID + WINDOW + HUM + THREADS) * 4, 16);
  if (!base) throw new Error("Cannot allocate the tissue grid");
  const signal = base + GRID * 4;
  const throat = signal + WINDOW * 4;
  const fibers = throat + HUM * 4;
  e.tissue_hum(throat, HUM);
  const samples = new Float32Array(e.memory.buffer, signal, WINDOW);
  const cloth = new Float32Array(e.memory.buffer, base, GRID);
  cloth.fill(0);
  return {
    meters: cloth.subarray(0, 4),
    vertices: cloth.subarray(4),
    voice: new Float32Array(e.memory.buffer, throat, HUM),
    threads: new Float32Array(e.memory.buffer, fibers, THREADS),
    step(elapsed, dt, position, hand, analyser) {
      if (analyser) analyser.getFloatTimeDomainData(samples);
      else samples.fill(0);
      e.tissue_frame(base, GRID, signal, WINDOW, elapsed, dt, position,
        hand.x, hand.y, hand.dx, hand.dy, hand.pressure);
      if (hand.pressure > .005) {
        e.tissue_threads(fibers, THREADS, base, GRID, elapsed, hand.tipX, hand.tipY);
      }
    },
  };
}
