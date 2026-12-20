import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Code2,
  ExternalLink,
  FileJson,
  Plus,
  Trash2,
  Upload,
  X,
  Check,
} from 'lucide-react';
import type { SongData } from '../data/songs/types';
import { NEW_SONG_JSON_TEMPLATE, validateSongJson } from '../data/songs';

interface SongLibraryModalProps {
  isOpen: boolean;
  songs: SongData[];
  currentSongId: string;
  onClose: () => void;
  onSelectSong: (song: SongData) => void;
  onAddCustomSong: (song: SongData) => void;
  onDeleteCustomSong: (songId: string) => void;
}

export const SongLibraryModal: React.FC<SongLibraryModalProps> = ({
  isOpen,
  songs,
  currentSongId,
  onClose,
  onSelectSong,
  onAddCustomSong,
  onDeleteCustomSong,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'import'>('catalog');
  const [jsonInput, setJsonInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleLoadTemplate = () => {
    setJsonInput(NEW_SONG_JSON_TEMPLATE);
    setErrorMsg(null);
    setSuccessMsg('已載入「快樂頌」擴充範例 JSON，可直接點擊下方匯入測試曲庫擴充功能！');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setJsonInput(reader.result);
        setErrorMsg(null);
        setSuccessMsg(`已讀取檔案：${file.name}`);
      }
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!jsonInput.trim()) {
      setErrorMsg('請先貼上歌曲 JSON 或點擊「載入擴充範本」。');
      return;
    }
    try {
      const parsed = JSON.parse(jsonInput);
      const result = validateSongJson(parsed);
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }
      onAddCustomSong(result.song);
      onSelectSong(result.song);
      setJsonInput('');
      setActiveTab('catalog');
      onClose();
    } catch (err) {
      setErrorMsg(`JSON 解析錯誤：${err instanceof Error ? err.message : '格式不正確'}`);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="曲庫管理與擴充歌曲">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-group">
            <BookOpen size={18} className="accent-icon" />
            <div>
              <h2>教學曲目庫 & 擴充中心</h2>
              <p>模組化曲譜架構，支援隨時擴充新曲目與教學分段</p>
            </div>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="關閉視窗">
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab ${activeTab === 'catalog' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('catalog')}
          >
            已收錄曲目 ({songs.length})
          </button>
          <button
            type="button"
            className={`modal-tab ${activeTab === 'import' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('import')}
          >
            <Plus size={14} /> 擴充 / 匯入新歌曲 (JSON)
          </button>
        </div>

        <div className="modal-body">
          {activeTab === 'catalog' ? (
            <div className="catalog-grid">
              {songs.map((song, idx) => {
                const isSelected = song.id === currentSongId;
                return (
                  <div
                    key={song.id}
                    className={`song-catalog-item ${isSelected ? 'is-active' : ''}`}
                  >
                    <div className="catalog-item-header">
                      <span className="song-index-pill">
                        {song.isCustom ? '自訂擴充' : `首發曲目 #0${idx + 1}`}
                      </span>
                      <span className="difficulty-chip">{song.difficulty}</span>
                    </div>

                    <h3 className="catalog-song-title">{song.title}</h3>
                    {song.subtitle && <p className="catalog-song-sub">{song.subtitle}</p>}
                    <p className="catalog-song-desc">{song.description}</p>

                    <div className="catalog-meta-row">
                      <span>調性：{song.keyDisplay}</span>
                      <span>速度：{song.bpm} BPM</span>
                      <span>教學片段：{song.segments.length} 段</span>
                    </div>

                    <div className="catalog-tags">
                      {song.tags.map((t) => (
                        <span key={t} className="tag-pill">
                          {t}
                        </span>
                      ))}
                    </div>

                    <div className="catalog-actions">
                      <button
                        type="button"
                        className={`btn-select-song ${isSelected ? 'is-current' : ''}`}
                        onClick={() => {
                          onSelectSong(song);
                          onClose();
                        }}
                      >
                        {isSelected ? (
                          <>
                            <Check size={14} /> 目前練習中
                          </>
                        ) : (
                          '切換練習此曲'
                        )}
                      </button>

                      {song.referenceUrl && (
                        <a
                          href={song.referenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ref-link"
                        >
                          <ExternalLink size={13} /> 參考教學影片
                        </a>
                      )}

                      {song.isCustom && (
                        <button
                          type="button"
                          className="btn-delete-song"
                          onClick={() => onDeleteCustomSong(song.id)}
                          title="刪除此自訂曲目"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Extensibility Callout Card */}
              <div
                className="song-catalog-item add-song-card"
                onClick={() => setActiveTab('import')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setActiveTab('import');
                }}
              >
                <div className="add-song-icon">
                  <Plus size={24} />
                </div>
                <h3>擴充下一首鋼琴教學曲</h3>
                <p>
                  匯入標準 JSON 樂譜檔，或在專案 <code>src/data/songs/</code> 新增曲譜模組並註冊至{' '}
                  <code>BUILTIN_SONGS</code>，即可自動支援五線譜、瀑布流與分段教學！
                </p>
                <span className="add-song-cta">立即透過 JSON 擴充 →</span>
              </div>
            </div>
          ) : (
            <div className="import-pane">
              <div className="import-toolbar">
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={handleLoadTemplate}
                >
                  <FileJson size={14} /> 載入擴充範本（快樂頌示範）
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} /> 上傳 .json 樂譜檔
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
              </div>

              <textarea
                className="json-textarea"
                rows={13}
                placeholder='在此貼上符合 SongData 結構的 JSON（包含 title、bpm、notes、segments 等欄位），或點擊上方「載入擴充範本」快速體驗...'
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
              />

              {errorMsg && <div className="alert-error">{errorMsg}</div>}
              {successMsg && <div className="alert-success">{successMsg}</div>}

              <div className="dev-architecture-note">
                <Code2 size={15} />
                <div>
                  <strong>開發者擴充說明：</strong> 除瀏覽器即時匯入（自動保存於 LocalStorage）外，您也可在{' '}
                  <code>src/data/songs/</code> 新增任意曲譜檔並在{' '}
                  <code>src/data/songs/index.ts</code> 的 <code>BUILTIN_SONGS</code> 陣列中加入即可永久擴充曲庫。
                </div>
              </div>

              <div className="import-footer">
                <button type="button" className="btn-ghost" onClick={() => setActiveTab('catalog')}>
                  返回曲目庫
                </button>
                <button type="button" className="btn-primary-action" onClick={handleImportSubmit}>
                  <Plus size={15} /> 驗證並匯入新曲目
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
