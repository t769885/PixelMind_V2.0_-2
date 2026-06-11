#!/bin/bash
# 讓 terminal 自動切換到當前腳本所在的目錄
cd "$(dirname "$0")"

echo "==========================================="
echo "       Pixel Mind - AI 視覺情緒日記 (Mac)   "
echo "==========================================="
echo ""

# 智慧型導航：尋找專案根目錄 (package.json 所在之處)
if [ -f "package.json" ]; then
    echo "📍 偵測到腳本已處於專案根目錄。"
elif [ -f "../package.json" ]; then
    cd ..
    echo "📍 已自動智慧定位至專案根目錄。"
else
    echo "❌ 錯誤：找不到專案的 package.json 檔案！"
    echo "請確保此腳本存存放於專案資料夾內。"
    echo "當前搜尋目錄為：$(pwd)"
    echo "按下任意鍵結束..."
    read -n 1
    exit 1
fi

# 檢查是否安裝了 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 偵測到您的電腦尚未安裝 Node.js 運行環境！"
    echo "請先打開並閱讀「給朋友的安裝說明書.txt」，下載安裝 Node.js。"
    echo "安裝完成後，重新打開此腳本即可。"
    echo "按下任意鍵結束..."
    read -n 1
    exit 1
fi

echo "📦 正在檢查並自動安裝專案所需的依賴套件（首次啟動約需 1-2 分鐘）..."
npm install

echo ""
echo "🚀 正在啟動後端與前端服務..."
# 啟動 npm run dev
npm run dev &

# 等待 3 秒讓服務完全啟動
sleep 3

echo ""
echo "✨ 啟動成功！正在為您自動打開瀏覽器..."
open http://localhost:5173

# 保持終端機視窗開啟，以便觀察日誌與錯誤
wait
