import express from "express";
import { createServer as createHttpServer } from "http";
import { createServer as createViteServer } from "vite";
import path from "path";
import { MongoClient, ServerApiVersion } from "mongodb";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

function fixMongoUri(uri: string): string {
  try {
    // If the URI has multiple @ symbols, it's likely an unencoded password
    const parts = uri.match(/^(mongodb(?:\+srv)?:\/\/[^:]+:)(.*)(@[^@]+)$/);
    if (parts && parts[2].includes("@")) {
      const [_, prefix, password, suffix] = parts;
      return `${prefix}${encodeURIComponent(password)}${suffix}`;
    }
  } catch (e) {
    console.error("Error fixing MongoDB URI:", e);
  }
  return uri;
}

const RAW_MONGODB_URI = process.env.MONGODB_URI || "mongodb+srv://profronanbarbosa:311200Aa%40@cluster0.natpmsi.mongodb.net/?appName=Cluster0";
const MONGODB_URI = fixMongoUri(RAW_MONGODB_URI);
const JWT_SECRET = process.env.JWT_SECRET || "imo-secret-key-2024";
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  app.use(express.json());

  // Prevent direct downloading of raw source PDFs stored under /assets/aistudio/
  app.use((req, res, next) => {
    const reqPath = (req.path || "").toLowerCase();
    if (reqPath.startsWith("/assets/aistudio/") && reqPath.endsWith(".pdf")) {
      res.status(403).send("Acesso protegido: utilize o leitor interno do aplicativo.");
      return;
    }
    next();
  });

  let db: any;
  /* 
  // MongoDB Disabled for Demo Mode
  const client = new MongoClient(MONGODB_URI, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    }
  });

  async function getDb() {
    if (db) return db;
    try {
      await client.connect();
      db = client.db("imo_database");
      console.log("Connected to MongoDB");
      return db;
    } catch (err) {
      console.error("Failed to connect to MongoDB", err);
      throw new Error("Database connection failed");
    }
  }

  // Initial connection attempt
  getDb().catch(() => {});
  */

  // API Routes (Mocked for Demo)
  app.post("/api/register", async (req, res) => {
    const { email, name } = req.body;
    res.status(201).json({ token: "demo-token", user: { email, name: name || "Aluno Demo" } });
  });

  app.post("/api/login", async (req, res) => {
    const { email } = req.body;
    res.json({ token: "demo-token", user: { email, name: "Aluno Demo" } });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    // Serve a cache-clearing, self-unregistering Service Worker in dev mode so browsers
    // with previously cached dev Service Workers immediately break free and load fresh code.
    app.get(["/sw.js", "/dev-sw.js"], (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.clients.claim();
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((client) => client.navigate(client.url));
    } catch (e) {}
  })());
});
      `.trim());
    });

    const isHmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use((_req, res, next) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const setNoStoreHeaders = (res: express.Response) => {
      res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"
      );
      res.setHeader("CDN-Cache-Control", "no-store");
      res.setHeader("Surrogate-Control", "no-store");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.removeHeader("ETag");
      res.removeHeader("Last-Modified");
    };

    app.get(
      ["/index.html", "/sw.js", "/registerSW.js", "/manifest.webmanifest", "/version.json"],
      (req, res, next) => {
        const fileName = req.path.replace(/^\//, "");
        const target = path.join(distPath, fileName);
        setNoStoreHeaders(res);
        res.sendFile(target, { etag: false, lastModified: false }, (err) => {
          if (err) next();
        });
      }
    );

    app.use(
      express.static(distPath, {
        etag: false,
        lastModified: false,
        setHeaders: (res, filePath) => {
          const fileName = path.basename(filePath);
          if (
            fileName === "index.html" ||
            fileName === "sw.js" ||
            fileName === "registerSW.js" ||
            fileName === "manifest.webmanifest" ||
            fileName === "version.json" ||
            fileName.startsWith("workbox-")
          ) {
            setNoStoreHeaders(res);
          }
        },
      })
    );
    app.get("*", (req, res) => {
      if (req.path.startsWith("/assets/") || req.path.startsWith("/mediapipe/")) {
        setNoStoreHeaders(res);
        res.status(404).send("Not found");
        return;
      }
      setNoStoreHeaders(res);
      res.sendFile(path.join(distPath, "index.html"), { etag: false, lastModified: false });
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
