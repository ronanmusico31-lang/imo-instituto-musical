import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Polyfill localStorage and sessionStorage inside sandboxed or cross-origin iframes (like AI Studio previews)
// to prevent "SecurityError: The operation is insecure" DOMExceptions in iOS/Safari/Chrome.
if (typeof window !== "undefined") {
  const polyfillStorage = (storageType: "localStorage" | "sessionStorage") => {
    try {
      const testKey = `__test_${storageType}__`;
      window[storageType].setItem(testKey, "1");
      window[storageType].removeItem(testKey);
    } catch (e) {
      console.warn(`Access to window.${storageType} is blocked. Polyfilling with in-memory storage.`);
      const memoryStore: Record<string, string> = {};
      const mockStorage = {
        getItem: (key: string): string | null => {
          return key in memoryStore ? memoryStore[key] : null;
        },
        setItem: (key: string, value: string): void => {
          memoryStore[key] = String(value);
        },
        removeItem: (key: string): void => {
          delete memoryStore[key];
        },
        clear: (): void => {
          for (const key in memoryStore) {
            delete memoryStore[key];
          }
        },
        key: (index: number): string | null => {
          const keys = Object.keys(memoryStore);
          return keys[index] || null;
        },
        get length(): number {
          return Object.keys(memoryStore).length;
        }
      };
      
      if (storageType === "localStorage") {
        (window as Window & { __IMO_STORAGE_POLYFILLED__?: boolean }).__IMO_STORAGE_POLYFILLED__ = true;
      }

      try {
        Object.defineProperty(window, storageType, {
          value: mockStorage,
          writable: true,
          configurable: true
        });
      } catch (overrideError) {
        // Fallback if property define is blocked: just patch the prototype or global properties
        console.error(`Failed to defineProperty for window.${storageType}:`, overrideError);
      }
    }
  };

  polyfillStorage("localStorage");
  polyfillStorage("sessionStorage");
}

// Register service worker for PWA in production; in dev mode clean any leftover dev SW so updates appear instantly
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  try {
    const isIframe = window.self !== window.top;
    if (import.meta.env.DEV) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.getRegistrations().then(async (regs) => {
        if (regs.length > 0) {
          await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
          if ("caches" in window) {
            const keys = await caches.keys().catch(() => [] as string[]);
            await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
          }
          if (hadController && !sessionStorage.getItem("imo_dev_sw_cleaned")) {
            sessionStorage.setItem("imo_dev_sw_cleaned", "1");
            window.location.reload();
          }
        }
      }).catch(() => {});
    } else if (!isIframe) {
      const CURRENT_CACHE_TAG = "v49";

      const clearAppShellCaches = async (preserveCurrentTag = false) => {
        if (!("caches" in window)) return;
        try {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((k) => {
                if (k.startsWith("imo-media-") || k.includes("-book-")) {
                  return false;
                }
                const isShellBucket =
                  k.startsWith("imo-portal-") ||
                  k.startsWith("imo-html-") ||
                  k.startsWith("imo-assets-") ||
                  k.startsWith("workbox-");
                if (!isShellBucket) return false;
                if (preserveCurrentTag && k.includes(CURRENT_CACHE_TAG)) {
                  return false;
                }
                return true;
              })
              .map((k) => caches.delete(k).catch(() => false))
          );
        } catch {
          // ignore cache cleanup restrictions
        }
      };

      const cleanCacheBustQueryParams = () => {
        try {
          const url = new URL(window.location.href);
          let changed = false;
          for (const key of ["_v", "_t", "_refresh"]) {
            if (url.searchParams.has(key)) {
              url.searchParams.delete(key);
              changed = true;
            }
          }
          if (changed) {
            const cleanSearch = url.searchParams.toString();
            window.history.replaceState(
              {},
              "",
              url.pathname + (cleanSearch ? `?${cleanSearch}` : "") + url.hash
            );
          }
        } catch {
          // ignore history errors
        }
      };

      // Every time the user enters the app online, clear cached app-shell files immediately
      // while preserving media and workbook page caches for fast reading.
      if (navigator.onLine) {
        void clearAppShellCaches(false);
      } else {
        void clearAppShellCaches(true);
      }

      // Live build-version check: detects new published builds even if an older SW stalled
      const currentBuildId =
        typeof __APP_BUILD_ID__ !== "undefined" ? __APP_BUILD_ID__ : "";
      let versionCheckInFlight = false;

      const checkLatestBuildVersion = async () => {
        if (!currentBuildId || !navigator.onLine || versionCheckInFlight) return;
        versionCheckInFlight = true;
        try {
          const resp = await fetch(`/version.json?_t=${Date.now()}`, {
            cache: "no-store",
            credentials: "include",
            headers: {
              "Cache-Control": "no-cache, no-store, must-revalidate",
              Pragma: "no-cache",
            },
          });
          if (!resp.ok) return;
          const data = (await resp.json()) as { buildId?: string };
          if (!data?.buildId) return;

          if (data.buildId === currentBuildId) {
            try {
              sessionStorage.removeItem("imo_reloaded_for_build");
            } catch {
              // ignore storage errors
            }
            cleanCacheBustQueryParams();
            return;
          }

          const reloadGuardKey = "imo_reloaded_for_build";
          if (sessionStorage.getItem(reloadGuardKey) === data.buildId) return;
          sessionStorage.setItem(reloadGuardKey, data.buildId);

          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
          await clearAppShellCaches(false);

          const ts = String(Date.now());
          await fetch(`/?_v=${encodeURIComponent(data.buildId)}&_t=${ts}`, {
            cache: "reload",
            credentials: "include",
            headers: {
              "Cache-Control": "no-cache, no-store, must-revalidate",
              Pragma: "no-cache",
            },
          }).catch(() => undefined);

          const url = new URL(window.location.href);
          url.searchParams.set("_v", data.buildId);
          url.searchParams.set("_t", ts);
          window.location.replace(url.toString());
        } catch {
          // Ignore transient network errors when checking version
        } finally {
          versionCheckInFlight = false;
        }
      };

      checkLatestBuildVersion();
      window.setInterval(checkLatestBuildVersion, 30 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && navigator.onLine) {
          void clearAppShellCaches(false);
          void checkLatestBuildVersion();
        }
      });
      window.addEventListener("focus", () => {
        if (navigator.onLine) {
          void clearAppShellCaches(false);
          void checkLatestBuildVersion();
        }
      });
      window.addEventListener("pageshow", () => {
        if (navigator.onLine) {
          void clearAppShellCaches(false);
          void checkLatestBuildVersion();
        }
      });
      window.addEventListener("online", () => {
        void clearAppShellCaches(false);
        void checkLatestBuildVersion();
      });

      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });

      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          updateSW(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          if (registration.waiting) {
            updateSW(true);
          }
          const checkForUpdates = () => {
            if (navigator.onLine) {
              registration.update().catch(() => {});
            }
          };
          checkForUpdates();
          window.setInterval(checkForUpdates, 30 * 1000);
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") {
              checkForUpdates();
            }
          });
          window.addEventListener("pageshow", checkForUpdates);
        },
      });
    } else {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister().catch(() => {}));
      }).catch(() => {});
    }
  } catch (error) {
    console.warn("Service worker registration failed:", error);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
