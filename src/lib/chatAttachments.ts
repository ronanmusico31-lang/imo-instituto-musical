import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { handleFirestoreError, OperationType } from "./firestoreError";

export type ChatAttachmentKind = "image" | "video" | "pdf" | "audio" | "document";

export type ChatAttachmentCollection =
  | "private_chats"
  | "admin_student_chats"
  | "insanos_chats"
  | "gborges_chats";

export interface ChatAttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  kind: ChatAttachmentKind;
  size: number;
  chunkCount: number;
}

export interface UploadChatAttachmentParams {
  file: File;
  chatCollection: ChatAttachmentCollection;
  chatRoomId: string;
  studentId: string;
  senderId: string;
  onProgress?: (percent: number, statusLabel: string) => void;
}

// 480 KiB raw binary -> ~640 KB base64 (safely well under Firestore's 1 MiB document limit)
const RAW_CHUNK_SIZE = 480 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_IMAGE_SOURCE_BYTES = 25 * 1024 * 1024; // 25 MB before automatic canvas compression
const MAX_CHUNK_COUNT = 45;

const BLOCKED_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "msi",
  "com",
  "scr",
  "pif",
  "vbs",
  "vbe",
  "js",
  "jse",
  "wsf",
  "wsh",
  "ps1",
  "sh",
  "bash",
  "dll",
  "sys",
  "html",
  "htm",
  "xhtml",
  "hta",
  "jar",
  "apk",
]);

const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "webm",
  "mov",
  "m4v",
  "3gp",
  "3g2",
  "ogv",
  "mkv",
  "avi",
]);

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "avif",
  "heic",
  "heif",
  "ico",
]);

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "aac",
  "flac",
  "opus",
  "wma",
]);

