import { useState, useEffect } from "react";
import { Download, WifiOff, CheckCircle2, Smartphone, X, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent;
    const isAppleTouch = /iPad|iPhone|iPod/.test(ua);
    const isIpadOS =
      window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1;
    setIsIOS(isAppleTouch || isIpadOS);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    canInstall: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    promptInstall,
  };
}

export function PWAInstallButton() {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!canInstall && !isIOS) return null;

  const handleClick = async () => {
    if (canInstall) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <Button
        onClick={handleClick}
        variant="outline"
        className="rounded-full px-4 py-2 h-auto text-xs font-bold uppercase tracking-wider bg-zinc-900 text-emerald-400 hover:bg-zinc-800 hover:text-emerald-300 border border-emerald-500/35 gap-2 flex items-center"
        title="Instalar App IMO para acesso rápido e modo offline ADM"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Instalar App</span>
      </Button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm uppercase tracking-wider">
                <Smartphone className="h-4 w-4" />
                <span>Instalar no iPhone / iPad</span>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-zinc-400 hover:text-white p-1"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="text-xs text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Toque no ícone <strong>Compartilhar</strong> na barra inferior do Safari.
              </li>
              <li>
                Role e selecione <strong>Adicionar à Tela de Início</strong>.
              </li>
              <li>
                Confirme em <strong>Adicionar</strong> para usar como aplicativo e habilitar o acesso offline para administradores.
              </li>
            </ol>
            <Button
              onClick={() => setShowIOSGuide(false)}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold"
            >
              Entendi
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export async function forceClearAppCacheAndReload(): Promise<void> {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    toast.error("Você está sem internet. Conecte-se para atualizar o aplicativo.");
    return;
  }

  toast.loading("Buscando a versão mais recente...", { id: "imo-force-update" });

  try {
    sessionStorage.removeItem("imo_reloaded_for_build");
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            if (reg.waiting) {
              reg.waiting.postMessage({ type: "SKIP_WAITING" });
            }
            await Promise.race([
              reg.update().catch(() => undefined),
              new Promise((resolve) => window.setTimeout(resolve, 2000)),
            ]);
            if (reg.waiting) {
              reg.waiting.postMessage({ type: "SKIP_WAITING" });
            }
          } catch {
            // ignore individual SW update errors
          }
          return reg.unregister().catch(() => false);
        })
      );
    }

    if ("caches" in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key).catch(() => false)));
    }
  } catch {
    // Continue to hard reload even if cache cleanup is partially restricted
  }

  const ts = String(Date.now());
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3000);
    await fetch(`/?_refresh=${ts}`, {
      cache: "reload",
      credentials: "include",
      signal: controller.signal,
      headers: { "Cache-Control": "no-cache, no-store, must-revalidate", Pragma: "no-cache" },
    }).catch(() => undefined);
    window.clearTimeout(timeoutId);
  } catch {
    // ignore prefetch failures
  }

  const url = new URL(window.location.href);
  url.searchParams.delete("_v");
  url.searchParams.set("_refresh", ts);
  window.location.replace(url.toString());
}

export function PWAForceUpdateButton() {
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdate = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    await forceClearAppCacheAndReload();
    setIsUpdating(false);
  };

  return (
    <Button
      type="button"
      onClick={handleUpdate}
      disabled={isUpdating}
      variant="outline"
      className="rounded-full px-3.5 py-2 h-auto text-xs font-bold uppercase tracking-wider bg-zinc-900 text-sky-300 hover:bg-zinc-800 hover:text-sky-200 border border-sky-500/35 gap-1.5 flex items-center cursor-pointer"
      title="Limpar cache antigo e carregar a versão mais recente do aplicativo"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${isUpdating ? "animate-spin" : ""}`} />
      <span className="hidden sm:inline">{isUpdating ? "Atualizando..." : "Atualizar"}</span>
    </Button>
  );
}

export function OfflineIndicator({ isOffline }: { isOffline: boolean }) {
  if (!isOffline) return null;

  return (
    <div className="sticky top-0 z-40 w-full bg-amber-500/15 border-b border-amber-500/35 backdrop-blur-md px-4 py-2">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
        <div className="flex items-center gap-2 font-semibold">
          <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
          <span>
            Modo Offline Exclusivo ADM ativo — alterações ficam salvas neste dispositivo e sincronizam automaticamente ao reconectar.
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Cache Local Ativo
        </span>
      </div>
    </div>
  );
}
