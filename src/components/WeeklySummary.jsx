import { useState, useEffect } from 'react';
import { fetchSummary } from '../utils/api';
import { useToast } from '../utils/toast';

export default function WeeklySummary({ isOpen, onClose, weekStart, weekNumber }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (!isOpen) {
      setData(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchSummary(weekStart)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, weekStart]);

  if (!isOpen) return null;

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  const handleCopy = (term) => {
    navigator.clipboard.writeText(term).then(() => {
      showToast('已複製 ✓');
    });
  };

  const hasData = data && data.topTerms && data.topTerms.length > 0;

  return (
    <div className="summary-overlay" onClick={handleOverlayClick}>
      <div className="summary-panel">
        <button className="summary-close" onClick={onClose}>✕</button>

        <h2 className="summary-title">Week {weekNumber} Summary</h2>
        <p className="summary-subtitle">Your design vocabulary this week</p>

        {loading && <p style={{ textAlign: 'center', padding: '2rem 0' }}>載入中…</p>}

        {!loading && !data && (
          <p style={{ textAlign: 'center', padding: '2rem 0', opacity: 0.6 }}>
            這週還沒有任何紀錄，快去收集靈感吧 ✨
          </p>
        )}

        {!loading && data && (
          <>
            <div className="summary-stats">
              <div className="summary-stat">
                <span className="summary-stat-icon">#</span>
                <span className="summary-stat-label">Total Items</span>
                <span className="summary-stat-value">{data.totalItems}</span>
              </div>
              <div className="summary-stat">
                <span className="summary-stat-icon">↗</span>
                <span className="summary-stat-label">Terms Found</span>
                <span className="summary-stat-value">{data.termsFound}</span>
              </div>
            </div>

            <h3 className="summary-section-title">TOP TERMS THIS WEEK</h3>

            {hasData ? (
              <div className="summary-term-list">
                {data.topTerms.map((item, index) => (
                  <div className="summary-term" key={item.term}>
                    <span className="summary-term-rank">{index + 1}</span>
                    <span className="summary-term-name">{item.term}</span>
                    <span className="summary-term-count">{item.count}x</span>
                    <button
                      className="summary-term-copy"
                      onClick={() => handleCopy(item.term)}
                    >
                      📋
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ textAlign: 'center', padding: '1rem 0', opacity: 0.6 }}>
                還沒有熱門術語，繼續探索吧 🔍
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
