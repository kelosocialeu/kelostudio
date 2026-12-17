import type { Dispatch, RefObject, SetStateAction } from "react";
import { AudioLines, Eye, EyeOff, Film, Lock, Music2, Plus, Scissors, Split, Type, Unlock, Video, Volume2, VolumeX } from "lucide-react";
import type { Clip, TimelineDrag, TrackControlState, TrackKind } from "../../state/projectModel";

type Props = {
  clips: Clip[];
  duration: number;
  timelineScale: number;
  setTimelineScale: (value: number) => void;
  snapEnabled: boolean;
  setSnapEnabled: Dispatch<SetStateAction<boolean>>;
  exportFps: number;
  fileInput: RefObject<HTMLInputElement>;
  addText: () => void;
  splitSelected: () => void;
  active: Clip | null;
  selected: string | null;
  setSelected: Dispatch<SetStateAction<string | null>>;
  trackControls: TrackControlState;
  toggleTrackControl: (kind: TrackKind, key: "locked" | "hidden" | "muted") => void;
  playhead: number;
  setPlayhead: (value: number) => void;
  beatMarkers: number[];
  setTimelineDrag: Dispatch<SetStateAction<TimelineDrag | null>>;
  beginBatch: () => void;
  moveClip: (id: string, delta: number) => void;
  fmt: (value: number) => string;
};

