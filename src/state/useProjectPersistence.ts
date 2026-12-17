import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Clip } from "./projectModel";
import { loadLocalProject, saveLocalProject } from "../storage/projectDatabase";

export function useProjectPersistence(
  clips: Clip[],
  replaceClips: (clips: Clip[]) => void,
  selected: string | null,
  setSelected: Dispatch<SetStateAction<string | null>>,
) {
  const [ready, setReady] = useState(false);
  const restoredUrls = useRef<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadLocalProject().then(project => {
      if (cancelled) {
        project?.clips.forEach(clip => { if (clip.url) URL.revokeObjectURL(clip.url); });
        return;
      }
      if (project?.clips.length) {
        restoredUrls.current = project.clips.flatMap(clip => clip.url ? [clip.url] : []);
        replaceClips(project.clips);
        setSelected(project.selected);
      }
      setReady(true);
    }).catch(() => setReady(true));
    return () => {
      cancelled = true;
      restoredUrls.current.forEach(url => URL.revokeObjectURL(url));
    };
  }, [replaceClips, setSelected]);

  useEffect(() => {
    if (!ready) return;
    const timeout = window.setTimeout(() => {
      void saveLocalProject(clips, selected).catch(error => {
        console.warn("Kelo Studio: sauvegarde locale impossible", error);
      });
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [clips, selected, ready]);

  return ready;
}
