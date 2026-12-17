import type { Clip } from "../../state/projectModel";
import { getClipFilter } from "../effects/filterEngine";

export function drawCover(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  scale = 1,
  crop: { x: number; y: number; width: number; height: number } = { x: 0, y: 0, width: 100, height: 100 },
) {
  const media = source as CanvasImageSource & {
    width?: number;
    height?: number;
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  const sourceWidth = media.videoWidth || media.naturalWidth || media.width || width;
  const sourceHeight = media.videoHeight || media.naturalHeight || media.height || height;
  const cropX = Math.min(99, Math.max(0, crop.x)) / 100 * sourceWidth;
  const cropY = Math.min(99, Math.max(0, crop.y)) / 100 * sourceHeight;
  const cropWidth = Math.max(1, Math.min(100 - crop.x, crop.width)) / 100 * sourceWidth;
  const cropHeight = Math.max(1, Math.min(100 - crop.y, crop.height)) / 100 * sourceHeight;
  const factor = Math.max(width / cropWidth, height / cropHeight) * scale;
  const drawWidth = cropWidth * factor;
  const drawHeight = cropHeight * factor;
  context.drawImage(source, cropX, cropY, cropWidth, cropHeight, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function drawVisualClip(
  context: CanvasRenderingContext2D,
  clip: Clip,
  source: CanvasImageSource,
  width: number,
  height: number,
  previewZoom = 1,
  elapsed = 0,
) {
  const fadeIn = Math.max(0, clip.fadeIn || 0);
  const fadeOut = Math.max(0, clip.fadeOut || 0);
  const alphaIn = fadeIn ? Math.min(1, Math.max(0, elapsed / fadeIn)) : 1;
  const alphaOut = fadeOut ? Math.min(1, Math.max(0, (clip.duration - elapsed) / fadeOut)) : 1;
  const animation = clip.animation || "none";
  const animatedAlpha = animation === "fade"
    ? Math.min(1, Math.max(0, elapsed / 0.45))
    : animation === "pop"
      ? 0.75 + 0.25 * Math.min(1, Math.max(0, elapsed / 0.35))
      : 1;
  context.save();
  context.globalAlpha = Math.min(alphaIn, alphaOut) * (clip.opacity ?? 1) * animatedAlpha;
  context.filter = getClipFilter(clip);
  context.translate(width / 2 + (clip.x ?? 0) * width / 100, height / 2 + (clip.y ?? 0) * height / 100);
  context.rotate((clip.rotation ?? 0) * Math.PI / 180);
  context.scale(clip.flipX ? -1 : 1, clip.flipY ? -1 : 1);
  drawCover(context, source, width, height, previewZoom * (clip.scale ?? 1), { x: clip.cropX ?? 0, y: clip.cropY ?? 0, width: clip.cropWidth ?? 100, height: clip.cropHeight ?? 100 });
  context.restore();
}

export function drawTextClip(
  context: CanvasRenderingContext2D,
  clip: Clip,
  width: number,
  height: number,
  elapsed = 0,
) {
  const animation = clip.animation || "none";
  const alpha = animation === "fade"
    ? Math.min(1, Math.max(0, elapsed / 0.4))
    : animation === "pop"
      ? 0.8 + 0.2 * Math.min(1, Math.max(0, elapsed / 0.3))
      : 1;
  const fontSize = clip.fontSize || 68;
  context.save();
  context.globalAlpha = (clip.opacity ?? 1) * alpha;
  context.translate(width * (0.5 + (clip.x ?? 0) / 100), height * (0.76 + (clip.y ?? 0) / 100));
  if (animation === "slide") context.translate(0, (1 - Math.min(1, Math.max(0, elapsed / 0.35))) * 70);
  const scale = animation === "pop" ? 0.8 + 0.2 * Math.min(1, Math.max(0, elapsed / 0.3)) : 1;
  context.scale(scale, scale);
  context.textAlign = clip.textAlign || "center";
  context.textBaseline = "middle";
  context.font = `${clip.fontWeight || "bold"} ${fontSize}px ${clip.fontFamily || "Inter, Arial, sans-serif"}`;
  context.shadowColor = clip.shadow ? "rgba(0,0,0,.8)" : "transparent";
  context.shadowBlur = clip.shadow ? 12 : 0;
  context.shadowOffsetY = clip.shadow ? 4 : 0;
  context.lineWidth = clip.outlineWidth ?? 7;
  context.strokeStyle = clip.outlineColor || "rgba(0,0,0,.8)";
  context.fillStyle = clip.color || "#ffffff";
  const lines = (clip.text || "").split("\n");
  const widest = Math.max(0, ...lines.map(line => context.measureText(line).width));
  if (clip.textBackground && clip.textBackground !== "transparent") {
    context.fillStyle = clip.textBackground;
    context.fillRect(-widest / 2 - 18, -lines.length * fontSize * 0.58 - 10, widest + 36, lines.length * fontSize * 1.16 + 20);
  }
  lines.forEach((line, index) => {
    const y = (index - (lines.length - 1) / 2) * fontSize * 1.16;
    context.strokeText(line, 0, y);
    context.fillStyle = clip.color || "#ffffff";
    context.fillText(line, 0, y);
  });
  context.restore();
}
