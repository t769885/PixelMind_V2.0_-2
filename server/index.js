import express from 'express';
import cors from 'cors';
import multer from 'multer';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { HttpsProxyAgent } from 'https-proxy-agent';
import axios from 'axios';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const IMAGES_DIR = path.join(DATA_DIR, 'images');
const DB_PATH = path.join(DATA_DIR, 'db.json');

// 確保資料夾存在
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });

// 初始化 db.json
function getDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = {
      settings: {
        apiProvider: 'gemini',
        apiKey: '',
        model: 'gemini-2.0-flash',
        proxyUrl: '',
        theme: 'light',
        viewMode: '6'
      },
      images: [],
      notes: []
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// ========== 智能無感代理雷達 ==========
let cachedProxy = null;

async function detectWorkingProxy() {
  if (cachedProxy !== null) return cachedProxy;

  console.log('[智能代理] 開始探測最暢通的國外 API 通道...');
  const testUrl = 'https://generativelanguage.googleapis.com/';
  const commonProxies = [
    null,                     // 1. 直連 (國外環境 / 全局TUN模式)
    'http://127.0.0.1:7890',  // 2. Clash 預設埠
    'http://127.0.0.1:10809', // 3. v2ray/Xray Windows 預設埠
    'http://127.0.0.1:1087'   // 4. v2ray/Shadowsocks Mac 預設埠
  ];

  for (const proxy of commonProxies) {
    try {
      const options = { timeout: 3000 };
      if (proxy) {
        options.httpsAgent = new HttpsProxyAgent(proxy);
      }
      
      // 只要能到達伺服器，即使返回 404, 400 狀態碼也算握手成功（通了）
      await axios.get(testUrl, options);
      console.log(`[智能代理] 成功！連線流暢，通道選定: ${proxy || '直連'}`);
      cachedProxy = proxy || '';
      return cachedProxy;
    } catch (e) {
      if (e.response) {
        console.log(`[智能代理] 成功！(狀態碼 ${e.response.status}) 通道選定: ${proxy || '直連'}`);
        cachedProxy = proxy || '';
        return cachedProxy;
      }
      console.log(`[智能代理] 探測通道 ${proxy || '直連'} 失敗: ${e.message}`);
    }
  }

  console.log('[智能代理] 警告：所有常規代理通道均失敗，將嘗試以直連模式發送請求');
  cachedProxy = '';
  return '';
}

const app = express();
app.use(cors());
app.use(express.json());
app.use('/data/images', express.static(IMAGES_DIR));

// Multer 設定
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB 上限，後面壓縮到 5MB 以內
});

// ========== 圖片相關 API ==========

// 取得某週的所有圖片
app.get('/api/images', (req, res) => {
  const { week } = req.query; // week = 週一的日期，如 2026-05-25
  if (!week) return res.status(400).json({ error: '缺少 week 參數' });

  const db = getDb();
  const weekStart = new Date(week);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const images = db.images.filter(img => {
    const d = new Date(img.date);
    return d >= weekStart && d < weekEnd;
  });

  res.json(images);
});