export function getFileExtension(fileName: string): string {
  const clean = (fileName || "").trim();
  const lastDot = clean.lastIndexOf(".");
  if (lastDot < 0 || lastDot === clean.length - 1) return "";
  return clean.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function getFileExtensionLabel(fileName: string, mimeType?: string): string {
  const ext = getFileExtension(fileName);
  if (ext) return ext.toUpperCase().slice(0, 8);
  if (mimeType?.includes("pdf")) return "PDF";
  if (mimeType?.startsWith("image/")) return "IMG";
  if (mimeType?.startsWith("video/")) return "VIDEO";
  if (mimeType?.startsWith("audio/")) return "AUDIO";
  return "DOC";
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function classifyFileKind(fileName: string, mimeType: string): ChatAttachmentKind {
  const mime = (mimeType || "").toLowerCase();
  const ext = getFileExtension(fileName);

  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if ((mime.startsWith("image/") && mime !== "image/svg+xml") || IMAGE_EXTENSIONS.has(ext)) {
    return "image";
  }
  if (mime.startsWith("video/") || VIDEO_EXTENSIONS.has(ext)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXTENSIONS.has(ext)) return "audio";
  return "document";
}

export function getAttachmentSummaryLabel(att?: Partial<ChatAttachmentMeta> | null): string {
  if (!att || !att.name) return "";
  switch (att.kind) {
    case "image":
      return `📷 Foto: ${att.name}`;
    case "video":
      return `🎬 Vídeo: ${att.name}`;
    case "pdf":
      return `📄 PDF: ${att.name}`;
    case "audio":
      return `🎵 Áudio: ${att.name}`;
    default:
      return `📎 Documento: ${att.name}`;
  }
}

export function validateChatFile(file: File): {
  valid: boolean;
  kind: ChatAttachmentKind;
  error?: string;
} {
  const ext = getFileExtension(file.name);
  const kind = classifyFileKind(file.name, file.type);

  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      kind,
      error: `Por segurança, arquivos do tipo .${ext} não podem ser enviados no chat.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      kind,
      error: "O arquivo selecionado está vazio.",
    };
  }

  if (kind === "image" && file.size > MAX_IMAGE_SOURCE_BYTES) {
    return {
      valid: false,
      kind,
      error: "A foto selecionada é muito grande (máximo 25 MB).",
    };
  }

  if (kind === "video" && file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      kind,
      error:
        "Vídeos diretos no chat têm limite de 20 MB. Para vídeos mais longos, envie o link do Google Drive ou YouTube usando o botão de Link.",
    };
  }

  if ((kind === "pdf" || kind === "document" || kind === "audio") && file.size > MAX_DOCUMENT_BYTES) {
    return {
      valid: false,
      kind,
      error: "Documentos, PDFs e áudios têm limite de 15 MB por envio.",
    };
  }

  return { valid: true, kind };
}

function sanitizeFileName(rawName: string): string {
  const trimmed = (rawName || "arquivo").trim();
  const safe = trimmed.replace(/[\r\n\t<>:"/\\|?*]+/g, "_").slice(0, 180);
  return safe || "arquivo";
}

function inferMimeType(file: File, kind: ChatAttachmentKind): string {
  if (file.type && file.type.length <= 120) return file.type;
  const ext = getFileExtension(file.name);
  if (kind === "pdf") return "application/pdf";
  if (kind === "image") {
    if (ext === "png") return "image/png";
    if (ext === "webp") return "image/webp";
    if (ext === "gif") return "image/gif";
    return "image/jpeg";
  }
  if (kind === "video") {
    if (ext === "webm") return "video/webm";
    if (ext === "mov") return "video/quicktime";
    return "video/mp4";
  }
  if (kind === "audio") {
    if (ext === "wav") return "audio/wav";
    if (ext === "ogg") return "audio/ogg";
    return "audio/mpeg";
  }
  if (ext === "txt" || ext === "md") return "text/plain";
  if (ext === "csv") return "text/csv";
  if (ext === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (ext === "doc") return "application/msword";
  if (ext === "xlsx") {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  if (ext === "xls") return "application/vnd.ms-excel";
  if (ext === "pptx") {
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }
  if (ext === "ppt") return "application/vnd.ms-powerpoint";
  if (ext === "zip") return "application/zip";
  return "application/octet-stream";
}

/**
 * Automatically resizes and compresses raster photos (JPEG/PNG/WEBP/BMP)
 * so phone camera images upload in ~1 second and remain crisp on all screens.
 * Animated GIFs and non-decodable formats are preserved untouched.
 */
async function optimizeImageIfNeeded(
  file: File
): Promise<{ blob: Blob; mimeType: string; name: string }> {
  const originalMime = inferMimeType(file, "image");
  if (originalMime === "image/gif" || file.size <= 220 * 1024) {
    return { blob: file, mimeType: originalMime, name: sanitizeFileName(file.name) };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const MAX_DIM = 1600;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, mimeType: originalMime, name: sanitizeFileName(file.name) });
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const targetMime = originalMime === "image/png" ? "image/webp" : "image/jpeg";
        canvas.toBlob(
          (compressed) => {
            URL.revokeObjectURL(objectUrl);
            if (compressed && compressed.size > 0 && compressed.size < file.size) {
              resolve({
                blob: compressed,
                mimeType: compressed.type || targetMime,
                name: sanitizeFileName(file.name),
              });
            } else {
              resolve({
                blob: file,
                mimeType: originalMime,
                name: sanitizeFileName(file.name),
              });
            }
          },
          targetMime,
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ blob: file, mimeType: originalMime, name: sanitizeFileName(file.name) });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, mimeType: originalMime, name: sanitizeFileName(file.name) });
    };

    img.src = objectUrl;
  });
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const step = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(""));
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function generateAttachmentId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `att_${Date.now()}_${rand}`;
}

export async function uploadChatAttachment(
  params: UploadChatAttachmentParams
): Promise<ChatAttachmentMeta> {
  const { file, chatCollection, chatRoomId, studentId, senderId, onProgress } = params;

  const check = validateChatFile(file);
  if (!check.valid) {
    throw new Error(check.error || "Arquivo inválido.");
  }

  onProgress?.(5, check.kind === "image" ? "Otimizando foto..." : "Preparando arquivo...");

  let finalBlob: Blob = file;
  let finalMime = inferMimeType(file, check.kind);
  let finalName = sanitizeFileName(file.name);

  if (check.kind === "image") {
    const optimized = await optimizeImageIfNeeded(file);
    finalBlob = optimized.blob;
    finalMime = optimized.mimeType;
    finalName = optimized.name;
  }

  if (check.kind === "video" && finalBlob.size > MAX_VIDEO_BYTES) {
    throw new Error("O vídeo ultrapassa o limite de 20 MB.");
  }
  if (check.kind !== "video" && finalBlob.size > MAX_DOCUMENT_BYTES) {
    throw new Error("O arquivo ultrapassa o limite de 15 MB.");
  }

  const buffer = await finalBlob.arrayBuffer();
  const fullBytes = new Uint8Array(buffer);
  const chunkCount = Math.max(1, Math.ceil(fullBytes.length / RAW_CHUNK_SIZE));

  if (chunkCount > MAX_CHUNK_COUNT) {
    throw new Error("Arquivo grande demais para envio direto no chat.");
  }

  const attachmentId = generateAttachmentId();
  const parentDocRef = doc(db, "chat_attachments", attachmentId);

  const parentPayload = {
    id: attachmentId,
    chatCollection,
    chatRoomId: chatRoomId.slice(0, 200),
    studentId: studentId.slice(0, 128),
    senderId: senderId.slice(0, 128),
    name: finalName.slice(0, 180),
    mimeType: finalMime.slice(0, 120),
    kind: check.kind,
    size: fullBytes.length,
    chunkCount,
    createdAt: new Date().toISOString(),
  };

  onProgress?.(12, "Registrando anexo...");

  try {
    await setDoc(parentDocRef, parentPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_attachments/${attachmentId}`);
    throw err;
  }

  const uploadedIndices: number[] = [];

  try {
    // Upload chunks in small parallel batches of 3 for responsive speed & progress
    const BATCH_SIZE = 3;
    for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
      const batchPromises: Promise<void>[] = [];
      const end = Math.min(start + BATCH_SIZE, chunkCount);

      for (let idx = start; idx < end; idx++) {
        const byteStart = idx * RAW_CHUNK_SIZE;
        const byteEnd = Math.min(byteStart + RAW_CHUNK_SIZE, fullBytes.length);
        const slice = fullBytes.subarray(byteStart, byteEnd);
        const encoded = uint8ArrayToBase64(slice);

        const chunkRef = doc(db, "chat_attachments", attachmentId, "chunks", String(idx));
        batchPromises.push(
          setDoc(chunkRef, {
            index: idx,
            data: encoded,
          }).then(() => {
            uploadedIndices.push(idx);
          })
        );
      }

      await Promise.all(batchPromises);
      const pct = Math.min(96, 15 + Math.round((end / chunkCount) * 80));
      onProgress?.(
        pct,
        chunkCount > 1 ? `Enviando parte ${end} de ${chunkCount}...` : "Finalizando envio..."
      );
    }
  } catch (err) {
    // Best-effort cleanup of partially uploaded attachment
    await Promise.allSettled([
      ...uploadedIndices.map((idx) =>
        deleteDoc(doc(db, "chat_attachments", attachmentId, "chunks", String(idx)))
      ),
      deleteDoc(parentDocRef),
    ]);
    handleFirestoreError(err, OperationType.CREATE, `chat_attachments/${attachmentId}/chunks`);
    throw err;
  }

  onProgress?.(100, "Anexo pronto!");

  const meta: ChatAttachmentMeta = {
    id: attachmentId,
    name: parentPayload.name,
    mimeType: parentPayload.mimeType,
    kind: check.kind,
    size: fullBytes.length,
    chunkCount,
  };

  // Pre-seed in-memory cache so the sender immediately sees their own photo/video/PDF with 0 extra reads!
  const localUrl = URL.createObjectURL(finalBlob);
  attachmentBlobCache.set(attachmentId, { url: localUrl, blob: finalBlob });

  return meta;
}

