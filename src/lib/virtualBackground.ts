import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";
import bgMusicStudio from "../assets/images/bg_music_studio_1797605481356.jpg";
import bgStudyLibrary from "../assets/images/bg_study_library_1797605481498.jpg";
import bgMinimalStudio from "../assets/images/bg_minimal_studio_1797605481179.jpg";
import bgImoStudioInstruments from "../assets/images/bg_imo_studio_instruments_1797606694351.jpg";

export type VirtualBgMode = "none" | "blur" | "image";

export interface VirtualBgConfig {
  mode: VirtualBgMode;
  blurRadius: number; // px for real-camera background blur
  imageUrl: string | null;
  imageBlur: number; // optional subtle blur on chosen background image
}

export interface VirtualBgPreset {
  id: string;
  label: string;
  url: string;
  category: "all" | "music" | "english";
}

export const VIRTUAL_BG_PRESETS: VirtualBgPreset[] = [
  {
    id: "music-studio",
    label: "Estúdio Acústico",
    url: bgMusicStudio,
    category: "music",
  },
  {
    id: "study-library",
    label: "Sala de Estudos",
    url: bgStudyLibrary,
    category: "english",
  },
  {
    id: "minimal-studio",
    label: "Estúdio Minimal",
    url: bgMinimalStudio,
    category: "all",
  },
  {
    id: "imo-studio-instruments",
    label: "Estúdio IMO",
    url: bgImoStudioInstruments,
    category: "music",
  },
];

let segmenterPromise: Promise<ImageSegmenter> | null = null;
let segmenterInstance: ImageSegmenter | null = null;

