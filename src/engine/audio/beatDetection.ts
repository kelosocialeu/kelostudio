export async function detectAudioBeats(file: Blob): Promise<number[]> {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channel = buffer.getChannelData(0);
    const windowSize = Math.max(256, Math.floor(buffer.sampleRate * 0.08));
    const energies: number[] = [];
    for (let offset = 0; offset < channel.length; offset += windowSize) {
      let sum = 0;
      const end = Math.min(channel.length, offset + windowSize);
      for (let i = offset; i < end; i++) sum += channel[i] * channel[i];
      energies.push(Math.sqrt(sum / Math.max(1, end - offset)));
    }
    const sorted = [...energies].sort((a,b)=>a-b);
    const median = sorted[Math.floor(sorted.length * 0.5)] || 0;
    const mean = energies.reduce((sum,value)=>sum+value,0) / Math.max(1,energies.length);
    const threshold = Math.max(median * 1.65, mean * 1.25, 0.008);
    const minGap = Math.ceil(0.24 * buffer.sampleRate / windowSize);
    const beats: number[] = [];
    let last = -minGap;
    for (let i = 1; i < energies.length - 1; i++) {
      if (i - last < minGap) continue;
      if (energies[i] >= threshold && energies[i] >= energies[i-1] && energies[i] > energies[i+1]) {
        beats.push(i * windowSize / buffer.sampleRate);
        last = i;
      }
    }
    return beats;
  } finally {
    await context.close().catch(()=>undefined);
  }
}
