import React, { useState, useEffect } from 'react';
import { testConnection } from '../utils/api';

const DEFAULT_MODELS = {
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o',
  qwen: 'qwen-vl-max',
  zhipu: 'glm-4v-plus',
  doubao: 'doubao-vision-pro',
};

const PROVIDER_OPTIONS = [
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openai', label: 'OpenAI (GPT-4o)' },
  { value: 'qwen', label: '阿里通義千問 (Qwen)' },
  { value: 'zhipu', label: '智譜清言 (GLM)' },
  { value: 'doubao', label: '字節豆包 (Doubao)' },
];

export default function SettingsPanel({ isOpen, onClose, settings, onSave }) {
  const [apiProvider, setApiProvider] = useState(settings?.apiProvider || 'gemini');
  const [apiKey, setApiKey] = useState(settings?.apiKey || '');
  const [model, setModel] = useState(settings?.model || DEFAULT_MODELS[settings?.apiProvider || 'gemini']);
  const [theme, setTheme] = useState(settings?.theme || 'light');
  const [viewMode, setViewMode] = useState(settings?.viewMode || 'grid');
  const [showKey, setShowKey] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState(null); // { ok, message }
  const [testing, setTesting] = useState(false);

  // Sync local state when the panel opens with fresh settings
  useEffect(() => {
    if (isOpen && settings) {
      setApiProvider(settings.apiProvider || 'gemini');
      setApiKey(settings.apiKey || '');
      setModel(settings.model || DEFAULT_MODELS[settings.apiProvider || 'gemini']);
      setTheme(settings.theme || 'light');
      setViewMode(settings.viewMode || 'grid');
      setConnectionStatus(null);
      setShowKey(false);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleProviderChange = (e) => {
    const provider = e.target.value;
    setApiProvider(provider);
    setModel(DEFAULT_MODELS[provider] || '');
    setConnectionStatus(null);
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setConnectionStatus(null);
    try {
      const result = await testConnection({ apiProvider, apiKey, model });
      setConnectionStatus({ ok: true, message: result?.message || '連線成功！' });
    } catch (err) {
      setConnectionStatus({ ok: false, message: err?.message || '連線失敗，請檢查設定。' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave({ apiProvider, apiKey, model, theme, viewMode });
  };

  return (
    <div className="settings-overlay" onClick={handleOverlayClick}>
      <div className="settings-panel">
        <div className="settings-header">
          <h2 className="settings-title">設定</h2>
          <button className="settings-close" onClick={onClose}>完成</button>
        </div>

        <div className="ios-settings-group">
          <div className="ios-settings-row">
            <span className="ios-settings-label">AI 服務商</span>
            <select className="ios-settings-select" value={apiProvider} onChange={handleProviderChange}>
              {PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          
          <div className="ios-settings-row">
            <span className="ios-settings-label">API Key</span>
            <div className="ios-settings-input-wrapper">
              <input
                className="ios-settings-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="請輸入金鑰"
              />
              <button
                className="ios-settings-toggle"
                type="button"
                onClick={() => setShowKey((v) => !v)}
              >
                {showKey ? '隱藏' : '顯示'}
              </button>
            </div>
          </div>

          <div className="ios-settings-row">
            <span className="ios-settings-label">模型</span>
            <input
              className="ios-settings-input"
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="模型名稱"
            />
          </div>
        </div>

        <div className="ios-settings-actions">
          <button
            className="ios-btn-secondary"
            onClick={handleTestConnection}
            disabled={testing}
          >
            {testing ? '測試中…' : '測試連線'}
          </button>
          <button className="ios-btn-primary" onClick={handleSave}>
            儲存設定
          </button>
        </div>

        {connectionStatus && (
          <div className={`ios-connection-status ${connectionStatus.ok ? 'success' : 'error'}`}>
            {connectionStatus.message}
          </div>
        )}
      </div>
    </div>
  );
}
