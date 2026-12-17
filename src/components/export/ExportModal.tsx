import { Download } from "lucide-react";

type ExportFormat = "webm" | "mp4";

type Props = {
  open: boolean;
  exporting: boolean;
  progress: number;
  fileBase: string;
  setFileBase: (value: string) => void;
  resolution: string;
  setResolution: (value: string) => void;
  fps: number;
  setFps: (value: number) => void;
  format: ExportFormat;
  setFormat: (value: ExportFormat) => void;
  hasVisual: boolean;
  onClose: () => void;
  onExport: () => void;
};

export function ExportModal(props: Props) {
  if (!props.open) return null;
  return <div className="export-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !props.exporting) props.onClose(); }}>
    <section className="export-modal" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <button className="login-close" aria-label="Fermer" disabled={props.exporting} onClick={props.onClose}>×</button>
      <span className="export-modal-icon"><Download size={22}/></span>
      <h2 id="export-title">Exporter votre vidéo</h2>
      <p>Choisissez les paramètres de rendu. Le traitement s'effectue dans votre navigateur.</p>
      <label>Nom du fichier<input value={props.fileBase} onChange={event => props.setFileBase(event.target.value)} placeholder="kelo-studio"/></label>
      <div className="export-options">
        <label>Résolution<select value={props.resolution} onChange={event => props.setResolution(event.target.value)}><option value="720p">HD · 720p</option><option value="1080p">Full HD · 1080p</option><option value="4k">4K · 2160p</option></select></label>
        <label>Images par seconde<select value={props.fps} onChange={event => props.setFps(Number(event.target.value))}><option value={24}>24 FPS</option><option value={30}>30 FPS</option><option value={60}>60 FPS</option></select></label>
        <label>Format<select value={props.format} onChange={event => props.setFormat(event.target.value as ExportFormat)}><option value="mp4">MP4</option><option value="webm">WebM</option></select></label>
      </div>
      {props.resolution === "4k" && <small className="export-warning">Le rendu 4K demande beaucoup de mémoire et dépend des capacités de votre navigateur et de votre appareil.</small>}
      {props.exporting
        ? <div className="export-progress"><div><span>Rendu en cours</span><b>{props.progress}%</b></div><div className="export-progress-track"><i style={{width: props.progress + "%"}}/></div></div>
        : <div className="export-modal-actions"><button className="button button-outline" onClick={props.onClose}>Annuler</button><button className="button button-primary" disabled={!props.hasVisual} onClick={props.onExport}><Download size={15}/> Lancer l'export</button></div>}
    </section>
  </div>;
}
