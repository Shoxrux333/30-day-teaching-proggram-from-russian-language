import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import express, { type NextFunction, type Request, type Response } from "express";
import { GoogleGenAI } from "@google/genai";

const GEMINI_TUTOR_MODEL = "gemini-4-hydrogen";
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";
const DAILY_TUTOR_LIMIT = 50;
const MAX_TUTOR_MESSAGE_LEN = 500;
const MAX_TUTOR_IPS = 1000;
const MAX_PROGRESS_BYTES = 128 * 1024; // 128 KB max per learner snapshot
const MAX_DB_BYTES = 32 * 1024 * 1024; // 32 MB hard DB file cap for 512MB container safety
const MAX_LEARNERS = 2000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

// ---------------------------------------------------------------------------
// Server-Internal SQLite Persistence (Zero external DB, strict <512MB tuning)
// ---------------------------------------------------------------------------
interface LearnerRow {
  id: number;
  username: string;
  password_hash: string;
}

interface SqliteStatements {
  findLearner: StatementSync;
  countLearners: StatementSync;
  insertLearner: StatementSync;
  getProgress: StatementSync;
  upsertProgress: StatementSync;
  pageCount: StatementSync;
  pageSize: StatementSync;
}

let sqliteDb: DatabaseSync | null = null;
let stmts: SqliteStatements | null = null;

