import prism from 'prism-media';
import { Readable } from 'node:stream';

type WavResult = { buffer: Buffer; dataMs: number };

export async function opusToWavBuffer(opusStream: Readable): Promise<WavResult> {
  const decoder = new prism.opus.Decoder({ frameSize: 960, channels: 2, rate: 48000 });
  const pcmStream = opusStream.pipe(decoder);

  const chunks: Buffer[] = [];
  const pcm: Buffer = await new Promise((resolve, reject) => {
    pcmStream.on('data', (d: Buffer) => chunks.push(d));
    pcmStream.once('end', () => resolve(Buffer.concat(chunks)));
    pcmStream.once('error', reject);
  });

  const wav = pcmToWav(pcm, 2, 48000);
  const dataMs = pcm.length / (48000 * 2 * 2) * 1000; // bytes / (sr*channels*bytesPerSample)
  return { buffer: wav, dataMs };
}

export function pcmToWav(pcm: Buffer, channels: number, sampleRate: number): Buffer {
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const dataSize = pcm.length;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // Subchunk1Size for PCM
  buffer.writeUInt16LE(1, 20); // AudioFormat PCM = 1
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  pcm.copy(buffer, 44);
  return buffer;
}

export function wavRms(buffer: Buffer): { rms: number; peak: number } {
  if (buffer.length <= 44) return { rms: 0, peak: 0 };
  const data = buffer.subarray(44);
  const sampleCount = Math.floor(data.length / 2);
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < sampleCount; i++) {
    const v = data.readInt16LE(i * 2);
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }
  const meanSq = sumSq / Math.max(1, sampleCount);
  const rms = Math.sqrt(meanSq);
  return { rms, peak };
}
