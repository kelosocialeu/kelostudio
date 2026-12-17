import type { Clip } from "../../state/projectModel";

export function getClipFilter(clip: Clip): string {
  const effects: Record<string, string> = {
    none: "",
    warm: "sepia(.35) saturate(1.3)",
    mono: "grayscale(1)",
    cool: "hue-rotate(15deg) saturate(.9)",
    vintage: "sepia(.55) contrast(.9)",
    blur: "blur(2px)",
  };
  const brightness = ((clip.brightness ?? 100) / 100) * Math.pow(2, clip.exposure ?? 0);
  const contrast = (clip.contrast ?? 100) / 100;
  const saturation = (clip.saturation ?? 100) / 100;
  const temperature = clip.temperature ?? 0;
  const temperatureFilter = temperature > 0
    ? "sepia(" + (temperature / 250) + ")"
    : temperature < 0
      ? "hue-rotate(" + (temperature * -0.18) + "deg)"
      : "";
  return [
    "brightness(" + brightness + ")",
    "contrast(" + contrast + ")",
    "saturate(" + saturation + ")",
    temperatureFilter,
    effects[clip.effect || "none"] || "",
  ].filter(Boolean).join(" ");
}
