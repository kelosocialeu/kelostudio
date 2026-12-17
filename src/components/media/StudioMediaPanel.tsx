import type { Dispatch, RefObject, SetStateAction } from "react";
import { Film, ImagePlus, Music2, Plus, Type, Upload, Video } from "lucide-react";
import { StudioToolNavigation, type StudioTool } from "../layout/StudioToolNavigation";
import type { Clip } from "../../state/projectModel";

type Props = {
  activeTool: StudioTool;
  setActiveTool: (tool: StudioTool) => void;
  fileInput: RefObject<HTMLInputElement>;
  recording: boolean;
  startVoiceRecording: () => void;
  stopVoiceRecording: () => void;
  active: Clip | null;
  detectSelectedBeats: () => void;
  addBackground: (kind: "black" | "white" | "blue" | "violet") => void;
  clips: Clip[];
  importFiles: (files: FileList | File[]) => void;
  selected: string | null;
  setSelected: Dispatch<SetStateAction<string | null>>;
  fmt: (value: number) => string;
  textDraft: string;
  setTextDraft: (value: string) => void;
  addText: (content?: string) => void;
  applyTransition: (kind: "in" | "out" | "crossfade") => void;
  updateClip: (id: string, patch: Partial<Clip>) => void;
};

export function StudioMediaPanel(props: Props) {
  const {
    activeTool, setActiveTool, fileInput, recording, startVoiceRecording,
    stopVoiceRecording, active, detectSelectedBeats, addBackground, clips,
    importFiles, selected, setSelected, fmt, textDraft, setTextDraft,
    addText, applyTransition, updateClip
  } = props;
  return <aside className="media-panel">
    <div className="panel-heading"><span>{activeTool === "media" ? "MÉDIAS" : activeTool === "audio" ? "AUDIO" : activeTool === "text" ? "TEXTE" : activeTool === "transitions" ? "TRANSITIONS" : activeTool === "effects" ? "EFFETS" : "STICKERS"}</span><button className="icon-button" onClick={() => fileInput.current?.click()} title="Importer"><Plus size={18}/></button></div>
    <StudioToolNavigation activeTool={activeTool} onChange={setActiveTool}/>
    {(activeTool === "media" || activeTool === "audio") && <>
      <button className="import-card" onClick={() => fileInput.current?.click()}><Upload size={23}/><b>{activeTool === "audio" ? "Importer des sons" : "Importer des médias"}</b><small>{activeTool === "audio" ? "Musique et effets sonores" : "Vidéo, audio et images"}</small></button>
      {activeTool === "audio" && <button className={"voice-record-button "+(recording?"recording":"")} onClick={recording ? stopVoiceRecording : startVoiceRecording}>{recording ? "■ Arrêter l'enregistrement" : "● Enregistrer avec le micro"}</button>}
      {activeTool === "audio" && <button className="beat-detect-button" disabled={!active || active.kind !== "audio"} onClick={detectSelectedBeats}>Détecter les battements du clip sélectionné</button>}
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
  </aside>;
}
