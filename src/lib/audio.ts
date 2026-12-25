const ctx = typeof window !== 'undefined' ? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)() : null;

function playTone(freq: number, durationMs: number, type: OscillatorType = 'sine', volume = 0.08) {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio errors
  }
}

export const soundBeep = () => playTone(1200, 65, 'sine', 0.07);
export const soundError = () => {
  playTone(220, 90, 'sawtooth', 0.06);
  setTimeout(() => playTone(180, 120, 'sawtooth', 0.06), 110);
};
export const soundSuccess = () => {
  playTone(880, 80, 'sine', 0.07);
  setTimeout(() => playTone(1318, 140, 'sine', 0.08), 90);
};

export const formatRp = (amount: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};