// 上傳圖片
app.post('/api/images', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '沒有收到圖片' });

    const { date } = req.body;
    if (!date) return res.status(400).json({ error: '缺少日期參數' });

    const db = getDb();

    // 計算當日序號
    const todayImages = db.images.filter(img => img.date === date);
    const seq = String(todayImages.length + 1).padStart(3, '0');

    // 判斷格式
    const mime = req.file.mimetype;
    let ext = 'jpg';
    if (mime === 'image/png') ext = 'png';
    else if (mime === 'image/webp') ext = 'webp';
    else if (mime === 'image/gif') ext = 'gif';

    const filename = `${date}_${seq}.${ext}`;
    const filepath = path.join(IMAGES_DIR, filename);

    // 壓縮：超過 5MB 的圖片自動壓縮
    let buffer = req.file.buffer;
    if (buffer.length > 5 * 1024 * 1024) {
      buffer = await sharp(buffer)
        .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
    }

    fs.writeFileSync(filepath, buffer);

    // 隨機裝飾
    const decorationTypes = ['pin', 'tape', 'clip', 'washi'];
    const decorationColors = [
      '#FF6B6B', '#FFB347', '#87CEEB', '#98D8A0',
      '#DDA0DD', '#FFD700', '#FF91A4', '#7EC8E3'
    ];
    const positions = ['left-top', 'center-top', 'right-top'];

    const imageData = {
      id: `img_${date.replace(/-/g, '')}_${seq}`,
      filename,
      date,
      uploadedAt: new Date().toISOString(),
      keywords: [],
      sizeStyle: 'regular',
      order: todayImages.length,
      decoration: {
        type: decorationTypes[Math.floor(Math.random() * decorationTypes.length)],
        color: decorationColors[Math.floor(Math.random() * decorationColors.length)],
        position: positions[Math.floor(Math.random() * positions.length)],
        rotation: Math.floor(Math.random() * 11) - 5 // -5 到 +5 度
      }
    };

    db.images.push(imageData);
    saveDb(db);

    res.json(imageData);
  } catch (err) {
    console.error('上傳失敗:', err);
    res.status(500).json({ error: '上傳失敗' });
  }
});

// 刪除單張圖片
app.delete('/api/images/:id', (req, res) => {
  const db = getDb();
  const idx = db.images.findIndex(img => img.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '找不到圖片' });

  const img = db.images[idx];
  const filepath = path.join(IMAGES_DIR, img.filename);
  if (fs.existsSync(filepath)) fs.unlinkSync(filepath);

  db.images.splice(idx, 1);
  saveDb(db);

  res.json({ success: true });
});

// 刪除某日所有圖片
app.delete('/api/images', (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: '缺少日期參數' });

  const db = getDb();
  const toDelete = db.images.filter(img => img.date === date);

  toDelete.forEach(img => {
    const filepath = path.join(IMAGES_DIR, img.filename);
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
  });

  db.images = db.images.filter(img => img.date !== date);
  saveDb(db);

  res.json({ success: true, deleted: toDelete.length });
});

// ========== AI 分析 API ==========

