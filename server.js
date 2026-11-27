/**
 * Servidor estático mínimo para el Optimizador de Imágenes de Producto.
 * Sin dependencias: usa solo el módulo http de Node.js.
 *
 *   npm start              → http://localhost:3000
 *   PORT=8080 npm start    → http://localhost:8080
 *
 * Variables de entorno:
 *   PORT      Puerto de escucha (por defecto 3000).
 *   HOST      Interfaz de escucha (por defecto 0.0.0.0).
 *   COI=0     Desactiva las cabeceras de aislamiento de origen cruzado
 *             (se usan para acelerar la IA; solo desactívalas si agregas
 *             recursos de terceros sin cabecera CORP).
 */
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const COI = process.env.COI !== "0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const BLOCKED = new Set(["server.js", "package.json", "package-lock.json"]);

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end("Method Not Allowed");
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400);
    return res.end("Bad Request");
  }

  if (pathname.endsWith("/")) pathname += "index.html";
  const rel = pathname.replace(/^[/\\]+/, "");
  const segments = rel.split(/[/\\]/);
  // No servir archivos ocultos (.git, .env, etc.) ni archivos internos
  if (segments.some((s) => s.startsWith(".")) || BLOCKED.has(rel.toLowerCase())) {
    res.writeHead(404);
    return res.end("Not Found");
  }

  const file = path.resolve(ROOT, rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not Found");
    }

    const ext = path.extname(file).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
    };

    // Aislamiento de origen cruzado: habilita multithreading en ONNX Runtime (IA).
    // Los CDNs usados (jsDelivr e IMG.LY) envían CORP: cross-origin, así que funciona.
    if (COI) {
      headers["Cross-Origin-Opener-Policy"] = "same-origin";
      headers["Cross-Origin-Embedder-Policy"] = "require-corp";
    }

    res.writeHead(200, headers);
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Optimizador listo en http://localhost:${PORT}`);
  console.log(`Aislamiento de origen (IA multihilo): ${COI ? "activado" : "desactivado"}`);
});
