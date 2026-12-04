let audioContext: AudioContext | null = null;

function getAudioContext() {
  if (typeof window === "undefined") {
    return null;
  }

  const AudioContextClass =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextClass) {
    return null;
  }

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  if (audioContext.state === "suspended") {
    void audioContext.resume();
  }

  return audioContext;
}

/** Create or resume audio inside the click handler so the chime can play later. */
export function primeTokenSound() {
  getAudioContext();
}

/** A short two-note chime played when a token is generated. */
export function playTokenChime() {
  const context = getAudioContext();

  if (!context) {
    return;
  }

  const startTime = context.currentTime;
  const notes = [
    { frequency: 880, delay: 0, duration: 0.14 },
    { frequency: 1318.51, delay: 0.13, duration: 0.24 },
  ];

  for (const note of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = startTime + note.delay;
    const end = start + note.duration;

    oscillator.type = "sine";
    oscillator.frequency.value = note.frequency;

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
}
