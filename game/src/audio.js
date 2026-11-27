// Sound made in the browser with Web Audio, no files: an engine whose pitch follows the throttle,
// wind that grows with airspeed, a stall horn, a ring chime and a crash thump. Nothing plays until
// the first key press or click (browsers insist), and N mutes it.
export function createAudio() {
  let context = null;
  let engine = null;
  let wind = null;
  let master = null;
  let horn = null;
  let muted = false;

  function start() {
    if (context || typeof AudioContext === 'undefined') return;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);

    const engineOscillator = context.createOscillator();
    engineOscillator.type = 'sawtooth';
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;
    const engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOscillator.connect(engineFilter).connect(engineGain).connect(master);
    engineOscillator.start();
    engine = { oscillator: engineOscillator, filter: engineFilter, gain: engineGain };

    const noise = context.createBufferSource();
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    const windGain = context.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    noise.start();
    wind = { filter: windFilter, gain: windGain };

    const hornOscillator = context.createOscillator();
    hornOscillator.type = 'square';
    hornOscillator.frequency.value = 880;
    const hornGain = context.createGain();
    hornGain.gain.value = 0;
    hornOscillator.connect(hornGain).connect(master);
    hornOscillator.start();
    horn = hornGain;
  }

  function tone(frequency, seconds, type = 'sine', volume = 0.25, slide = 0) {
    if (!context || muted) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, frequency + slide), context.currentTime + seconds);
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
    oscillator.connect(gain).connect(master);
    oscillator.start();
    oscillator.stop(context.currentTime + seconds);
  }

  return {
    start,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Called every frame with the plane's state; `running` is false on menus and while paused. */
    update(plane, running) {
      if (!context) return;
      const now = context.currentTime;
      const on = running && plane.outcome === 'flying';
      const power = on ? 0.15 + plane.power * 0.85 : 0;
      engine.oscillator.frequency.setTargetAtTime(48 + power * 70 + plane.airspeed * 0.25, now, 0.08);
      engine.filter.frequency.setTargetAtTime(380 + power * 900, now, 0.1);
      engine.gain.gain.setTargetAtTime(on ? 0.06 + power * 0.14 : 0, now, 0.1);
      wind.gain.gain.setTargetAtTime(on ? Math.min(0.2, (plane.airspeed / 100) ** 2 * 0.2) : 0, now, 0.15);
      wind.filter.frequency.setTargetAtTime(500 + plane.airspeed * 14, now, 0.15);
      const warning = on && plane.stalled && Math.floor(now * 5) % 2 === 0;
      horn.gain.setTargetAtTime(warning ? 0.05 : 0, now, 0.01);
    },
    ring() {
      tone(880, 0.25, 'sine', 0.22);
      setTimeout(() => tone(1320, 0.35, 'sine', 0.2), 90);
    },
    touchdown(hard) {
      tone(hard ? 90 : 140, 0.25, 'triangle', hard ? 0.4 : 0.22, -40);
    },
    crash() {
      tone(110, 1.2, 'sawtooth', 0.45, -80);
      tone(70, 1.6, 'square', 0.3, -40);
    },
    success() {
      [523, 659, 784, 1046].forEach((frequency, index) => setTimeout(() => tone(frequency, 0.5, 'triangle', 0.25), index * 130));
    },
  };
}
