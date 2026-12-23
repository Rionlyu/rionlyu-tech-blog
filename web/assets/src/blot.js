import { membrane } from "./blot/membrane.js";
import { light } from "./blot/light.js";
import { Score } from "./blot/score.js";

const byId = id => document.getElementById(id);
const room = byId("room");
const sculpture = byId("body");
const sheets = byId("sheets");
const images = [...sheets.querySelectorAll("img")];
const canvas = sculpture.querySelector("canvas");
const begin = byId("begin");
const play = byId("play");
const position = byId("position");
const captions = byId("captions");
const caption = byId("caption");
const touch = byId("touch");
const notes = byId("notes");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const score = new Score(room.dataset.score, room.dataset.answer);
const hand = { x: -1, y: -1, dx: 0, dy: 0, pressure: 0, tipX: .5, tipY: .5 };
const clamp = (x, bound = 1) => Math.min(bound, Math.max(-bound, x));
let engine, draw, contact, opening = false;
let elapsed = 0, last = 0, time = 0, request;
let touched = false, idle, cue;
let scene = "cover";

function wake() {
  if (scene === "cover" || scene === "paused") return;
  room.classList.remove("quiet");
  clearTimeout(idle);
  if (scene === "playing" || scene === "end") {
    idle = setTimeout(() => room.classList.add("quiet"), 3300);
  }
}
for (const name of ["pointermove", "pointerdown", "keydown", "focusin"]) {
  document.addEventListener(name, wake, { passive: true });
}

function show(next) {
  scene = document.body.dataset.scene = next;
  const inside = scene !== "cover";
  room.classList.remove("quiet");
  clearTimeout(idle);
  byId("cover").inert = room.querySelector("footer").inert = inside;
  byId("transport").inert = !inside;
  play.setAttribute("aria-label", scene === "playing" ? "Pause" : scene === "end" ? "Replay" : "Resume");
  if (!inside) {
    byId("gesture").classList.remove("show");
    caption.classList.remove("show");
    caption.textContent = "";
    cue = null;
    time = 0;
  }
  last = 0;
  wake();
  schedule();
}

function schedule() {
  if (!request && !document.hidden) request = requestAnimationFrame(frame);
}

