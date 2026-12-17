import type { Clip } from "../../state/projectModel";

export function getTimelineDuration(clips: Clip[]): number {
  return clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
}

export function snapClipStart(
  candidate: number,
  movingClipId: string,
  clips: Clip[],
  playhead: number,
  thresholdSeconds = 0.12,
): number {
  const anchors = [playhead];
  for (const clip of clips) {
    if (clip.id === movingClipId) continue;
    anchors.push(clip.start, clip.start + clip.duration);
  }
  let best = candidate;
  let distance = thresholdSeconds;
  for (const anchor of anchors) {
    const delta = Math.abs(anchor - candidate);
    if (delta <= distance) {
      distance = delta;
      best = anchor;
    }
  }
  return best;
}

export function splitClipAt(clip: Clip, time: number): [Clip, Clip] | null {
  if (clip.kind === "text" && !clip.text) return null;
  if (time <= clip.start + 0.05 || time >= clip.start + clip.duration - 0.05) return null;
  const leftDuration = time - clip.start;
  const rightDuration = clip.duration - leftDuration;
  const speed = clip.speed ?? 1;
  return [
    { ...clip, duration: leftDuration, trimEnd: clip.trimStart + leftDuration * speed },
    { ...clip, id: crypto.randomUUID(), name: clip.name + " (suite)", start: time, duration: rightDuration, trimStart: clip.trimStart + leftDuration * speed },
  ];
}