// In-memory Blob cache so attachments are downloaded at most once per session
const attachmentBlobCache = new Map<string, { url: string; blob: Blob }>();
const attachmentInFlight = new Map<string, Promise<{ url: string; blob: Blob }>>();

export function getCachedAttachmentBlob(
  attachmentId: string
): { url: string; blob: Blob } | null {
  return attachmentBlobCache.get(attachmentId) || null;
}

export async function loadChatAttachmentBlob(
  attachment: ChatAttachmentMeta
): Promise<{ url: string; blob: Blob }> {
  const existing = attachmentBlobCache.get(attachment.id);
  if (existing) return existing;

  const pending = attachmentInFlight.get(attachment.id);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const chunksCol = collection(db, "chat_attachments", attachment.id, "chunks");
      const snap = await getDocs(chunksCol);

      if (snap.empty) {
        throw new Error("Arquivo não encontrado ou foi removido.");
      }

      const chunks: Array<{ index: number; data: string }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as { index?: number; data?: string };
        if (typeof d.data === "string") {
          chunks.push({
            index: typeof d.index === "number" ? d.index : Number(docSnap.id) || 0,
            data: d.data,
          });
        }
      });

      chunks.sort((a, b) => a.index - b.index);

      const byteParts: Uint8Array[] = chunks.map((c) => base64ToUint8Array(c.data));
      const blob = new Blob(byteParts as BlobPart[], {
        type: attachment.mimeType || "application/octet-stream",
      });
      const url = URL.createObjectURL(blob);
      const entry = { url, blob };
      attachmentBlobCache.set(attachment.id, entry);
      return entry;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `chat_attachments/${attachment.id}/chunks`);
      throw err;
    } finally {
      attachmentInFlight.delete(attachment.id);
    }
  })();

  attachmentInFlight.set(attachment.id, promise);
  return promise;
}

export async function downloadChatAttachment(attachment: ChatAttachmentMeta): Promise<void> {
  const { url } = await loadChatAttachmentBlob(attachment);
  const a = document.createElement("a");
  a.href = url;
  a.download = attachment.name || "arquivo";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function deleteChatAttachment(attachment?: ChatAttachmentMeta | null): Promise<void> {
  if (!attachment?.id) return;
  const count = Math.max(1, Math.min(attachment.chunkCount || 1, MAX_CHUNK_COUNT));
  const tasks: Promise<unknown>[] = [];
  for (let i = 0; i < count; i++) {
    tasks.push(
      deleteDoc(doc(db, "chat_attachments", attachment.id, "chunks", String(i))).catch(() => {})
    );
  }
  await Promise.allSettled(tasks);
  await deleteDoc(doc(db, "chat_attachments", attachment.id)).catch(() => {});

  const cached = attachmentBlobCache.get(attachment.id);
  if (cached) {
    try {
      URL.revokeObjectURL(cached.url);
    } catch {
      // ignore revoke errors
    }
    attachmentBlobCache.delete(attachment.id);
  }
}
