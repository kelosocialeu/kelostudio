import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines, Check, Clapperboard, Download, Film, ImagePlus,
  LogIn, LogOut, Music2, Pause, Play, Plus, Scissors, Settings2, Split,
  Trash2, Type, Upload, Video, WandSparkles, Undo2, Redo2, Lock, Unlock, Eye, EyeOff, VolumeX, Volume2
} from "lucide-react";
import { connectToAccount, publishVideo, convertToMp4, type StudioSession } from "./lib/atproto";

import type { Clip, ClipKind as Kind } from "./state/projectModel";
import { useHistoryState } from "./state/useHistoryState";
import { useProjectPersistence } from "./state/useProjectPersistence";
import { snapClipStart, splitClipAt } from "./engine/timeline/timelineEngine";
import { detectAudioBeats } from "./engine/audio/beatDetection";
import { getClipFilter } from "./engine/effects/filterEngine";
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (n: number) => `${Math.floor(n / 60).toString().padStart(2, "0")}:${Math.floor(n % 60).toString().padStart(2, "0")}`;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export default function App() {
  const clipHistory = useHistoryState<Clip[]>([]);
  const { state: clips, setState: setClips, replaceState: replaceClips, undo, redo, beginBatch, endBatch, canUndo, canRedo } = clipHistory;
  const [selected, setSelected] = useState<string | null>(null);
  const projectReady = useProjectPersistence(clips, replaceClips, selected, setSelected);
  const [timelineDrag, setTimelineDrag] = useState<{id:string;startX:number;start:number;duration:number;trimStart:number;laneWidth:number;timelineDuration:number;mode:"move"|"left"|"right"} | null>(null);
  const [timelineScale, setTimelineScale] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [activeTool, setActiveTool] = useState<"media" | "audio" | "text" | "transitions" | "effects" | "stickers">("media");
  const [trackControls, setTrackControls] = useState({
    video: { locked: false, hidden: false, muted: false },
    audio: { locked: false, hidden: false, muted: false },
    text: { locked: false, hidden: false, muted: false },
  });
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exported, setExported] = useState<Blob | null>(null);
  const [exportName, setExportName] = useState("kelo-studio.webm");
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportResolution, setExportResolution] = useState("1080p");
  const [exportFps, setExportFps] = useState(30);
  const [exportFormat, setExportFormat] = useState<"webm" | "mp4">("webm");
  const [exportFileBase, setExportFileBase] = useState("kelo-studio");
  const [filter, setFilter] = useState("none");
  const [ratio, setRatio] = useState("16:9");
  const [session, setSession] = useState<StudioSession | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [authFactorToken, setAuthFactorToken] = useState("");
  const [profileAvatar, setProfileAvatar] = useState("");
  const [showLogin, setShowLogin] = useState(true);
  const [postText, setPostText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [beatMarkers, setBeatMarkers] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [volume, setVolume] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [textDraft, setTextDraft] = useState("Votre texte");
  const fileInput = useRef<HTMLInputElement>(null);
  const previewVideo = useRef<HTMLVideoElement>(null);
  const previewAudio = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const objectUrls = useRef<string[]>([]);
  const startedAt = useRef(0);
  const startPosition = useRef(0);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const canvasDragRef = useRef<{id:string;startX:number;startY:number;originX:number;originY:number;originScale:number;originFontSize:number;mode:"move"|"resize"} | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState({ x: false, y: false });

  const duration = useMemo(() => Math.max(0, ...clips.map(c => c.start + c.duration)), [clips]);
  const active = clips.find(c => c.id === selected) ?? null;
  const visual = clips.filter(c => (c.kind === "video" || c.kind === "image") && !trackControls.video.hidden).sort((a,b) => a.start-b.start);
  const audioClips = clips.filter(c => c.kind === "audio" && !trackControls.audio.hidden);
  const textClips = clips.filter(c => c.kind === "text" && !trackControls.text.hidden);
  const currentVisual = visual.find(c => playhead >= c.start && playhead < c.start + c.duration) ?? null;
  const currentText = textClips.filter(c => playhead >= c.start && playhead < c.start + c.duration);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ["INPUT","TEXTAREA","SELECT"].includes(target.tagName));
      if (typing) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
        return;
      }
      if (modifier && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); return; }
      if (event.code === "Space") { event.preventDefault(); setPlaying(value => !value); return; }
      if (event.key.toLowerCase() === "s" || (modifier && event.key.toLowerCase() === "b")) {
        event.preventDefault(); splitSelected(); return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selected) {
        event.preventDefault(); removeClip(selected);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, selected, clips, playhead, playing]);

  useEffect(() => {
    return () => {
      objectUrls.current.forEach(url => URL.revokeObjectURL(url));
      voiceRecorderRef.current?.stop();
      voiceStreamRef.current?.getTracks().forEach(track => track.stop());
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  // URLs belong to the current in-memory editing session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const video = previewVideo.current;
    if (!video || !currentVisual || currentVisual.kind !== "video") {
      if (video) { video.pause(); video.removeAttribute("src"); video.load(); }
      return;
    }
    if (video.src !== currentVisual.url) {
      video.src = currentVisual.url || "";
      video.load();
    }
    const seek = () => {
      const t = currentVisual.trimStart + Math.max(0, playhead - currentVisual.start) * (currentVisual.speed ?? 1);
      if (Number.isFinite(t) && Math.abs(video.currentTime - t) > 0.35) {
        try { video.currentTime = t; } catch { /* metadata is not ready */ }
      }
      video.playbackRate = currentVisual.speed ?? 1;
      if (playing) void video.play().catch(() => undefined);
      else video.pause();
    };
    if (video.readyState >= 1) seek();
    else video.onloadedmetadata = seek;
  }, [currentVisual?.id, currentVisual?.url, currentVisual?.trimStart, currentVisual?.start, playhead, playing]);

  useEffect(() => {
    const audio = previewAudio.current;
    const track = audioClips.find(c => playhead >= c.start && playhead < c.start + c.duration);
    if (!audio || !track) { if (audio) audio.pause(); return; }
    if (audio.src !== track.url) { audio.src = track.url || ""; audio.load(); }
    const t = track.trimStart + (playhead - track.start) * (track.speed ?? 1);
    if (Math.abs(audio.currentTime - t) > 0.4) audio.currentTime = t;
    audio.volume = trackControls.audio.muted ? 0 : clamp((track.volume ?? 1) * volume, 0, 1);
    audio.playbackRate = track.speed ?? 1;
    if (playing) void audio.play().catch(() => undefined); else audio.pause();
  }, [audioClips, playhead, playing, volume, trackControls.audio.muted]);

  useEffect(() => {
    if (!timelineDrag) return;
    const onMove = (event: PointerEvent) => {
      const delta = (event.clientX - timelineDrag.startX) / timelineDrag.laneWidth * timelineDrag.timelineDuration;
      setClips(prev => prev.map(clip => {
        if (clip.id !== timelineDrag.id) return clip;
        if (timelineDrag.mode === "move") {
          const candidate = Math.max(0, timelineDrag.start + delta);
          return { ...clip, start: snapEnabled ? snapClipStart(candidate, clip.id, prev, playhead, 0.12) : candidate };
        }
        if (timelineDrag.mode === "left") {
          const nextStart = clamp(timelineDrag.start + delta, 0, timelineDrag.start + timelineDrag.duration - .1);
          const shift = nextStart - timelineDrag.start;
          return { ...clip, start: nextStart, duration: Math.max(.1, timelineDrag.duration - shift), trimStart: Math.max(0, timelineDrag.trimStart + shift * (clip.speed ?? 1)) };
        }
        const nextDuration = Math.max(.1, timelineDrag.duration + delta);
        return { ...clip, duration: nextDuration, trimEnd: clip.trimStart + nextDuration * (clip.speed ?? 1) };
      }));
      setExported(null);
    };
    const onUp = () => { setTimelineDrag(null); endBatch(); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    window.addEventListener("pointercancel", onUp, { once: true });
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); };
  }, [timelineDrag, snapEnabled, playhead, endBatch]);

  useEffect(() => {
    if (!playing) return;
    startedAt.current = performance.now();
    startPosition.current = playhead;
    const tick = (now: number) => {
      const next = startPosition.current + (now - startedAt.current) / 1000;
      if (next >= duration) { setPlayhead(duration); setPlaying(false); return; }
      setPlayhead(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [playing, duration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#08090d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (currentVisual) {
      const elapsed = playhead - currentVisual.start;
      const fadeIn = Math.max(0, currentVisual.fadeIn || 0);
      const fadeOut = Math.max(0, currentVisual.fadeOut || 0);
      const alphaIn = fadeIn ? clamp(elapsed / fadeIn, 0, 1) : 1;
      const alphaOut = fadeOut ? clamp((currentVisual.duration - elapsed) / fadeOut, 0, 1) : 1;
      ctx.save();
      const animation = currentVisual.animation || "none";
      const anim = animation === "fade" ? clamp(elapsed / .45, 0, 1) : animation === "pop" ? .75 + .25 * clamp(elapsed / .35, 0, 1) : 1;
      ctx.globalAlpha = Math.min(alphaIn, alphaOut) * (currentVisual.opacity ?? 1) * anim;
      ctx.filter = getClipFilter(currentVisual);
      ctx.translate(canvas.width / 2 + (currentVisual.x ?? 0) * canvas.width / 100, canvas.height / 2 + (currentVisual.y ?? 0) * canvas.height / 100);
      ctx.rotate((currentVisual.rotation ?? 0) * Math.PI / 180);
      ctx.scale(currentVisual.flipX ? -1 : 1, currentVisual.flipY ? -1 : 1);
      if (currentVisual.kind === "image" && currentVisual.url) {
        const image = new Image();
        image.onload = () => drawCover(ctx, image, canvas.width, canvas.height, zoom * (currentVisual.scale ?? 1));
        image.src = currentVisual.url;
      } else if (currentVisual.kind === "video" && previewVideo.current && previewVideo.current.readyState >= 2) {
        drawCover(ctx, previewVideo.current, canvas.width, canvas.height, zoom * (currentVisual.scale ?? 1));
      }
      ctx.restore();
    }
    if (filter !== "none") {
      ctx.save(); ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = filter === "warm" ? "rgba(255,145,65,.13)" : filter === "mono" ? "rgba(120,120,120,.2)" : "rgba(50,90,255,.13)";
      ctx.fillRect(0,0,canvas.width,canvas.height); ctx.restore();
    }
    currentText.forEach((clip, i) => {
      const elapsed = playhead - clip.start;
      const anim = clip.animation === "fade" ? clamp(elapsed / .4, 0, 1) : clip.animation === "pop" ? .8 + .2 * clamp(elapsed / .3, 0, 1) : 1;
      ctx.save(); ctx.globalAlpha = (clip.opacity ?? 1) * anim;
      ctx.translate(canvas.width * (.5 + (clip.x ?? 0) / 100), canvas.height * (.76 + (clip.y ?? 0) / 100));
      if (clip.animation === "slide") ctx.translate(0, (1 - clamp(elapsed / .35, 0, 1)) * 70);
      const textScale = clip.animation === "pop" ? .8 + .2 * clamp(elapsed / .3, 0, 1) : 1;
      ctx.scale(textScale, textScale);
      ctx.textAlign = clip.textAlign || "center"; ctx.textBaseline = "middle";
      ctx.font = `${clip.fontWeight || "bold"} ${clip.fontSize || 68}px ${clip.fontFamily || "Inter, Arial, sans-serif"}`;
      ctx.shadowColor = clip.shadow ? "rgba(0,0,0,.8)" : "transparent"; ctx.shadowBlur = clip.shadow ? 12 : 0; ctx.shadowOffsetY = clip.shadow ? 4 : 0;
      ctx.lineWidth = clip.outlineWidth ?? 7; ctx.strokeStyle = clip.outlineColor || "rgba(0,0,0,.75)";
      ctx.fillStyle = clip.color || "#ffffff";
      const lines = (clip.text || "").split("\n");
      const widest = Math.max(0, ...lines.map(line => ctx.measureText(line).width));
      if (clip.textBackground && clip.textBackground !== "transparent") { ctx.fillStyle = clip.textBackground; ctx.fillRect(-widest/2-18, -lines.length*(clip.fontSize||68)*.58-10, widest+36, lines.length*(clip.fontSize||68)*1.16+20); }
      lines.forEach((line, index) => {
        const y = (index - (lines.length - 1) / 2) * (clip.fontSize || 68) * 1.16;
        ctx.strokeText(line, 0, y); ctx.fillStyle = clip.color || "#ffffff"; ctx.fillText(line, 0, y);
      });
      ctx.restore();
    });
  }, [clips, currentVisual?.id, currentText.map(c => c.id).join(","), playhead, filter, zoom]);

  function drawCover(ctx: CanvasRenderingContext2D, source: CanvasImageSource, w: number, h: number, scale = 1) {
    const media = source as CanvasImageSource & { width?: number; height?: number; videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number };
    const sw = media.videoWidth || media.naturalWidth || media.width || w, sh = media.videoHeight || media.naturalHeight || media.height || h;
    const factor = Math.max(w / sw, h / sh) * scale;
    const dw = sw * factor, dh = sh * factor;
    ctx.drawImage(source, (w-dw)/2, (h-dh)/2, dw, dh);
  }

  async function importFiles(files: FileList | File[]) {
    const incoming = Array.from(files);
    let videoEnd = visual.reduce((end, c) => Math.max(end, c.start + c.duration), 0);
    let audioEnd = audioClips.reduce((end, c) => Math.max(end, c.start + c.duration), 0);
    for (const file of incoming) {
      const kind: Kind = file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : file.type.startsWith("image/") ? "image" : "text";
      if (kind === "text") continue;
      const url = URL.createObjectURL(file);
      objectUrls.current.push(url);
      let mediaDuration = 5;
      if (kind === "video" || kind === "audio") {
        mediaDuration = await new Promise<number>(resolve => {
          const media = document.createElement(kind);
          media.preload = "metadata";
          media.onloadedmetadata = () => { const d = Number.isFinite(media.duration) ? media.duration : 5; media.src = ""; resolve(d); };
          media.onerror = () => resolve(5);
          media.src = url;
        });
      }
      const start = kind === "audio" ? audioEnd : videoEnd;
      if (kind === "audio") audioEnd += mediaDuration; else videoEnd += mediaDuration;
      const clip: Clip = { id: uid(), kind, name: file.name, file, url, start, duration: Math.max(.1, mediaDuration), trimStart: 0, trimEnd: mediaDuration, volume: 1, scale: 1, opacity: 1, speed: 1, effect: "none" };
      setClips(prev => [...prev, clip]);
      setSelected(clip.id);
    }
    setExported(null);
    setNotice(incoming.length + " média(s) importé(s) localement.");
  }

  function updateClip(id: string, patch: Partial<Clip>) {
    setClips(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c));
    setExported(null);
  }
  function removeClip(id: string) {
    const target = clips.find(c => c.id === id);
    if (target && trackControls[target.kind === "video" || target.kind === "image" ? "video" : target.kind].locked) return;
    setClips(prev => prev.filter(c => c.id !== id));
    if (selected === id) setSelected(null);
  }
  function addText(content = textDraft) {
    const clip: Clip = { id: uid(), kind: "text", name: content || "Texte", text: content || "Texte", start: playhead, duration: 3, trimStart: 0, trimEnd: 3, color: "#ffffff", fontSize: 68, fontFamily: "Inter, Arial, sans-serif", fontWeight: "bold", textAlign: "center", outlineColor: "#000000", outlineWidth: 7, opacity: 1, animation: "none", textBackground: "transparent" };
    setClips(prev => [...prev, clip]); setSelected(clip.id); setExported(null);
  }
  async function detectSelectedBeats() {
    if (!active || active.kind !== "audio") {
      setError("Sélectionnez d'abord un clip audio dans la timeline.");
      return;
    }
    try {
      setNotice("Analyse des battements audio…");
      const source = active.file || (active.url ? await fetch(active.url).then(response => response.blob()) : null);
      if (!source) throw new Error("Le fichier audio source est introuvable.");
      const beats = await detectAudioBeats(source);
      setBeatMarkers(beats.filter(time => time <= active.duration).map(time => active.start + time));
      setNotice(beats.length + " marqueur(s) rythmique(s) détecté(s).");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Analyse audio impossible.");
    }
  }

    async function startVoiceRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !("MediaRecorder" in window)) {
      setError("L'enregistrement vocal n'est pas pris en charge par ce navigateur.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size) voiceChunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const extension = blob.type.includes("ogg") ? "ogg" : "webm";
        const file = new File([blob], "voix-" + new Date().toISOString().replace(/[:.]/g, "-") + "." + extension, { type: blob.type });
        void importFiles([file]);
        stream.getTracks().forEach(track => track.stop());
        voiceStreamRef.current = null;
        voiceRecorderRef.current = null;
        setRecording(false);
      };
      voiceRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setError("");
      setNotice("Enregistrement vocal en cours…");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Accès au microphone refusé.");
      voiceStreamRef.current?.getTracks().forEach(track => track.stop());
      voiceStreamRef.current = null;
    }
  }

  function stopVoiceRecording() {
    if (voiceRecorderRef.current?.state === "recording") voiceRecorderRef.current.stop();
  }

  function addBackground(kind: "black" | "white" | "blue" | "violet") {
    const fills: Record<typeof kind, string> = {
      black: "#08090d",
      white: "#ffffff",
      blue: "url(#kelo-blue)",
      violet: "url(#kelo-violet)",
    };
    const gradients = kind === "blue"
      ? '<defs><linearGradient id="kelo-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2563ff"/><stop offset="1" stop-color="#00b4d8"/></linearGradient></defs>'
      : kind === "violet"
        ? '<defs><linearGradient id="kelo-violet" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2563ff"/><stop offset="1" stop-color="#8b5cff"/></linearGradient></defs>'
        : "";
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">' + gradients + '<rect width="100%" height="100%" fill="' + fills[kind] + '"/></svg>';
    const file = new File([new Blob([svg], { type: "image/svg+xml" })], "fond-" + kind + ".svg", { type: "image/svg+xml" });
    void importFiles([file]);
  }

    function toggleTrackControl(kind: "video" | "audio" | "text", key: "locked" | "hidden" | "muted") {
    setTrackControls(previous => ({ ...previous, [kind]: { ...previous[kind], [key]: !previous[kind][key] } }));
  }

  function applyTransition(kind: "in" | "out" | "crossfade") {
    if (!active || (active.kind !== "video" && active.kind !== "image")) return;
    if (kind === "in") updateClip(active.id, { fadeIn: 0.6 });
    else if (kind === "out") updateClip(active.id, { fadeOut: 0.6 });
    else {
      const next = visual.filter(clip => clip.id !== active.id && clip.start >= active.start + active.duration - 0.05).sort((a,b) => a.start-b.start)[0];
      updateClip(active.id, { fadeOut: 0.6 });
      if (next) updateClip(next.id, { fadeIn: 0.6 });
      else setNotice("Fondu de sortie appliqué. Sélectionnez le clip suivant pour compléter le fondu croisé.");
    }
  }

  function splitSelected() {
    if (!active || active.kind === "text" || trackControls[active.kind === "video" || active.kind === "image" ? "video" : active.kind].locked) return;
    const split = splitClipAt(active, playhead);
    if (!split) return;
    const [left, right] = split;
    setClips(previous => [...previous.map(clip => clip.id === active.id ? left : clip), right]);
    setSelected(right.id);
    setExported(null);
  }
  function moveClip(id: string, delta: number) {
    const c = clips.find(x => x.id === id); if (!c || trackControls[c.kind === "video" || c.kind === "image" ? "video" : c.kind].locked) return;
    const lane = clips.filter(x => x.kind === c.kind).sort((a,b) => a.start-b.start);
    const index = lane.findIndex(x => x.id === id), target = lane[index + delta];
    if (!target) return;
    setClips(prev => prev.map(x => x.id === id ? { ...x, start: target.start } : x.id === target.id ? { ...x, start: c.start } : x));
  }

  async function exportMovie() {
    if (!visual.length) { setError("Ajoutez au moins une vidéo ou une image avant l'export."); return; }
    if (!("MediaRecorder" in window) || !canvasRef.current?.captureStream) { setError("L'export vidéo n'est pas pris en charge par ce navigateur. Essayez Chrome ou Edge."); return; }
    setExporting(true); setError(""); setExportProgress(0); setPlaying(false);
    const canvas = document.createElement("canvas");
    const outputHeight = exportResolution === "720p" ? 720 : exportResolution === "4k" ? 2160 : 1080;
    const outputWidth = exportResolution === "720p" ? 1280 : exportResolution === "4k" ? 3840 : 1920;
    canvas.width = ratio === "9:16" ? outputHeight : outputWidth;
    canvas.height = ratio === "9:16" ? outputWidth : outputHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) { setExporting(false); setError("Impossible de préparer le rendu vidéo."); return; }
    const stream = canvas.captureStream(exportFps);
    let audioContext: AudioContext | null = null;
    let audioDestination: MediaStreamAudioDestinationNode | null = null;
    const audioElements: HTMLAudioElement[] = [];
    try {
      if (audioClips.length || visual.some(c => c.kind === "video")) {
        audioContext = new AudioContext();
        audioDestination = audioContext.createMediaStreamDestination();
        audioClips.forEach(c => {
          const element = new Audio(c.url);
          element.crossOrigin = "anonymous"; element.preload = "auto"; element.volume = 1;
          const source = audioContext!.createMediaElementSource(element);
          const gain = audioContext!.createGain(); gain.gain.value = trackControls.audio.muted ? 0 : clamp(c.volume ?? 1, 0, 2);
          source.connect(gain).connect(audioDestination!);
          audioElements.push(element);
        });
        audioDestination.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      }
      const nativeMp4 = exportFormat === "mp4" && MediaRecorder.isTypeSupported("video/mp4");
      const mime = nativeMp4 ? "video/mp4" : MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      const bitrates: Record<string, number> = { "720p": 5_000_000, "1080p": 8_000_000, "4k": 20_000_000 };
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrates[exportResolution] || 8_000_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("Erreur pendant l'encodage vidéo."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });
      const videoElements = new Map<string, HTMLVideoElement>();
      const imageElements = new Map<string, HTMLImageElement>();
      for (const c of visual) {
        if (c.kind === "video" && c.url) {
          const v = document.createElement("video"); v.src = c.url; v.muted = true; v.preload = "auto"; v.playsInline = true;
          await new Promise<void>(resolve => { v.onloadedmetadata = () => resolve(); v.onerror = () => resolve(); v.load(); });
          if (audioContext && audioDestination) {
            v.muted = false;
            const source = audioContext.createMediaElementSource(v);
            const gain = audioContext.createGain(); gain.gain.value = trackControls.video.muted ? 0 : clamp(c.volume ?? 1, 0, 2);
            source.connect(gain).connect(audioDestination);
          }
          videoElements.set(c.id, v);
        } else if (c.kind === "image" && c.url) {
          const img = new Image(); img.src = c.url;
          await new Promise<void>(resolve => { img.onload = () => resolve(); img.onerror = () => resolve(); });
          imageElements.set(c.id, img);
        }
      }
      if (audioContext?.state === "suspended") await audioContext.resume();
      audioElements.forEach((el, i) => { const c = audioClips[i]; el.currentTime = c.trimStart; el.playbackRate = 1; if (c.start === 0) void el.play().catch(() => undefined); });
      const total = Math.max(0.1, duration);
      const frame = async (time: number) => {
        ctx.fillStyle = "#08090d"; ctx.fillRect(0,0,canvas.width,canvas.height);
        const c = visual.find(x => time >= x.start && time < x.start + x.duration);
        if (c) {
          const source = c.kind === "video" ? videoElements.get(c.id) : imageElements.get(c.id);
          if (source) {
            const elapsed = time - c.start;
            const fadeIn = Math.max(0, c.fadeIn || 0);
            const fadeOut = Math.max(0, c.fadeOut || 0);
            const alphaIn = fadeIn ? clamp(elapsed / fadeIn, 0, 1) : 1;
            const alphaOut = fadeOut ? clamp((c.duration - elapsed) / fadeOut, 0, 1) : 1;
            ctx.save();
            ctx.globalAlpha = Math.min(alphaIn, alphaOut) * (c.opacity ?? 1);
            ctx.filter = getClipFilter(c);
            ctx.translate(canvas.width / 2 + (c.x ?? 0) * canvas.width / 100, canvas.height / 2 + (c.y ?? 0) * canvas.height / 100);
            ctx.rotate((c.rotation ?? 0) * Math.PI / 180);
            ctx.scale(c.flipX ? -1 : 1, c.flipY ? -1 : 1);
            if (c.kind === "video") {
              const v = source as HTMLVideoElement;
              const desired = c.trimStart + (time - c.start) * (c.speed ?? 1);
              v.playbackRate = c.speed ?? 1;
              videoElements.forEach((other, id) => { if (id !== c.id) other.pause(); });
              if (v.paused) {
                if (Math.abs(v.currentTime - desired) > .25) v.currentTime = desired;
                void v.play().catch(() => undefined);
              }
              if (v.readyState >= 2) drawCover(ctx, v, canvas.width, canvas.height, zoom * (c.scale ?? 1));
            } else drawCover(ctx, source as HTMLImageElement, canvas.width, canvas.height, zoom * (c.scale ?? 1));
            ctx.restore();
          }
        }
        if (filter !== "none") {
          ctx.save(); ctx.globalCompositeOperation = "multiply";
          ctx.fillStyle = filter === "warm" ? "rgba(255,145,65,.13)" : filter === "mono" ? "rgba(120,120,120,.2)" : "rgba(50,90,255,.13)";
          ctx.fillRect(0,0,canvas.width,canvas.height); ctx.restore();
        }
        const overlay = textClips.filter(x => time >= x.start && time < x.start + x.duration);
        overlay.forEach(c => {
          const elapsed = time - c.start;
          const anim = c.animation === "fade" ? clamp(elapsed / .4, 0, 1) : c.animation === "pop" ? .8 + .2 * clamp(elapsed / .3, 0, 1) : 1;
          ctx.save(); ctx.globalAlpha = (c.opacity ?? 1) * anim;
          ctx.translate(canvas.width * (.5 + (c.x ?? 0) / 100), canvas.height * (.76 + (c.y ?? 0) / 100));
          if (c.animation === "slide") ctx.translate(0, (1 - clamp(elapsed / .35, 0, 1)) * 70);
          const textScale = c.animation === "pop" ? .8 + .2 * clamp(elapsed / .3, 0, 1) : 1; ctx.scale(textScale, textScale);
          ctx.textAlign = c.textAlign || "center"; ctx.textBaseline = "middle";
          ctx.font = `${c.fontWeight || "bold"} ${c.fontSize || 64}px ${c.fontFamily || "Arial"}`;
          ctx.shadowColor = c.shadow ? "rgba(0,0,0,.8)" : "transparent"; ctx.shadowBlur = c.shadow ? 12 : 0; ctx.shadowOffsetY = c.shadow ? 4 : 0;
          ctx.lineWidth = c.outlineWidth ?? 7; ctx.strokeStyle = c.outlineColor || "rgba(0,0,0,.8)"; ctx.fillStyle = c.color || "#fff";
          (c.text || "").split("\n").forEach((line, i, all) => { const y = (i-(all.length-1)/2)*(c.fontSize||64)*1.16; ctx.strokeText(line,0,y); ctx.fillStyle = c.color || "#fff"; ctx.fillText(line,0,y); }); ctx.restore();
        });
      };
      recorder.start(250);
      const start = performance.now();
      await new Promise<void>(resolve => {
        const loop = async () => {
          const elapsed = Math.min(total, (performance.now()-start)/1000);
          await frame(elapsed);
          audioClips.forEach((c,i) => {
            const el = audioElements[i];
            const shouldPlay = elapsed >= c.start && elapsed < c.start + c.duration;
            el.playbackRate = c.speed ?? 1;
            if (shouldPlay && el.paused) { el.currentTime = Math.max(0, c.trimStart + (elapsed-c.start)*(c.speed ?? 1)); void el.play().catch(() => undefined); }
            if (!shouldPlay && !el.paused) el.pause();
          });
          setExportProgress(Math.round(elapsed/total*100));
          if (elapsed >= total) resolve(); else requestAnimationFrame(() => { void loop(); });
        };
        void loop();
      });
      audioElements.forEach(el => el.pause());
      recorder.stop();
      let blob = await finished;
      if (exportFormat === "mp4" && !blob.type.includes("mp4")) {
        setNotice("Conversion MP4 en cours…");
        blob = await convertToMp4(blob);
      }
      setExported(blob);
      const safeBase = (exportFileBase.trim() || "kelo-studio").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
      setExportName(safeBase + "." + (blob.type.includes("mp4") ? "mp4" : "webm"));
      setNotice("Export terminé. Votre vidéo est prête à être téléchargée ou publiée.");
      setShowExportModal(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "L'export a échoué.");
    } finally {
      stream.getTracks().forEach(t => t.stop());
      audioElements.forEach(el => { el.pause(); el.src = ""; });
      if (audioContext) await audioContext.close().catch(() => undefined);
      setExporting(false);
    }
  }

  function downloadExport() {
    if (!exported) return;
    const url = URL.createObjectURL(exported);
    const a = document.createElement("a"); a.href = url; a.download = exportName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function login() {
    setBusy(true); setError("");
    try {
      const result = await connectToAccount(identifier, accountPassword, authFactorToken);
      setSession(result);
      try {
        const profile = await result.agent.api.app.bsky.actor.getProfile({ actor: result.did });
        setProfileAvatar(profile.data.avatar || "");
      } catch { setProfileAvatar(""); }
      setAccountPassword(""); setAuthFactorToken(""); setShowLogin(false);
      setNotice("Connecté à @" + result.handle + ". Session conservée uniquement en mémoire dans cet onglet.");
    } catch (e) { setError(e instanceof Error ? e.message : "Connexion impossible."); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!session || !exported) return;
    setBusy(true); setError("");
    try {
      const outputHeight = exportResolution === "720p" ? 720 : exportResolution === "4k" ? 2160 : 1080;
      const outputWidth = exportResolution === "720p" ? 1280 : exportResolution === "4k" ? 3840 : 1920;
      const outputRatio = ratio === "9:16" ? { width: outputHeight, height: outputWidth } : { width: outputWidth, height: outputHeight };
      const uri = await publishVideo(session, exported, postText, outputRatio);
      setNotice("Publication envoyée sur votre compte. Référence : " + uri);
    } catch (e) { setError(e instanceof Error ? e.message : "Publication impossible."); }
    finally { setBusy(false); }
  }

  return <div className="studio">
    <header className="topbar">
      <div className="top-left"><a className="brand" href="#" aria-label="Kelo Studio"><span className="brand-mark">K</span><span>kelo<span className="brand-light">studio</span></span></a>
        {session && <div className="profile-bubble" title={"Connecté : @" + session.handle}>{profileAvatar ? <img src={profileAvatar} alt={"Photo de profil de @" + session.handle}/> : <span>{session.handle.slice(0,1).toUpperCase()}</span>}<span className="profile-handle">@{session.handle}</span></div>}
      </div>
      <div className="top-actions">
        <span className="privacy"><span className="privacy-dot"/>{projectReady ? "Sauvegarde locale active" : "Chargement du projet local"}</span>
        <div className="history-actions">
          <button className="button button-outline" title="Annuler (Ctrl+Z)" aria-label="Annuler" disabled={!canUndo} onClick={undo}><Undo2 size={15}/></button>
          <button className="button button-outline" title="Rétablir (Ctrl+Y)" aria-label="Rétablir" disabled={!canRedo} onClick={redo}><Redo2 size={15}/></button>
        </div>
        {session ? <button className="button button-outline" onClick={() => { setSession(null); setProfileAvatar(""); setShowLogin(true); setError(""); }}><LogOut size={15}/> Déconnexion</button> :
          <button className="button button-outline" onClick={() => setShowLogin(true)}><LogIn size={16}/> Connexion</button>}
        <button className="button button-primary" disabled={exporting || !visual.length} onClick={() => setShowExportModal(true)}>{exporting ? <><span className="spinner"/> Export {exportProgress}%</> : <><Download size={16}/> Exporter</>}</button>
      </div>
    </header>

    {showLogin && !session && <div className="login-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setShowLogin(false); }}>
      <section className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title">
        <button className="login-close" aria-label="Fermer" onClick={() => setShowLogin(false)}>×</button>
        <span className="login-logo">K</span>
        <h2 id="login-title">Connexion à Kelo Social</h2>
        <p>Utilisez les mêmes identifiants que sur Kelo Social. Votre session reste uniquement dans cet onglet.</p>
        <form className="login-form" onSubmit={e => { e.preventDefault(); void login(); }}>
          <label>Adresse e-mail ou identifiant AT Protocol<input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="vous@exemple.be ou vous.kelosocial.eu" autoComplete="username" required/></label>
          <label>Mot de passe<input type="password" value={accountPassword} onChange={e => setAccountPassword(e.target.value)} placeholder="Mot de passe de votre compte" autoComplete="current-password" required/></label>
          <label>Code de vérification (si demandé)<input value={authFactorToken} onChange={e => setAuthFactorToken(e.target.value)} placeholder="Code reçu par e-mail" autoComplete="one-time-code"/></label>
          {error && <p className="login-error">{error}</p>}
          <button className="button button-primary full" type="submit" disabled={busy || !identifier || !accountPassword}>{busy ? "Connexion…" : "Se connecter"}</button>
        </form>
        <small>Connexion sécurisée via AT Protocol · Aucun compte Kelo Studio requis</small>
      </section>
    </div>}
    
    {showExportModal && <div className="export-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !exporting) setShowExportModal(false); }}>
      <section className="export-modal" role="dialog" aria-modal="true" aria-labelledby="export-title">
        <button className="login-close" aria-label="Fermer" disabled={exporting} onClick={() => setShowExportModal(false)}>×</button>
        <span className="export-modal-icon"><Download size={22}/></span>
        <h2 id="export-title">Exporter votre vidéo</h2>
        <p>Choisissez les paramètres de rendu. Le traitement s'effectue dans votre navigateur.</p>
        <label>Nom du fichier<input value={exportFileBase} onChange={e => setExportFileBase(e.target.value)} placeholder="kelo-studio"/></label>
        <div className="export-options">
          <label>Résolution<select value={exportResolution} onChange={e => setExportResolution(e.target.value)}><option value="720p">HD · 720p</option><option value="1080p">Full HD · 1080p</option><option value="4k">4K · 2160p</option></select></label>
          <label>Images par seconde<select value={exportFps} onChange={e => setExportFps(Number(e.target.value))}><option value={24}>24 FPS</option><option value={30}>30 FPS</option><option value={60}>60 FPS</option></select></label>
          <label>Format<select value={exportFormat} onChange={e => setExportFormat(e.target.value as "webm" | "mp4")}><option value="mp4">MP4</option><option value="webm">WebM</option></select></label>
        </div>
        {exportResolution === "4k" && <small className="export-warning">Le rendu 4K demande beaucoup de mémoire et dépend des capacités de votre navigateur et de votre appareil.</small>}
        {exporting ? <div className="export-progress"><div><span>Rendu en cours</span><b>{exportProgress}%</b></div><div className="export-progress-track"><i style={{width: exportProgress + "%"}}/></div></div> :
          <div className="export-modal-actions"><button className="button button-outline" onClick={() => setShowExportModal(false)}>Annuler</button><button className="button button-primary" disabled={!visual.length} onClick={() => void exportMovie()}><Download size={15}/> Lancer l'export</button></div>}
      </section>
    </div>}
    <main className="workspace">
      <aside className="media-panel">
        <div className="panel-heading"><span>{activeTool === "media" ? "MÉDIAS" : activeTool === "audio" ? "AUDIO" : activeTool === "text" ? "TEXTE" : activeTool === "transitions" ? "TRANSITIONS" : activeTool === "effects" ? "EFFETS" : "STICKERS"}</span><button className="icon-button" onClick={() => fileInput.current?.click()} title="Importer"><Plus size={18}/></button></div>
        <nav className="studio-tools" aria-label="Outils du studio">
          <button className={activeTool==="media"?"active":""} onClick={()=>setActiveTool("media")}><Film size={16}/> Médias</button>
          <button className={activeTool==="audio"?"active":""} onClick={()=>setActiveTool("audio")}><Music2 size={16}/> Audio</button>
          <button className={activeTool==="text"?"active":""} onClick={()=>setActiveTool("text")}><Type size={16}/> Texte</button>
          <button className={activeTool==="transitions"?"active":""} onClick={()=>setActiveTool("transitions")}><Split size={16}/> Transitions</button>
          <button className={activeTool==="effects"?"active":""} onClick={()=>setActiveTool("effects")}><WandSparkles size={16}/> Effets</button>
          <button className={activeTool==="stickers"?"active":""} onClick={()=>setActiveTool("stickers")}><ImagePlus size={16}/> Stickers</button>
        </nav>
        {(activeTool === "media" || activeTool === "audio") && <>
          <button className="import-card" onClick={() => fileInput.current?.click()}><Upload size={23}/><b>{activeTool === "audio" ? "Importer des sons" : "Importer des médias"}</b><small>{activeTool === "audio" ? "Musique et effets sonores" : "Vidéo, audio et images"}</small></button>
          {activeTool === "audio" && <button className={"voice-record-button "+(recording?"recording":"")} onClick={recording ? stopVoiceRecording : () => void startVoiceRecording()}>{recording ? "■ Arrêter l'enregistrement" : "● Enregistrer avec le micro"}</button>}
          {activeTool === "audio" && <button className="beat-detect-button" disabled={!active || active.kind !== "audio"} onClick={()=>void detectSelectedBeats()}>Détecter les battements du clip sélectionné</button>}
          {activeTool === "media" && <div className="background-presets"><span>Fonds de couleur</span><button onClick={()=>addBackground("black")}>Noir</button><button onClick={()=>addBackground("white")}>Blanc</button><button onClick={()=>addBackground("blue")}>Bleu</button><button onClick={()=>addBackground("violet")}>Dégradé</button></div>}
          <input ref={fileInput} hidden type="file" accept={activeTool === "audio" ? "audio/*" : "video/*,audio/*,image/*"} multiple onChange={e => { if (e.target.files) void importFiles(e.target.files); e.target.value = ""; }}/>
          <div className="media-list">
            {clips.filter(c => activeTool === "audio" ? c.kind === "audio" : c.kind !== "audio").map(c => <button key={c.id} className={"media-item " + (selected===c.id?"is-selected":"")} onClick={() => setSelected(c.id)}>
              <span className={"media-icon "+c.kind}>{c.kind==="video"?<Video size={16}/>:c.kind==="audio"?<Music2 size={16}/>:c.kind==="image"?<ImagePlus size={16}/>:<Type size={16}/>}</span>
              <span className="media-name">{c.name}</span><small>{fmt(c.duration)}</small>
            </button>)}
            {!clips.some(c => activeTool === "audio" ? c.kind === "audio" : c.kind !== "audio") && <div className="empty-media">{activeTool === "audio" ? "Importez une musique ou un effet sonore." : "Vos médias apparaîtront ici."}</div>}
          </div>
        </>}
        {activeTool === "text" && <div className="tool-content"><p>Ajoutez un titre ou un texte personnalisé à votre montage.</p><textarea value={textDraft} onChange={e=>setTextDraft(e.target.value)} aria-label="Texte à ajouter"/><button className="button button-primary full" onClick={()=>addText()}><Plus size={14}/> Ajouter le texte</button><div className="tool-presets"><button onClick={()=>addText("TITRE PRINCIPAL")}>Titre</button><button onClick={()=>addText("Sous-titre")}>Sous-titre</button><button onClick={()=>addText("Votre légende")}>Légende</button></div></div>}
        {activeTool === "transitions" && <div className="tool-content"><p>Sélectionnez un clip vidéo dans la timeline pour appliquer une transition.</p><button className="tool-choice" disabled={!active || (active.kind!=="video" && active.kind!=="image")} onClick={()=>applyTransition("in")}>Fondu entrant <small>0,6 seconde</small></button><button className="tool-choice" disabled={!active || (active.kind!=="video" && active.kind!=="image")} onClick={()=>applyTransition("out")}>Fondu sortant <small>0,6 seconde</small></button><button className="tool-choice" disabled={!active || (active.kind!=="video" && active.kind!=="image")} onClick={()=>applyTransition("crossfade")}>Fondu croisé <small>Clip suivant</small></button></div>}
        {activeTool === "effects" && <div className="tool-content"><p>Appliquez un effet au clip vidéo ou image sélectionné.</p>{(["none","warm","mono","cool","vintage","blur"] as const).map(effect=><button key={effect} className={"tool-choice "+(active?.effect===effect?"selected":"")} disabled={!active || (active.kind!=="video" && active.kind!=="image")} onClick={()=>active && updateClip(active.id,{effect})}>{({none:"Original",warm:"Chaud",mono:"Noir et blanc",cool:"Froid",vintage:"Vintage",blur:"Flou"})[effect]}</button>)}</div>}
        {activeTool === "stickers" && <div className="tool-content"><p>Ajoutez des éléments graphiques sous forme de calques texte.</p><div className="sticker-grid">{["✨","❤️","🔥","⭐","👏","🎉","☀️","💬","▶️","💜","⚡","🌈"].map(sticker=><button key={sticker} onClick={()=>addText(sticker)}>{sticker}</button>)}</div></div>}
        <div className="panel-foot"><span><Film size={14}/> {clips.length} éléments</span><span>Stockage local</span></div>
      </aside>

      <section className="edit-area">
        <div className="preview-toolbar"><div><Clapperboard size={16}/> <b>Aperçu du montage</b></div><div className="preview-tools">
          <select value={ratio} onChange={e => setRatio(e.target.value)} aria-label="Format vidéo"><option value="16:9">16:9 Paysage</option><option value="9:16">9:16 Portrait</option></select>
          <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filtre"><option value="none">Original</option><option value="warm">Chaud</option><option value="mono">Noir et blanc</option><option value="cool">Froid</option></select>
        </div></div>
        <div className="preview-stage">
          <div className={"preview-frame "+(ratio==="9:16"?"portrait":"")}>
            <canvas ref={canvasRef} width={1920} height={1080}/>
            <video ref={previewVideo} playsInline muted hidden/>
            <audio ref={previewAudio} hidden/>
            {active && (active.kind === "video" || active.kind === "image" || active.kind === "text") && <div
              className="canvas-selection"
              onPointerDown={event => {
                const track = active.kind === "video" || active.kind === "image" ? "video" : "text";
                if (trackControls[track].locked) return;
                event.preventDefault();
                const target = event.target as HTMLElement;
                const mode = target.closest(".canvas-resize-handle") ? "resize" : "move";
                event.currentTarget.setPointerCapture(event.pointerId);
                const rect = event.currentTarget.getBoundingClientRect();
                canvasDragRef.current = {
                  id: active.id, startX: event.clientX, startY: event.clientY,
                  originX: active.x ?? 0, originY: active.y ?? 0,
                  originScale: active.scale ?? 1, originFontSize: active.fontSize ?? 68, mode
                };
                beginBatch();
                setAlignmentGuides({ x: false, y: false });
              }}
              onPointerMove={event => {
                const drag = canvasDragRef.current;
                if (!drag) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const dx = (event.clientX - drag.startX) / Math.max(1, rect.width) * 100;
                const dy = (event.clientY - drag.startY) / Math.max(1, rect.height) * 100;
                if (drag.mode === "move") {
                  let x = drag.originX + dx, y = drag.originY + dy;
                  const xAnchor = [-25, 0, 25].sort((a,b)=>Math.abs(a-x)-Math.abs(b-x))[0];
                  const yAnchor = [-25, 0, 25].sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0];
                  const guideX = Math.abs(xAnchor-x) < 1.8, guideY = Math.abs(yAnchor-y) < 1.8;
                  if (guideX) x = xAnchor;
                  if (guideY) y = yAnchor;
                  setAlignmentGuides({ x: guideX, y: guideY });
                  setClips(previous => previous.map(clip => clip.id === drag.id ? { ...clip, x, y } : clip));
                } else {
                  const factor = Math.max(0.1, 1 + (dx + dy) / 100);
                  setClips(previous => previous.map(clip => clip.id !== drag.id ? clip : clip.kind === "text"
                    ? { ...clip, fontSize: Math.max(12, Math.min(300, drag.originFontSize * factor)) }
                    : { ...clip, scale: Math.max(0.1, Math.min(5, drag.originScale * factor)) }));
                }
              }}
              onPointerUp={event => {
                if (canvasDragRef.current) {
                  canvasDragRef.current = null;
                  endBatch();
                  setAlignmentGuides({ x: false, y: false });
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                }
              }}
              onPointerCancel={() => { canvasDragRef.current = null; endBatch(); setAlignmentGuides({ x: false, y: false }); }}
              aria-label="Déplacer ou redimensionner l'élément sélectionné"
            >
              {alignmentGuides.x && <i className="alignment-guide vertical"/>}
              {alignmentGuides.y && <i className="alignment-guide horizontal"/>}
              <span className="canvas-selection-name">{active.name}</span>
              <span className="canvas-resize-handle" aria-label="Redimensionner"/>
            </div>}
            {!currentVisual && <div className="preview-placeholder"><div className="placeholder-logo">K</div><b>Votre création commence ici</b><span>Importez une vidéo ou une image pour commencer.</span></div>}
          </div>
        </div>
        <div className="transport">
          <button className="icon-button play-button" onClick={() => { if (playhead >= duration) setPlayhead(0); setPlaying(v=>!v); }} title={playing?"Pause":"Lecture"}>{playing?<Pause size={19}/>:<Play size={19}/>}</button>
          <span className="timecode">{fmt(playhead)} <i>/</i> {fmt(duration)}</span>
          <input className="scrubber" type="range" min="0" max={Math.max(duration,.1)} step=".01" value={Math.min(playhead,duration)} onChange={e => { setPlaying(false); setPlayhead(Number(e.target.value)); }}/>
          <button className="icon-button" title="Ajouter un texte" onClick={()=>addText()}><Type size={18}/></button>
          <button className="icon-button" title="Couper la séquence sélectionnée" onClick={splitSelected} disabled={!active || active.kind==="text"}><Scissors size={18}/></button>
        </div>
        <section className="timeline">
          <div className="timeline-head"><div><b>Timeline multipiste</b><span>{fmt(duration)} · {clips.length} éléments</span></div><div className="timeline-buttons">
            <button className="button button-small" onClick={() => fileInput.current?.click()}><Plus size={14}/> Média</button>
            <button className="button button-small" onClick={()=>addText()}><Type size={14}/> Texte</button>
            <button className="button button-small" onClick={splitSelected} disabled={!active || active.kind==="text"}><Split size={14}/> Scinder</button>
          </div></div>
          <div className="timeline-scroll">
            <div className="timeline-ruler"><span>PISTE</span><div className="ruler-track" style={{minWidth:`${Math.max(500,duration*45*timelineScale)}px`}}>{Array.from({length:Math.max(5,Math.ceil(duration/5)+1)},(_,i)=><span key={i} style={{left:`${(i*5/Math.max(duration,5))*100}%`}}>{fmt(i*5)}</span>)}</div></div>
            {(["video","audio","text"] as const).map(kind => <div className="track-row" key={kind}>
              <div className="track-label">
                <span className="track-label-name">{kind==="video"?<><Video size={14}/> Vidéo</>:kind==="audio"?<><AudioLines size={14}/> Audio</>:<><Type size={14}/> Texte</>}</span>
                <span className="track-controls">
                  <button title={trackControls[kind].locked ? "Déverrouiller la piste" : "Verrouiller la piste"} onClick={()=>toggleTrackControl(kind,"locked")}>{trackControls[kind].locked?<Lock size={12}/>:<Unlock size={12}/>}</button>
                  <button title={trackControls[kind].hidden ? "Afficher la piste" : "Masquer la piste"} onClick={()=>toggleTrackControl(kind,"hidden")}>{trackControls[kind].hidden?<EyeOff size={12}/>:<Eye size={12}/>}</button>
                  {kind !== "text" && <button title={trackControls[kind].muted ? "Activer le son" : "Couper le son"} onClick={()=>toggleTrackControl(kind,"muted")}>{trackControls[kind].muted?<VolumeX size={12}/>:<Volume2 size={12}/>}</button>}
                </span>
              </div>
              <div className={"track-lane "+(trackControls[kind].hidden?"track-hidden":"")} style={{minWidth:`${Math.max(500,duration*45*timelineScale)}px`}}>
                {kind === "audio" && beatMarkers.map((time,index)=><i key={"beat-"+index} className="beat-marker" style={{left:`${time/Math.max(duration,5)*100}%`}} title={fmt(time)}/>)}
                {clips.filter(c => kind==="video"?c.kind==="video"||c.kind==="image":c.kind===kind).map(c=><div key={c.id} className={"clip "+kind+(selected===c.id?" selected":"")} style={{left:`${c.start/Math.max(duration,5)*100}%`,width:`${Math.max(2,c.duration/Math.max(duration,5)*100)}%`}} onPointerDown={e=>{if(trackControls[kind].locked || (e.target as HTMLElement).closest("button"))return;e.stopPropagation();const laneWidth=e.currentTarget.parentElement?.getBoundingClientRect().width||1;beginBatch();beginBatch();setTimelineDrag({id:c.id,startX:e.clientX,start:c.start,duration:c.duration,trimStart:c.trimStart,laneWidth,timelineDuration:Math.max(duration,5),mode:"move"});setSelected(c.id);}} title={c.name}>
                  <i className="clip-handle left" onPointerDown={e=>{if(trackControls[kind].locked)return;e.stopPropagation();const laneWidth=e.currentTarget.parentElement?.parentElement?.getBoundingClientRect().width||1;beginBatch();setTimelineDrag({id:c.id,startX:e.clientX,start:c.start,duration:c.duration,trimStart:c.trimStart,laneWidth,timelineDuration:Math.max(duration,5),mode:"left"});setSelected(c.id);}}/>
                  <span>{c.kind==="text"?c.text:c.name}</span>
                  <div className="clip-controls"><button onClick={e=>{e.stopPropagation();moveClip(c.id,-1)}} title="Déplacer avant">‹</button><button onClick={e=>{e.stopPropagation();moveClip(c.id,1)}} title="Déplacer après">›</button></div>
                  <i className="clip-handle right" onPointerDown={e=>{e.stopPropagation();const laneWidth=e.currentTarget.parentElement?.parentElement?.getBoundingClientRect().width||1;beginBatch();setTimelineDrag({id:c.id,startX:e.clientX,start:c.start,duration:c.duration,trimStart:c.trimStart,laneWidth,timelineDuration:Math.max(duration,5),mode:"right"});setSelected(c.id);}}/>
                </div>)}
                <button className="playhead-line" style={{left:`${playhead/Math.max(duration,5)*100}%`}} onClick={()=>setPlayhead(playhead)} aria-label="Curseur de lecture"/>
              </div>
            </div>)}
          </div>
          <div className="timeline-footer"><span>Glissez les clips. Tirez leurs bords pour ajuster la durée.</span><div className="timeline-tools"><button className={"timeline-tool "+(snapEnabled?"active":"")} onClick={()=>setSnapEnabled(value=>!value)} title="Activer ou désactiver le magnétisme">⌁ Magnétisme {snapEnabled?"ON":"OFF"}</button><button className="timeline-tool" onClick={()=>setTimelineScale(1)} title="Ajuster la timeline à l'écran">Ajuster</button><label className="timeline-zoom">Zoom <input type="range" min=".5" max="3" step=".1" value={timelineScale} onChange={e=>setTimelineScale(Number(e.target.value))}/></label></div><span>{exportFps} FPS export</span></div>
        </section>
      </section>

      <aside className="properties-panel">
        <div className="panel-heading"><span>PROPRIÉTÉS</span><Settings2 size={16}/></div>
        {active ? <div className="properties-content">
          <div className="property-title"><span className={"media-icon "+active.kind}>{active.kind==="video"?<Video size={17}/>:active.kind==="audio"?<Music2 size={17}/>:active.kind==="image"?<ImagePlus size={17}/>:<Type size={17}/>}</span><b>{active.name}</b></div>
          <label>Position (secondes)<input type="number" min="0" step=".1" value={active.start} onChange={e=>updateClip(active.id,{start:Math.max(0,Number(e.target.value))})}/></label>
          <label>Durée (secondes)<input type="number" min=".1" step=".1" value={active.duration} onChange={e=>updateClip(active.id,{duration:Math.max(.1,Number(e.target.value))})}/></label>
          {(active.kind==="video"||active.kind==="audio") && <><label>Début source (s)<input type="number" min="0" step=".1" value={active.trimStart} onChange={e=>{const value=Math.max(0,Number(e.target.value));updateClip(active.id,{trimStart:value,duration:Math.max(.1,active.trimEnd-value)});}}/></label><label>Fin source (s)<input type="number" min=".1" step=".1" value={active.trimEnd} onChange={e=>{const value=Math.max(active.trimStart+.1,Number(e.target.value));updateClip(active.id,{trimEnd:value,duration:Math.max(.1,value-active.trimStart)});}}/></label></>}
          {(active.kind==="audio" || active.kind==="video") && <label>Volume <input type="range" min="0" max="2" step=".05" value={active.volume??1} onChange={e=>updateClip(active.id,{volume:Number(e.target.value)})}/></label>}
          {(active.kind==="video" || active.kind==="image") && <><label>Fondu entrant (s)<input type="number" min="0" max="5" step=".1" value={active.fadeIn??0} onChange={e=>updateClip(active.id,{fadeIn:clamp(Number(e.target.value),0,5)})}/></label><label>Fondu sortant (s)<input type="number" min="0" max="5" step=".1" value={active.fadeOut??0} onChange={e=>updateClip(active.id,{fadeOut:clamp(Number(e.target.value),0,5)})}/></label></>}
          {(active.kind==="video" || active.kind==="image") && <>
            <label>Vitesse · {active.speed ?? 1}×<input type="range" min=".1" max="10" step=".1" value={active.speed ?? 1} onChange={e=>updateClip(active.id,{speed:Number(e.target.value)})}/></label>
            <label>Échelle · {active.scale ?? 1}×<input type="range" min=".25" max="3" step=".05" value={active.scale ?? 1} onChange={e=>updateClip(active.id,{scale:Number(e.target.value)})}/></label>
            <label>Rotation · {active.rotation ?? 0}°<input type="range" min="-180" max="180" step="1" value={active.rotation ?? 0} onChange={e=>updateClip(active.id,{rotation:Number(e.target.value)})}/></label>
            <label>Opacité · {Math.round((active.opacity ?? 1)*100)}%<input type="range" min="0" max="1" step=".01" value={active.opacity ?? 1} onChange={e=>updateClip(active.id,{opacity:Number(e.target.value)})}/></label>
            <label>Position horizontale<input type="range" min="-50" max="50" value={active.x ?? 0} onChange={e=>updateClip(active.id,{x:Number(e.target.value)})}/></label>
            <label>Position verticale<input type="range" min="-50" max="50" value={active.y ?? 0} onChange={e=>updateClip(active.id,{y:Number(e.target.value)})}/></label>
            <label>Animation d'entrée<select value={active.animation ?? "none"} onChange={e=>updateClip(active.id,{animation:e.target.value as Clip["animation"]})}><option value="none">Aucune</option><option value="fade">Fondu</option><option value="pop">Zoom dynamique</option><option value="slide">Glissement</option></select></label>
            <label>Effet visuel<select value={active.effect ?? "none"} onChange={e=>updateClip(active.id,{effect:e.target.value as Clip["effect"]})}><option value="none">Original</option><option value="warm">Chaud</option><option value="mono">Noir et blanc</option><option value="cool">Froid</option><option value="vintage">Vintage</option><option value="blur">Flou</option></select></label>
            <label>Luminosité · {active.brightness ?? 100}%<input type="range" min="0" max="200" value={active.brightness ?? 100} onChange={e=>updateClip(active.id,{brightness:Number(e.target.value)})}/></label>
            <label>Contraste · {active.contrast ?? 100}%<input type="range" min="0" max="200" value={active.contrast ?? 100} onChange={e=>updateClip(active.id,{contrast:Number(e.target.value)})}/></label>
            <label>Saturation · {active.saturation ?? 100}%<input type="range" min="0" max="200" value={active.saturation ?? 100} onChange={e=>updateClip(active.id,{saturation:Number(e.target.value)})}/></label>
            <label>Exposition · {active.exposure ?? 0}<input type="range" min="-2" max="2" step=".1" value={active.exposure ?? 0} onChange={e=>updateClip(active.id,{exposure:Number(e.target.value)})}/></label>
            <label>Température · {active.temperature ?? 0}<input type="range" min="-100" max="100" value={active.temperature ?? 0} onChange={e=>updateClip(active.id,{temperature:Number(e.target.value)})}/></label>
            <div className="flip-controls"><button className="button button-small" onClick={()=>updateClip(active.id,{flipX:!active.flipX})}>{active.flipX?"Miroir horizontal ✓":"Miroir horizontal"}</button><button className="button button-small" onClick={()=>updateClip(active.id,{flipY:!active.flipY})}>{active.flipY?"Miroir vertical ✓":"Miroir vertical"}</button></div>
          </>}
          {(active.kind==="audio" || active.kind==="video") && <label>Vitesse · {active.speed ?? 1}×<input type="range" min=".25" max="3" step=".05" value={active.speed ?? 1} onChange={e=>updateClip(active.id,{speed:Number(e.target.value)})}/></label>}
          {active.kind==="text" && <>
            <label>Texte<textarea value={active.text||""} onChange={e=>updateClip(active.id,{text:e.target.value,name:e.target.value||"Texte"})}/></label>
            <label>Taille du texte · {active.fontSize ?? 68}px<input type="range" min="12" max="220" step="1" value={active.fontSize ?? 68} onChange={e=>updateClip(active.id,{fontSize:Number(e.target.value)})}/></label>
            <label>Police<select value={active.fontFamily || "Inter, Arial, sans-serif"} onChange={e=>updateClip(active.id,{fontFamily:e.target.value})}><option value="Inter, Arial, sans-serif">Inter</option><option value="Arial, sans-serif">Arial</option><option value="Georgia, serif">Georgia</option><option value="Impact, sans-serif">Impact</option><option value="monospace">Monospace</option><option value="cursive">Cursive</option></select></label>
            <label>Graisse<select value={active.fontWeight || "bold"} onChange={e=>updateClip(active.id,{fontWeight:e.target.value})}><option value="400">Normal</option><option value="600">Semi-gras</option><option value="bold">Gras</option><option value="900">Très gras</option></select></label>
            <label>Alignement<select value={active.textAlign || "center"} onChange={e=>updateClip(active.id,{textAlign:e.target.value as CanvasTextAlign})}><option value="left">Gauche</option><option value="center">Centré</option><option value="right">Droite</option></select></label>
            <label>Couleur du texte<input type="color" value={active.color||"#ffffff"} onChange={e=>updateClip(active.id,{color:e.target.value})}/></label>
            <label>Fond du texte<input type="color" value={active.textBackground && active.textBackground!=="transparent" ? active.textBackground : "#202020"} onChange={e=>updateClip(active.id,{textBackground:e.target.value})}/></label>
            <label>Contour · {active.outlineWidth ?? 7}px<input type="range" min="0" max="20" value={active.outlineWidth ?? 7} onChange={e=>updateClip(active.id,{outlineWidth:Number(e.target.value)})}/></label>
            <label>Couleur du contour<input type="color" value={active.outlineColor || "#000000"} onChange={e=>updateClip(active.id,{outlineColor:e.target.value})}/></label>
            <label>Animation<select value={active.animation || "none"} onChange={e=>updateClip(active.id,{animation:e.target.value as Clip["animation"]})}><option value="none">Aucune</option><option value="fade">Fondu</option><option value="pop">Apparition zoom</option><option value="slide">Glissement</option></select></label>
            <label className="property-checkbox">Ombre portée<input type="checkbox" checked={!!active.shadow} onChange={e=>updateClip(active.id,{shadow:e.target.checked})}/></label>
            <label>Opacité · {Math.round((active.opacity ?? 1)*100)}%<input type="range" min="0" max="1" step=".01" value={active.opacity ?? 1} onChange={e=>updateClip(active.id,{opacity:Number(e.target.value)})}/></label>
            <label>Position horizontale<input type="range" min="-50" max="50" value={active.x ?? 0} onChange={e=>updateClip(active.id,{x:Number(e.target.value)})}/></label>
            <label>Position verticale<input type="range" min="-50" max="50" value={active.y ?? 0} onChange={e=>updateClip(active.id,{y:Number(e.target.value)})}/></label>
          </>}
          <button className="button button-danger full" onClick={()=>removeClip(active.id)}><Trash2 size={15}/> Supprimer cet élément</button>
        </div> : <div className="properties-empty"><WandSparkles size={24}/><b>Aucun élément sélectionné</b><span>Sélectionnez un clip dans la timeline pour modifier ses propriétés.</span></div>}
        <div className="properties-bottom"><label>Volume aperçu <input type="range" min="0" max="1" step=".05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label><label>Zoom image <input type="range" min="1" max="2.5" step=".05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label></div>
      </aside>
    </main>

    <footer className="bottom-bar">
      <div className="status-message">{error ? <span className="error-text">{error}</span> : notice || "Prêt — vos médias ne quittent pas votre appareil pendant le montage."}</div>
      <div className="bottom-actions">
        {exported && <button className="button button-outline" onClick={downloadExport}><Download size={15}/> Télécharger la vidéo</button>}
        {exported && <button className="button button-primary" disabled={!session||busy} onClick={()=>void publish()}><Upload size={15}/> {busy?"Publication…":"Publier sur Kelo Social"}</button>}
      </div>
    </footer>
    {exported && <div className="publish-drawer">
      <div className="publish-info"><Check size={18}/><div><b>Votre vidéo est prête</b><span>{(exported.size/1024/1024).toFixed(1)} Mo · WebM</span></div></div>
      <textarea value={postText} onChange={e=>setPostText(e.target.value)} placeholder="Ajouter un texte à votre publication…"/>
      {!session && <button className="button button-outline full" onClick={()=>setShowLogin(true)}><LogIn size={15}/> Connecter mon compte pour publier</button>}
    </div>}
  </div>;
}