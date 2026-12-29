import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  ChevronsDown,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
} from "lucide-react";

interface FlipbookViewerProps {
  title: string;
  pageUrls: string[];
  onClose?: () => void;
  /** Compact mode when rendered inside the Virtual Studio split pane */
  embedded?: boolean;
}

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 1.85];
const DEFAULT_ZOOM_INDEX = 1; // 100%
// Keep a small sliding window of mounted <img> elements so even 400+ page workbooks stay light and never freeze
const KEEP_MOUNTED_RADIUS = 6;
// A4 aspect ratio (width / height) matching all internal workbook pages
const PAGE_ASPECT_STYLE: React.CSSProperties = { aspectRatio: "595 / 842" };

interface PdfPageItemProps {
  pageIndex: number;
  url: string;
  title: string;
  shouldRender: boolean;
  pageWidthStyle: React.CSSProperties;
  registerRef: (index: number, el: HTMLDivElement | null) => void;
}

const PdfPageItem = React.memo<PdfPageItemProps>(
  ({ pageIndex, url, title, shouldRender, pageWidthStyle, registerRef }) => {
    const [isLoaded, setIsLoaded] = useState(false);

    useEffect(() => {
      if (!shouldRender) {
        setIsLoaded(false);
      }
    }, [shouldRender]);

    const handleRef = useCallback(
      (node: HTMLDivElement | null) => {
        registerRef(pageIndex, node);
      },
      [pageIndex, registerRef]
    );

    return (
      <div
        ref={handleRef}
        data-page-index={pageIndex}
        className="relative mx-auto shrink-0 bg-white shadow-[0_8px_28px_rgba(0,0,0,0.45)] overflow-hidden select-none rounded-[2px]"
        style={{ ...pageWidthStyle, ...PAGE_ASPECT_STYLE }}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
      >
        {shouldRender ? (
          <>
            {!isLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 text-zinc-400 text-xs font-medium pointer-events-none">
                Página {pageIndex + 1}
              </div>
            )}
            <img
              src={url}
              alt={`${title} - Página ${pageIndex + 1}`}
              loading="lazy"
              decoding="async"
              draggable={false}
              onLoad={() => setIsLoaded(true)}
              className={`block w-full h-full object-contain pointer-events-none select-none transition-opacity duration-150 ${
                isLoaded ? "opacity-100" : "opacity-0"
              }`}
              style={{
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
              }}
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-white text-zinc-300 text-xs font-medium pointer-events-none">
            {pageIndex + 1}
          </div>
        )}

        {/* Transparent shield layer blocking direct right-click save and drag actions */}
        <div
          className="absolute inset-0 z-10 bg-transparent"
          aria-hidden="true"
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
        />

        {/* Subtle page badge */}
        <div className="absolute bottom-2 right-2.5 z-20 px-1.5 py-0.5 rounded bg-black/50 text-white/90 text-[10px] font-medium pointer-events-none">
          {pageIndex + 1}
        </div>
      </div>
    );
  }
);

PdfPageItem.displayName = "PdfPageItem";

