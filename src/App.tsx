import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines, Check, Clapperboard, Download, Film, ImagePlus,
  LogIn, LogOut, Music2, Pause, Play, Plus, Scissors, Settings2, Split,
  Trash2, Type, Upload, Video, WandSparkles
} from "lucide-react";
import QRCode from "qrcode";
import { connectToAccount, connectWithKeloIdSession, publishVideo, type StudioSession } from "./lib/atproto";

type Kind = "video" | "image" | "audio" | "text";
type Clip = {
  id: string; kind: Kind; name: string; url?: string; file?: File;
  start: number; duration: number; trimStart: number; trimEnd: number;
  text?: string; volume?: number; color?: string; fadeIn?: number; fadeOut?: number;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (n: number) => `${Math.floor(n / 60).toString().padStart(2, "0")}:${Math.floor(n % 60).toString().padStart(2, "0")}`;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export default function App() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exported, setExported] = useState<Blob | null>(null);
  const [exportName, setExportName] = useState("kelo-studio.mp4");
  const [filter, setFilter] = useState("none");
  const [ratio, setRatio] = useState("16:9");
  const [session, setSession] = useState<StudioSession | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [authFactorToken, setAuthFactorToken] = useState("");
  const [loginMode, setLoginMode] = useState<"password" | "qr">("password");
  const [qrImage, setQrImage] = useState("");
  const [qrLoginCode, setQrLoginCode] = useState("");
  const [qrExpiresAt, setQrExpiresAt] = useState(0);
  const qrCancelled = useRef(false);
  const [showLogin, setShowLogin] = useState(false);
  const [postText, setPostText] = useState("");
  const [busy, setBusy] = useState(false);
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

  const duration = useMemo(() => Math.max(0, ...clips.map(c => c.start + c.duration)), [clips]);
  const active = clips.find(c => c.id === selected) ?? null;
  const visual = clips.filter(c => c.kind === "video" || c.kind === "image").sort((a,b) => a.start-b.start);
  const audioClips = clips.filter(c => c.kind === "audio");
  const textClips = clips.filter(c => c.kind === "text");
  const currentVisual = visual.find(c => playhead >= c.start && playhead < c.start + c.duration) ?? null;
  const currentText = textClips.filter(c => playhead >= c.start && playhead < c.start + c.duration);

  useEffect(() => {
    return () => {
      objectUrls.current.forEach(url => URL.revokeObjectURL(url));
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
      const t = currentVisual.trimStart + Math.max(0, playhead - currentVisual.start);
      if (Number.isFinite(t) && Math.abs(video.currentTime - t) > 0.35) {
        try { video.currentTime = t; } catch { /* metadata is not ready */ }
      }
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
    const t = playhead - track.start;
    if (Math.abs(audio.currentTime - t) > 0.4) audio.currentTime = t;
    audio.volume = clamp((track.volume ?? 1) * volume, 0, 1);
    if (playing) void audio.play().catch(() => undefined); else audio.pause();
  }, [audioClips, playhead, playing, volume]);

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
      ctx.globalAlpha = Math.min(alphaIn, alphaOut);
      if (currentVisual.kind === "image" && currentVisual.url) {
        const image = new Image();
        image.onload = () => drawCover(ctx, image, canvas.width, canvas.height, zoom);
        image.src = currentVisual.url;
      } else if (currentVisual.kind === "video" && previewVideo.current && previewVideo.current.readyState >= 2) {
        drawCover(ctx, previewVideo.current, canvas.width, canvas.height, zoom);
      }
      ctx.restore();
    }
    if (filter !== "none") {
      ctx.save(); ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = filter === "warm" ? "rgba(255,145,65,.13)" : filter === "mono" ? "rgba(120,120,120,.2)" : "rgba(50,90,255,.13)";
      ctx.fillRect(0,0,canvas.width,canvas.height); ctx.restore();
    }
    currentText.forEach((clip, i) => {
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "bold 68px Inter, Arial, sans-serif";
      ctx.lineWidth = 7; ctx.strokeStyle = "rgba(0,0,0,.75)";
      ctx.fillStyle = clip.color || "#ffffff";
      const lines = (clip.text || "").split("\n");
      lines.forEach((line, index) => {
        const y = canvas.height * .76 + (index - (lines.length - 1) / 2) * 78 + i * 0;
        ctx.strokeText(line, canvas.width / 2, y); ctx.fillText(line, canvas.width / 2, y);
      });
      ctx.restore();
    });
  }, [currentVisual?.id, currentText.map(c => c.id).join(","), playhead, filter, zoom]);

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
      const clip: Clip = { id: uid(), kind, name: file.name, file, url, start, duration: Math.max(.1, mediaDuration), trimStart: 0, trimEnd: mediaDuration, volume: 1 };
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
    if (target?.url) URL.revokeObjectURL(target.url);
    setClips(prev => prev.filter(c => c.id !== id));
    if (selected === id) setSelected(null);
  }
  function addText() {
    const clip: Clip = { id: uid(), kind: "text", name: textDraft || "Texte", text: textDraft || "Texte", start: playhead, duration: 3, trimStart: 0, trimEnd: 3, color: "#ffffff" };
    setClips(prev => [...prev, clip]); setSelected(clip.id); setExported(null);
  }
  function splitSelected() {
    if (!active || active.kind === "text" || playhead <= active.start + .05 || playhead >= active.start + active.duration - .05) return;
    const leftDuration = playhead - active.start;
    const rightDuration = active.duration - leftDuration;
    const right: Clip = { ...active, id: uid(), name: active.name + " (suite)", start: playhead, duration: rightDuration, trimStart: active.trimStart + leftDuration, trimEnd: active.trimEnd };
    updateClip(active.id, { duration: leftDuration, trimEnd: active.trimStart + leftDuration });
    setClips(prev => [...prev, right]); setSelected(right.id);
  }
  function moveClip(id: string, delta: number) {
    const c = clips.find(x => x.id === id); if (!c) return;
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
    canvas.width = ratio === "9:16" ? 1080 : 1920;
    canvas.height = ratio === "9:16" ? 1920 : 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) { setExporting(false); setError("Impossible de préparer le rendu vidéo."); return; }
    const stream = canvas.captureStream(30);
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
          const gain = audioContext!.createGain(); gain.gain.value = clamp(c.volume ?? 1, 0, 2);
          source.connect(gain).connect(audioDestination!);
          audioElements.push(element);
        });
        audioDestination.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      }
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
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
            const gain = audioContext.createGain(); gain.gain.value = clamp(c.volume ?? 1, 0, 2);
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
            ctx.globalAlpha = Math.min(alphaIn, alphaOut);
            if (c.kind === "video") {
              const v = source as HTMLVideoElement;
              const desired = c.trimStart + time - c.start;
              videoElements.forEach((other, id) => { if (id !== c.id) other.pause(); });
              if (v.paused) {
                if (Math.abs(v.currentTime - desired) > .25) v.currentTime = desired;
                void v.play().catch(() => undefined);
              }
              if (v.readyState >= 2) drawCover(ctx, v, canvas.width, canvas.height, zoom);
            } else drawCover(ctx, source as HTMLImageElement, canvas.width, canvas.height, zoom);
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
          ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "bold 64px Arial";
          ctx.lineWidth = 7; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.fillStyle = c.color || "#fff";
          (c.text || "").split("\n").forEach((line, i, all) => {
            const y = canvas.height * .78 + (i-(all.length-1)/2)*74;
            ctx.strokeText(line,canvas.width/2,y); ctx.fillText(line,canvas.width/2,y);
          }); ctx.restore();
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
            if (shouldPlay && el.paused) { el.currentTime = Math.max(0, c.trimStart + elapsed-c.start); void el.play().catch(() => undefined); }
            if (!shouldPlay && !el.paused) el.pause();
          });
          setExportProgress(Math.round(elapsed/total*100));
          if (elapsed >= total) resolve(); else requestAnimationFrame(() => { void loop(); });
        };
        void loop();
      });
      audioElements.forEach(el => el.pause());
      recorder.stop();
      const blob = await finished;
      setExported(blob);
      setExportName("kelo-studio-" + new Date().toISOString().slice(0,10) + ".webm");
      setNotice("Export terminé. Votre vidéo est prête à être téléchargée ou publiée.");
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
    const a = document.createElement("a"); a.href = url; a.download = exportName.replace(/\.mp4$/i, ".webm"); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function login() {
    setBusy(true); setError("");
    try {
      const result = await connectToAccount(identifier, accountPassword, authFactorToken);
      setSession(result); setAccountPassword(""); setAuthFactorToken(""); setShowLogin(false);
      setNotice("Connecté à @" + result.handle + ". Session conservée uniquement en mémoire dans cet onglet.");
    } catch (e) { setError(e instanceof Error ? e.message : "Connexion impossible."); }
    finally { setBusy(false); }
  }
  async function startKeloIdLogin() {
    setBusy(true); setError(""); qrCancelled.current = false; setQrImage(""); setQrLoginCode("");
    try {
      const createdResponse = await fetch("https://kelosocial.eu/api/kelo-id/login/qr/create", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const created = await createdResponse.json();
      if (!createdResponse.ok || !created.id || !created.clientState || !created.qrPayload) throw new Error(created.error || "Impossible de créer le QR Kelo ID.");
      const image = await QRCode.toDataURL(String(created.qrPayload), { width: 240, margin: 2, color: { dark: "#111111", light: "#ffffff" } });
      setQrImage(image); setQrLoginCode(String(created.loginCode || "")); setQrExpiresAt(Number(new Date(created.expiresAt || Date.now() + 120000)));
      setNotice("Scannez ce QR avec l’application Kelo ID.");
      const expires = Number(new Date(created.expiresAt || Date.now() + 120000));
      while (!qrCancelled.current && Date.now() < expires) {
        await new Promise(resolve => window.setTimeout(resolve, 2000));
        if (qrCancelled.current) break;
        const url = new URL("https://kelosocial.eu/api/kelo-id/login/qr/status");
        url.searchParams.set("id", String(created.id)); url.searchParams.set("clientState", String(created.clientState));
        const response = await fetch(url, { cache: "no-store" });
        const status = await response.json();
        if (!response.ok) throw new Error(status.error || "Vérification Kelo ID impossible.");
        if (status.status === "approved") {
          const nextSession = await connectWithKeloIdSession(status.session);
          if (!qrCancelled.current) {
            setSession(nextSession); setShowLogin(false); setQrImage(""); setQrLoginCode("");
            setNotice("Connexion Kelo ID réussie : @" + nextSession.handle + ".");
          }
          return;
        }
        if (status.status === "expired" || status.status === "rejected" || status.status === "cancelled") throw new Error("La demande Kelo ID a expiré ou a été refusée.");
      }
      if (!qrCancelled.current) setError("Le QR Kelo ID a expiré. Créez une nouvelle demande.");
    } catch (e) { if (!qrCancelled.current) setError(e instanceof Error ? e.message : "Connexion Kelo ID impossible."); }
    finally { if (!qrCancelled.current) setBusy(false); }
  }
  function cancelKeloIdLogin() {
    qrCancelled.current = true; setQrImage(""); setQrLoginCode(""); setBusy(false);
  }
  async function publish() {
    if (!session || !exported) return;
    setBusy(true); setError("");
    try {
      const uri = await publishVideo(session, exported, postText, ratio === "9:16" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 });
      setNotice("Publication envoyée sur votre compte. Référence : " + uri);
    } catch (e) { setError(e instanceof Error ? e.message : "Publication impossible."); }
    finally { setBusy(false); }
  }

  return <div className="studio">
    <header className="topbar">
      <a className="brand" href="#" aria-label="Kelo Studio"><span className="brand-mark">K</span><span>kelo<span className="brand-light">studio</span></span></a>
      <div className="top-actions">
        <span className="privacy"><span className="privacy-dot"/> Montage local · sans base de données</span>
        {session ? <button className="account-chip" onClick={() => { qrCancelled.current = true; setSession(null); }}><Check size={15}/> @{session.handle}<LogOut size={15}/></button> :
          <button className="button button-outline" onClick={() => setShowLogin(v => !v)}><LogIn size={16}/> Connexion AT Protocol</button>}
        <button className="button button-primary" disabled={exporting || !visual.length} onClick={() => void exportMovie()}>{exporting ? <><span className="spinner"/> Export {exportProgress}%</> : <><Download size={16}/> Exporter</>}</button>
      </div>
    </header>

    {showLogin && <section className="login-panel login-panel-expanded">
      <div className="login-intro"><b>Connexion à Kelo Social</b><p>Connectez-vous avec les mêmes identifiants que sur Kelo Social. Votre session reste dans cet onglet et n'est pas enregistrée par Kelo Studio.</p>
        <div className="login-mode"><button className={loginMode === "password" ? "active" : ""} onClick={() => { cancelKeloIdLogin(); setLoginMode("password"); }}>E-mail / identifiant</button><button className={loginMode === "qr" ? "active" : ""} onClick={() => setLoginMode("qr")}>Kelo ID · QR</button></div>
      </div>
      {loginMode === "password" ? <>
        <label>Adresse e-mail ou identifiant AT Protocol<input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="vous@exemple.be ou vous.kelosocial.eu" autoComplete="username"/></label>
        <label>Mot de passe<input type="password" value={accountPassword} onChange={e => setAccountPassword(e.target.value)} placeholder="Mot de passe de votre compte" autoComplete="current-password"/></label>
        <label>Code de vérification (si demandé)<input value={authFactorToken} onChange={e => setAuthFactorToken(e.target.value)} placeholder="Code reçu par e-mail"/></label>
        <div className="login-actions"><button className="button button-primary" disabled={busy || !identifier || !accountPassword} onClick={() => void login()}>{busy ? "Connexion…" : "Se connecter"}</button><button className="button button-ghost" onClick={() => setShowLogin(false)}>Annuler</button></div>
      </> : <div className="kelo-qr-login">
        {!qrImage ? <><p>Scannez le QR avec votre application Kelo ID pour vous connecter à votre compte Kelo Social.</p><button className="button button-primary" disabled={busy} onClick={() => void startKeloIdLogin()}>{busy ? "Création du QR…" : "Générer mon QR Kelo ID"}</button></> :
          <><img src={qrImage} alt="QR de connexion Kelo ID"/><b>Scannez avec Kelo ID</b><span>Vous pouvez aussi saisir ce code dans l'application :</span><strong>{qrLoginCode}</strong><small>En attente de confirmation…</small><button className="button button-ghost" onClick={cancelKeloIdLogin}>Annuler</button></>}
      </div>}
    </section>}

    <main className="workspace">
      <aside className="media-panel">
        <div className="panel-heading"><span>MÉDIATHÈQUE</span><button className="icon-button" onClick={() => fileInput.current?.click()} title="Importer"><Plus size={18}/></button></div>
        <button className="import-card" onClick={() => fileInput.current?.click()}><Upload size={23}/><b>Importer des médias</b><small>Vidéo, audio et images</small></button>
        <input ref={fileInput} hidden type="file" accept="video/*,audio/*,image/*" multiple onChange={e => { if (e.target.files) void importFiles(e.target.files); e.target.value = ""; }}/>
        <div className="media-list">
          {clips.map(c => <button key={c.id} className={"media-item " + (selected===c.id?"is-selected":"")} onClick={() => setSelected(c.id)}>
            <span className={"media-icon "+c.kind}>{c.kind==="video"?<Video size={16}/>:c.kind==="audio"?<Music2 size={16}/>:c.kind==="image"?<ImagePlus size={16}/>:<Type size={16}/>}</span>
            <span className="media-name">{c.name}</span><small>{fmt(c.duration)}</small>
          </button>)}
          {!clips.length && <div className="empty-media">Vos médias apparaîtront ici.</div>}
        </div>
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
            {!currentVisual && <div className="preview-placeholder"><div className="placeholder-logo">K</div><b>Votre création commence ici</b><span>Importez une vidéo ou une image pour commencer.</span></div>}
          </div>
        </div>
        <div className="transport">
          <button className="icon-button play-button" onClick={() => { if (playhead >= duration) setPlayhead(0); setPlaying(v=>!v); }} title={playing?"Pause":"Lecture"}>{playing?<Pause size={19}/>:<Play size={19}/>}</button>
          <span className="timecode">{fmt(playhead)} <i>/</i> {fmt(duration)}</span>
          <input className="scrubber" type="range" min="0" max={Math.max(duration,.1)} step=".01" value={Math.min(playhead,duration)} onChange={e => { setPlaying(false); setPlayhead(Number(e.target.value)); }}/>
          <button className="icon-button" title="Ajouter un texte" onClick={addText}><Type size={18}/></button>
          <button className="icon-button" title="Couper la séquence sélectionnée" onClick={splitSelected} disabled={!active || active.kind==="text"}><Scissors size={18}/></button>
        </div>
        <section className="timeline">
          <div className="timeline-head"><div><b>Timeline multipiste</b><span>{fmt(duration)} · {clips.length} éléments</span></div><div className="timeline-buttons">
            <button className="button button-small" onClick={() => fileInput.current?.click()}><Plus size={14}/> Média</button>
            <button className="button button-small" onClick={addText}><Type size={14}/> Texte</button>
            <button className="button button-small" onClick={splitSelected} disabled={!active || active.kind==="text"}><Split size={14}/> Scinder</button>
          </div></div>
          <div className="timeline-scroll">
            <div className="timeline-ruler"><span>PISTE</span><div className="ruler-track">{Array.from({length:Math.max(5,Math.ceil(duration/5)+1)},(_,i)=><span key={i} style={{left:`${(i*5/Math.max(duration,5))*100}%`}}>{fmt(i*5)}</span>)}</div></div>
            {(["video","audio","text"] as const).map(kind => <div className="track-row" key={kind}>
              <div className="track-label">{kind==="video"?<><Video size={14}/> Vidéo</>:kind==="audio"?<><AudioLines size={14}/> Audio</>:<><Type size={14}/> Texte</>}</div>
              <div className="track-lane">
                {clips.filter(c => kind==="video"?c.kind==="video"||c.kind==="image":c.kind===kind).map(c=><div key={c.id} className={"clip "+kind+(selected===c.id?" selected":"")} style={{left:`${c.start/Math.max(duration,5)*100}%`,width:`${Math.max(2,c.duration/Math.max(duration,5)*100)}%`}} onClick={()=>setSelected(c.id)} title={c.name}>
                  <span>{c.kind==="text"?c.text:c.name}</span>
                  <div className="clip-controls"><button onClick={e=>{e.stopPropagation();moveClip(c.id,-1)}} title="Déplacer avant">‹</button><button onClick={e=>{e.stopPropagation();moveClip(c.id,1)}} title="Déplacer après">›</button></div>
                </div>)}
                <button className="playhead-line" style={{left:`${playhead/Math.max(duration,5)*100}%`}} onClick={()=>setPlayhead(playhead)} aria-label="Curseur de lecture"/>
              </div>
            </div>)}
          </div>
          <div className="timeline-footer"><span>Glissez votre lecture avec la barre au-dessus. Sélectionnez un clip pour régler ses propriétés.</span><span>30 FPS · rendu navigateur</span></div>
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
          {active.kind==="text" && <><label>Texte<textarea value={active.text||""} onChange={e=>updateClip(active.id,{text:e.target.value,name:e.target.value||"Texte"})}/></label><label>Couleur<input type="color" value={active.color||"#ffffff"} onChange={e=>updateClip(active.id,{color:e.target.value})}/></label></>}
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