function updateText() {
  const line = captions.getAttribute("aria-pressed") === "true" && score.line(time);
  if (line !== cue) {
    cue = line;
    if (line) {
      caption.dataset.voice = line[3] ?? "";
      caption.textContent = line[2];
    }
    caption.classList.toggle("show", !!line);
  }
  byId("gesture").classList.toggle("show", time > 12.9 && time < 16.4 && !touched);
  const seconds = Math.floor(time);
  const stamp = `0${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  if (byId("time").textContent !== stamp) byId("time").textContent = stamp;
  if (position.valueAsNumber !== Math.round(time * 10) / 10) position.value = time;
  position.style.setProperty("--progress", `${time / 72 * 100}%`);
}

function frame(stamp) {
  request = null;
  const playing = scene === "playing";
  const dt = last ? Math.min((stamp - last) * .001, .05) : 0;
  // Leave high-refresh displays headroom. The resting body needs fewer draws.
  if (last && dt < (playing || contact ? .014 : .030) && scene !== "paused" && !motion.matches) {
    schedule();
    return;
  }
  last = stamp;
  if (playing) {
    time = Math.min(72, score.time);
    updateText();
    if (time >= 72) {
      score.stop();
      show("end");
      if (contact) respond();
      return;
    }
  }
  if (scene !== "paused" && !notes.open) {
    if (contact?.pointer) drag(contact.pointer);
    if (!motion.matches) elapsed += dt;
    const lag = 1 - Math.exp(-dt * 8);
    hand.pressure += ((contact ? 1 : 0) - hand.pressure) * lag;
    if (!contact) {
      hand.dx *= 1 - lag;
      hand.dy *= 1 - lag;
    }
    if (engine && !motion.matches) {
      engine.step(elapsed, dt, time, hand, playing ? score.analyser : null);
    }
    if (!draw && !motion.matches) {
      // The three plates remain visible without WebGL or WebAssembly.
      images.forEach((image, i) => {
        const depth = i - 1;
        const air = Math.sin(elapsed * .82 + i * .6);
        const zoom = 1 + .023 * air + (engine?.meters[0] ?? 0) * .03;
        image.style.transform = `translate(${hand.dx * 22 * i}%,${hand.dy * 22 * i}%) rotate(${2 * air * depth}deg) scale(${zoom})`;
      });
    }
  }
  if (draw && (!motion.matches || dt === 0)) {
    draw(engine, elapsed, motion.matches ? 0 : time, motion.matches ? 0 : hand.pressure);
  }
  if (playing || (!motion.matches && scene !== "paused" && !notes.open)) schedule();
}

async function illuminate() {
  if (!engine) return;
  try {
    await Promise.all(images.map(image => image.decode()));
    draw = light(canvas, images);
    sheets.hidden = !!draw;
  } catch {
    draw = null;
    sheets.hidden = false;
  }
  redraw();
}
function redraw() {
  last = 0;
  schedule();
}
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  draw = null;
  sheets.hidden = false;
});
canvas.addEventListener("webglcontextrestored", illuminate);
motion.addEventListener("change", redraw);
window.addEventListener("resize", redraw);
membrane(room.dataset.engine).then(result => {
  engine = result;
  if (contact && scene === "playing") respond();
  illuminate();
}).catch(() => { /* Keep the scored, layered still usable on older devices. */ });

async function enter() {
  if (opening) {
    // On touchscreens a pointer press can precede the first audio-permitted
    // gesture. Give the context another chance on the corresponding tap.
    score.context?.resume();
    return;
  }
  if (scene === "playing") return;
  opening = true;
  const resume = scene === "paused";
  byId("status").textContent = "";
  const loading = setTimeout(() => { byId("begin-label").textContent = "Loading…"; }, 330);
  try {
    await score.open();
    if (document.hidden || notes.open) return;
    if (!resume) touched = false;
    time = resume ? time : 0;
    score.play(time, !resume);
    updateText();
    show("playing");
    if (contact) respond();
  } catch {
    byId("status").textContent = "The audio couldn’t load. Try again.";
  } finally {
    clearTimeout(loading);
    byId("begin-label").textContent = "Begin";
    opening = false;
  }
}

function pause() {
  release(.02);
  if (scene !== "playing") return;
  score.stop();
  time = score.time;
  show("paused");
}

function leave() {
  release(.02);
  score.stop();
  show("cover");
  begin.focus({ preventScroll: true });
}

function toggle() {
  if (scene === "playing") pause();
  else enter();
}
begin.disabled = false;
begin.addEventListener("click", enter);
begin.addEventListener("pointerenter", () => { if (!score.buffer) score.preload(); });
play.addEventListener("click", toggle);
byId("exit").addEventListener("click", leave);
position.addEventListener("input", () => {
  if (scene === "cover") return;
  time = Math.min(71.99, position.valueAsNumber);
  if (scene === "end") show("playing");
  if (scene === "playing") score.play(time);
  if (contact) respond();
  updateText();
  redraw();
});
captions.addEventListener("click", () => {
  captions.setAttribute("aria-pressed", String(captions.getAttribute("aria-pressed") !== "true"));
  updateText();
});
byId("sound").addEventListener("click", () => {
  score.mute(score.sound);
  byId("sound").setAttribute("aria-pressed", String(score.sound));
  byId("sound-label").textContent = score.sound ? "Sound on" : "Sound off";
  if (!score.sound) captions.setAttribute("aria-pressed", "true");
  if (scene !== "cover") updateText();
});

let resumeAfterNotes = false;
byId("about").addEventListener("click", () => {
  resumeAfterNotes = scene === "playing";
  pause();
  notes.showModal();
});
byId("close").addEventListener("click", () => notes.close());
notes.addEventListener("click", event => {
  if (event.target !== notes) return;
  const rect = notes.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) notes.close();
});
notes.addEventListener("close", () => {
  if (resumeAfterNotes) enter();
  else schedule();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    resumeAfterNotes = false;
  } else {
    last = 0;
    schedule();
  }
});
window.addEventListener("pagehide", pause);

function point(event) {
  const r = sculpture.getBoundingClientRect();
  return { x: (event.clientX - r.x) / r.width, y: (event.clientY - r.y) / r.height };
}
function respond() {
  const x = hand.x + hand.dx;
  const y = hand.y + hand.dy;
  hand.tipX = x;
  hand.tipY = y;
  byId("contact").style.left = `${x * 100}%`;
  byId("contact").style.top = `${y * 100}%`;
  if (scene === "playing" || scene === "end") {
    touched = true;
    score.touch(engine?.voice, x, y);
  }
}
function hold(id, at, pointer) {
  if (contact) return;
  contact = { id, at, pointer };
  Object.assign(hand, at, { dx: 0, dy: 0 });
  sculpture.classList.add("held");
  if (scene === "cover" || scene === "paused") enter();
  respond();
}
function drag(event) {
  const p = point(event);
  const dx = clamp(p.x - contact.at.x, .27);
  const dy = clamp(p.y - contact.at.y, .27);
  if (dx === hand.dx && dy === hand.dy) return;
  hand.dx = dx;
  hand.dy = dy;
  respond();
}
function release(decay) {
  if (!contact) return;
  contact = null;
  sculpture.classList.remove("held");
  score.release(decay);
  hand.x = hand.y = -1;
}
touch.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || contact) return;
  touch.setPointerCapture(event.pointerId);
  hold(event.pointerId, point(event), event);
});
touch.addEventListener("pointermove", event => {
  if (!event.isPrimary) return;
  if (!contact) {
    Object.assign(hand, point(event));
  } else if (contact.id === event.pointerId) {
    contact.pointer = event;
    drag(event);
  }
});
touch.addEventListener("pointerleave", () => {
  if (!contact) hand.x = hand.y = -1;
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
  touch.addEventListener(name, e => { if (e.pointerId === contact?.id) release(); });
}
touch.addEventListener("click", e => {
  if ((e.detail === 0 || opening) && (scene === "cover" || scene === "paused")) enter();
});
window.addEventListener("blur", () => release(.02));
document.addEventListener("keydown", event => {
  if (notes.open || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "Escape" && scene !== "cover") {
    leave();
  } else if (event.code === "Space" && (event.target === touch || !event.target.matches("button,a,input"))) {
    event.preventDefault();
    if (!event.repeat) hold("key", { x: .5, y: .5 });
  }
});
document.addEventListener("keyup", event => {
  if (event.code === "Space" && contact?.id === "key") release();
});
schedule();