export const FlipbookViewer: React.FC<FlipbookViewerProps> = ({
  title,
  pageUrls,
  onClose,
  embedded = false,
}) => {
  const totalPages = pageUrls.length;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const currentIndexRef = useRef<number>(0);

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [zoomIndex, setZoomIndex] = useState<number>(DEFAULT_ZOOM_INDEX);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [pageInput, setPageInput] = useState<string>("1");
  const [viewportWidth, setViewportWidth] = useState<number>(960);
  const [nearIndices, setNearIndices] = useState<Set<number>>(() => {
    const initial = new Set<number>();
    for (let i = 0; i <= Math.min(totalPages - 1, KEEP_MOUNTED_RADIUS); i++) {
      initial.add(i);
    }
    return initial;
  });

  const zoom = ZOOM_STEPS[zoomIndex];

  // Reset reader state when switching to a different workbook
  useEffect(() => {
    pageRefs.current = new Array(totalPages).fill(null);
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setPageInput("1");
    setZoomIndex(DEFAULT_ZOOM_INDEX);
    const initial = new Set<number>();
    for (let i = 0; i <= Math.min(totalPages - 1, KEEP_MOUNTED_RADIUS); i++) {
      initial.add(i);
    }
    setNearIndices(initial);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
      scrollRef.current.scrollLeft = 0;
    }
  }, [pageUrls, totalPages]);

  const registerPageRef = useCallback((index: number, el: HTMLDivElement | null) => {
    pageRefs.current[index] = el;
  }, []);

  // Measure available reading width so single pages fill comfortably and zoom scales crisply
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const updateWidth = () => {
      const paddingX = embedded ? 20 : 40;
      setViewportWidth(Math.max(260, container.clientWidth - paddingX));
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(container);
    return () => ro.disconnect();
  }, [embedded]);

  // Preload/mount only pages close to the scroll viewport to keep RAM usage minimal
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || totalPages === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setNearIndices((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const entry of entries) {
            const rawIdx = (entry.target as HTMLElement).dataset.pageIndex;
            const idx = rawIdx !== undefined ? Number(rawIdx) : -1;
            if (idx < 0 || Number.isNaN(idx)) continue;
            if (entry.isIntersecting) {
              if (!next.has(idx)) {
                next.add(idx);
                changed = true;
              }
            } else if (next.has(idx) && Math.abs(idx - currentIndexRef.current) > KEEP_MOUNTED_RADIUS) {
              next.delete(idx);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      },
      {
        root: container,
        rootMargin: "1200px 0px",
        threshold: 0,
      }
    );

    pageRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [pageUrls, totalPages]);

  // Track which page is currently centered in the viewport via rAF-throttled scroll handler
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || totalPages === 0) return;

    let rafId = 0;

    const syncCurrentPage = () => {
      rafId = 0;
      const containerRect = container.getBoundingClientRect();
      const targetLine = containerRect.top + containerRect.height * 0.35;

      let bestIdx = currentIndexRef.current;
      let bestDist = Number.POSITIVE_INFINITY;

      const scanAll = pageRefs.current;
      for (let i = 0; i < totalPages; i++) {
        const el = scanAll[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= targetLine && rect.bottom >= targetLine) {
          bestIdx = i;
          break;
        }
        const centerDist = Math.abs((rect.top + rect.bottom) * 0.5 - targetLine);
        if (centerDist < bestDist) {
          bestDist = centerDist;
          bestIdx = i;
        }
      }

      if (bestIdx !== currentIndexRef.current) {
        currentIndexRef.current = bestIdx;
        setCurrentIndex(bestIdx);
      }
    };

    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncCurrentPage);
      }
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [pageUrls, totalPages]);

  // Sync page input field with currently visible page
  useEffect(() => {
    setPageInput(String(currentIndex + 1));
  }, [currentIndex]);

  // Compute crisp pixel width for each page based on container width and zoom level
  const pageWidthStyle = useMemo<React.CSSProperties>(() => {
    const maxBase = embedded ? viewportWidth : Math.min(viewportWidth, 920);
    const widthPx = Math.max(240, Math.round(maxBase * zoom));
    return {
      width: `${widthPx}px`,
      maxWidth: zoom <= 1 ? "100%" : "none",
    };
  }, [embedded, viewportWidth, zoom]);

  const jumpToPageIndex = useCallback(
    (rawIdx: number) => {
      const idx = Math.max(0, Math.min(totalPages - 1, rawIdx));
      currentIndexRef.current = idx;
      setCurrentIndex(idx);
      setPageInput(String(idx + 1));

      // Immediately mount target and neighbors so the page renders right away after jumping
      setNearIndices((prev) => {
        const next = new Set(prev);
        const start = Math.max(0, idx - KEEP_MOUNTED_RADIUS);
        const end = Math.min(totalPages - 1, idx + KEEP_MOUNTED_RADIUS);
        for (let i = start; i <= end; i++) {
          next.add(i);
        }
        return next;
      });

      const targetEl = pageRefs.current[idx];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "auto", block: "start" });
      }
    },
    [totalPages]
  );

  const goPrev = useCallback(() => {
    if (currentIndexRef.current > 0) {
      jumpToPageIndex(currentIndexRef.current - 1);
    }
  }, [jumpToPageIndex]);

  const goNext = useCallback(() => {
    if (currentIndexRef.current < totalPages - 1) {
      jumpToPageIndex(currentIndexRef.current + 1);
    }
  }, [jumpToPageIndex, totalPages]);

  const goFirst = useCallback(() => {
    jumpToPageIndex(0);
  }, [jumpToPageIndex]);

  const goLast = useCallback(() => {
    jumpToPageIndex(totalPages - 1);
  }, [jumpToPageIndex, totalPages]);

  const zoomIn = useCallback(() => {
    setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
  }, []);

  const zoomOut = useCallback(() => {
    setZoomIndex((i) => Math.max(0, i - 1));
  }, []);

  const resetZoom = useCallback(() => {
    setZoomIndex(DEFAULT_ZOOM_INDEX);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === rootRef.current);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked
    }
  }, []);

  // Block print/save/source-view shortcuts while preserving natural vertical scrolling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;

      const key = e.key.toLowerCase();
      const hasMod = e.ctrlKey || e.metaKey;

      if (
        hasMod &&
        (key === "p" ||
          key === "s" ||
          key === "u" ||
          (e.shiftKey && (key === "i" || key === "s" || key === "j" || key === "c")))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (isTyping) return;

      if (hasMod && key === "c") {
        e.preventDefault();
        e.stopPropagation();
      } else if (e.key === "Home") {
        e.preventDefault();
        goFirst();
      } else if (e.key === "End") {
        e.preventDefault();
        goLast();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        zoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      } else if (e.key === "Escape" && onClose && !document.fullscreenElement) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [goFirst, goLast, onClose, resetZoom, zoomIn, zoomOut]);

  const handlePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      jumpToPageIndex(parsed - 1);
    } else {
      setPageInput(String(currentIndex + 1));
    }
  };

  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex < totalPages - 1;

  return (
    <div
      ref={rootRef}
      className="imo-protected-reader relative flex flex-col w-full h-full bg-[#1f2125] text-white select-none overflow-hidden print:hidden"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
    >
      {/* Vertical Scrolling Single-Page Reader */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-[#26282c] px-2.5 sm:px-5 py-4 sm:py-6"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        <div className="flex flex-col items-center gap-4 sm:gap-5 min-w-fit mx-auto pb-4">
          {pageUrls.map((url, idx) => {
            const shouldRender =
              nearIndices.has(idx) || Math.abs(idx - currentIndex) <= KEEP_MOUNTED_RADIUS;
            return (
              <PdfPageItem
                key={`${idx}-${url}`}
                pageIndex={idx}
                url={url}
                title={title}
                shouldRender={shouldRender}
                pageWidthStyle={pageWidthStyle}
                registerRef={registerPageRef}
              />
            );
          })}
        </div>
      </div>

      {/* Minimal Bottom Toolbar (no download, no print, no external links) */}
      <div className="shrink-0 h-11 bg-[#18191d] border-t border-white/10 px-3 flex items-center justify-center gap-1.5 sm:gap-2.5 z-30">
        <button
          type="button"
          onClick={goFirst}
          disabled={!canGoPrev}
          className="h-7 w-7 rounded hover:bg-white/10 disabled:opacity-25 flex items-center justify-center text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
          title="Primeira página"
          aria-label="Primeira página"
        >
          <ChevronsUp className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={goPrev}
          disabled={!canGoPrev}
          className="h-7 w-7 rounded hover:bg-white/10 disabled:opacity-25 flex items-center justify-center text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
          title="Página anterior"
          aria-label="Página anterior"
        >
          <ChevronUp className="w-4 h-4" />
        </button>

        <form onSubmit={handlePageSubmit} className="flex items-center gap-1.5 px-1">
          <input
            type="text"
            inputMode="numeric"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={handlePageSubmit}
            aria-label="Página"
            className="w-11 h-6 rounded bg-black/40 border border-white/15 text-center text-[11px] font-semibold text-white focus:outline-none focus:border-white/50"
          />
          <span className="text-[11px] text-zinc-400 font-medium whitespace-nowrap">
            / {totalPages}
          </span>
        </form>

        <button
          type="button"
          onClick={goNext}
          disabled={!canGoNext}
          className="h-7 w-7 rounded hover:bg-white/10 disabled:opacity-25 flex items-center justify-center text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
          title="Próxima página"
          aria-label="Próxima página"
        >
          <ChevronDown className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={goLast}
          disabled={!canGoNext}
          className="h-7 w-7 rounded hover:bg-white/10 disabled:opacity-25 flex items-center justify-center text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
          title="Última página"
          aria-label="Última página"
        >
          <ChevronsDown className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-white/15 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={zoomOut}
          disabled={zoomIndex === 0}
          className="h-7 w-7 rounded hover:bg-white/10 disabled:opacity-25 flex items-center justify-center text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
          title="Reduzir zoom"
          aria-label="Reduzir zoom"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={resetZoom}
          className="h-7 px-1.5 rounded hover:bg-white/10 flex items-center gap-1 text-[11px] font-semibold text-zinc-200 cursor-pointer"
          title="Restaurar zoom (100%)"
          aria-label="Restaurar zoom"
        >
          {zoom !== 1 && <RotateCcw className="w-3 h-3" />}
          <span>{Math.round(zoom * 100)}%</span>
        </button>

        <button
          type="button"
          onClick={zoomIn}
          disabled={zoomIndex === ZOOM_STEPS.length - 1}
          className="h-7 w-7 rounded hover:bg-white/10 disabled:opacity-25 flex items-center justify-center text-zinc-200 cursor-pointer disabled:cursor-not-allowed"
          title="Ampliar"
          aria-label="Ampliar"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        {!embedded && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="h-7 w-7 rounded hover:bg-white/10 flex items-center justify-center text-zinc-200 cursor-pointer"
            title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
            aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
};
