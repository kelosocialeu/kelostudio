import { Film, ImagePlus, Music2, Split, Type, WandSparkles } from "lucide-react";

export type StudioTool = "media" | "audio" | "text" | "transitions" | "effects" | "stickers";

type Props = {
  activeTool: StudioTool;
  onChange: (tool: StudioTool) => void;
};

const tools = [
  { id: "media", label: "Médias", icon: Film },
  { id: "audio", label: "Audio", icon: Music2 },
  { id: "text", label: "Texte", icon: Type },
  { id: "transitions", label: "Transitions", icon: Split },
  { id: "effects", label: "Effets", icon: WandSparkles },
  { id: "stickers", label: "Stickers", icon: ImagePlus },
] as const;

export function StudioToolNavigation({ activeTool, onChange }: Props) {
  return <nav className="studio-tools" aria-label="Outils du studio">
    {tools.map(tool => {
      const Icon = tool.icon;
      return <button key={tool.id} className={activeTool === tool.id ? "active" : ""} onClick={() => onChange(tool.id)}>
        <Icon size={16}/>{tool.label}
      </button>;
    })}
  </nav>;
}
