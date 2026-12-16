import { BskyAgent } from "@atproto/api";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

export type StudioSession = { agent: BskyAgent; did: string; handle: string };

export async function connectToPds(pdsUrl: string, identifier: string, appPassword: string): Promise<StudioSession> {
  const service = new URL(pdsUrl);
  if (service.protocol !== "https:" && service.hostname !== "localhost") throw new Error("L’adresse du PDS doit utiliser HTTPS.");
  const agent = new BskyAgent({ service: service.origin });
  const result = await agent.login({ identifier: identifier.trim(), password: appPassword });
  return { agent, did: result.data.did, handle: result.data.handle };
}

async function toMp4(file: Blob): Promise<Blob> {
  if (file.type === "video/mp4") return file;
  const ffmpeg = new FFmpeg();
  const base = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";
  await ffmpeg.load({ coreURL: await toBlobURL(base + "/ffmpeg-core.js", "text/javascript"), wasmURL: await toBlobURL(base + "/ffmpeg-core.wasm", "application/wasm") });
  await ffmpeg.writeFile("source.webm", await fetchFile(file));
  await ffmpeg.exec(["-i", "source.webm", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", "final.mp4"]);
  const data = await ffmpeg.readFile("final.mp4");
  if (typeof data === "string") { await ffmpeg.terminate(); throw new Error("La conversion MP4 a échoué."); }
  const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  await ffmpeg.deleteFile("source.webm"); await ffmpeg.deleteFile("final.mp4"); await ffmpeg.terminate();
  return new Blob([bytes], { type: "video/mp4" });
}

export async function publishVideo(session: StudioSession, file: Blob, text: string, aspectRatio: { width: number; height: number }, videoService = "https://video.bsky.app") {
  if (!file.type.startsWith("video/")) throw new Error("Le fichier exporté n’est pas une vidéo.");
  if (file.size > 100 * 1024 * 1024) throw new Error("La vidéo dépasse la limite de 100 Mo.");
  const mp4 = await toMp4(file);
  if (mp4.size > 100 * 1024 * 1024) throw new Error("La vidéo convertie dépasse la limite de 100 Mo.");
  const url = new URL("/xrpc/com.atproto.video.uploadVideo", videoService);
  url.searchParams.set("videoName", "kelo-studio-" + Date.now());
  const token = session.agent.session?.accessJwt;
  if (!token) throw new Error("La session AT Protocol a expiré. Reconnectez-vous.");
  const uploaded = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "video/mp4" }, body: mp4 });
  if (!uploaded.ok) { const detail = await uploaded.text().catch(() => ""); throw new Error(detail || "Échec du transfert vidéo (" + uploaded.status + ")."); }
  const payload = await uploaded.json() as { blob?: unknown };
  if (!payload.blob) throw new Error("Le service vidéo n’a pas retourné de média.");
  const record = await session.agent.com.atproto.repo.createRecord({
    repo: session.did, collection: "app.bsky.feed.post",
    record: { $type: "app.bsky.feed.post", text: text.trim(), createdAt: new Date().toISOString(),
      embed: { $type: "app.bsky.embed.video", video: payload.blob, alt: "Vidéo créée avec Kelo Studio", aspectRatio }
    }
  });
  return record.data.uri;
}