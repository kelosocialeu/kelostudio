import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Clip, TrackControlState } from "./projectModel";
import { loadLocalProject, saveLocalProject } from "../storage/projectDatabase";

export function useProjectPersistence(
  clips: Clip[],
  replaceClips: (clips: Clip[]) => void,
  selected: string | null,
  setSelected: Dispatch<SetStateAction<string | null>>,
  trackControls: TrackControlState,
  ratio: string,
  setTrackControls: Dispatch<SetStateAction<TrackControlState>>,
  setRatio: Dispatch<SetStateAction<string>>,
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
        if (project.trackControls) setTrackControls(project.trackControls);
        if (project.ratio) setRatio(project.ratio);
      }
      setReady(true);
    }).catch(() => setReady(true));
    return () => {
      cancelled = true;
      restoredUrls.current.forEach(url => URL.revokeObjectURL(url));
    };
  }, [replaceClips, setSelected, setTrackControls, setRatio]);

  useEffect(() => {
    if (!ready) return;
    const timeout = window.setTimeout(() => {
      void saveLocalProject(clips, selected, { trackControls, ratio }).catch(error => {
        console.warn("Kelo Studio: sauvegarde locale impossible", error);
      });
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [clips, selected, trackControls, ratio, ready]);

  return ready;
}
