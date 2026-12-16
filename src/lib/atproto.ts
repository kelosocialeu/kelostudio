import { BskyAgent } from "@atproto/api";

export type StudioSession = {
  agent: BskyAgent;
  did: string;
  handle: string;
};

export async function connectToPds(pdsUrl: string, identifier: string, appPassword: string): Promise<StudioSession> {
  const service = new URL(pdsUrl);
  if (service.protocol !== "https:" && service.hostname !== "localhost") {
    throw new Error("L'adresse du PDS doit utiliser HTTPS.");
  }
  const agent = new BskyAgent({ service: service.origin });
  const result = await agent.login({ identifier: identifier.trim(), password: appPassword });
  return { agent, did: result.data.did, handle: result.data.handle };
}

export async function publishVideo(
  session: StudioSession,
  file: Blob,
  text: string,
  videoService = "https://video.bsky.app"
) {
  if (!file.type.startsWith("video/")) throw new Error("Le fichier exporté n'est pas une vidéo.");
  if (file.size > 100 * 1024 * 1024) throw new Error("La vidéo dépasse la limite de 100 Mo de Kelo Studio.");
  const url = new URL("/xrpc/com.atproto.video.uploadVideo", videoService);
  url.searchParams.set("videoName", "kelo-studio-" + Date.now());
  const token = session.agent.session?.accessJwt;
  if (!token) throw new Error("La session AT Protocol a expiré. Reconnectez-vous.");
  const uploaded = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": file.type || "video/mp4"
    },
    body: file
  });
  if (!uploaded.ok) {
    const detail = await uploaded.text().catch(() => "");
    throw new Error(detail || `Échec du transfert vidéo (${uploaded.status}).`);
  }
  const payload = await uploaded.json() as { blob?: unknown };
  if (!payload.blob) throw new Error("Le service vidéo n'a pas retourné de média.");
  const record = await session.agent.com.atproto.repo.createRecord({
    repo: session.did,
    collection: "app.bsky.feed.post",
    record: {
      $type: "app.bsky.feed.post",
      text: text.trim(),
      createdAt: new Date().toISOString(),
      embed: {
        $type: "app.bsky.embed.video",
        video: payload.blob,
        alt: "Vidéo créée avec Kelo Studio",
        aspectRatio: { width: 1920, height: 1080 }
      }
    }
  });
  return record.data.uri;
}