import React, { useState, useCallback, useMemo } from 'react';

// 12 種專為設計師調配的高級霓虹飽和配色
const VIBRANT_COLORS = [
  '#FF107A', // 極光粉
  '#39FF14', // 螢光綠
  '#00FFFF', // 冰河藍
  '#FF6600', // 熱情橘
  '#B026FF', // 幻境紫
  '#FF0055', // 櫻桃紅
  '#FFD700', // 琥珀金
  '#CCFF00', // 萊姆黃
  '#7EC8E3', // 晴空藍
  '#FF91A4', // 蜜桃粉
  '#FF4500', // 珊瑚橘
  '#9B5DE5'  // 丁香紫
];

function PolaroidCard({ 
  image, 
  onDelete, 
  onCopyKeyword, 
  deleteMode, 
  isSelected, 
  onToggleSelect,
  onUpdateImage,
  index = 0
}) {
  const { id, filename, keywords = [], decoration = {}, sizeStyle = 'regular' } = image;
  const { type: decoType, color: decoColor } = decoration;

  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  // ── 裝飾元素：3D 糖果圖釘與磨砂半透明膠帶（隨機但穩定） ──
  const decoStyle = useMemo(() => {
    if (!id) return {};
    const hash = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const rotate = (hash % 14) - 7; // -7 到 +7 度隨性傾斜
    const offsetX = (hash % 16) - 8; // -8 到 +8 px 位移
    const offsetY = (hash % 8) - 4; // -4 到 +4 px 位移
    
    const color = decoColor || VIBRANT_COLORS[hash % VIBRANT_COLORS.length];

    return {
      '--pin-color': color,
      '--tape-color': color + '50', // 變更為 '50' (~31% 不透明度)，展現完美高透光磨砂感
      left: '50%',
      transform: `translateX(calc(-50% + ${offsetX}px)) translateY(${offsetY}px) rotate(${rotate}deg)`,
      transformOrigin: 'center top'
    };
  }, [id, decoColor]);

  const renderDecoration = useCallback(() => {
    if (!decoType) return null;

    switch (decoType) {
      case 'pin':
        return <div className="decoration-pin pos-center-top" style={decoStyle} />;
      case 'tape':
        return <div className="decoration-tape pos-center-top" style={decoStyle} />;
      case 'clip':
        return <div className="decoration-clip pos-center-top" style={decoStyle} />;
      case 'washi':
        return <div className="decoration-washi" style={{ backgroundColor: decoStyle['--tape-color'] }} />;
      default:
        return null;
    }
  }, [decoType, decoStyle]);

  // ── 便利貼標籤位置（右側中上，向右溢出） ──
  const stickerStyle = useMemo(() => {
    if (!id) return {};
    return {
      position: 'absolute',
      top: '30%',
      right: '-12px',
      zIndex: 20
    };
  }, [id]);

  // ── 刪除卡片 ──
  const handleDelete = useCallback((e) => {
    e.stopPropagation();
    setDeleting(true);
    setTimeout(() => {
      onDelete(id);
    }, 300);
  }, [id, onDelete]);

  // ── 懸浮版型切換處理 (直接點擊，無縫銜接 Spring 動畫) ──
  const handleSizeChange = useCallback((e, newSize) => {
    e.preventDefault();
    e.stopPropagation();

    // 如果已經是這個尺寸，就不動作
    if (newSize === sizeStyle) return;

    // 加入 Spring 動畫類別
    const cardElement = e.currentTarget.closest('.polaroid');
    if (cardElement) {
      const container = cardElement.parentElement;
      if (container) {
        const cards = container.querySelectorAll('.polaroid');
        cards.forEach(el => el.classList.add('size-transitioning'));
        setTimeout(() => {
          cards.forEach(el => el.classList.remove('size-transitioning'));
        }, 300);
      }
    }

    if (onUpdateImage) {
      onUpdateImage(id, { sizeStyle: newSize });
    }
  }, [id, sizeStyle, onUpdateImage]);

  // 自訂樣式：階梯式 z-index 確保前面的卡片標籤不被後面的卡片遮擋
  const customStyle = useMemo(() => {
    const baseStyle = deleteMode ? { cursor: 'pointer' } : {};
    return { ...baseStyle, zIndex: 1000 - index };
  }, [deleteMode, index]);

  // ── 解析雙語關鍵詞 ("中文|English" 或純英文舊格式) ──
  const parseKeyword = (kw) => {
    if (kw.includes('|')) {
      const [zh, en] = kw.split('|');
      return { zh: zh.trim(), en: en.trim(), full: `${zh.trim()} ${en.trim()}` };
    }
    return { zh: '', en: kw, full: kw };
  };

  // ── 提示詞標籤渲染（便利貼 + 精靈展開） ──
  const renderKeywords = () => {
    if (keywords.length === 0) {
      return (
        <div className="polaroid-loading" style={stickerStyle}>
          <div className="loading-dot" />
          <div className="loading-dot" />
          <div className="loading-dot" />
        </div>
      );
    }

    const first = parseKeyword(keywords[0]);

    return (
      <div
        className="keywords-container"
        style={stickerStyle}
        onClick={(e) => {
          e.stopPropagation();
          setExpanded(!expanded);
        }}
      >
        <div className="keywords-collapsed">
          <span className="keyword-primary">{first.full}</span>
          {keywords.length > 1 && (
            <span className="keyword-count-flat">+{keywords.length - 1}</span>
          )}
        </div>

        {expanded && (
          <div className="keywords-expanded" onClick={(e) => e.stopPropagation()}>
            {keywords.slice(1).map((kw, i) => {
              const parsed = parseKeyword(kw);
              return (
                <div key={kw} className="keyword-list-item" style={{ animationDelay: `${i * 60}ms` }}>
                  <span className="keyword-item-text">{parsed.full}</span>
                  <button className="keyword-copy-btn" onClick={(e) => { e.stopPropagation(); onCopyKeyword(parsed.en); }} title="複製英文標籤">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };




  return (
    <div
      className={`polaroid size-${sizeStyle}${deleting ? ' deleting' : ''}`}
      draggable={false}
      style={customStyle}
    >
      {renderDecoration()}


      {!deleteMode && (
        <button className="polaroid-delete" onClick={handleDelete}>
          ✕
        </button>
      )}

      <div
        className="polaroid-image"
        style={{
          backgroundImage: `url(http://localhost:3001/data/images/${filename})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat'
        }}
        draggable={false}
      />

      {renderKeywords()}

      {/* 懸浮版型工具列 (Hover 顯示) */}
      {!deleteMode && (
        <div className="polaroid-size-toolbar" onClick={(e) => e.stopPropagation()}>
          <button 
            className={`size-btn ${sizeStyle === 'small' ? 'active' : ''}`} 
            onClick={(e) => handleSizeChange(e, 'small')}
            title="小 1:1"
          >
            <div className="icon-small" />
          </button>
          <button 
            className={`size-btn ${sizeStyle === 'square' ? 'active' : ''}`} 
            onClick={(e) => handleSizeChange(e, 'square')}
            title="中 1:1"
          >
            <div className="icon-square" />
          </button>
          <button 
            className={`size-btn ${sizeStyle === 'portrait' ? 'active' : ''}`} 
            onClick={(e) => handleSizeChange(e, 'portrait')}
            title="直立 9:16"
          >
            <div className="icon-portrait" />
          </button>
          <button 
            className={`size-btn ${sizeStyle === 'large' ? 'active' : ''}`} 
            onClick={(e) => handleSizeChange(e, 'large')}
            title="大 1:1"
          >
            <div className="icon-large" />
          </button>
        </div>
      )}
    </div>
  );
}

export default PolaroidCard;
