import { ImagePlus, Music2, Settings2, Trash2, Type, Video, WandSparkles } from "lucide-react";
import type { Clip } from "../../state/projectModel";

type Props = {
  active: Clip | null;
  updateClip: (id: string, patch: Partial<Clip>) => void;
  removeClip: (id: string) => void;
  volume: number;
  setVolume: (value: number) => void;
  zoom: number;
  setZoom: (value: number) => void;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function PropertiesPanel({ active, updateClip, removeClip, volume, setVolume, zoom, setZoom }: Props) {
  return <aside className="properties-panel">
    <div className="panel-heading"><span>PROPRIÉTÉS</span><Settings2 size={16}/></div>
    {active ? <div className="properties-content">
      <div className="property-title"><span className={"media-icon "+active.kind}>{active.kind==="video"?<Video size={17}/>:active.kind==="audio"?<Music2 size={17}/>:active.kind==="image"?<ImagePlus size={17}/>:<Type size={17}/>}</span><b>{active.name}</b></div>
      <label>Position (secondes)<input type="number" min="0" step=".1" value={active.start} onChange={e=>updateClip(active.id,{start:Math.max(0,Number(e.target.value))})}/></label>
      <label>Durée (secondes)<input type="number" min=".1" step=".1" value={active.duration} onChange={e=>updateClip(active.id,{duration:Math.max(.1,Number(e.target.value))})}/></label>
      {(active.kind==="video"||active.kind==="audio") && <><label>Début source (s)<input type="number" min="0" step=".1" value={active.trimStart} onChange={e=>{const value=Math.max(0,Number(e.target.value));updateClip(active.id,{trimStart:value,duration:Math.max(.1,active.trimEnd-value)});}}/></label><label>Fin source (s)<input type="number" min=".1" step=".1" value={active.trimEnd} onChange={e=>{const value=Math.max(active.trimStart+.1,Number(e.target.value));updateClip(active.id,{trimEnd:value,duration:Math.max(.1,value-active.trimStart)});}}/></label></>}
      {(active.kind==="audio" || active.kind==="video") && <label>Volume <input type="range" min="0" max="2" step=".05" value={active.volume??1} onChange={e=>updateClip(active.id,{volume:Number(e.target.value)})}/></label>}
      {active.kind==="audio" && <>
        <label>Fondu entrant · {active.fadeIn ?? 0}s<input type="range" min="0" max="5" step=".1" value={active.fadeIn ?? 0} onChange={e=>updateClip(active.id,{fadeIn:Number(e.target.value)})}/></label>
        <label>Fondu sortant · {active.fadeOut ?? 0}s<input type="range" min="0" max="5" step=".1" value={active.fadeOut ?? 0} onChange={e=>updateClip(active.id,{fadeOut:Number(e.target.value)})}/></label>
      </>}
      {(active.kind==="video" || active.kind==="image") && <>
        <label>Fondu entrant (s)<input type="number" min="0" max="5" step=".1" value={active.fadeIn??0} onChange={e=>updateClip(active.id,{fadeIn:clamp(Number(e.target.value),0,5)})}/></label>
        <label>Fondu sortant (s)<input type="number" min="0" max="5" step=".1" value={active.fadeOut??0} onChange={e=>updateClip(active.id,{fadeOut:clamp(Number(e.target.value),0,5)})}/></label>
        <label>Vitesse · {active.speed ?? 1}×<input type="range" min=".1" max="10" step=".1" value={active.speed ?? 1} onChange={e=>updateClip(active.id,{speed:Number(e.target.value)})}/></label>
        <label>Échelle · {active.scale ?? 1}×<input type="range" min=".25" max="3" step=".05" value={active.scale ?? 1} onChange={e=>updateClip(active.id,{scale:Number(e.target.value)})}/></label>
        <label>Rotation · {active.rotation ?? 0}°<input type="range" min="-180" max="180" step="1" value={active.rotation ?? 0} onChange={e=>updateClip(active.id,{rotation:Number(e.target.value)})}/></label>
        <label>Recadrage horizontal · {active.cropX ?? 0}%<input type="range" min="0" max="80" value={active.cropX ?? 0} onChange={e=>updateClip(active.id,{cropX:Number(e.target.value),cropWidth:Math.min(active.cropWidth ?? 100,100-Number(e.target.value))})}/></label>
        <label>Recadrage vertical · {active.cropY ?? 0}%<input type="range" min="0" max="80" value={active.cropY ?? 0} onChange={e=>updateClip(active.id,{cropY:Number(e.target.value),cropHeight:Math.min(active.cropHeight ?? 100,100-Number(e.target.value))})}/></label>
        <label>Largeur du recadrage · {active.cropWidth ?? 100}%<input type="range" min="20" max={100-(active.cropX ?? 0)} value={active.cropWidth ?? 100} onChange={e=>updateClip(active.id,{cropWidth:Number(e.target.value)})}/></label>
        <label>Hauteur du recadrage · {active.cropHeight ?? 100}%<input type="range" min="20" max={100-(active.cropY ?? 0)} value={active.cropHeight ?? 100} onChange={e=>updateClip(active.id,{cropHeight:Number(e.target.value)})}/></label>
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
        <div className="property-subheading">Recadrage</div>
        <label>Décalage horizontal · {active.cropX ?? 0}%<input type="range" min="0" max="90" value={active.cropX ?? 0} onChange={e=>updateClip(active.id,{cropX:Number(e.target.value),cropWidth:Math.min(active.cropWidth ?? 100,100-Number(e.target.value))})}/></label>
        <label>Décalage vertical · {active.cropY ?? 0}%<input type="range" min="0" max="90" value={active.cropY ?? 0} onChange={e=>updateClip(active.id,{cropY:Number(e.target.value),cropHeight:Math.min(active.cropHeight ?? 100,100-Number(e.target.value))})}/></label>
        <label>Largeur du recadrage · {active.cropWidth ?? 100}%<input type="range" min="10" max={100-(active.cropX ?? 0)} value={active.cropWidth ?? 100} onChange={e=>updateClip(active.id,{cropWidth:Number(e.target.value)})}/></label>
        <label>Hauteur du recadrage · {active.cropHeight ?? 100}%<input type="range" min="10" max={100-(active.cropY ?? 0)} value={active.cropHeight ?? 100} onChange={e=>updateClip(active.id,{cropHeight:Number(e.target.value)})}/></label>
        <button className="button button-small" onClick={()=>updateClip(active.id,{cropX:0,cropY:0,cropWidth:100,cropHeight:100})}>Réinitialiser le recadrage</button>
        <div className="flip-controls"><button className="button button-small" onClick={()=>updateClip(active.id,{flipX:!active.flipX})}>{active.flipX?"Miroir horizontal ✓":"Miroir horizontal"}</button><button className="button button-small" onClick={()=>updateClip(active.id,{flipY:!active.flipY})}>{active.flipY?"Miroir vertical ✓":"Miroir vertical"}</button></div>
      </>}
      {(active.kind==="audio" || active.kind==="video") && <label>Vitesse · {active.speed ?? 1}×<input type="range" min=".1" max="10" step=".1" value={active.speed ?? 1} onChange={e=>updateClip(active.id,{speed:Number(e.target.value)})}/></label>}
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
    <div className="properties-bottom"><label>Volume aperçu <input type="range" min="0" max="1" step=".05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label><label>Zoom image <input type="range" min="1" max="2.5" step=".05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label>
    </div>
  </aside>;
}
