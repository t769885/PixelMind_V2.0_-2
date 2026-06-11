# 💡 技能卡：極簡發布美學 —— 多模型自適應連線與零成本免維護封裝技術
`Skill ID: SKILL_MULTI_MODEL_AUTO_PROXY_RELEASE`
`適用對象：AI 獨立開發、全棧產品經理、零基礎發布愛好者`

---

## 📖 技能簡介
本技能卡總結了「Pixel Mind - AI 視覺情緒日記 V2.0」在解決**「國內用戶翻牆痛點」**、**「API 額度超限崩潰」**以及**「發布給朋友時的環境與隱私痛點」**時所開發的三大核心黑科技。

掌握本技能後，未來的 AI 助理（或你自己）只需讀取此卡，即可在一分鐘內為任何 Node.js + React Web 應用裝載「無感翻牆」、「自動故障自癒」以及「一鍵極輕量發布」的能力。

---

## 🛠️ 核心技能一：智能無感代理雷達 (Smart Auto-Proxy Probing)

### 1. 解決痛點
Node.js 預設會忽略 macOS/Windows 系統的 VPN 代理設定，導致國內用戶在呼叫 Google/OpenAI 等國外 API 時遭遇連線超時。而在 UI 暴露「代理 (Proxy)」填寫欄位又會嚴重干擾小白用戶的體驗。

### 2. 技能實現方案 (Node.js)
在後端部署一個「雷達探測大腦」，在用戶發起 API 呼叫前，於 **3 秒內**（確保寬鬆的 DNS 冷啟動時間）自動靜默排查本地所有常規 VPN 埠號。

```javascript
import { HttpsProxyAgent } from 'https-proxy-agent';
import axios from 'axios';

let cachedProxy = null;

async function detectWorkingProxy() {
  if (cachedProxy !== null) return cachedProxy;

  console.log('[雷達偵測] 開始探測最暢通的國外 API 通道...');
  const testUrl = 'https://generativelanguage.googleapis.com/';
  const commonProxies = [
    null,                     // 1. 直連 (國外環境 / 全局 TUN 網卡模式)
    'http://127.0.0.1:7890',  // 2. Clash 預設埠
    'http://127.0.0.1:10809', // 3. v2ray/Xray Windows 預設埠
    'http://127.0.0.1:1087'   // 4. v2ray/Shadowsocks Mac 預設埠
  ];

  for (const proxy of commonProxies) {
    try {
      const options = { timeout: 3000 }; // 3秒超時防禦
      if (proxy) {
        options.httpsAgent = new HttpsProxyAgent(proxy);
      }
      
      // 只要能連上 Google 伺服器並握手（即使回傳 404, 400），都算通道打通
      await axios.get(testUrl, options);
      console.log(`[雷達偵測] 成功！連線流暢，通道選定: ${proxy || '直連'}`);
      cachedProxy = proxy || '';
      return cachedProxy;
    } catch (e) {
      // 阻斷「DNS 劫持污染」：只有在拿到 Google 伺服器真實的 HTTP 響應時才算通過！
      if (e.response) {
        console.log(`[雷達偵測] 成功！(狀態碼 ${e.response.status}) 通道選定: ${proxy || '直連'}`);
        cachedProxy = proxy || '';
        return cachedProxy;
      }
      console.log(`[雷達偵測] 通道 ${proxy || '直連'} 失敗: ${e.message}`);
    }
  }

  console.log('[雷達偵測] 警告：所有常規代理通道均失敗，將嘗試以直連模式發送請求');
  cachedProxy = '';
  return '';
}
```

> [!NOTE]
> **自我修復 (Self-Healing) 機制：**
> 只有在遭遇「真正的實體連線中斷（沒有任何 HTTP 響應）」時，才清空 `cachedProxy = null` 以利下次重新偵測。如果是 Google 伺服器主動拒絕（如 429 頻繁、503 塞車），則絕對不清空快取，確保通道穩定！

---

## 🛡️ 核心技能二：動態黑名單模型自癒降級 (Dynamic Blacklist Retry)

### 1. 解決痛點
發布封包版給朋友時，新生成的資料庫可能會指向一個你的 Key 沒有權限的實驗性模型（如 Gemini 2.0 額度超限， limit: 0）。如果直接噴出紅字錯誤，產品體驗會非常糟糕。

### 2. 技能實現方案 (Node.js)
不要硬猜降級模型，而是採用「動態排除黑名單」的方式，直接向 Google 拉取這把 Key 實際有權限的模型清單，自動挑選下一順位重試：

