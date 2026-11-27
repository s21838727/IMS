import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "2mb" }));

const PORT = 3000;

// Lightweight shared JSON store so QR code mobile requests sync with desktop
const DATA_DIR = path.resolve(__dirname, "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

interface StoreData {
  parts: any[] | null;
  requisitions: any[];
}

function readStore(): StoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      return {
        parts: Array.isArray(parsed.parts) ? parsed.parts : null,
        requisitions: Array.isArray(parsed.requisitions) ? parsed.requisitions : []
      };
    }
  } catch (err) {
    console.error("Failed to read store:", err);
  }
  return { parts: null, requisitions: [] };
}

function writeStore(data: StoreData) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write store:", err);
  }
}

// Initialize Gemini AI client if API key is present
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Shared Inventory & Requisition Sync Routes
app.get("/api/data", (_req, res) => {
  res.json(readStore());
});

app.put("/api/parts", (req, res) => {
  if (!Array.isArray(req.body?.parts)) {
    return res.status(400).json({ error: "無效的零件資料格式" });
  }
  const partsList = req.body.parts;
  const store = readStore();
  store.parts = partsList;
  writeStore(store);
  res.json({ ok: true, count: partsList.length });
});

app.post("/api/requisitions", (req, res) => {
  const newReq = req.body?.requisition;
  if (!newReq || typeof newReq !== "object" || !newReq.reqNo || !Array.isArray(newReq.items)) {
    return res.status(400).json({ error: "無效的領用申請單資料" });
  }
  const store = readStore();
  store.requisitions = [newReq, ...store.requisitions];
  writeStore(store);
  res.json({ ok: true, requisition: newReq });
});

app.put("/api/requisitions", (req, res) => {
  if (!Array.isArray(req.body?.requisitions)) {
    return res.status(400).json({ error: "無效的領用單清單格式" });
  }
  const store = readStore();
  store.requisitions = req.body.requisitions;
  writeStore(store);
  res.json({ ok: true, count: store.requisitions.length });
});

// API Routes
app.post("/api/ai-analyze", async (req, res) => {
  try {
    const { inventory, requisitions } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ 
        error: "未設定 GEMINI_API_KEY，請確認 Settings > Secrets 設定。" 
      });
    }

    const prompt = `
你是一位專業的工廠營運與庫存管理專家。請針對以下「部門零件庫存與領用記錄」進行深度分析，並提供繁體中文的專業改善建議：

【目前零件庫存資料】
${JSON.stringify(inventory, null, 2)}

【近期領用申請記錄】
${JSON.stringify(requisitions, null, 2)}

請以 JSON 格式回傳分析結果（確保是合法的 JSON，不要有額外 markdown 標記以外的損毀），包含以下欄位：
1. "summary": 整體庫存健康狀況摘要（字數 100 字左右）。
2. "lowStockWarnings": 針對低於安全庫存或消耗異常的零件給出警告與補貨建議清單（陣列，每個項目包含 partName, reason, suggestedAction）。
3. "departmentAnalysis": 各部門領用趨勢分析與成本控管建議（陣列，每個項目包含 department, trend, suggestion）。
4. "actionableTips": 3點針對倉庫管理與成本節約的最佳實踐建議（陣列字串）。
`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const resultText = response.text || "{}";
    const data = JSON.parse(resultText);
    res.json(data);
  } catch (error: any) {
    console.error("Gemini AI Analysis Error:", error);
    res.status(500).json({ error: error.message || "AI 分析失敗，請稍後再試。" });
  }
});

// Fetch CSV from a shared Google Sheet URL (supports targeting a specific sheet tab like 庫存量)
app.post("/api/fetch-gsheet", async (req, res) => {
  try {
    const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    const rawSpreadsheetId = typeof req.body?.spreadsheetId === "string" ? req.body.spreadsheetId.trim() : "";
    const rawSheetName = typeof req.body?.sheetName === "string" ? req.body.sheetName.trim().slice(0, 100) : "";

    let candidateUrls: string[] = [];

    if (rawUrl) {
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return res.status(400).json({ error: "網址格式不正確，請貼上完整的 Google Sheet 連結。" });
      }

      if (parsed.protocol !== "https:" || parsed.hostname !== "docs.google.com" || !parsed.pathname.startsWith("/spreadsheets/")) {
        return res.status(400).json({ error: "僅支援 https://docs.google.com/spreadsheets/ 網域的 Google Sheet 連結。" });
      }

      const pubMatch = parsed.pathname.match(/^\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)\/pub/);
      const docMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);

      const gidFromSearch = parsed.searchParams.get("gid");
      const gidFromHash = parsed.hash.match(/gid=(\d+)/)?.[1];
      const gid = (gidFromSearch && /^\d+$/.test(gidFromSearch))
        ? gidFromSearch
        : (gidFromHash && /^\d+$/.test(gidFromHash) ? gidFromHash : null);

      if (pubMatch) {
        candidateUrls.push(`https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/pub?output=csv${gid ? `&gid=${gid}&single=true` : ""}`);
      } else if (docMatch) {
        if (rawSheetName) {
          candidateUrls.push(`https://docs.google.com/spreadsheets/d/${docMatch[1]}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(rawSheetName)}`);
        }
        candidateUrls.push(`https://docs.google.com/spreadsheets/d/${docMatch[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`);
      } else {
        return res.status(400).json({ error: "無法解析此 Google Sheet ID，請確認連結是否正確。" });
      }
    } else if (rawSpreadsheetId && /^[a-zA-Z0-9-_]{20,}$/.test(rawSpreadsheetId)) {
      if (rawSheetName) {
        candidateUrls.push(`https://docs.google.com/spreadsheets/d/${rawSpreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(rawSheetName)}`);
      }
      candidateUrls.push(`https://docs.google.com/spreadsheets/d/${rawSpreadsheetId}/export?format=csv`);
    } else {
      return res.status(400).json({ error: "請提供 Google Sheet 網址或試算表 ID。" });
    }

    let lastError = "無法讀取該 Google Sheet，請確認已開啟「知道連結的任何人均可檢視」權限，或先登入 Google 帳號。";
    for (const exportUrl of candidateUrls) {
      const response = await fetch(exportUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        redirect: "follow"
      });

      if (!response.ok) {
        continue;
      }

      const contentType = response.headers.get("content-type") || "";
      const csvText = await response.text();

      if (contentType.includes("text/html") || csvText.trim().startsWith("<!DOCTYPE") || csvText.trim().startsWith("<html")) {
        lastError = "此 Google Sheet 尚未開放檢視權限（回傳登入頁面），請先登入 Google 帳號或開放連結檢視權限。";
        continue;
      }

      if (csvText.trim()) {
        return res.json({ csv: csvText });
      }
    }

    return res.status(400).json({ error: lastError });
  } catch (error: any) {
    console.error("Fetch Google Sheet Error:", error);
    res.status(500).json({ error: "讀取 Google Sheet 時發生錯誤，請稍後再試或改用貼上 CSV。" });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