app.post('/api/analyze/:id', async (req, res) => {
  const db = getDb();
  const img = db.images.find(i => i.id === req.params.id);
  if (!img) return res.status(404).json({ error: '找不到圖片' });

  try {
    const { apiProvider, apiKey, model } = db.settings;
    if (!apiKey) return res.status(400).json({ error: '請先在設定中填入 API Key' });

    // 智能代理探測：僅針對國外平台啟用代理，國內平台直連以獲得極速體驗
    const isForeign = ['gemini', 'openai'].includes(apiProvider);
    const activeProxy = isForeign ? await detectWorkingProxy() : null;

    const filepath = path.join(IMAGES_DIR, img.filename);
    const imageBuffer = fs.readFileSync(filepath);
    const base64 = imageBuffer.toString('base64');
    const mimeType = `image/${img.filename.split('.').pop() === 'jpg' ? 'jpeg' : img.filename.split('.').pop()}`;

    let keywords = [];

    try {
      if (apiProvider === 'gemini') {
        const blacklisted = new Set();
        let bestModel = await autoSelectGeminiModel(apiKey, activeProxy, model, blacklisted);
        
        let success = false;
        let attempts = 0;
        
        while (!success && attempts < 3) {
          try {
            keywords = await analyzeWithGemini(base64, mimeType, apiKey, bestModel, activeProxy);
            success = true;
            if (db.settings.model !== bestModel) {
              db.settings.model = bestModel;
              saveDb(db);
            }
          } catch (geminiErr) {
            attempts++;
            const isQuotaOrNotFoundError = 
              geminiErr.message.includes('429') || 
              geminiErr.message.includes('Quota') || 
              geminiErr.message.includes('quota') ||
              geminiErr.message.includes('404') ||
              geminiErr.message.includes('not found') ||
              geminiErr.message.includes('Not Found');
              
            if (isQuotaOrNotFoundError && attempts < 3) {
              console.log(`[智能防禦] 模型 ${bestModel} 分析失敗（原因：配額超限或不存在），自動將其黑名單，並嘗試拉取下一順位可用模型...`);
              blacklisted.add(bestModel);
              try {
                bestModel = await autoSelectGeminiModel(apiKey, activeProxy, null, blacklisted);
              } catch (selectErr) {
                // 如果連模型清單探測都無效，就只能往外拋出原始錯誤
                throw geminiErr;
              }
            } else {
              throw geminiErr;
            }
          }
        }
      } else if (['openai', 'qwen', 'zhipu', 'doubao'].includes(apiProvider)) {
        let baseURL = 'https://api.openai.com/v1';
        if (apiProvider === 'qwen') baseURL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
        if (apiProvider === 'zhipu') baseURL = 'https://open.bigmodel.cn/api/paas/v4';
        if (apiProvider === 'doubao') baseURL = 'https://ark.cn-beijing.volces.com/api/v3';
        
        keywords = await analyzeWithOpenAICompatible(base64, mimeType, apiKey, model, activeProxy, baseURL);
      } else {
        return res.status(400).json({ error: `暫不支援 ${apiProvider}` });
      }
    } catch (apiErr) {
      // 網路故障自我修復：只有在「真正的網路斷線/拒絕連線（沒有 HTTP 響應）」時，才重設代理快取
      // 如果 Google 回傳了 429 或 503，代表代理通道是通的，千萬不要重設快取
      if (isForeign && !apiErr.response) {
        console.log('[智能代理] 國外實體網路連線中斷，已重設代理探測快取。');
        cachedProxy = null;
      }
      throw apiErr;
    }

    // 更新關鍵詞
    img.keywords = keywords;
    saveDb(db);

    res.json({ keywords });
  } catch (err) {
    console.error('AI 分析失敗:', err);
    res.status(500).json({ error: err.message || 'AI 分析失敗' });
  }
});

async function autoSelectGeminiModel(apiKey, proxyUrl, currentModel, blacklisted = new Set()) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
  const options = {};
  if (proxyUrl) {
    options.httpsAgent = new HttpsProxyAgent(proxyUrl);
  }
  
  try {
    const response = await axios.get(url, options);
    const models = response.data.models || [];
    
    // 過濾出支援 generateContent 且為 gemini 家族的模型，且不在黑名單中
    const availableModels = models
      .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
      .map(m => m.name.replace('models/', ''))
      .filter(name => !blacklisted.has(name));
      
    // 如果當前設定的模型在名單內，就直接沿用，節省時間
    if (currentModel && availableModels.includes(currentModel)) {
      return currentModel;
    }

    // 優先順序：尋找最穩定且有視覺能力的模型 (優先使用 1.5 旗艦以獲取穩定的免費配額)
    const preferredOrder = [
      'gemini-1.5-flash',
      'gemini-1.5-flash-latest',
      'gemini-1.5-pro',
      'gemini-1.5-pro-latest',
      'gemini-2.0-flash',
      'gemini-2.5-flash'
    ];
    
    for (const pref of preferredOrder) {
      if (availableModels.includes(pref)) {
        return pref;
      }
    }
    
    if (availableModels.length > 0) return availableModels[0];
    throw new Error('找不到支援生成內容的模型');
  } catch (error) {
    console.error('自動偵測模型失敗:', error.message);
    throw new Error('API Key 無效、配額用盡或網路連線失敗');
  }
}