```javascript
// 在 API 路由中實作自癒循環
app.post('/api/analyze/:id', async (req, res) => {
  try {
    const { apiProvider, apiKey, model } = db.settings;
    const isForeign = ['gemini', 'openai'].includes(apiProvider);
    const activeProxy = isForeign ? await detectWorkingProxy() : null;

    if (apiProvider === 'gemini') {
      const blacklisted = new Set();
      let bestModel = await autoSelectGeminiModel(apiKey, activeProxy, model, blacklisted);
      
      let success = false;
      let attempts = 0;
      
      while (!success && attempts < 3) {
        try {
          keywords = await analyzeWithGemini(base64, mimeType, apiKey, bestModel, activeProxy);
          success = true;
          // 成功後自動更新並儲存工作模型，下次啟動零延遲！
          if (db.settings.model !== bestModel) {
            db.settings.model = bestModel;
            saveDb(db);
          }
        } catch (geminiErr) {
          attempts++;
          // 偵測是否為配額限制 (429) 或模型不存在 (404)
          const isQuotaOrNotFoundError = 
            geminiErr.message.includes('429') || 
            geminiErr.message.includes('Quota') || 
            geminiErr.message.includes('404') ||
            geminiErr.message.includes('not found');
            
          if (isQuotaOrNotFoundError && attempts < 3) {
            console.log(`[智能防禦] 模型 ${bestModel} 分析失敗，自動將其黑名單，並嘗試拉取下一順位可用模型...`);
            blacklisted.add(bestModel);
            bestModel = await autoSelectGeminiModel(apiKey, activeProxy, null, blacklisted);
          } else {
            throw geminiErr;
          }
        }
      }
    }
    // ...
  } catch (err) {
    res.status(500).json({ error: err.message || '分析失敗' });
  }
});
```

---

## ⚡ 核心技能三：萬用 OpenAI 相容插座 (Universal Adapter)

### 1. 解決痛點
想引入國內免翻牆的模型（通義千問、智譜清言、豆包），但不想為每家大廠重寫一套 API 請求邏輯。

### 2. 技能實現方案 (Node.js)
利用國內大廠底層均相容 OpenAI 介面的特性，寫入萬用 `analyzeWithOpenAICompatible` 底層：

```javascript
async function analyzeWithOpenAICompatible(base64, mimeType, apiKey, model, proxyUrl, baseURL) {
  const url = `${baseURL}/chat/completions`;
  const options = {
    headers: { 
      'Content-Type': 'application/json', 
      'Authorization': `Bearer ${apiKey}` 
    },
    ...(proxyUrl ? { httpsAgent: new HttpsProxyAgent(proxyUrl) } : {})
  };

  const body = {
    model: model,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: '請分析這張設計圖...' },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } }
        ]
      }
    ]
  };

  const response = await axios.post(url, body, options);
  return JSON.parse(response.data.choices[0].message.content);
}
```

---

## 📦 核心技能四：零依賴極輕量封包發布標準 (Zero-Dependency Packaging)

### 1. 解決痛點
專案體積高達幾百 MB（因為 `node_modules` 和私人 `data` 圖片），且相對路徑在封包運行時容易迷路。

### 2. 技能實現方案

#### A. 物理防禦：絕對路徑自適應
後端所有路徑均以 `__dirname` 為基準，不論用戶將資料夾丟到哪裡，啟動時都能 100% 完美鎖定路徑：
```javascript
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const IMAGES_DIR = path.join(DATA_DIR, 'images');
```

#### B. 智能剔除發布標準
打包時，建立一個名為 `PixelMind_V2.0_正式發布版` 的資料夾，並排除所有暫存與私人檔案：
```bash
rsync -av \
  --exclude="node_modules" \
  --exclude="data" \
  --exclude="dist" \
  --exclude=".git" \
  --exclude=".DS_Store" \
  "/Users/mac/Desktop/Vibe Coding/AI 情绪板产品/" \
  "/Users/mac/Desktop/Vibe Coding/AI 情绪板产品/PixelMind_V2.0_正式發布版/"
```

#### C. Mac / Windows 一鍵啟動器標準
在發布根目錄直接配置 `啟動_Mac.command`，並在打包時預先解鎖執行權限（`chmod +x`），確保雙擊即用。說明書中清晰引導：
- 有翻牆用戶：直連 Google，系統自動處理代理。
- 無翻牆用戶：選用阿里/智譜，享受 100% 國內免翻牆極速體驗。

---
`技能維護者：Google DeepMind Advanced Agentic Coding Team - Antigravity`
`專案版本：Pixel Mind V2.0 旗艦無感版`
