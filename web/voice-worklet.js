// The microphone as AssemblyAI wants it: one channel of 16-bit numbers at the rate it asked for, 100 ms at a time. Runs beside the page, not in it.
registerProcessor('to-pcm', class extends AudioWorkletProcessor {
  constructor({ processorOptions: { rate } }) { super(); this.step = sampleRate / rate; this.at = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(Math.round(rate / 10)); this.k = 0; this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process([input]) {
    const x = input[0]; if (!x) return this.on;
    for (let i = 0; i < x.length; i++) { // every sample that falls in the same step is averaged, so high sounds don't fold back into the voice
      this.sum += x[i]; this.n++; this.at++; if (this.at < this.step) continue; this.at -= this.step; const v = Math.max(-1, Math.min(1, this.sum / this.n)); this.sum = this.n = 0;
      this.out[this.k++] = v < 0 ? v * 32768 : v * 32767; if (this.k === this.out.length) { const b = this.out.slice().buffer; this.port.postMessage(b, [b]); this.k = 0; }
    } return this.on;
  }
});