function initSqlite(): { db: DatabaseSync; stmts: SqliteStatements } {
  if (sqliteDb && stmts) return { db: sqliteDb, stmts };

  const sqlitePath = path.resolve(process.cwd(), "data", "rus_tili.db");
  fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });

  const db = new DatabaseSync(sqlitePath);
  // Strict memory & WAL footprint pragmas for 512 MB Render containers
  db.exec(`
    PRAGMA auto_vacuum = INCREMENTAL;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -2000;
    PRAGMA mmap_size = 0;
    PRAGMA temp_store = FILE;
    PRAGMA wal_autocheckpoint = 100;
    PRAGMA journal_size_limit = 2097152;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS learners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS learner_progress (
      learner_id INTEGER PRIMARY KEY REFERENCES learners(id) ON DELETE CASCADE,
      progress_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  stmts = {
    findLearner: db.prepare(
      "SELECT id, username, password_hash FROM learners WHERE username = ? LIMIT 1"
    ),
    countLearners: db.prepare("SELECT COUNT(*) AS cnt FROM learners"),
    insertLearner: db.prepare(
      "INSERT INTO learners (username, password_hash) VALUES (?, ?)"
    ),
    getProgress: db.prepare(
      "SELECT progress_json, updated_at FROM learner_progress WHERE learner_id = ? LIMIT 1"
    ),
    upsertProgress: db.prepare(
      `INSERT INTO learner_progress (learner_id, progress_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT (learner_id) DO UPDATE SET
         progress_json = excluded.progress_json,
         updated_at = excluded.updated_at`
    ),
    pageCount: db.prepare("PRAGMA page_count"),
    pageSize: db.prepare("PRAGMA page_size"),
  };

  sqliteDb = db;
  return { db, stmts };
}

function getDbSizeBytes(): number {
  const { stmts: s } = initSqlite();
  const countRow = s.pageCount.get() as { page_count?: number } | undefined;
  const sizeRow = s.pageSize.get() as { page_size?: number } | undefined;
  return Number(countRow?.page_count || 0) * Number(sizeRow?.page_size || 4096);
}

function reclaimSqliteMemory(truncateWal = false): void {
  if (!sqliteDb) return;
  try {
    if (truncateWal) {
      sqliteDb.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    }
    sqliteDb.exec("PRAGMA incremental_vacuum(64); PRAGMA shrink_memory;");
  } catch {
    // Non-fatal cleanup
  }
}

function findLearnerByUsername(username: string): LearnerRow | null {
  const { stmts: s } = initSqlite();
  const row = s.findLearner.get(username) as LearnerRow | undefined;
  return row ?? null;
}

function getLearnerCount(): number {
  const { stmts: s } = initSqlite();
  const row = s.countLearners.get() as { cnt?: number } | undefined;
  return Number(row?.cnt || 0);
}

function createLearner(username: string, passwordHash: string): LearnerRow {
  const { stmts: s } = initSqlite();
  const info = s.insertLearner.run(username, passwordHash);
  return {
    id: Number(info.lastInsertRowid),
    username,
    password_hash: passwordHash,
  };
}

function getLearnerProgress(
  learnerId: number
): { progressJson: string; updatedAt: string } | null {
  const { stmts: s } = initSqlite();
  const row = s.getProgress.get(learnerId) as
    | { progress_json: string; updated_at: string }
    | undefined;
  if (!row) return null;
  return { progressJson: row.progress_json, updatedAt: row.updated_at };
}

function upsertLearnerProgress(learnerId: number, progressJson: string): string {
  const { stmts: s } = initSqlite();
  const nowIso = new Date().toISOString();
  s.upsertProgress.run(learnerId, progressJson, nowIso);
  return nowIso;
}

// ---------------------------------------------------------------------------
// Password Hashing (scrypt) & HMAC Bearer Session Tokens
// ---------------------------------------------------------------------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

interface SessionPayload {
  id: number;
  username: string;
  exp: number;
}

function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (
      typeof parsed.id !== "number" ||
      typeof parsed.username !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  learner?: SessionPayload;
}

function requireLearnerAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    res.status(401).json({ error: "Kirish talab qilinadi (Bearer token yo'q)." });
    return;
  }
  const token = auth.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Sessiya muddati tugagan yoki noto'g'ri." });
    return;
  }
  req.learner = payload;
  next();
}

// ---------------------------------------------------------------------------
// Memory-Bounded Per-IP Daily Rate Limiter & Singleton Gemini Client
// ---------------------------------------------------------------------------
const tutorRateMap = new Map<string, { day: string; count: number }>();
let cachedGeminiKey = "";
let cachedGeminiClient: GoogleGenAI | null = null;

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedGeminiClient;
}

function checkTutorRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const today = new Date().toISOString().slice(0, 10);
  if (tutorRateMap.size >= MAX_TUTOR_IPS) {
    for (const [key, val] of tutorRateMap.entries()) {
      if (val.day !== today) tutorRateMap.delete(key);
    }
    if (tutorRateMap.size >= MAX_TUTOR_IPS) {
      const oldestKey = tutorRateMap.keys().next().value;
      if (oldestKey !== undefined) tutorRateMap.delete(oldestKey);
    }
  }
  const entry = tutorRateMap.get(ip);
  if (!entry || entry.day !== today) {
    tutorRateMap.set(ip, { day: today, count: 1 });
    return { allowed: true, remaining: DAILY_TUTOR_LIMIT - 1 };
  }
  if (entry.count >= DAILY_TUTOR_LIMIT) {
    return { allowed: false, remaining: 0 };
  }
  entry.count += 1;
  return { allowed: true, remaining: DAILY_TUTOR_LIMIT - entry.count };
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
async function bootstrap() {
  initSqlite();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "150kb" }));

  // Health & memory guard check for Docker & Render.com
  app.get("/api/health", (_req, res) => {
    const mem = process.memoryUsage();
    const rssMB = Math.round((mem.rss / (1024 * 1024)) * 10) / 10;
    const heapUsedMB = Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10;
    const dbSizeMB = Math.round((getDbSizeBytes() / (1024 * 1024)) * 100) / 100;

    if (rssMB > 240) {
      reclaimSqliteMemory(false);
    }

    res.json({
      ok: true,
      db: "sqlite",
      rssMB,
      heapUsedMB,
      dbSizeMB,
    });
  });

  // Server-Internal SQLite Sync Auth
  app.post("/api/auth/register", (req, res) => {
    try {
      const rawUser =
        typeof req.body?.username === "string"
          ? req.body.username.trim().toLowerCase()
          : "";
      const password =
        typeof req.body?.password === "string" ? req.body.password : "";

      if (!/^[a-z0-9_-]{3,32}$/.test(rawUser)) {
        res.status(400).json({
          error:
            "Foydalanuvchi nomi 3-32 ta belgidan (a-z, 0-9, _, -) iborat bo'lishi kerak.",
        });
        return;
      }
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({
          error: "Parol 6 dan 100 gacha belgidan iborat bo'lishi kerak.",
        });
        return;
      }

      if (getDbSizeBytes() >= MAX_DB_BYTES || getLearnerCount() >= MAX_LEARNERS) {
        reclaimSqliteMemory(true);
        if (getDbSizeBytes() >= MAX_DB_BYTES || getLearnerCount() >= MAX_LEARNERS) {
          res.status(507).json({
            error: "Server xotira limiti to'lgan. JSON eksport funksiyasidan foydalaning.",
          });
          return;
        }
      }

      const existing = findLearnerByUsername(rawUser);
      if (existing) {
        res.status(409).json({
          error: "Bu foydalanuvchi nomi band. Boshqa nom tanlang yoki kiring.",
        });
        return;
      }

      const created = createLearner(rawUser, hashPassword(password));
      const token = signSessionToken({
        id: created.id,
        username: created.username,
      });
      res.status(201).json({ token, username: created.username });
    } catch (err) {
      console.error("Register error:", err);
      res.status(500).json({ error: "Ro'yxatdan o'tishda xatolik yuz berdi." });
    }
  });

  app.post("/api/auth/login", (req, res) => {
    try {
      const rawUser =
        typeof req.body?.username === "string"
          ? req.body.username.trim().toLowerCase()
          : "";
      const password =
        typeof req.body?.password === "string" ? req.body.password : "";

      if (!rawUser || !password) {
        res.status(400).json({ error: "Foydalanuvchi nomi va parolni kiriting." });
        return;
      }

      const learner = findLearnerByUsername(rawUser);
      if (!learner || !verifyPassword(password, learner.password_hash)) {
        res.status(401).json({ error: "Login yoki parol noto'g'ri." });
        return;
      }

      const token = signSessionToken({
        id: learner.id,
        username: learner.username,
      });
      res.json({ token, username: learner.username });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Kirishda xatolik yuz berdi." });
    }
  });

  app.get("/api/progress", requireLearnerAuth, (req: AuthedRequest, res) => {
    try {
      const row = getLearnerProgress(req.learner!.id);
      if (!row) {
        res.json({ progress: null, updatedAt: null });
        return;
      }
      res.json({
        progress: JSON.parse(row.progressJson),
        updatedAt: row.updatedAt,
      });
    } catch (err) {
      console.error("Get progress error:", err);
      res.status(500).json({ error: "Ma'lumotlarni yuklashda xatolik." });
    }
  });

  app.put("/api/progress", requireLearnerAuth, (req: AuthedRequest, res) => {
    try {
      const progress = req.body?.progress;
      if (!progress || typeof progress !== "object" || Array.isArray(progress)) {
        res.status(400).json({ error: "Noto'g'ri progress formati." });
        return;
      }
      const serialized = JSON.stringify(progress);
      if (Buffer.byteLength(serialized, "utf8") > MAX_PROGRESS_BYTES) {
        res.status(413).json({ error: "Progress hajmi 128 KB dan oshmasligi kerak." });
        return;
      }
      if (getDbSizeBytes() >= MAX_DB_BYTES) {
        reclaimSqliteMemory(true);
        if (getDbSizeBytes() >= MAX_DB_BYTES) {
          res.status(507).json({
            error: "Server xotira limiti to'lgan. JSON eksportdan foydalaning.",
          });
          return;
        }
      }
      const updatedAt = upsertLearnerProgress(req.learner!.id, serialized);
      res.json({ ok: true, updatedAt });
    } catch (err) {
      console.error("Save progress error:", err);
      res.status(500).json({ error: "Ma'lumotlarni saqlashda xatolik." });
    }
  });

  // AI Tutor Endpoint (Rate-limited, sanitized, curriculum-bounded)
  app.post("/api/tutor", async (req, res) => {
    const clientIp =
      req.ip ||
      (typeof req.headers["x-forwarded-for"] === "string"
        ? req.headers["x-forwarded-for"].split(",")[0].trim()
        : "unknown");

    const limitResult = checkTutorRateLimit(clientIp);
    if (!limitResult.allowed) {
      res.status(429).json({
        error:
          "Bugungi kunlik AI ustoz limiti tugadi (50 ta so'rov). Ertaga yana davom eting.",
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          "AI ustoz hozircha sozlanmagan (GEMINI_API_KEY muhit o'zgaruvchisi kerak).",
      });
      return;
    }

    const rawMessage =
      typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!rawMessage) {
      res.status(400).json({ error: "Xabar matni bo'sh bo'lmasligi kerak." });
      return;
    }
    if (rawMessage.length > MAX_TUTOR_MESSAGE_LEN) {
      res.status(400).json({
        error: `Xabar uzunligi ${MAX_TUTOR_MESSAGE_LEN} belgidan oshmasligi kerak.`,
      });
      return;
    }

    const parsedDay = Number(req.body?.currentDay);
    const currentDay = Number.isInteger(parsedDay)
      ? Math.min(30, Math.max(1, parsedDay))
      : 1;

    const allowedScenarios: Record<string, string> = {
      tanishuv: "1-hafta: Tanishuv (salomlashish, ism, shahar, kasb)",
      oila: "2-hafta: Oila (qarindoshlar, egalik olmoshlari, sifatlar)",
      dokon: "3-hafta: Do'kon va restoran (narx, xarid, taom buyurtma)",
      yol: "4-hafta: Yo'l so'rash va shahar (yo'nalishlar, joylashuv)",
    };
    const scenarioKey =
      typeof req.body?.scenario === "string" && req.body.scenario in allowedScenarios
        ? req.body.scenario
        : "tanishuv";

    const learnerName =
      typeof req.body?.learnerName === "string"
        ? req.body.learnerName.trim().slice(0, 40)
        : "";

    const allowedVocab =
      typeof req.body?.allowedVocabulary === "string"
        ? req.body.allowedVocabulary.slice(0, 4500)
        : "";

    // Strictly sanitize history: accept ONLY 'user' and 'model' roles
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const safeContents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
    for (const item of rawHistory.slice(-16)) {
      if (
        item &&
        (item.role === "user" || item.role === "model") &&
        typeof item.text === "string" &&
        item.text.trim().length > 0
      ) {
        safeContents.push({
          role: item.role,
          parts: [{ text: item.text.trim().slice(0, 1000) }],
        });
      }
    }
    safeContents.push({ role: "user", parts: [{ text: rawMessage }] });

    const systemInstruction = [
      `You are a friendly Russian tutor for an absolute beginner (Uzbek speaker).`,
      `Use ONLY the vocabulary and grammar from Days 1..${currentDay}.`,
      `Short sentences (max 8 words).`,
      `After each student reply: (1) answer in Russian, (2) if there is a mistake, give the corrected sentence and a one-line explanation in Uzbek, (3) ask one follow-up question.`,
      `Never introduce new words outside the curriculum without translating them to Uzbek.`,
      `Current scenario: ${allowedScenarios[scenarioKey]}.`,
      learnerName ? `Student name: ${learnerName}.` : "",
      allowedVocab ? `Allowed curriculum words (Days 1..${currentDay}): ${allowedVocab}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const ai = getGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: GEMINI_TUTOR_MODEL,
        contents: safeContents,
        config: {
          systemInstruction,
        },
      });

      const replyText = (response.text || "").trim();
      if (!replyText) {
        res.status(502).json({ error: "AI ustoz bo'sh javob qaytardi. Qayta urinib ko'ring." });
        return;
      }

      res.json({
        reply: replyText,
        remaining: limitResult.remaining,
      });
    } catch (err: unknown) {
      console.error("Gemini tutor error:", err);
      const msg = err instanceof Error ? err.message : "AI ustoz xatoligi";
      res.status(502).json({
        error: `AI ustoz bilan bog'lanib bo'lmadi: ${msg}`,
      });
    }
  });

  const httpServer = http.createServer(app);

  // Serve Vite in dev or immutable static dist/ in production
  if (!IS_PROD) {
    if (process.env.ENABLE_HMR !== "true") {
      app.get("/@vite/client", (_req, res) => {
        res.type("application/javascript").send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: process.env.ENABLE_HMR === "true" ? undefined : false,
        hmr:
          process.env.ENABLE_HMR === "true"
            ? { server: httpServer }
            : false,
        watch: process.env.ENABLE_HMR === "true" ? {} : null,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(
      "/assets",
      express.static(path.join(distDir, "assets"), {
        maxAge: "1y",
        immutable: true,
        etag: true,
        lastModified: false,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: 0,
        etag: true,
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const shutdown = () => {
    reclaimSqliteMemory(true);
    if (sqliteDb) {
      try {
        sqliteDb.close();
      } catch {
        // Ignore on exit
      }
      sqliteDb = null;
      stmts = null;
    }
    httpServer.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Rus tili 30 kun server running on http://0.0.0.0:${PORT} (SQLite)`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