async function analyzeWithGemini(base64, mimeType, apiKey, model, proxyUrl) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const body = {
    contents: [{
      parts: [
        {
          text: `You are a senior visual design analyst. Your job is to look at a design screenshot or image and identify the specific design techniques, visual styles, and aesthetic movements present in it.

Rules:
1. Return design terminology in BOTH Chinese and English, separated by a pipe character "|". Format: "中文翻譯|EnglishTerm"
2. Each term should be a widely-used, Google-searchable design concept.
3. Return between 5 to 10 terms per image.
4. Prioritize specificity: prefer "毛玻璃效果|Frosted Glass" over "透明|Transparency", prefer "野獸派|Brutalism" over "大膽設計|Bold design".
5. Cover multiple dimensions when applicable:
   - Visual style / movement (e.g., 野獸派|Brutalism, 超現實主義|Surrealism, 極簡主義|Minimalism)
   - Surface treatment (e.g., 玻璃擬態|Glassmorphism, 新擬態|Neomorphism, 毛玻璃效果|Frosted Glass)
   - Layout technique (e.g., 編輯式排版|Editorial Layout, 不對稱網格|Asymmetric Grid, 卡片式介面|Card-based UI)
   - Typography (e.g., 動態字體|Kinetic Typography, 襯線對比|Serif Contrast, 手繪字體|Hand-drawn Lettering)
   - Color & light (e.g., 漸層疊加|Gradient Overlay, 雙色調|Duotone, 高對比|High Contrast)
   - Motion / interaction (e.g., 視差滾動|Parallax, 微互動|Micro-interaction, 滾動動畫|Scroll Animation)
   - Texture / material (e.g., 顆粒質感|Grain Texture, 紙張質感|Paper Texture, 噪點覆蓋|Noise Overlay)
6. Do NOT return generic descriptions like "modern", "clean", "beautiful".
7. Do NOT explain the terms. Return only the formatted term pairs.

Output format: Return a JSON array of strings.
Example: ["玻璃擬態|Glassmorphism", "漸層疊加|Gradient Overlay", "柔和陰影|Soft Shadows", "卡片式介面|Card-based UI", "毛玻璃效果|Frosted Glass"]

Analyze this design image and identify the specific design techniques, visual styles, and aesthetic movements used. Return a JSON array of bilingual design terminology strings.`
        },
        {
          inlineData: {
            mimeType,
            data: base64
          }
        }
      ]
    }],
    generationConfig: {
      responseMimeType: "application/json"
    }
  };

  const axiosOptions = {
    headers: { 'Content-Type': 'application/json' }
  };
  if (proxyUrl) {
    axiosOptions.httpsAgent = new HttpsProxyAgent(proxyUrl);
  }

  let text = '[]';
  try {
    const response = await axios.post(url, body, axiosOptions);
    text = response.data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  } catch (error) {
    const errMsg = error.response?.data?.error?.message || error.message;
    throw new Error(`Gemini API 錯誤: ${error.response?.status || 'Unknown'} - ${errMsg}`);
  }

  let result = [];
  const match = text.match(/\[[\s\S]*?\]/);
  if (match) {
    try {
      result = JSON.parse(match[0]);
    } catch {
      result = [];
    }
  }

  if (!Array.isArray(result) || result.length === 0) {
    throw new Error('AI 無法分析此圖片或格式不符');
  }

  return result;
}

