import React, { useEffect, useState } from "react";
import {
  Download,
  Eye,
  FileArchive,
  FileAudio,
  FileCode,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Music,
  Play,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  type ChatAttachmentMeta,
  classifyFileKind,
  downloadChatAttachment,
  formatFileSize,
  getCachedAttachmentBlob,
  getFileExtension,
  getFileExtensionLabel,
  loadChatAttachmentBlob,
} from "../lib/chatAttachments";

interface ChatAttachmentViewerProps {
  attachment: ChatAttachmentMeta;
  /** Light bubble background (e.g., Insanos/Gborges own message bubble) */
  isLightBubble?: boolean;
}

export function ChatAttachmentViewer({
  attachment,
  isLightBubble = false,
}: ChatAttachmentViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(
    () => getCachedAttachmentBlob(attachment.id)?.url || null
  );
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showImageLightbox, setShowImageLightbox] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showTextModal, setShowTextModal] = useState(false);

  const ext = getFileExtension(attachment.name);
  const extLabel = getFileExtensionLabel(attachment.name, attachment.mimeType);
  const isTextReadable = ["txt", "csv", "md", "log", "json", "rtf"].includes(ext);

  // Auto-load images lazily so photos show directly inside the chat bubble
  useEffect(() => {
    if (attachment.kind !== "image") return;
    const cached = getCachedAttachmentBlob(attachment.id);
    if (cached) {
      setBlobUrl(cached.url);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    loadChatAttachmentBlob(attachment)
      .then((res) => {
        if (!cancelled) {
          setBlobUrl(res.url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Não foi possível carregar a foto.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attachment]);

  const handleLoadMedia = async () => {
    if (blobUrl) return blobUrl;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await loadChatAttachmentBlob(attachment);
      setBlobUrl(res.url);
      return res.url;
    } catch {
      setLoadError("Erro ao carregar o arquivo. Tente novamente.");
      toast.error("Não foi possível carregar o anexo.");
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadChatAttachment(attachment);
    } catch {
      toast.error("Não foi possível baixar o arquivo.");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleOpenPdfPreview = async () => {
    const url = await handleLoadMedia();
    if (url) {
      setShowPdfModal(true);
    }
  };

  const handleOpenTextPreview = async () => {
    setIsLoading(true);
    try {
      const res = await loadChatAttachmentBlob(attachment);
      const txt = await res.blob.text();
      setTextPreview(txt.slice(0, 60000));
      setShowTextModal(true);
    } catch {
      toast.error("Não foi possível abrir o texto do documento.");
    } finally {
      setIsLoading(false);
    }
  };

  const cardSurface = isLightBubble
    ? "bg-black/10 border-black/15 text-zinc-950"
    : "bg-black/45 border-white/15 text-white";

  const subtleText = isLightBubble ? "text-zinc-800/80" : "text-zinc-300";

  const actionBtnClass = isLightBubble
    ? "bg-zinc-950/90 hover:bg-zinc-950 text-white"
    : "bg-white/15 hover:bg-white/25 text-white border border-white/20";

  const getDocumentIconAndBadge = () => {
    if (attachment.kind === "pdf") {
      return {
        icon: <FileText className="w-5 h-5 text-rose-400" />,
        badgeBg: "bg-rose-500/20 text-rose-300 border-rose-500/35",
      };
    }
    if (["xls", "xlsx", "ods", "csv"].includes(ext)) {
      return {
        icon: <FileSpreadsheet className="w-5 h-5 text-emerald-400" />,
        badgeBg: "bg-emerald-500/20 text-emerald-300 border-emerald-500/35",
      };
    }
    if (["doc", "docx", "odt", "rtf", "txt", "md"].includes(ext)) {
      return {
        icon: <FileText className="w-5 h-5 text-sky-400" />,
        badgeBg: "bg-sky-500/20 text-sky-300 border-sky-500/35",
      };
    }
    if (["ppt", "pptx", "odp"].includes(ext)) {
      return {
        icon: <FileText className="w-5 h-5 text-orange-400" />,
        badgeBg: "bg-orange-500/20 text-orange-300 border-orange-500/35",
      };
    }
    if (["gp", "gp3", "gp4", "gp5", "gpx", "mid", "midi", "xml", "mxl", "mscz"].includes(ext)) {
      return {
        icon: <Music className="w-5 h-5 text-purple-400" />,
        badgeBg: "bg-purple-500/20 text-purple-300 border-purple-500/35",
      };
    }
    if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) {
      return {
        icon: <FileArchive className="w-5 h-5 text-amber-400" />,
        badgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/35",
      };
    }
    return {
      icon: <FileCode className="w-5 h-5 text-cyan-400" />,
      badgeBg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/35",
    };
  };

  // 1. IMAGE ATTACHMENT
  if (attachment.kind === "image") {
    return (
      <div className="mt-2 space-y-1.5">
        <div
          className={`relative rounded-xl overflow-hidden border ${
            isLightBubble ? "border-black/15 bg-black/10" : "border-white/15 bg-black/40"
          }`}
        >
          {isLoading ? (
            <div className="w-60 max-w-full h-44 flex flex-col items-center justify-center gap-2 text-xs text-zinc-300">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
              <span>Carregando foto...</span>
            </div>
          ) : blobUrl ? (
            <div className="relative group/img">
              <button
                type="button"
                onClick={() => setShowImageLightbox(true)}
                className="block w-full text-left cursor-pointer focus:outline-none"
                title="Ampliar foto"
              >
                <img
                  src={blobUrl}
                  alt={attachment.name}
                  className="max-h-72 w-full object-contain bg-black/50"
                />
              </button>
              <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover/img:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => setShowImageLightbox(true)}
                  className="p-1.5 rounded-lg bg-black/75 hover:bg-black text-white border border-white/20 cursor-pointer"
                  title="Ampliar foto"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="p-1.5 rounded-lg bg-black/75 hover:bg-black text-white border border-white/20 cursor-pointer"
                  title="Baixar foto"
                >
                  {isDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 flex items-center justify-between gap-3">
              <span className="text-xs text-rose-300">{loadError || "Foto indisponível."}</span>
              <button
                type="button"
                onClick={handleLoadMedia}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          )}
        </div>

        <div className={`flex items-center justify-between gap-2 text-[10px] font-semibold ${subtleText}`}>
          <span className="truncate max-w-[200px]">{attachment.name}</span>
          <span className="shrink-0">{formatFileSize(attachment.size)}</span>
        </div>

        {/* Fullscreen Image Lightbox */}
        {showImageLightbox && blobUrl && (
          <div
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
            onClick={() => setShowImageLightbox(false)}
          >
            <div
              className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="text-sm font-black truncate">{attachment.name}</p>
                <p className="text-xs text-zinc-400">{formatFileSize(attachment.size)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowImageLightbox(false)}
                  className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <img
              src={blobUrl}
              alt={attachment.name}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82vh] max-w-full rounded-2xl object-contain border border-white/15 shadow-2xl"
            />
          </div>
        )}
      </div>
    );
  }

  // 2. VIDEO ATTACHMENT (on-demand load to protect Firestore quota)
  if (attachment.kind === "video") {
    return (
      <div className={`mt-2 rounded-xl border p-3 space-y-2.5 ${cardSurface}`}>
        {blobUrl ? (
          <video
            src={blobUrl}
            controls
            playsInline
            className="w-full max-h-80 rounded-lg bg-black border border-white/10"
          />
        ) : (
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-500/25 border border-purple-400/35 flex items-center justify-center shrink-0">
              <Film className="w-5 h-5 text-purple-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black truncate">{attachment.name}</p>
              <p className={`text-[11px] font-semibold ${subtleText}`}>
                Vídeo {extLabel} • {formatFileSize(attachment.size)}
              </p>
              {loadError && <p className="text-[11px] text-rose-400 mt-0.5">{loadError}</p>}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!blobUrl && (
            <button
              type="button"
              onClick={handleLoadMedia}
              disabled={isLoading}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer ${actionBtnClass}`}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Carregando vídeo...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Assistir Vídeo</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer ${actionBtnClass}`}
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Baixar</span>
          </button>
        </div>
      </div>
    );
  }

  // 3. AUDIO ATTACHMENT
  if (attachment.kind === "audio") {
    return (
      <div className={`mt-2 rounded-xl border p-3 space-y-2.5 ${cardSurface}`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <FileAudio className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black truncate">{attachment.name}</p>
            <p className={`text-[11px] font-semibold ${subtleText}`}>
              Áudio {extLabel} • {formatFileSize(attachment.size)}
            </p>
          </div>
        </div>

        {blobUrl ? (
          <audio src={blobUrl} controls className="w-full h-10" />
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {!blobUrl && (
            <button
              type="button"
              onClick={handleLoadMedia}
              disabled={isLoading}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 cursor-pointer ${actionBtnClass}`}
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>Ouvir Áudio</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 cursor-pointer ${actionBtnClass}`}
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Baixar</span>
          </button>
        </div>
      </div>
    );
  }

  // 4. PDF & OTHER DOCUMENTS
  const { icon, badgeBg } = getDocumentIconAndBadge();

  return (
    <div className={`mt-2 rounded-xl border p-3 space-y-2.5 ${cardSurface}`}>
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-zinc-900/90 border border-white/15 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                isLightBubble
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : badgeBg
              }`}
            >
              {extLabel}
            </span>
            <p className="text-xs font-black truncate">{attachment.name}</p>
          </div>
          <p className={`text-[11px] font-semibold ${subtleText}`}>
            {attachment.kind === "pdf" ? "Documento PDF" : "Documento"} •{" "}
            {formatFileSize(attachment.size)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {attachment.kind === "pdf" && (
          <button
            type="button"
            onClick={handleOpenPdfPreview}
            disabled={isLoading}
            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer ${actionBtnClass}`}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Visualizar PDF</span>
          </button>
        )}

        {attachment.kind === "document" && isTextReadable && (
          <button
            type="button"
            onClick={handleOpenTextPreview}
            disabled={isLoading}
            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer ${actionBtnClass}`}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Ler Texto</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDownload}
          disabled={isDownloading}
          className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer ${actionBtnClass}`}
        >
          {isDownloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>Baixar</span>
        </button>
      </div>

      {/* In-app PDF Viewer Modal */}
      {showPdfModal && blobUrl && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex flex-col p-3 sm:p-6"
          onClick={() => setShowPdfModal(false)}
        >
          <div
            className="w-full max-w-5xl mx-auto flex-1 flex flex-col bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-rose-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-black text-white truncate">{attachment.name}</p>
                  <p className="text-[11px] text-zinc-400">
                    PDF • {formatFileSize(attachment.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                  title="Fechar visualizador"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-zinc-900 relative">
              <iframe
                src={blobUrl}
                title={attachment.name}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* In-app Plain Text / CSV Document Preview Modal */}
      {showTextModal && textPreview !== null && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex flex-col p-3 sm:p-6"
          onClick={() => setShowTextModal(false)}
        >
          <div
            className="w-full max-w-3xl mx-auto max-h-[85vh] flex flex-col bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-black text-white truncate">{attachment.name}</p>
                <p className="text-[11px] text-zinc-400">{formatFileSize(attachment.size)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTextModal(false)}
                  className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-xs text-zinc-200 whitespace-pre-wrap font-mono leading-relaxed">
              {textPreview}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

interface PendingAttachmentStripProps {
  file: File;
  uploadProgress: { percent: number; label: string } | null;
  onRemove: () => void;
}

export function PendingAttachmentStrip({
  file,
  uploadProgress,
  onRemove,
}: PendingAttachmentStripProps) {
  const kind = classifyFileKind(file.name, file.type);
  const extLabel = getFileExtensionLabel(file.name, file.type);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    if (kind !== "image") {
      setThumbUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setThumbUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, kind]);

  return (
    <div className="px-3 py-2.5 bg-zinc-950 border border-purple-500/40 rounded-2xl flex items-center gap-3">
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={file.name}
          className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
        />
      ) : (
        <div className="w-12 h-12 rounded-xl bg-purple-500/15 border border-purple-500/35 flex items-center justify-center shrink-0">
          {kind === "video" ? (
            <Film className="w-5 h-5 text-purple-300" />
          ) : kind === "pdf" ? (
            <FileText className="w-5 h-5 text-rose-400" />
          ) : kind === "audio" ? (
            <FileAudio className="w-5 h-5 text-cyan-300" />
          ) : kind === "image" ? (
            <ImageIcon className="w-5 h-5 text-emerald-300" />
          ) : (
            <FileText className="w-5 h-5 text-sky-400" />
          )}
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 border border-purple-400/35 shrink-0">
            {extLabel}
          </span>
          <p className="text-xs font-bold text-white truncate">{file.name}</p>
        </div>
        {uploadProgress ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold text-cyan-300">
              <span>{uploadProgress.label}</span>
              <span>{uploadProgress.percent}%</span>
            </div>
            <progress
              value={uploadProgress.percent}
              max={100}
              className="w-full h-1.5 rounded-full overflow-hidden appearance-none bg-zinc-800 [&::-webkit-progress-bar]:bg-zinc-800 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-value]:bg-gradient-to-r [&::-webkit-progress-value]:from-[#9D00FF] [&::-webkit-progress-value]:to-[#00FFFF] [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-[#00FFFF]"
            />
          </div>
        ) : (
          <p className="text-[11px] text-zinc-400">
            {formatFileSize(file.size)} • Pronto para enviar
            {kind === "image" ? " (otimização automática)" : ""}
          </p>
        )}
      </div>

      {!uploadProgress && (
        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 rounded-xl bg-zinc-900 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 border border-zinc-800 transition-colors cursor-pointer shrink-0"
          title="Remover anexo"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
