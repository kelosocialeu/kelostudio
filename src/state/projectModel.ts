export type ClipKind = "video" | "image" | "audio" | "text";
export type ClipAnimation = "none" | "fade" | "pop" | "slide";
export type ClipEffect = "none" | "warm" | "mono" | "cool" | "blur" | "vintage";

export type Clip = {
  id: string;
  kind: ClipKind;
  name: string;
  url?: string;
  file?: File;
  start: number;
  duration: number;
  trimStart: number;
  trimEnd: number;
  text?: string;
  volume?: number;
  color?: string;
  fadeIn?: number;
  fadeOut?: number;
  scale?: number;
  x?: number;
  y?: number;
  rotation?: number;
  opacity?: number;
  speed?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  textAlign?: CanvasTextAlign;
  textBackground?: string;
  outlineColor?: string;
  outlineWidth?: number;
  shadow?: boolean;
  animation?: ClipAnimation;
  effect?: ClipEffect;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  exposure?: number;
  temperature?: number;
  flipX?: boolean;
  flipY?: boolean;
  cropX?: number;
  cropY?: number;
  cropWidth?: number;
  cropHeight?: number;
};

export type StudioTrack = {
  id: string;
  name: string;
  kind: "video" | "audio" | "text" | "overlay";
  clipIds: string[];
  locked: boolean;
  hidden: boolean;
  muted: boolean;
  volume: number;
};

export type StudioProject = {
  id: string;
  version: 1;
  name: string;
  width: number;
  height: number;
  frameRate: 24 | 25 | 30 | 50 | 60;
  tracks: StudioTrack[];
  clips: Clip[];
  updatedAt: number;
};

export type TrackKind = "video" | "audio" | "text";
export type TrackControlState = Record<TrackKind, {
  locked: boolean;
  hidden: boolean;
  muted: boolean;
}>;
export type TimelineDrag = {
  id: string;
  startX: number;
  start: number;
  duration: number;
  trimStart: number;
  laneWidth: number;
  timelineDuration: number;
  mode: "move" | "left" | "right";
};