async function getOrCreateSegmenter(): Promise<ImageSegmenter> {
  if (segmenterInstance) return segmenterInstance;
  if (segmenterPromise) return segmenterPromise;

  segmenterPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");

    try {
      const gpuSegmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/mediapipe/selfie_segmenter.tflite",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      segmenterInstance = gpuSegmenter;
      return gpuSegmenter;
    } catch (gpuErr) {
      console.warn("[VirtualBg] GPU delegate indisponível, alternando para CPU:", gpuErr);
      const cpuSegmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/mediapipe/selfie_segmenter.tflite",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      segmenterInstance = cpuSegmenter;
      return cpuSegmenter;
    }
  })().catch((err) => {
    segmenterPromise = null;
    throw err;
  });

  return segmenterPromise;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  pad = 0
) {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (!imgW || !imgH) return;

  const boxW = targetW + pad * 2;
  const boxH = targetH + pad * 2;
  const imgRatio = imgW / imgH;
  const boxRatio = boxW / boxH;

  let drawW = boxW;
  let drawH = boxH;
  let offsetX = -pad;
  let offsetY = -pad;

  if (imgRatio > boxRatio) {
    drawH = boxH;
    drawW = boxH * imgRatio;
    offsetX = -pad - (drawW - boxW) / 2;
  } else {
    drawW = boxW;
    drawH = boxW / imgRatio;
    offsetY = -pad - (drawH - boxH) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

export interface VirtualBackgroundController {
  stream: MediaStream;
  updateConfig: (next: VirtualBgConfig) => void;
  stop: () => void;
}

export async function createVirtualBackgroundProcessor(
  rawStream: MediaStream,
  initialConfig: VirtualBgConfig,
  onStatusChange?: (status: "loading" | "ready" | "error", message?: string) => void
): Promise<VirtualBackgroundController> {
  let config: VirtualBgConfig = { ...initialConfig };
  let stopped = false;
  let rafId: number | null = null;
  let lastVideoTime = -1;

  onStatusChange?.("loading");

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.srcObject = rawStream;

  try {
    await video.play();
  } catch {
    // Some browsers resolve play() on next frame
  }

  const outCanvas = document.createElement("canvas");
  const fgCanvas = document.createElement("canvas");
  const maskCanvas = document.createElement("canvas");

  const rawVideoTrack = rawStream.getVideoTracks()[0];
  const rawSettings = rawVideoTrack?.getSettings?.();
  const initialW = Math.min(1280, Math.max(320, video.videoWidth || rawSettings?.width || 640));
  const initialH = Math.min(720, Math.max(240, video.videoHeight || rawSettings?.height || 360));

  outCanvas.width = initialW;
  outCanvas.height = initialH;
  fgCanvas.width = initialW;
  fgCanvas.height = initialH;

  const outCtx = outCanvas.getContext("2d");
  const fgCtx = fgCanvas.getContext("2d");
  const maskCtx = maskCanvas.getContext("2d");

  if (!outCtx || !fgCtx || !maskCtx) {
    onStatusChange?.("error", "Canvas 2D indisponível para efeitos de vídeo.");
    throw new Error("Canvas 2D context unavailable");
  }

  // Paint initial frame immediately so captureStream emits frames right away
  if (video.readyState >= 2 && video.videoWidth > 0) {
    outCtx.drawImage(video, 0, 0, outCanvas.width, outCanvas.height);
  } else {
    outCtx.fillStyle = "#0f172a";
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  }

  let loadedBgImg: HTMLImageElement | null = null;
  let loadedBgSrc: string | null = null;

  const loadBgImage = (url: string | null) => {
    if (!url) {
      loadedBgImg = null;
      loadedBgSrc = null;
      return;
    }
    if (url === loadedBgSrc && loadedBgImg) return;
    loadedBgSrc = url;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!stopped && loadedBgSrc === url) {
        loadedBgImg = img;
      }
    };
    img.onerror = () => {
      if (!stopped && loadedBgSrc === url) {
        loadedBgImg = null;
      }
    };
    img.src = url;
  };

  loadBgImage(config.imageUrl);

  const canvasStream: MediaStream = (outCanvas as any).captureStream(30);
  const processedVideoTrack = canvasStream.getVideoTracks()[0];

  const combinedStream = new MediaStream();
  if (processedVideoTrack) {
    combinedStream.addTrack(processedVideoTrack);
  }
  rawStream.getAudioTracks().forEach((audioTrack) => {
    combinedStream.addTrack(audioTrack);
  });

  let segmenter: ImageSegmenter;
  let personMaskIndex = 0;
  let invertSingleMask = false;

  try {
    segmenter = await getOrCreateSegmenter();
    const labels = segmenter.getLabels().map((l) => l.toLowerCase());
    if (labels.length > 1) {
      const idx = labels.findIndex(
        (l) => l.includes("person") || l.includes("selfie") || l.includes("foreground")
      );
      personMaskIndex = idx >= 0 ? idx : 1;
      invertSingleMask = false;
    } else if (labels.length === 1) {
      personMaskIndex = 0;
      invertSingleMask = labels[0].includes("background");
    }
    if (!stopped) {
      onStatusChange?.("ready");
    }
  } catch (err) {
    console.error("[VirtualBg] Falha ao inicializar segmentação:", err);
    if (!stopped) {
      onStatusChange?.("error", "Não foi possível carregar o efeito de fundo neste navegador.");
    }
    throw err;
  }

  let maskImageData: ImageData | null = null;

  const renderLoop = () => {
    if (stopped) return;

    try {
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        // Keep aspect ratio bounded to max 960x540 for fluid 30fps performance alongside WebRTC
        const scale = Math.min(1, 960 / video.videoWidth, 540 / video.videoHeight);
        const targetW = Math.max(2, Math.round(video.videoWidth * scale));
        const targetH = Math.max(2, Math.round(video.videoHeight * scale));

        if (outCanvas.width !== targetW || outCanvas.height !== targetH) {
          outCanvas.width = targetW;
          outCanvas.height = targetH;
          fgCanvas.width = targetW;
          fgCanvas.height = targetH;
        }

        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;

          const nowMs = performance.now();
          const result = segmenter.segmentForVideo(video, nowMs);

          try {
            const masks = result.confidenceMasks;
            const targetMask = masks?.[personMaskIndex] || masks?.[0];

            if (targetMask) {
              const mw = targetMask.width;
              const mh = targetMask.height;

              if (maskCanvas.width !== mw || maskCanvas.height !== mh || !maskImageData) {
                maskCanvas.width = mw;
                maskCanvas.height = mh;
                maskImageData = maskCtx.createImageData(mw, mh);
              }

              const conf = targetMask.getAsFloat32Array();
              const data = maskImageData.data;
              const total = mw * mh;

              for (let i = 0; i < total; i++) {
                const rawScore = invertSingleMask ? 1 - conf[i] : conf[i];
                const alpha = smoothstep(0.28, 0.72, rawScore);
                const p = i * 4;
                data[p] = 255;
                data[p + 1] = 255;
                data[p + 2] = 255;
                data[p + 3] = Math.round(alpha * 255);
              }

              maskCtx.putImageData(maskImageData, 0, 0);

              // Extract foreground person with feathered mask edges
              fgCtx.save();
              fgCtx.clearRect(0, 0, targetW, targetH);
              fgCtx.globalCompositeOperation = "source-over";
              fgCtx.filter = "blur(1.5px)";
              fgCtx.drawImage(maskCanvas, 0, 0, targetW, targetH);
              fgCtx.filter = "none";
              fgCtx.globalCompositeOperation = "source-in";
              fgCtx.drawImage(video, 0, 0, targetW, targetH);
              fgCtx.restore();

              // Render background layer onto output canvas
              outCtx.save();
              outCtx.clearRect(0, 0, targetW, targetH);

              if (config.mode === "blur") {
                const blurPx = Math.max(2, Math.min(28, config.blurRadius));
                const pad = Math.ceil(blurPx * 1.5);
                outCtx.filter = `blur(${blurPx}px)`;
                outCtx.drawImage(video, -pad, -pad, targetW + pad * 2, targetH + pad * 2);
                outCtx.filter = "none";
              } else if (config.mode === "image" && loadedBgImg) {
                const imgBlurPx = Math.max(0, Math.min(16, config.imageBlur));
                if (imgBlurPx > 0) {
                  const pad = Math.ceil(imgBlurPx * 1.5);
                  outCtx.filter = `blur(${imgBlurPx}px)`;
                  drawCoverImage(outCtx, loadedBgImg, targetW, targetH, pad);
                  outCtx.filter = "none";
                } else {
                  drawCoverImage(outCtx, loadedBgImg, targetW, targetH, 0);
                }
              } else {
                outCtx.drawImage(video, 0, 0, targetW, targetH);
              }

              // Composite sharp foreground person cleanly over background
              outCtx.drawImage(fgCanvas, 0, 0, targetW, targetH);
              outCtx.restore();
            } else {
              outCtx.drawImage(video, 0, 0, targetW, targetH);
            }
          } finally {
            result.close();
          }
        }
      }
    } catch (frameErr) {
      // Keep rendering safely even if a transient frame fails
      console.warn("[VirtualBg] Aviso ao processar quadro:", frameErr);
      if (video.readyState >= 2 && video.videoWidth > 0) {
        outCtx.drawImage(video, 0, 0, outCanvas.width, outCanvas.height);
      }
    }

    if (!stopped) {
      rafId = requestAnimationFrame(renderLoop);
    }
  };

  rafId = requestAnimationFrame(renderLoop);

  return {
    stream: combinedStream,
    updateConfig: (next: VirtualBgConfig) => {
      config = { ...next };
      loadBgImage(config.imageUrl);
    },
    stop: () => {
      stopped = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (processedVideoTrack) {
        try {
          processedVideoTrack.stop();
        } catch {
          // ignore
        }
      }
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        // ignore
      }
    },
  };
}