async function analyzeWithOpenAICompatible(base64, mimeType, apiKey, model, proxyUrl, baseURL) {
  const url = `${baseURL}/chat/completions`;
  const dataUri = `data:${mimeType};base64,${base64}`;
  
  const body = {
    model: model,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `You are a senior visual design analyst. Your job is to look at a design screenshot or image and identify the specific design techniques, visual styles, and aesthetic movements present in it.
Rules:
1. Return design terminology in BOTH Chinese and English, separated by a pipe character "|". Format: "中文翻譯|EnglishTerm"
2. Each term should be a widely-used, Google-searchable design concept.
3. Return between 5 to 10 terms per image.
4. Prioritize specificity: prefer "毛玻璃效果|Frosted Glass" over "透明|Transparency", prefer "野獸派|Brutalism" over "大膽設計|Bold design".
5. Cover multiple dimensions when applicable:
   - Visual style / movement (e.g., 野獸派|Brutalism, 超現實主義|Surrealism, 極簡主義|Minimalism)
   - Surface treatment (e.g., 玻璃擬態|Glassmorphism, 新擬態|Neomorphism, 毛玻璃效果|Frosted Glass)
   - Layout technique (e.g., 編輯式排版|Editorial Layout, 不對稱網格|Asymmetric Grid, 卡片式介面|Card-based UI)
   - Typography (e.g., 動態字體|Kinetic Typography, 襯線對比|Serif Contrast, 手繪字體|Hand-drawn Lettering)
   - Color & light (e.g., 漸層疊加|Gradient Overlay, 雙色調|Duotone, 高對比|High Contrast)
   - Motion / interaction (e.g., 視差滾動|Parallax, 微互動|Micro-interaction, 滾動動畫|Scroll Animation)
   - Texture / material (e.g., 顆粒質感|Grain Texture, 紙張質感|Paper Texture, 噪點覆蓋|Noise Overlay)
6. Do NOT return generic descriptions like "modern", "clean", "beautiful".
7. Do NOT explain the terms. Return only the formatted term pairs.

Output format: Return a JSON array of strings.
Example: ["玻璃擬態|Glassmorphism", "漸層疊加|Gradient Overlay", "柔和陰影|Soft Shadows", "卡片式介面|Card-based UI", "毛玻璃效果|Frosted Glass"]`
          },
          {
            type: "image_url",
            image_url: { url: dataUri }
          }
        ]
      }
    ]
  };

  const axiosOptions = {
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    }
  };
  if (proxyUrl) {
    axiosOptions.httpsAgent = new HttpsProxyAgent(proxyUrl);
  }

  try {
    const response = await axios.post(url, body, axiosOptions);
    const text = response.data.choices?.[0]?.message?.content || '[]';
    
    let result = [];
    const match = text.match(/\[[\s\S]*?\]/);
    if (match) {
      try {
        result = JSON.parse(match[0]);
      } catch {
        result = [];
      }
    }
    if (!Array.isArray(result) || result.length === 0) {
      throw new Error('AI 無法分析此圖片或格式不符');
    }
    return result;
  } catch (error) {
    const errMsg = error.response?.data?.error?.message || error.message;
    throw new Error(`API 錯誤: ${error.response?.status || 'Unknown'} - ${errMsg}`);
  }
}

// ========== 關鍵詞操作 ==========

app.put('/api/images/:id/keywords', (req, res) => {
  const db = getDb();
  const img = db.images.find(i => i.id === req.params.id);
  if (!img) return res.status(404).json({ error: '找不到圖片' });

  img.keywords = req.body.keywords || [];
  saveDb(db);

  res.json({ keywords: img.keywords });
});

// ========== 通用圖片更新 API ==========
app.put('/api/images/:id', (req, res) => {
  const db = getDb();
  const img = db.images.find(i => i.id === req.params.id);
  if (!img) return res.status(404).json({ error: '找不到圖片' });

  // 允許更新 date, sizeStyle, decoration, keywords, order 等通用屬性
  Object.assign(img, req.body);
  saveDb(db);

  res.json(img);
});

// ========== 筆記 API ==========

app.get('/api/notes', (req, res) => {
  const { week } = req.query;
  if (!week) return res.status(400).json({ error: '缺少 week 參數' });

  const db = getDb();
  const note = db.notes.find(n => n.weekStart === week);
  res.json(note || { weekStart: week, content: '' });
});

app.put('/api/notes', (req, res) => {
  const { weekStart, content } = req.body;
  if (!weekStart) return res.status(400).json({ error: '缺少 weekStart' });

  const db = getDb();
  const idx = db.notes.findIndex(n => n.weekStart === weekStart);
  if (idx >= 0) {
    db.notes[idx].content = content;
  } else {
    db.notes.push({ weekStart, content });
  }
  saveDb(db);

  res.json({ success: true });
});

