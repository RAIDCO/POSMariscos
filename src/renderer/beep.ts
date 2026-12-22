let audio: AudioContext | null = null;

/** Short counter sounds: high when a scan was understood, low when it was not. */
export function beep(kind: 'ok' | 'error'): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const length = kind === 'ok' ? 0.09 : 0.28;
    tone.frequency.value = kind === 'ok' ? 1320 : 220;
    tone.type = kind === 'ok' ? 'sine' : 'square';
    volume.gain.setValueAtTime(kind === 'ok' ? 0.14 : 0.07, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + length);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + length);
  } catch {
    // No sound card: the message on screen is enough.
  }
}
