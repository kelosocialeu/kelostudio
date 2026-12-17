import type { Clip, TrackControlState } from "../state/projectModel";

const DB_NAME = "kelo-studio-local";
const DB_VERSION = 2;
const PROJECT_KEY = "current-project";

type StoredClip = Omit<Clip, "file" | "url"> & { blob?: Blob };
type StoredProject = {
  id: string;
  version: 1 | 2;
  updatedAt: number;
  selected: string | null;
  clips: StoredClip[];
  trackControls?: TrackControlState;
  ratio?: string;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB n'est pas disponible dans ce navigateur."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("projects")) {
        database.createObjectStore("projects", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Ouverture de la base locale impossible."));
  });
}

export async function loadLocalProject(): Promise<{ clips: Clip[]; selected: string | null; trackControls?: TrackControlState; ratio?: string } | null> {
  const database = await openDatabase();
  try {
    const record = await new Promise<StoredProject | undefined>((resolve, reject) => {
      const request = database.transaction("projects", "readonly").objectStore("projects").get(PROJECT_KEY);
      request.onsuccess = () => resolve(request.result as StoredProject | undefined);
      request.onerror = () => reject(request.error);
    });
    if (!record || (record.version !== 1 && record.version !== 2)) return null;
    const clips: Clip[] = record.clips.map(({ blob, ...clip }) => {
      if (!blob) return clip as Clip;
      const file = new File([blob], clip.name, { type: blob.type || "application/octet-stream" });
      return { ...clip, file, url: URL.createObjectURL(file) } as Clip;
    });
    return { clips, selected: record.selected, trackControls: record.trackControls, ratio: record.ratio };
  } finally {
    database.close();
  }
}

export async function saveLocalProject(
  clips: Clip[],
  selected: string | null,
  settings: { trackControls: TrackControlState; ratio: string },
): Promise<void> {
  const database = await openDatabase();
  try {
    const storedClips: StoredClip[] = await Promise.all(clips.map(async clip => {
      const { file, url, ...metadata } = clip;
      let blob: Blob | undefined = file;
      if (!blob && url?.startsWith("blob:")) {
        try {
          const response = await fetch(url);
          if (response.ok) blob = await response.blob();
        } catch { /* a removed temporary URL is skipped */ }
      }
      return { ...metadata, ...(blob ? { blob } : {}) };
    }));
    const record: StoredProject = {
      id: PROJECT_KEY,
      version: 2,
      updatedAt: Date.now(),
      selected,
      clips: storedClips,
      trackControls: settings.trackControls,
      ratio: settings.ratio,
    };
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("projects", "readwrite");
      transaction.objectStore("projects").put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("Sauvegarde locale impossible."));
      transaction.onabort = () => reject(transaction.error || new Error("Sauvegarde locale interrompue."));
    });
  } finally {
    database.close();
  }
}
