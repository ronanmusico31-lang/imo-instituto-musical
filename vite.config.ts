import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const APP_BUILD_ID = String(Date.now());

function emitVersionJsonPlugin(buildId: string) {
  return {
    name: 'imo-emit-version-json',
    apply: 'build' as const,
    transformIndexHtml(html: string) {
      const tag = `<script>window.__IMO_HTML_BUILD_ID__=${JSON.stringify(buildId)};</script>`;
      return html.replace('</head>', `    ${tag}\n  </head>`);
    },
    generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void }) {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ buildId, generatedAt: new Date().toISOString() }),
      });
    },
    closeBundle() {
      const dir = path.resolve(__dirname, 'dist/assets/aistudio');
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir)) {
        if (entry.toLowerCase().endsWith('.pdf')) {
          try {
            fs.unlinkSync(path.join(dir, entry));
          } catch {
            // ignore removal error
          }
        }
      }
    },
  };
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      emitVersionJsonPlugin(APP_BUILD_ID),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [],
        workbox: {
          cacheId: 'imo-portal-v49',
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          navigateFallback: null,
          globPatterns: [
            'icon.svg',
            'mask-icon.svg',
            'apple-touch-icon.png',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
          ],
          globIgnores: ['mediapipe/**', 'assets/aistudio/**', 'assets/baixo-book/**', 'assets/musicalizacao-book/**', 'assets/teclado-book/**', 'assets/teoria-book/**', 'assets/cordas-book/**', 'assets/guitarra1-book/**', 'assets/guitarra2-book/**', 'assets/guitarra3-book/**', 'assets/guitarra4-book/**', 'assets/ukulele-book/**', 'version.json', '**/*.html', '**/*.js', '**/*.css'],
          runtimeCaching: [
            {
              urlPattern: /\/version\.json/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'imo-html-v49',
                networkTimeoutSeconds: 6,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24,
                },
              },
            },
            {
              urlPattern: ({ request }) =>
                request.destination === 'script' ||
                request.destination === 'style' ||
                request.destination === 'worker',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'imo-assets-v49',
                networkTimeoutSeconds: 6,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24,
                },
              },
            },
            {
              urlPattern: /\/assets\/aistudio\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-media-v1',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: /\/assets\/baixo-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-baixo-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/musicalizacao-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-musicalizacao-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/teclado-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-teclado-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/teoria-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-teoria-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/cordas-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-cordas-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/guitarra1-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-guitarra1-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/guitarra2-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-guitarra2-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/guitarra3-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-guitarra3-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/guitarra4-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-guitarra4-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
            {
              urlPattern: /\/assets\/ukulele-book\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'imo-ukulele-book-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
              },
            },
          ],
        },
        manifest: {
          id: '/',
          start_url: '/',
          scope: '/',
          name: 'Instituto Musical Online',
          short_name: 'IMO',
          description: 'Sua jornada musical começa aqui. O método definitivo para a sua evolução.',
          theme_color: '#09090b',
          background_color: '#09090b',
          display: 'standalone',
          orientation: 'any',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        },
        devOptions: {
          enabled: false,
        }
      })
    ],
    define: {
      __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
