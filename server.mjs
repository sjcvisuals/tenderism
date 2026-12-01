import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "data");
const storePath = path.join(dataDir, "ng.json");
const uploadDir = path.join(dataDir, "uploads");
const password = process.env.TENDER_PASSWORD || "";
const token = password ? crypto.createHash("sha256").update(password).digest("hex") : "";
const port = Number(process.env.PORT || 8787);
const maxBytes = 8 * 1024 * 1024;

const types = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(storePath, "utf8"));
  } catch {
    return { answers: {}, files: {}, receipt: "" };
  }
}

function writeStore(state) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(state, null, 2));
}

function authed(req) {
  if (!password) return true;
  const cookie = req.headers.cookie || "";
  return cookie.split(";").some((part) => part.trim() === `tender=${token}`);
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes + 1024 * 1024) {
        reject(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function signedCookie(req) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  return `tender=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");

  if (url.pathname === "/login" && !password) {
    res.writeHead(302, { location: "/" });
    res.end();
    return;
  }

  if (url.pathname === "/api/login" && req.method === "POST") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    if (!password || body.password !== password) {
      send(res, 401, { ok: false });
      return;
    }
    send(res, 200, { ok: true }, { "set-cookie": signedCookie(req) });
    return;
  }

  if (password && !authed(req) && url.pathname !== "/login") {
    if (url.pathname.startsWith("/api/")) {
      send(res, 401, { ok: false });
      return;
    }
    res.writeHead(302, { location: "/login" });
    res.end();
    return;
  }

  if (url.pathname === "/api/ng" && req.method === "GET") {
    send(res, 200, { shared: Boolean(password), state: readStore() });
    return;
  }

  if (url.pathname === "/api/ng" && req.method === "PUT") {
    const incoming = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const next = {
      answers: incoming.answers && typeof incoming.answers === "object" ? incoming.answers : {},
      files: incoming.files && typeof incoming.files === "object" ? incoming.files : {},
      receipt: typeof incoming.receipt === "string" ? incoming.receipt.slice(0, 4000) : "",
    };
    writeStore(next);
    send(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/ng/file" && req.method === "POST") {
    const incoming = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const name = path.basename(String(incoming.name || "file"));
    const question = String(incoming.question || "").replace(/[^a-z0-9-]/gi, "");
    if (!question || !name) {
      send(res, 400, { ok: false });
      return;
    }
    const bytes = Buffer.from(String(incoming.data || ""), "base64");
    if (!bytes.length || bytes.length > maxBytes) {
      send(res, 413, { ok: false });
      return;
    }
    const id = crypto.randomBytes(8).toString("hex");
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, id), bytes);
    const record = { id, name, type: String(incoming.type || "application/octet-stream"), question };
    const state = readStore();
    state.files[question] = [...(state.files[question] || []), record];
    writeStore(state);
    fs.writeFileSync(path.join(uploadDir, `${id}.json`), JSON.stringify(record));
    send(res, 200, record);
    return;
  }

  if (url.pathname.startsWith("/api/ng/file/") && req.method === "GET") {
    const id = path.basename(url.pathname).replace(/[^a-f0-9]/gi, "");
    const metaPath = path.join(uploadDir, `${id}.json`);
    const filePath = path.join(uploadDir, id);
    if (!id || !fs.existsSync(metaPath) || !fs.existsSync(filePath)) {
      send(res, 404, { ok: false });
      return;
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    res.writeHead(200, {
      "content-type": meta.type || "application/octet-stream",
      "content-disposition": `attachment; filename="${String(meta.name).replace(/["\r\n]/g, "")}"`,
      "cache-control": "no-store",
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  const requested = url.pathname === "/" ? "/index.html" : url.pathname === "/login" ? "/login.html" : decodeURIComponent(url.pathname);
  const segments = requested.split("/");
  if (requested.includes("\0") || requested.includes("..") || segments.some((part) => part.startsWith("."))) {
    send(res, 404, "Not found", { "content-type": "text/plain; charset=utf-8" });
    return;
  }
  const filePath = path.normalize(path.join(root, requested));
  const inside = filePath.startsWith(root + path.sep);
  if (!inside || filePath.startsWith(dataDir + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    send(res, 404, "Not found", { "content-type": "text/plain; charset=utf-8" });
    return;
  }
  res.writeHead(200, { "content-type": types[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Tenderism listening on ${port}`);
});
