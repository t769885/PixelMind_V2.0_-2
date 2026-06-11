import React from 'react';

function ExportPreviewModal({ isOpen, onClose, dataUrl, onDownload }) {
  if (!isOpen) return null;

  return (
    <div className="confirm-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
      <div className="export-preview-panel" onClick={(e) => e.stopPropagation()}>
        <div className="export-preview-header">
          <h3>預覽情緒板</h3>
          <button className="close-btn" onClick={onClose}>✕</button>
        </div>
        
        <div className="export-preview-content">
          {dataUrl ? (
            <img src={dataUrl} alt="Export Preview" className="export-preview-image" />
          ) : (
            <div className="export-loading">
              <div style={{ display: 'flex', gap: '4px' }}>
                <div className="loading-dot" />
                <div className="loading-dot" />
                <div className="loading-dot" />
              </div>
              <p style={{ marginTop: '16px', color: 'var(--color-text-secondary)', fontSize: '13px' }}>正在烘焙高畫質圖片...</p>
            </div>
          )}
        </div>

        <div className="export-preview-actions">
          <button className="btn-secondary" onClick={onClose}>取消</button>
          <button 
            className="btn-primary" 
            onClick={onDownload}
            disabled={!dataUrl}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            下載圖片
          </button>
        </div>
      </div>
    </div>
  );
}

export default ExportPreviewModal;
