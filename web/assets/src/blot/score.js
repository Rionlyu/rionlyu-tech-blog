// All three sources feed the same meter before the mute switch.
const reply = [50.1, 52.86, "I can feel you through the glass.", "low"];
const lines = [
  [1.6, 4.65, "I know what breathing sounds like."],
  [6.15, 8.86, "I have never had to do it."],
  [11, 13.95, "Would you put your hand here?"],
  [16.4, 16.85, "Just there."],
  [16.85, 18.65, "Just there.\nJust there.", "echo"],
  [19.9, 21.75, "I didn’t say that."],
  [22.96, 25.1, "Neither did I.", "high"],
  [27.2, 29.93, "How many of us can you hear?", "low"],
  [30.74, 31.95, "One."],
  [32.22, 33.4, "One.", "low"],
  [33.65, 34.37, "One.", "high"],
  [34.4, 36.2, "One.  One.  One."],
  [36.2, 39.55, "One.  One.  One.\nOne.  One.  One.", "echo"],
  [40.83, 42.12, "Shh.", "high"],
  [42.12, 44.89, "You’re using all the air.", "high"],
  [46.65, 49.45, "We can take turns.", "low"],
  [54.4, 56.9, "Before you go…"],
  [58.65, 61.94, "Could you leave the window open?"],
  [64.36, 67.97, "Just a crack.", "high"],
];

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Missing audio");
  return response.arrayBuffer();
}

export class Score {
  constructor(url, answer) {
    this.url = url;
    this.answer = answer;
    this.sound = true;
    this.offset = 0;
  }

  preload() {
    this.bytes ??= load(this.url).catch(() => { this.bytes = null; });
    return this.bytes;
  }

  async open() {
    if (!this.context) {
      const ctx = this.context = new AudioContext();
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.output = ctx.createGain();
      this.output.gain.value = this.sound ? 1 : 0;
      this.analyser.connect(this.output).connect(ctx.destination);
      this.panner = ctx.createStereoPanner();
      this.panner.connect(this.analyser);
      // Fetch the same two clips for everyone. Touch never sends a request.
      load(this.answer).then(data => ctx.decodeAudioData(data)).then(buffer => {
        this.response = buffer;
        this.cueReply();
      }).catch(() => { /* An optional phrase; the main score still plays. */ });
    }
    // Must run in the same gesture as the initial click on mobile Safari.
    await this.context.resume();
    if (!this.buffer) {
      const data = await this.preload();
      this.bytes = null;
      if (!data) throw new Error("Missing score");
      this.buffer = await this.context.decodeAudioData(data);
    }
  }

  line(time) {
    if (this.remembered && this.response && time >= reply[0] && time < reply[1]) return reply;
    return lines.find(([start, end]) => time >= start && time < end);
  }

  play(from, restart = false) {
    this.stop();
    if (restart) this.remembered = false;
    this.offset = from;
    this.start = this.context.currentTime;
    this.track = this.context.createBufferSource();
    this.track.buffer = this.buffer;
    this.track.connect(this.analyser);
    this.track.start(0, from);
    this.cueReply();
  }

  // Use the same audio clock for both clips, including after a seek or pause.
  cueReply() {
    if (!this.remembered || !this.response || !this.track || this.whisper) return;
    const gap = reply[0] - this.time;
    if (gap <= -this.response.duration) return;
    this.whisper = this.context.createBufferSource();
    this.whisper.buffer = this.response;
    this.whisper.connect(this.analyser);
    this.whisper.start(this.context.currentTime + Math.max(0, gap), Math.max(0, -gap));
  }

  stop() {
    if (this.track) {
      this.offset = this.time;
      this.track.stop();
      this.track.disconnect();
      this.track = null;
    }
    if (this.whisper) {
      this.whisper.stop();
      this.whisper.disconnect();
      this.whisper = null;
    }
    this.release(.02);
  }

  get time() {
    return this.track ? this.context.currentTime - this.start + this.offset : this.offset;
  }

  mute(muted) {
    this.sound = !muted;
    if (this.output) this.output.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, .02);
  }

  touch(samples, x, y) {
    if (!this.context) return;
    if (this.track && !this.remembered && this.time < reply[0]) {
      this.remembered = true;
      this.cueReply();
    }
    if (!samples) return;
    const ctx = this.context;
    if (!this.hum) {
      if (!this.vowel) {
        this.vowel = ctx.createBuffer(1, samples.length, 48000);
        this.vowel.copyToChannel(samples, 0);
      }
      this.hum = ctx.createBufferSource();
      this.hum.buffer = this.vowel;
      this.hum.loop = true;
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.gain.setTargetAtTime(.24, ctx.currentTime, .17);
      this.hum.connect(this.gain).connect(this.panner);
      this.hum.start();
    }
    if (!this.hum) return;
    const t = ctx.currentTime;
    this.hum.playbackRate.setTargetAtTime(2 ** (.98 * (.5 - y)), t, .095);
    this.panner.pan.setTargetAtTime(x - .5, t, .08);
  }

  release(decay = .28) {
    if (!this.hum) return;
    const t = this.context.currentTime;
    this.gain.gain.setTargetAtTime(0, t, decay);
    this.hum.stop(t + 6 * decay);
    this.hum = null;
  }
}
