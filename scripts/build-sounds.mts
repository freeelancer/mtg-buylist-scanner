/** Makes the three scan sounds in assets/sounds. Run: npm run sounds */
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 44_100;
/** Notes as [frequency in Hz, seconds], played one after another. */
const SOUNDS = {
  above: [[988, 0.09], [1319, 0.2]],
  below: [[740, 0.16]],
  notBuying: [[466, 0.12], [311, 0.24]],
};

mkdirSync('assets/sounds', { recursive: true });
for (const [name, notes] of Object.entries(SOUNDS)) {
  const samples = notes.flatMap(([frequency, seconds]) =>
    Array.from({ length: Math.round(RATE * seconds) }, (_, i) => {
      const t = i / RATE;
      const fade = Math.min(1, t / 0.005, (seconds - t) / 0.03); // no clicks at either end
      const wave = [1, 2, 3].reduce((sum, n) => sum + Math.sin(2 * Math.PI * frequency * n * t) / n ** 2, 0);
      return Math.round(wave * fade * 0.55 * 32_767 * 0.75);
    }),
  );
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples.length * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // plain samples
  wav.writeUInt16LE(1, 22); // one channel
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  for (const [i, sample] of samples.entries()) wav.writeInt16LE(sample, 44 + i * 2);
  writeFileSync(`assets/sounds/${name}.wav`, wav);
}
