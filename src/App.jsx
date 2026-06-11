import React, { useState, useEffect, useRef } from 'react';
import { 
  fetchImages, 
  uploadImage, 
  deleteImage, 
  deleteImagesByDate, 
  analyzeImage, 
  updateKeywords, 
  updateImageMetadata,
  fetchNote, 
  saveNote, 
  fetchSettings, 
  updateSettings 
} from './utils/api';
import { 
  getWeekStart, 
  getWeekDates, 
  getWeekNumber, 
  formatWeekRange, 
  formatDate, 
  isToday, 
  getDayName 
} from './utils/dateUtils';
import { useToast } from './utils/toast';
import PolaroidCard from './components/PolaroidCard';
import SettingsPanel from './components/SettingsPanel';
import WeeklySummary from './components/WeeklySummary';
import ExportPreviewModal from './components/ExportPreviewModal';
import html2canvas from 'html2canvas';

// ── 日期格子元件 (DayCell) ──
function DayCell({ 
  date, 
  dayName, 
  dayNum, 
  isToday: todayFlag, 
  images, 
  dateStr, 
  onUpload, 
  onDeleteImage, 
  onCopyKeyword, 
  deleteMode,
  daySelectState,
  onToggleDaySelect,
  selectedDatesForDelete,
  hoveredDate, 
  onHover,
  onUpdateImage
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!deleteMode) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (deleteMode) return;

    // 僅處理外部檔案（圖片）拖入上傳，取消卡片在格子間拖拽的功能
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        onUpload(file, dateStr);
      }
    }
  };

  const triggerFileInput = (e) => {
    if (e) e.stopPropagation();
    fileInputRef.current.click();
  };

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onUpload(files[0], dateStr);
      e.target.value = ''; // 重設 input 確保相同檔案可以重複觸發
    }
  };

  const handleCellClick = (e) => {
    if (deleteMode) {
      onToggleDaySelect();
      return;
    }
    if (e.target.closest('.polaroid')) return;
    triggerFileInput();
  };

  return (
    <div 
      className={`day-cell ${todayFlag ? 'day-today' : ''} ${isDragOver ? 'drag-over' : ''} ${deleteMode && daySelectState === 'selected' ? 'selected-for-delete' : ''} ${deleteMode ? 'delete-mode' : ''}`}
      style={{ cursor: deleteMode ? 'pointer' : 'default' }}
      onDragOver={handleDragOver}
      onDragEnter={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onMouseEnter={() => onHover(dateStr)}
      onMouseLeave={() => onHover(null)}
      onClick={handleCellClick}
    >
      <div className="day-header">
        <span className="day-number">{dayNum}</span>
        <span className="day-name">{dayName}</span>
      </div>

      <div className="day-images">
        {images.map((img, idx) => (
          <PolaroidCard
            key={img.id}
            index={idx}
            image={img}
            onDelete={onDeleteImage}
            onCopyKeyword={onCopyKeyword}
            deleteMode={deleteMode}
            onUpdateImage={onUpdateImage}
          />
        ))}
      </div>

      {!deleteMode && (
        <div className="add-image-text">
          CLICK BACKGROUND TO ADD
        </div>
      )}

      {deleteMode && (
        <div className={`day-select-circle ${daySelectState}`}>
          {daySelectState === 'selected' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"></polyline></svg>}
        </div>
      )}

      <input
        type="file"
        accept="image/*"
        ref={fileInputRef}
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
    </div>
  );
}

// ── 主應用元件 (App) ──
function App() {
  const { showToast } = useToast();
  const [currentWeekStart, setCurrentWeekStart] = useState(() => getWeekStart(new Date()));
  const [images, setImages] = useState([]);
  const [settings, setSettings] = useState({
    apiProvider: 'gemini',
    apiKey: '',
    model: 'gemini-2.0-flash',
    theme: 'light',
    viewMode: '6',
  });
  const [showSettings, setShowSettings] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [viewMode, setViewMode] = useState('6');
  const [theme, setTheme] = useState('light');
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedDatesForDelete, setSelectedDatesForDelete] = useState(new Set());
  const [noteContent, setNoteContent] = useState('');
  const [noteHeight, setNoteHeight] = useState(450);
  const [hoveredDate, setHoveredDate] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null); // { message, onConfirm }
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [exportDataUrl, setExportDataUrl] = useState(null);

  const noteSaveTimerRef = useRef(null);
  const datePickerRef = useRef(null);

  const goToToday = () => {
    setCurrentWeekStart(getWeekStart(new Date()));
  };

  // 1. 載入基本設定 (一次性)
  useEffect(() => {
    if (!deleteMode) setSelectedDatesForDelete(new Set());
  }, [deleteMode]);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetchSettings();
        if (res) {
          setSettings(res);
          if (res.viewMode) setViewMode(res.viewMode);
          if (res.theme) {
            setTheme(res.theme);
            document.documentElement.setAttribute('data-theme', res.theme);
          }
        }
      } catch (err) {
        showToast('載入設定失敗: ' + err.message);
      }
    }
    loadSettings();
  }, [showToast]);

  // 2. 載入當週資料 (每當星期切換時)
  useEffect(() => {
    let active = true;
    const weekStartStr = formatDate(currentWeekStart);

    async function loadWeekData() {
      try {
        const [imagesRes, noteRes] = await Promise.all([
          fetchImages(weekStartStr),
          fetchNote(weekStartStr)
        ]);

        if (active) {
          setImages(imagesRes || []);
          setNoteContent(noteRes?.content || '');
        }
      } catch (err) {
        showToast('載入週資料失敗: ' + err.message);
      }
    }

    loadWeekData();

    return () => {
      active = false;
      if (noteSaveTimerRef.current) {
        clearTimeout(noteSaveTimerRef.current);
      }
    };
  }, [currentWeekStart, showToast]);

  // 3. 全域貼上 (Paste) 圖片監聽
  useEffect(() => {
    const handlePaste = (e) => {
      if (!hoveredDate || deleteMode) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            showToast('偵測到剪貼簿圖片，開始上傳... 📥');
            handleUpload(file, hoveredDate);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('paste', handlePaste);
    };
  }, [hoveredDate, deleteMode]);

  // 4. 圖片上傳與後續 AI 標籤分析
  const handleUpload = async (file, dateStr) => {
    try {
      // 4.1 先上傳圖片取得圖片物件 (包含裝飾元素、ID)
      const imageData = await uploadImage(file, dateStr);
      setImages((prev) => [...prev, imageData]);
      showToast('上傳成功！AI 正在解構設計語彙... ✨');

      // 4.2 非同步打給 AI 代理進行圖片分析
      try {
        const result = await analyzeImage(imageData.id);
        setImages((prev) =>
          prev.map((img) =>
            img.id === imageData.id ? { ...img, keywords: result.keywords } : img
          )
        );
        showToast('AI 解構完成，設計標籤已貼上 🏷️');
      } catch (err) {
        showToast('AI 分析失敗: ' + err.message);
        // 如果失敗，為其填補預設值，並存回後端避免重新整理後消失
        const fallbackKeywords = ['分析失敗', '請檢查 API', '確認模型名稱'];
        setImages((prev) =>
          prev.map((img) =>
            img.id === imageData.id ? { ...img, keywords: fallbackKeywords } : img
          )
        );
        // 同步回後端資料庫
        try {
          await updateKeywords(imageData.id, fallbackKeywords);
        } catch(e) {
          console.error('儲存備用關鍵詞失敗', e);
        }
      }
    } catch (err) {
      showToast('上傳失敗: ' + err.message);
    }
  };

  // 5. 導航上週/下週
  const prevWeek = () => {
    setCurrentWeekStart((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() - 7);
      return d;
    });
  };

  const nextWeek = () => {
    setCurrentWeekStart((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + 7);
      return d;
    });
  };

  // 6. 刪除與關鍵字操作
  const handleDeleteImage = async (id) => {
    try {
      await deleteImage(id);
      setImages((prev) => prev.filter((img) => img.id !== id));
      showToast('圖片已撕除 🗑️');
    } catch (err) {
      showToast('撕除失敗: ' + err.message);
    }
  };

  const handleDeleteKeyword = async (imageId, keyword) => {
    const targetImg = images.find((img) => img.id === imageId);
    if (!targetImg) return;

    const updated = targetImg.keywords.filter((kw) => kw !== keyword);
    try {
      await updateKeywords(imageId, updated);
      setImages((prev) =>
        prev.map((img) => (img.id === imageId ? { ...img, keywords: updated } : img))
      );
      showToast('標籤已刪除');
    } catch (err) {
      showToast('更新標籤失敗: ' + err.message);
    }
  };

  const handleCopyKeyword = (keyword) => {
    navigator.clipboard.writeText(keyword).then(() => {
      showToast(`已複製標籤：「${keyword}」✓`);
    });
  };

  const handleToggleDaySelect = (dateStr) => {
    setSelectedDatesForDelete(prev => {
      const newSet = new Set(prev);
      if (newSet.has(dateStr)) {
        newSet.delete(dateStr);
      } else {
        newSet.add(dateStr);
      }
      return newSet;
    });
  };

  const handleBatchDelete = () => {
    // 找出所有被選中日期的照片
    const imagesToDelete = images.filter(img => selectedDatesForDelete.has(img.date));
    
    if (imagesToDelete.length === 0) return;

    setConfirmDialog({
      message: `確定要刪除選定的 ${selectedDatesForDelete.size} 天（共 ${imagesToDelete.length} 張照片）嗎？此操作無法還原。`,
      onConfirm: async () => {
        try {
          const promises = imagesToDelete.map(img => deleteImage(img.id));
          await Promise.all(promises);
          
          setImages((prev) => prev.filter((img) => !selectedDatesForDelete.has(img.date)));
          showToast(`已成功刪除 ${imagesToDelete.length} 張照片`);
          setDeleteMode(false);
          setConfirmDialog(null);
        } catch (err) {
          showToast('刪除失敗: ' + err.message);
        }
      },
    });
  };


  // 6.5. 更新圖片通用屬性（例如尺寸、日期、排序等）
  const handleUpdateImage = async (id, updatedFields) => {
    try {
      // 樂觀更新前端狀態，保證極致流暢無卡頓
      setImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, ...updatedFields } : img))
      );
      // 同步變更至後端
      await updateImageMetadata(id, updatedFields);
    } catch (err) {
      showToast('同步圖片變更失敗: ' + err.message);
    }
  };

  // 7. 筆記防震自動儲存 (Debounced Save)
  const debouncedSaveNote = (content) => {
    if (noteSaveTimerRef.current) {
      clearTimeout(noteSaveTimerRef.current);
    }

    noteSaveTimerRef.current = setTimeout(async () => {
      try {
        await saveNote(formatDate(currentWeekStart), content);
      } catch (err) {
        showToast('同步筆記失敗: ' + err.message);
      }
    }, 500);
  };

  // 8. 調整 Note 區域高度 (Drag Handler)
  const handleNoteResize = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = noteHeight;

    const handleMouseMove = (moveEvent) => {
      const deltaY = startY - moveEvent.clientY; // 向上拖曳增加高度
      const newHeight = Math.max(150, Math.min(600, startHeight + deltaY));
      setNoteHeight(newHeight);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // 9. 切換主題 (儲存至後端)
  const toggleTheme = async () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      const newSet = { ...settings, theme: nextTheme };
      await updateSettings(newSet);
      setSettings(newSet);
    } catch (err) {
      showToast('主題設定儲存失敗: ' + err.message);
    }
  };

  // 10. 切換顯示格數 (三格/六格)
  const toggleViewMode = async () => {
    const nextMode = viewMode === '6' ? '3' : '6';
    setViewMode(nextMode);
    try {
      const newSet = { ...settings, viewMode: nextMode };
      await updateSettings(newSet);
      setSettings(newSet);
      showToast(`已切換為 ${nextMode === '6' ? '六格' : '三格'} 顯示模式`);
    } catch (err) {
      showToast('顯示模式儲存失敗: ' + err.message);
    }
  };

  // 11. 彈窗儲存設定
  const handleSaveSettings = async (newSet) => {
    try {
      await updateSettings(newSet);
      setSettings(newSet);
      if (newSet.theme) {
        setTheme(newSet.theme);
        document.documentElement.setAttribute('data-theme', newSet.theme);
      }
      if (newSet.viewMode) setViewMode(newSet.viewMode);
      setShowSettings(false);
      showToast('設定已成功更新 ✨');
    } catch (err) {
      showToast('儲存設定失敗: ' + err.message);
    }
  };

  // 12. 匯出情緒板圖片 (高品質 html2canvas 長截圖)
  const handleExport = async () => {
    // 這次我們直接抓取整個頁面 (.app)
    const appEl = document.querySelector('.app');
    if (!appEl) {
      showToast('找不到頁面元素');
      return;
    }

    setExportDataUrl(null);
    setExportPreviewOpen(true);

    try {
      const canvas = await html2canvas(appEl, {
        useCORS: true,
        allowTaint: false,
        backgroundColor: theme === 'light' ? '#F5F5F7' : '#000000',
        scale: 2, 
        logging: false,
        onclone: (clonedDoc) => {
          // 在克隆的文檔中，我們只要放開高度限制，讓它變成「長圖」
          const clonedGrid = clonedDoc.querySelector('.week-grid');
          if (clonedGrid) {
            clonedGrid.style.height = 'auto';
            clonedGrid.style.minHeight = '100vh';
            // 解除 100vh 限制，讓各行自然撐開
            clonedGrid.style.gridTemplateRows = 'auto auto auto'; 
            
            const clonedCells = clonedGrid.querySelectorAll('.day-cell');
            clonedCells.forEach(cell => {
              cell.style.height = 'auto';
              cell.style.minHeight = '100%';
              cell.style.overflow = 'visible'; 
            });

            const clonedNote = clonedGrid.querySelector('.note-cell');
            if (clonedNote) {
              clonedNote.style.height = 'auto';
              clonedNote.style.overflow = 'visible';
              const textarea = clonedNote.querySelector('.note-textarea');
              if (textarea) {
                textarea.style.height = `${textarea.scrollHeight}px`;
                textarea.style.overflow = 'visible';
              }
            }
          }
          
          // 隱藏在截圖中不需要出現的元素 (例如右側浮動的工具列 toolbar 等)
          const toolbar = clonedDoc.querySelector('.toolbar');
          if (toolbar) toolbar.style.display = 'none';
        }
      });

      const dataUrl = canvas.toDataURL('image/png');
      setExportDataUrl(dataUrl);
    } catch (err) {
      showToast('預覽生成失敗: ' + err.message);
      setExportPreviewOpen(false);
    }
  };

  const handleDownloadImage = () => {
    if (!exportDataUrl) return;
    const link = document.createElement('a');
    link.download = `PixelMind-Week${getWeekNumber(currentWeekStart)}-${formatDate(currentWeekStart)}.png`;
    link.href = exportDataUrl;
    link.click();
    showToast('當週情緒板已匯出成圖片！📸');
    setExportPreviewOpen(false);
  };

  // ── 計算當週的屬性與時間範圍 ──
  const weekDates = getWeekDates(currentWeekStart);
  const weekNumber = getWeekNumber(currentWeekStart);
  const weekRange = formatWeekRange(currentWeekStart);

  return (
    <div className="app">
      {/* 頂部導航列 */}
      <nav className="nav-bar">
        <div className="nav-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="week-title" style={{ fontSize: '18px' }}>Week {weekNumber}</span>
            <span style={{ color: 'var(--color-border)' }}>|</span>
            <span 
              className="week-range" 
              onClick={() => datePickerRef.current?.showPicker()}
              style={{ position: 'relative', fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
              title="選擇日期"
            >
              {weekRange}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
              <input 
                type="date"
                ref={datePickerRef}
                onChange={(e) => {
                  if (e.target.value) setCurrentWeekStart(getWeekStart(new Date(e.target.value)));
                }}
                style={{ 
                  position: 'absolute', 
                  top: '100%', 
                  left: 0, 
                  opacity: 0, 
                  pointerEvents: 'none',
                  width: '100%', 
                  height: '100%'
                }}
              />
            </span>
          </div>
        </div>
        
        <div className="nav-center">
          <div className="brand-logo">
            <div className="brand-icon">
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" strokeWidth="2.5" />
                <path d="M12 8V16M8 12H16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
            <div className="brand-text">
              Pixel Mind
            </div>
          </div>
        </div>

        <div className="nav-right">
          {/* Today 切換群組 */}
          <div style={{ 
            display: 'flex', alignItems: 'center', background: 'var(--bg-card)', 
            borderRadius: '20px', padding: '2px 4px', border: '1px solid var(--color-border)',
            boxShadow: '0 1px 3px var(--color-shadow)'
          }}>
             <button className="nav-btn" onClick={prevWeek} style={{ border: 'none', background: 'transparent', padding: '4px 8px' }}>
               <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"></polyline></svg>
             </button>
             <button className="nav-btn" onClick={goToToday} style={{ border: 'none', background: 'transparent', padding: '4px 8px', fontSize: '13px', fontWeight: 500, color: 'var(--color-text)' }}>
               Today
             </button>
             <button className="nav-btn" onClick={nextWeek} style={{ border: 'none', background: 'transparent', padding: '4px 8px' }}>
               <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
             </button>
          </div>
          <button className="nav-btn" onClick={() => setShowSummary(true)} style={{ borderRadius: '20px', border: '1px solid var(--color-border)', boxShadow: '0 1px 3px var(--color-shadow)', padding: '6px 14px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="8" y2="16"></line><line x1="16" y1="10" x2="16" y2="16"></line></svg>
            Weekly Summary
          </button>
        </div>
      </nav>

      {/* 主要情緒板內容區 */}
      <div className="main-layout">
        <div className={`week-grid view-${viewMode}`}>
          {weekDates.map((date, index) => {
            const dateStr = formatDate(date);
            const dayImages = images.filter((img) => img.date === dateStr);
            const dayName = getDayName(index);
            const dayNum = date.getDate();
            const today = isToday(date);

            // 星期日 (index === 6) 在最底下單獨與 NoteCell 組裝
            if (index === 6) return null;


            const isDaySelected = selectedDatesForDelete.has(dateStr);
            const daySelectState = isDaySelected ? 'selected' : 'unselected';

            return (
              <DayCell
                key={dateStr}
                date={date}
                dayName={dayName}
                dayNum={dayNum}
                isToday={today}
                images={dayImages}
                dateStr={dateStr}
                onUpload={handleUpload}
                onDeleteImage={handleDeleteImage}
                onCopyKeyword={handleCopyKeyword}
                deleteMode={deleteMode}
                daySelectState={daySelectState}
                onToggleDaySelect={() => handleToggleDaySelect(dateStr)}
                selectedDatesForDelete={selectedDatesForDelete}
                hoveredDate={hoveredDate}
                onHover={setHoveredDate}
                onUpdateImage={handleUpdateImage}
              />
            );
          })}

          {/* 星期日 (單獨渲染以確保在底層最左側) */}
          {(() => {
            const sundayDate = weekDates[6];
            const dateStr = formatDate(sundayDate);
            const dayImages = images.filter((img) => img.date === dateStr);
            const isDaySelected = selectedDatesForDelete.has(dateStr);
            const daySelectState = isDaySelected ? 'selected' : 'unselected';
            return (
              <DayCell
                key={dateStr}
                date={sundayDate}
                dayName="SUN"
                dayNum={sundayDate.getDate()}
                isToday={isToday(sundayDate)}
                images={dayImages}
                dateStr={dateStr}
                onUpload={handleUpload}
                onDeleteImage={handleDeleteImage}
                onCopyKeyword={handleCopyKeyword}
                deleteMode={deleteMode}
                daySelectState={daySelectState}
                onToggleDaySelect={() => handleToggleDaySelect(dateStr)}
                selectedDatesForDelete={selectedDatesForDelete}
                hoveredDate={hoveredDate}
                onHover={setHoveredDate}
                onUpdateImage={handleUpdateImage}
              />
            );
          })()}

          {/* 筆記區 (NoteCell) */}
          <div className="note-cell" style={{ minHeight: noteHeight }}>
            <div className="note-resize-handle" onMouseDown={handleNoteResize} />
            <div className="note-header">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              Notes & Ideas
            </div>
            <textarea
              className="note-textarea"
              value={noteContent}
              onChange={(e) => {
                setNoteContent(e.target.value);
                debouncedSaveNote(e.target.value);
              }}
              placeholder="Thoughts, ideas, or inspirations..."
            />
          </div>
        </div>

        {/* 右側浮動工具列 */}
        <div className="toolbar">
          <button className={`toolbar-btn ${viewMode === '3' ? 'active' : ''}`} data-tooltip={viewMode === '6' ? '切換 3 格' : '切換 6 格'} onClick={toggleViewMode}>
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
          </button>
          <button className="toolbar-btn" data-tooltip="切換主題" onClick={toggleTheme}>
            {theme === 'light' ? 
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg> : 
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
            }
          </button>
          <button className="toolbar-btn" data-tooltip="匯出圖片" onClick={handleExport}>
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          </button>
          <div className="toolbar-divider" />
          <button className={`toolbar-btn danger ${deleteMode ? 'active' : ''}`} data-tooltip={deleteMode ? '取消刪除' : '整日刪除'} onClick={() => setDeleteMode(!deleteMode)}>
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
          <button className="toolbar-btn" data-tooltip="設定" onClick={() => setShowSettings(true)}>
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
          </button>
        </div>

        {/* 批量刪除底欄 */}
        {deleteMode && (
          <div className="batch-delete-bar">
            <span>已選擇 {selectedDatesForDelete.size} 天（共 {images.filter(img => selectedDatesForDelete.has(img.date)).length} 張照片）</span>
            <button className="btn-cancel" onClick={() => setDeleteMode(false)}>取消</button>
            <button className="btn-confirm" disabled={selectedDatesForDelete.size === 0} onClick={handleBatchDelete}>刪除所選</button>
          </div>
        )}
      </div>

      {/* 彈出式：設定面板 */}
      {showSettings && (
        <SettingsPanel
          isOpen={showSettings}
          onClose={() => setShowSettings(false)}
          settings={settings}
          onSave={handleSaveSettings}
        />
      )}

      {/* 彈出式：每週統計面板 */}
      {showSummary && (
        <WeeklySummary
          isOpen={showSummary}
          onClose={() => setShowSummary(false)}
          weekStart={formatDate(currentWeekStart)}
          weekNumber={weekNumber}
        />
      )}

      {/* 自訂確認對話視窗 */}
      {confirmDialog && (
        <div className="confirm-overlay" onClick={() => setConfirmDialog(null)}>
          <div className="confirm-panel" onClick={(e) => e.stopPropagation()}>
            <p className="confirm-message">{confirmDialog.message}</p>
            <div className="confirm-actions">
              <button className="btn-secondary" onClick={() => setConfirmDialog(null)}>
                取消
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
              >
                確認刪除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 匯出預覽視窗 */}
      <ExportPreviewModal 
        isOpen={exportPreviewOpen}
        onClose={() => setExportPreviewOpen(false)}
        dataUrl={exportDataUrl}
        onDownload={handleDownloadImage}
      />
    </div>
  );
}

export default App;
