import { useRef, useState } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { Clapperboard } from "lucide-react";
import type { Clip, TrackControlState } from "../../state/projectModel";

type Props = {
  active: Clip | null;
  currentVisual: Clip | null;
  ratio: string;
  setRatio: (value: string) => void;
  filter: string;
  setFilter: (value: string) => void;
  canvasRef: RefObject<HTMLCanvasElement>;
  previewVideoRef: RefObject<HTMLVideoElement>;
  previewAudioRef: RefObject<HTMLAudioElement>;
  trackControls: TrackControlState;
  setClips: Dispatch<SetStateAction<Clip[]>>;
  beginBatch: () => void;
  endBatch: () => void;
};

type CanvasDrag = { id: string; startX: number; startY: number; originX: number; originY: number; originScale: number; originFontSize: number; mode: "move" | "resize" };

export function StudioPreviewStage(props: Props) {
  const { active, currentVisual, ratio, setRatio, filter, setFilter, canvasRef, previewVideoRef, previewAudioRef, trackControls, setClips, beginBatch, endBatch } = props;
  const canvasDragRef = useRef<CanvasDrag | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState({ x: false, y: false });
  return <>
    <div className="preview-toolbar"><div><Clapperboard size={16}/> <b>Aperçu du montage</b></div><div className="preview-tools">
      <select value={ratio} onChange={event => setRatio(event.target.value)} aria-label="Format vidéo"><option value="16:9">16:9 Paysage</option><option value="9:16">9:16 Portrait</option></select>
      <select value={filter} onChange={event => setFilter(event.target.value)} aria-label="Filtre"><option value="none">Original</option><option value="warm">Chaud</option><option value="mono">Noir et blanc</option><option value="cool">Froid</option></select>
    </div></div>
    <div className="preview-stage">
      <div className={"preview-frame "+(ratio==="9:16"?"portrait":"")}>
        <canvas ref={canvasRef} width={1920} height={1080}/>
        <video ref={previewVideoRef} playsInline muted hidden/>
        <audio ref={previewAudioRef} hidden/>
        {active && (active.kind === "video" || active.kind === "image" || active.kind === "text") && <div
          className="canvas-selection"
          onPointerDown={event => {
            const track = active.kind === "video" || active.kind === "image" ? "video" : "text";
            if (trackControls[track].locked) return;
            event.preventDefault();
            const target = event.target as HTMLElement;
            const mode = target.closest(".canvas-resize-handle") ? "resize" : "move";
            event.currentTarget.setPointerCapture(event.pointerId);
            canvasDragRef.current = { id: active.id, startX: event.clientX, startY: event.clientY, originX: active.x ?? 0, originY: active.y ?? 0, originScale: active.scale ?? 1, originFontSize: active.fontSize ?? 68, mode };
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
  </>;
}