// ========== 設定 API ==========

app.get('/api/settings', (req, res) => {
  const db = getDb();
  res.json(db.settings);
});

app.put('/api/settings', (req, res) => {
  const db = getDb();
  db.settings = { ...db.settings, ...req.body };
  saveDb(db);
  // 設定變更後，重設代理偵測快取以確保適應新網路環境
  cachedProxy = null;
  res.json(db.settings);
});

// ========== 測試連線 API ==========
app.post('/api/test-connection', async (req, res) => {
  const { apiProvider, apiKey, model } = req.body || {};
  if (!apiKey) return res.status(400).json({ error: '缺少 API Key' });

  // 僅針對國外平台探測並掛載代理
  const isForeign = ['gemini', 'openai'].includes(apiProvider);
  const activeProxy = isForeign ? await detectWorkingProxy() : null;

  try {
    if (apiProvider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
      const options = activeProxy ? { httpsAgent: new HttpsProxyAgent(activeProxy) } : {};
      await axios.get(url, options);
      return res.json({ message: '連線成功！金鑰有效。' });
    } else if (['openai', 'qwen', 'zhipu', 'doubao'].includes(apiProvider)) {
      let baseURL = 'https://api.openai.com/v1';
      if (apiProvider === 'qwen') baseURL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
      if (apiProvider === 'zhipu') baseURL = 'https://open.bigmodel.cn/api/paas/v4';
      if (apiProvider === 'doubao') baseURL = 'https://ark.cn-beijing.volces.com/api/v3';
      
      const url = `${baseURL}/chat/completions`;
      const options = {
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        ...(activeProxy ? { httpsAgent: new HttpsProxyAgent(activeProxy) } : {})
      };
      
      const body = {
        model: model,
        messages: [{ role: 'user', content: 'Hello' }],
        max_tokens: 5
      };
      await axios.post(url, body, options);
      return res.json({ message: '連線成功！金鑰與模型有效。' });
    }
    return res.status(400).json({ error: `暫不支援 ${apiProvider}` });
  } catch (error) {
    // 測試失敗時，只有真正的「實體連線中斷」才重設代理快取
    if (isForeign && !error.response) {
      cachedProxy = null;
    }
    const errMsg = error.response?.data?.error?.message || error.message;
    return res.status(400).json({ error: `連線失敗: ${errMsg}` });
  }
});

// ========== 摘要 API ==========

app.get('/api/summary', (req, res) => {
  const { week } = req.query;
  if (!week) return res.status(400).json({ error: '缺少 week 參數' });

  const db = getDb();
  const weekStart = new Date(week);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const weekImages = db.images.filter(img => {
    const d = new Date(img.date);
    return d >= weekStart && d < weekEnd;
  });

  const totalItems = weekImages.length;
  const allKeywords = weekImages.flatMap(img => img.keywords);
  const termsFound = allKeywords.length;

  // 計算頻率排行
  const freq = {};
  allKeywords.forEach(kw => {
    freq[kw] = (freq[kw] || 0) + 1;
  });

  const topTerms = Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([term, count]) => ({ term, count }));

  res.json({ totalItems, termsFound, topTerms });
});

// ========== 測試連線 ==========

app.post('/api/test-connection', async (req, res) => {
  const db = getDb();
  const { apiProvider, apiKey, model } = db.settings;

  if (!apiKey) return res.status(400).json({ error: '請先填入 API Key' });

  try {
    if (apiProvider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}?key=${apiKey}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('API Key 無效或模型不存在');
      res.json({ success: true, message: '連線成功！' });
    } else {
      res.status(400).json({ error: `暫不支援 ${apiProvider}` });
    }
  } catch (err) {
    res.status(400).json({ error: err.message || '連線失敗' });
  }
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`PixelMind 後端運行中: http://localhost:${PORT}`);
});
