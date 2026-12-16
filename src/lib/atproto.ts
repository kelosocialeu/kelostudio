import { BskyAgent } from "@atproto/api";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

export type StudioSession = {
  agent: BskyAgent;
  did: string;
  handle: string;
  pdsUrl: string;
};

const EMAIL_SERVICES = [
  "https://pds.kelosocial.eu",
  "https://eurosky.social",
  "https://bsky.social",
];
const HANDLE_RESOLVER = "https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle";

function cleanIdentifier(value: string) {
  return value.trim().replace(/^@/, "").toLowerCase();
}
function loginServiceForPds(pdsUrl: string) {
  const host = new URL(pdsUrl).hostname.toLowerCase();
  return host === "bsky.social" || host.endsWith(".host.bsky.network")
    ? "https://bsky.social" : new URL(pdsUrl).origin;
}
async function resolveAccount(identifier: string) {
  const handle = cleanIdentifier(identifier);
  let did = handle;
  if (!handle.startsWith("did:")) {
    let response: Response | null = null;
    try {
      response = await fetch(`https://${handle}/.well-known/atproto-did`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    } catch { /* use public resolver */ }
    if (response?.ok) did = (await response.text()).trim();
    else {
      const url = new URL(HANDLE_RESOLVER);
      url.searchParams.set("handle", handle);
      const resolved = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!resolved.ok) throw new Error("Identifiant AT Protocol introuvable.");
      const data = await resolved.json() as { did?: string };
      did = data.did || "";
    }
  }
  if (!/^did:(plc|web):[^\s]+$/.test(did)) throw new Error("Identifiant AT Protocol invalide.");
  let documentUrl: string;
  if (did.startsWith("did:plc:")) documentUrl = `https://plc.directory/${encodeURIComponent(did)}`;
  else {
    const parts = did.slice(8).split(":");
    const host = decodeURIComponent(parts.shift() || "");
    documentUrl = parts.length ? `https://${host}/${parts.map(encodeURIComponent).join("/")}/did.json` : `https://${host}/.well-known/did.json`;
  }
  const docResponse = await fetch(documentUrl, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!docResponse.ok) throw new Error("Impossible de trouver le PDS de ce compte.");
  const doc = await docResponse.json() as { id?: string; service?: Array<{id?:string;type?:string|string[];serviceEndpoint?:string}> };
  if (doc.id !== did) throw new Error("Le document DID ne correspond pas au compte.");
  const service = doc.service?.find(item => (item.id === "#atproto_pds" || item.id?.endsWith("#atproto_pds")) &&
    (Array.isArray(item.type) ? item.type : [item.type]).includes("AtprotoPersonalDataServer"));
  if (typeof service?.serviceEndpoint !== "string") throw new Error("Aucun PDS valide n'est déclaré pour ce compte.");
  const pds = new URL(service.serviceEndpoint);
  if (pds.protocol !== "https:" || pds.username || pds.password) throw new Error("Le PDS doit utiliser une adresse HTTPS valide.");
  return { did, pdsUrl: pds.origin, identifier: handle };
}
function isEmail(value: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function authFactorRequired(error: unknown) {
  const e = error as { error?: string; message?: string };
  return e?.error === "AuthFactorTokenRequired" || /auth.?factor|verification code|login code/i.test(e?.message || "");
}

export async function connectToAccount(identifierInput: string, password: string, authFactorToken = ""): Promise<StudioSession> {
  const identifier = cleanIdentifier(identifierInput);
  if (!identifier || !password) throw new Error("Adresse e-mail ou identifiant et mot de passe requis.");
  const login = async (service: string, id: string) => {
    const agent = new BskyAgent({ service });
    await agent.login({ identifier: id, password, ...(authFactorToken.trim() ? { authFactorToken: authFactorToken.trim() } : {}) } as any);
    if (!agent.session) throw new Error("Le PDS n'a pas retourné de session.");
    return agent;
  };
  if (isEmail(identifier)) {
    let lastError: unknown = null;
    for (const service of EMAIL_SERVICES) {
      try {
        const agent = await login(service, identifier);
        const account = await resolveAccount(agent.session!.did);
        return { agent, did: agent.session!.did, handle: agent.session!.handle, pdsUrl: account.pdsUrl };
      } catch (error) {
        if (authFactorRequired(error)) throw new Error("Un code de vérification a été envoyé par e-mail. Saisissez-le dans le champ code puis recommencez.");
        lastError = error;
      }
    }
    const message = (lastError as Error)?.message || "";
    if (/invalid.*(password|identifier)|authentication required|invalid login/i.test(message)) throw new Error("Adresse e-mail ou mot de passe incorrect.");
    throw new Error("Impossible de trouver votre compte avec cette adresse e-mail sur les PDS pris en charge.");
  }
  const account = await resolveAccount(identifier);
  try {
    const agent = await login(loginServiceForPds(account.pdsUrl), account.identifier);
    if (agent.session!.did !== account.did) throw new Error("La session retournée ne correspond pas à votre identifiant.");
    return { agent, did: agent.session!.did, handle: agent.session!.handle, pdsUrl: account.pdsUrl };
  } catch (error) {
    if (authFactorRequired(error)) throw new Error("Un code de vérification a été envoyé par e-mail. Saisissez-le dans le champ code puis recommencez.");
    const message = (error as Error)?.message || "";
    if (/invalid.*(password|identifier)|authentication required/i.test(message)) throw new Error("Identifiant ou mot de passe incorrect.");
    throw error;
  }
}

export async function connectWithKeloIdSession(session: {accessJwt:string;refreshJwt:string;handle:string;did:string;pdsUrl:string}): Promise<StudioSession> {
  if (!session?.accessJwt || !session?.refreshJwt || !session?.handle || !session?.did || !session?.pdsUrl) throw new Error("Session Kelo ID incomplète.");
  const pdsUrl = new URL(session.pdsUrl);
  if (pdsUrl.protocol !== "https:") throw new Error("Le PDS de la session Kelo ID n'est pas sécurisé.");
  const agent = new BskyAgent({ service: loginServiceForPds(pdsUrl.origin) });
  await agent.resumeSession({ accessJwt: session.accessJwt, refreshJwt: session.refreshJwt, active: true, handle: session.handle, did: session.did });
  const verified = await agent.api.com.atproto.server.getSession();
  if (verified.data.did !== session.did) throw new Error("La session Kelo ID ne correspond pas au compte confirmé.");
  return { agent, did: verified.data.did, handle: verified.data.handle, pdsUrl: pdsUrl.origin };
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
  if (!file.type.startsWith("video/")) throw new Error("Le fichier exporté n'est pas une vidéo.");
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
  if (!payload.blob) throw new Error("Le service vidéo n'a pas retourné de média.");
  const record = await session.agent.com.atproto.repo.createRecord({
    repo: session.did, collection: "app.bsky.feed.post",
    record: { $type: "app.bsky.feed.post", text: text.trim(), createdAt: new Date().toISOString(),
      embed: { $type: "app.bsky.embed.video", video: payload.blob, alt: "Vidéo créée avec Kelo Studio", aspectRatio }
    }
  });
  return record.data.uri;
}
