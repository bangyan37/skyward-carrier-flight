// Procedural sound with the Web Audio API only — no audio files. A low engine
// hum follows the throttle, and short chimes mark rings, pickups and results.

export function createAudio() {
  let context = null;
  let engineOscillator = null;
  let engineGain = null;

  const ensure = () => {
    if (context) return true;
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
      engineOscillator = context.createOscillator();
      engineGain = context.createGain();
      engineOscillator.type = 'sawtooth';
      engineOscillator.frequency.value = 62;
      engineGain.gain.value = 0.0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOscillator.connect(filter).connect(engineGain).connect(context.destination);
      engineOscillator.start();
      return true;
    } catch {
      return false;
    }
  };

  const blip = (frequency, duration, type = 'sine', volume = 0.12) => {
    if (!ensure()) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  };

  return {
    startEngine() { ensure(); },
    updateEngine(throttle, speed) {
      if (!context || !engineOscillator) return;
      engineOscillator.frequency.value = 52 + throttle * 58 + speed * 0.22;
      engineGain.gain.value = 0.015 + throttle * 0.035;
    },
    ring(perfect) { blip(perfect ? 1180 : 880, 0.22, 'sine', 0.14); if (perfect) setTimeout(() => blip(1560, 0.3), 70); },
    pickup() { blip(660, 0.16, 'triangle', 0.13); setTimeout(() => blip(990, 0.2, 'triangle', 0.13), 80); },
    drop() { blip(420, 0.35, 'sine', 0.15); },
    success() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'triangle', 0.13), i * 110)); },
    crash() { blip(120, 0.6, 'sawtooth', 0.18); blip(70, 0.8, 'square', 0.12); },
  };
}