export function TimelinePanel(props: Props) {
  const {
    clips, duration, timelineScale, setTimelineScale, snapEnabled, setSnapEnabled,
    exportFps, fileInput, addText, splitSelected, active, selected, setSelected,
    trackControls, toggleTrackControl, playhead, setPlayhead, beatMarkers,
    setTimelineDrag, beginBatch, moveClip, fmt
  } = props;
  const kinds: TrackKind[] = ["video", "audio", "text"];
  return <section className="timeline">
    <div className="timeline-head"><div><b>Timeline multipiste</b><span>{fmt(duration)} · {clips.length} éléments</span></div><div className="timeline-buttons">
      <button className="button button-small" onClick={() => fileInput.current?.click()}><Plus size={14}/> Média</button>
      <button className="button button-small" onClick={addText}><Type size={14}/> Texte</button>
      <button className="button button-small" onClick={splitSelected} disabled={!active || active.kind==="text"}><Split size={14}/> Scinder</button>
    </div></div>
    <div className="timeline-scroll">
      <div className="timeline-ruler"><span>PISTE</span><div className="ruler-track" style={{minWidth:`${Math.max(500,duration*45*timelineScale)}px`}}>{Array.from({length:Math.max(5,Math.ceil(duration/5)+1)},(_,i)=><span key={i} style={{left:`${(i*5/Math.max(duration,5))*100}%`}}>{fmt(i*5)}</span>)}</div></div>
      {kinds.map(kind => <div className="track-row" key={kind}>
        <div className="track-label">
          <span className="track-label-name">{kind==="video"?<><Video size={14}/> Vidéo</>:kind==="audio"?<><AudioLines size={14}/> Audio</>:<><Type size={14}/> Texte</>}</span>
          <span className="track-controls">
            <button title={trackControls[kind].locked ? "Déverrouiller la piste" : "Verrouiller la piste"} onClick={()=>toggleTrackControl(kind,"locked")}>{trackControls[kind].locked?<Lock size={12}/>:<Unlock size={12}/>}</button>
            <button title={trackControls[kind].hidden ? "Afficher la piste" : "Masquer la piste"} onClick={()=>toggleTrackControl(kind,"hidden")}>{trackControls[kind].hidden?<EyeOff size={12}/>:<Eye size={12}/>}</button>
            {kind !== "text" && <button title={trackControls[kind].muted ? "Activer le son" : "Couper le son"} onClick={()=>toggleTrackControl(kind,"muted")}>{trackControls[kind].muted?<VolumeX size={12}/>:<Volume2 size={12}/>}</button>}
          </span>
        </div>
        <div className={"track-lane "+(trackControls[kind].hidden?"track-hidden":"")} style={{minWidth:`${Math.max(500,duration*45*timelineScale)}px`}}
          onPointerDown={event=>{if((event.target as HTMLElement).closest(".clip"))return;const rect=event.currentTarget.getBoundingClientRect();setPlayhead(Math.max(0,Math.min(duration,(event.clientX-rect.left)/Math.max(1,rect.width)*Math.max(duration,5))));}}>
          {kind === "audio" && beatMarkers.map((time,index)=><i key={"beat-"+index} className="beat-marker" style={{left:`${time/Math.max(duration,5)*100}%`}} title={fmt(time)}/>)}
          {clips.filter(clip => kind==="video"?clip.kind==="video"||clip.kind==="image":clip.kind===kind).map(clip=><div key={clip.id} className={"clip "+kind+(selected===clip.id?" selected":"")} style={{left:`${clip.start/Math.max(duration,5)*100}%`,width:`${Math.max(2,clip.duration/Math.max(duration,5)*100)}%`}} onPointerDown={event=>{if(trackControls[kind].locked || (event.target as HTMLElement).closest("button"))return;event.stopPropagation();const laneWidth=event.currentTarget.parentElement?.getBoundingClientRect().width||1;beginBatch();setTimelineDrag({id:clip.id,startX:event.clientX,start:clip.start,duration:clip.duration,trimStart:clip.trimStart,laneWidth,timelineDuration:Math.max(duration,5),mode:"move"});setSelected(clip.id);}} title={clip.name}>
            <i className="clip-handle left" onPointerDown={event=>{if(trackControls[kind].locked)return;event.stopPropagation();const laneWidth=event.currentTarget.parentElement?.parentElement?.getBoundingClientRect().width||1;beginBatch();setTimelineDrag({id:clip.id,startX:event.clientX,start:clip.start,duration:clip.duration,trimStart:clip.trimStart,laneWidth,timelineDuration:Math.max(duration,5),mode:"left"});setSelected(clip.id);}}/>
            <span>{clip.kind==="text"?clip.text:clip.name}</span>
            <div className="clip-controls"><button onClick={event=>{event.stopPropagation();moveClip(clip.id,-1)}} title="Déplacer avant">‹</button><button onClick={event=>{event.stopPropagation();moveClip(clip.id,1)}} title="Déplacer après">›</button></div>
            <i className="clip-handle right" onPointerDown={event=>{if(trackControls[kind].locked)return;event.stopPropagation();const laneWidth=event.currentTarget.parentElement?.parentElement?.getBoundingClientRect().width||1;beginBatch();setTimelineDrag({id:clip.id,startX:event.clientX,start:clip.start,duration:clip.duration,trimStart:clip.trimStart,laneWidth,timelineDuration:Math.max(duration,5),mode:"right"});setSelected(clip.id);}}/>
          </div>)}
          <button className="playhead-line" style={{left:`${playhead/Math.max(duration,5)*100}%`}} onClick={()=>setPlayhead(playhead)} aria-label="Curseur de lecture"/>
        </div>
      </div>)}
    </div>
    <div className="timeline-footer"><span>Glissez les clips. Tirez leurs bords pour ajuster la durée.</span><div className="timeline-tools"><button className={"timeline-tool "+(snapEnabled?"active":"")} onClick={()=>setSnapEnabled(value=>!value)} title="Activer ou désactiver le magnétisme">⌁ Magnétisme {snapEnabled?"ON":"OFF"}</button><button className="timeline-tool" onClick={()=>setTimelineScale(1)} title="Ajuster la timeline à l'écran">Ajuster</button><label className="timeline-zoom">Zoom <input type="range" min=".5" max="3" step=".1" value={timelineScale} onChange={event=>setTimelineScale(Number(event.target.value))}/></label></div><span>{exportFps} FPS export</span></div>
  </section>;
}
