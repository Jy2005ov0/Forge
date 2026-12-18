// Your own picture or video for an exercise. Kept on the phone only (IndexedDB), never uploaded or in backups.
import { useEffect, useState } from "react";

export const MAX_VIDEO_SECONDS = 30;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export interface ExerciseMedia {
  kind: "image" | "video";
  blob: Blob;
  /** A still for lists: the picture itself (shrunk), or a frame of the video. Missing if the phone couldn't draw one. */
  poster?: Blob;
}

export interface MediaUrls {
  kind: "image" | "video";
  url: string;
  poster?: string;
}

const DB = "forge-exercise-media";
const STORE = "media";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
  });
}

// ── A small cache so lists don't open the database for every row ──
let ids: Set<string> | null = null;
let idsLoading: Promise<void> | null = null;
const urls = new Map<string, MediaUrls>();
const loading = new Map<string, Promise<void>>();
// Bumped on every save or delete, so a read that started before it can't put the old picture back.
const version = new Map<string, number>();
const changed = (id: string) => {
  version.set(id, (version.get(id) ?? 0) + 1);
  loading.delete(id);
};
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

function loadIds() {
  idsLoading ??= run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())
    .then((keys) => {
      ids = new Set(keys.map(String));
    })
    .catch(() => {
      ids = new Set();
    })
    .finally(notify);
  return idsLoading;
}

function forget(id: string) {
  const u = urls.get(id);
  if (u) {
    URL.revokeObjectURL(u.url);
    if (u.poster) URL.revokeObjectURL(u.poster);
    urls.delete(id);
  }
}

function loadUrls(id: string) {
  if (loading.has(id)) return;
  const v = version.get(id) ?? 0;
  const current = () => (version.get(id) ?? 0) === v;
  const p = run<ExerciseMedia | undefined>("readonly", (s) => s.get(id) as IDBRequest<ExerciseMedia | undefined>)
    .then((m) => {
      if (!current()) return;
      if (m) urls.set(id, { kind: m.kind, url: URL.createObjectURL(m.blob), poster: m.poster && URL.createObjectURL(m.poster) });
      else ids?.delete(id);
    })
    .catch(() => undefined)
    .finally(() => {
      if (loading.get(id) === p) loading.delete(id);
      notify();
    });
  loading.set(id, p);
}

export async function saveExerciseMedia(id: string, media: ExerciseMedia) {
  await run("readwrite", (s) => s.put(media, id));
  changed(id);
  forget(id);
  await loadIds();
  ids!.add(id);
  notify();
}

export async function deleteExerciseMedia(id: string) {
  await loadIds();
  if (!ids!.has(id)) return;
  await run("readwrite", (s) => s.delete(id));
  changed(id);
  forget(id);
  ids!.delete(id);
  notify();
}

/** The picture or video saved for this exercise, or null. */
export function useExerciseMedia(id: string | undefined): MediaUrls | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    if (!ids) void loadIds();
    return () => void listeners.delete(f);
  }, []);
  if (!id || !ids?.has(id)) return null;
  const u = urls.get(id);
  if (!u) loadUrls(id);
  return u ?? null;
}

// ── Reading a file the person picked ──

export class MediaError extends Error {
  constructor(public reason: "type" | "long" | "big" | "unreadable") {
    super(reason);
  }
}

function toBlob(canvas: HTMLCanvasElement, quality = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", quality));
}

function draw(src: CanvasImageSource, w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function readImage(file: Blob): Promise<ExerciseMedia> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new MediaError("unreadable");
  }
  const blob = await toBlob(draw(bitmap, bitmap.width, bitmap.height, 1080));
  const poster = await toBlob(draw(bitmap, bitmap.width, bitmap.height, 240), 0.8);
  bitmap.close?.();
  return { kind: "image", blob, poster };
}

function once(el: HTMLVideoElement, ok: string, ms: number) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(new Error("timeout")), ms);
    const done = (err?: unknown) => {
      clearTimeout(timer);
      el.removeEventListener(ok, onOk);
      el.removeEventListener("error", onErr);
      if (err) reject(err);
      else resolve();
    };
    const onOk = () => done();
    const onErr = () => done(new Error("error"));
    el.addEventListener(ok, onOk);
    el.addEventListener("error", onErr);
  });
}

async function readVideo(file: Blob): Promise<ExerciseMedia> {
  if (file.size > MAX_VIDEO_BYTES) throw new MediaError("big");
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    try {
      await once(v, "loadedmetadata", 15000);
    } catch {
      throw new MediaError("unreadable");
    }
    // Some phones report Infinity until the end has been looked at.
    let duration = v.duration;
    if (!Number.isFinite(duration)) {
      v.currentTime = 1e7;
      await once(v, "seeked", 5000).catch(() => undefined);
      duration = v.duration;
      v.currentTime = 0;
    }
    if (Number.isFinite(duration) && duration > MAX_VIDEO_SECONDS + 0.5) throw new MediaError("long");
    let poster: Blob | undefined;
    try {
      v.currentTime = Math.min(0.5, (Number.isFinite(duration) ? duration : 1) / 2);
      await once(v, "seeked", 5000);
      if (v.videoWidth) poster = await toBlob(draw(v, v.videoWidth, v.videoHeight, 240), 0.8);
    } catch {
      poster = undefined;
    }
    return { kind: "video", blob: file, poster };
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

/** Check and prepare a picked file: pictures are shrunk, videos must be 30 s or shorter. */
export function readExerciseMedia(file: File): Promise<ExerciseMedia> {
  const type = file.type || "";
  if (type.startsWith("image/")) return readImage(file);
  if (type.startsWith("video/")) return readVideo(file);
  // Some pickers leave the type empty; go by the name.
  if (/\.(jpe?g|png|heic|heif|webp|gif)$/i.test(file.name)) return readImage(file);
  if (/\.(mp4|mov|m4v|webm|3gp)$/i.test(file.name)) return readVideo(file);
  return Promise.reject(new MediaError("type"));
}

/** Delete every picture and video (when starting over). */
export async function clearExerciseMedia() {
  await run("readwrite", (s) => s.clear());
  for (const id of new Set([...urls.keys(), ...loading.keys()])) changed(id);
  for (const id of [...urls.keys()]) forget(id);
  ids = new Set();
  notify();
}
