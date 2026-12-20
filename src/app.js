/**
 * Project BabelPill 应用入口与模块总装层（v0.5.0-pwa-export · MVP 收官版）
 * 职责：胶水装配各独立模块与 Service Worker 注册，严禁在此堆砌核心算法逻辑
 */

import {
  initDB,
  getAllPhrases,
  savePhrase,
  bulkSavePhrases,
  deletePhrase,
  saveAudio,
  getAudio,
  deleteAudio
} from './core/db.js';
import { logEvent, getRecentLogs } from './core/auditLogger.js';
import { getTier, setLocalTierForDev, getHookPrefix } from './core/entitlement.js';
import { buildIndex, searchPhrases } from './core/search.js';
import { toggleItem, clearAll, isSelected } from './core/clipboard.js';
import { renderAmbientBg } from './ui/ambientBg.js';
import { initViewport } from './ui/viewport.js';
import { initToast } from './ui/toast.js';
import { renderCloud, syncSelectedVisuals } from './ui/capsuleCloud.js';
import { initPhraseModal } from './ui/phraseModal.js';
import { initAudioControls } from './ui/audioControls.js';
import { initExportModal } from './ui/exportModal.js';

/** 注册 PWA Service Worker（支持离线运行与安装） */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    logEvent('SW_REGISTERED', { scope: reg.scope });
  } catch (err) {
    console.warn('[BabelPill] Service Worker registration skipped:', err);
  }
}

async function bootstrap() {
  const ambientBgEl = document.getElementById('ambientBg');
  const appStageEl = document.getElementById('appStage');
  const upperZoneEl = document.getElementById('upperZone');
  const lowerZoneEl = document.getElementById('lowerZone');
  const searchShellEl = document.getElementById('searchShell');
  const searchInputEl = document.getElementById('searchInput');
  const clearInputBtnEl = document.getElementById('clearInputBtn');
  const topActionsEl = document.getElementById('topActions');
  const modalRootEl = document.getElementById('modalRoot');
  const toggleMockKbBtnEl = document.getElementById('toggleMockKb');
  const mockKeyboardEl = document.getElementById('mockKeyboard');

  const toast = initToast({
    toastEl: document.getElementById('toastPill'),
    trayEl: document.getElementById('selectionTray'),
    countEl: document.getElementById('selectionCount'),
    previewEl: document.getElementById('selectionPreview'),
    clearBtnEl: document.getElementById('clearAllSelected'),
    async onClearAll() {
      await clearAll();
      syncSelectedVisuals(isSelected);
      toast.updateSelectionTray([]);
      toast.show('↩️ 已清空全部选择并撤销剪贴板');
      logEvent('SELECTION_CLEAR_ALL');
    }
  });

  let allPhrases = [];
  try {
    await initDB();
    allPhrases = await getAllPhrases();
  } catch (err) {
    console.error('[BabelPill] IndexedDB init failed:', err);
    toast.show('⚠️ 本地数据库初始化失败，请检查浏览器存储权限', 3000);
  }

  buildIndex(allPhrases);
  renderAmbientBg(ambientBgEl, allPhrases);
  let lastResults = [];
  let phraseModal = null;
  let audioControls = null;

  async function handleToggleCapsule(item, matchType) {
    const { selected, action } = await toggleItem(item);

    syncSelectedVisuals(isSelected);
    toast.updateSelectionTray(selected);

    if (matchType === 'exact_hook' && action === 'added') {
      logEvent('HOOK_TRIGGER', {
        phraseId: item.id,
        lang: item.lang,
        selectedCount: selected.length
      });
    } else {
      logEvent('CAPSULE_TOGGLE', {
        phraseId: item.id,
        action,
        selectedCount: selected.length
      });
    }

    if (selected.length === 0) {
      toast.show('↩️ 已取消选择，并撤销剪贴板内容');
    } else if (action === 'removed') {
      toast.show(`↩️ 已撤销「${item.text}」，保留其余 ${selected.length} 项`);
    } else if (selected.length === 1) {
      const prefix = matchType === 'exact_hook' ? '⚡ 精确命中并复制' : '✅ 已复制';
      toast.show(`${prefix}：${item.text}`);
    } else {
      toast.show(`✅ 已组合复制 (${selected.length} 项)`);
    }
  }

  function refreshCloud() {
    const query = searchInputEl.value;
    const trimmed = query.trim();

    clearInputBtnEl.classList.toggle('visible', query.length > 0);
    searchShellEl.classList.toggle('hook-mode', trimmed.startsWith(getHookPrefix()));

    lastResults = searchPhrases(query);

    renderCloud({
      upperEl: upperZoneEl,
      lowerEl: lowerZoneEl,
      query,
      results: lastResults,
      isKeyboardOpen: viewport.isKeyboardOpen(),
      isSelectedFn: isSelected,
      onToggle: handleToggleCapsule,
      onSpeak: (item) => {
        if (audioControls) audioControls.playPhrase(item);
      }
    });
  }

  const viewport = initViewport({
    stageEl: appStageEl,
    onModeChange(isKbOpen) {
      logEvent('VIEWPORT_MODE_CHANGE', { isKbOpen });
      refreshCloud();
    }
  });

  async function reloadPhraseState() {
    allPhrases = await getAllPhrases();
    buildIndex(allPhrases);
    renderAmbientBg(ambientBgEl, allPhrases);
    refreshCloud();
    if (phraseModal) phraseModal.refreshList();
  }

  // 挂载词库管理弹窗
  phraseModal = initPhraseModal({
    topActionsEl,
    modalRootEl,
    getPhrases: () => allPhrases,
    async onSave(payload, isEdit) {
      const audioAction = audioControls
        ? audioControls.consumePendingAction()
        : { pendingAudio: null, markedForDelete: false, hasExistingAudio: false };

      const nextHasAudio = audioAction.pendingAudio?.blob
        ? true
        : audioAction.markedForDelete
          ? false
          : Boolean(payload.hasAudio || audioAction.hasExistingAudio);

      const saved = await savePhrase({
        ...payload,
        hasAudio: nextHasAudio
      });

      if (audioAction.pendingAudio?.blob) {
        await saveAudio({ id: saved.id, ...audioAction.pendingAudio });
        logEvent('AUDIO_SAVE', {
          phraseId: saved.id,
          duration: audioAction.pendingAudio.duration
        });
      } else if (audioAction.markedForDelete) {
        await deleteAudio(saved.id);
        logEvent('AUDIO_DELETE', { phraseId: saved.id });
      }

      logEvent(isEdit ? 'PHRASE_UPDATE' : 'PHRASE_CREATE', {
        phraseId: saved.id,
        lang: saved.lang,
        isExactHook: saved.isExactHook,
        hasAudio: saved.hasAudio
      });

      await reloadPhraseState();

      if (audioAction.pendingAudio?.blob) {
        toast.show('✅ 词条与真人录音已保存至本地');
      } else {
        toast.show(isEdit ? '✅ 词条已更新并持久化' : '✅ 新词条已保存至本地词库');
      }
    },
    async onDelete(id) {
      await deletePhrase(id);
      logEvent('PHRASE_DELETE', { phraseId: id });
      await reloadPhraseState();
      toast.show('🗑️ 词条及关联音频已从本地删除');
    },
    onNotify: (msg) => toast.show(msg)
  });

  // 挂载双轨音频控件
  audioControls = initAudioControls({
    audioSlotEl: phraseModal.getAudioSlotEl(),
    getAudioById: getAudio,
    onNotify: (msg) => toast.show(msg)
  });

  // 挂载备份、输入法导出与 PWA 安装面板
  initExportModal({
    topActionsEl,
    modalRootEl,
    getPhrases: () => allPhrases,
    async onImportRecords(records) {
      const savedCount = await bulkSavePhrases(records);
      await reloadPhraseState();
      return savedCount;
    },
    onNotify: (msg, dur) => toast.show(msg, dur)
  });

  // 绑定搜索框交互与 Enter 键快捷触发精确 Hook
  searchInputEl.addEventListener('input', refreshCloud);

  searchInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && lastResults.length > 0) {
      const topHit = lastResults[0];
      if (topHit.matchType === 'exact_hook') {
        e.preventDefault();
        handleToggleCapsule(topHit.item, topHit.matchType);
      }
    }
  });

  clearInputBtnEl.addEventListener('click', () => {
    searchInputEl.value = '';
    refreshCloud();
    searchInputEl.focus();
  });

  let mockKbActive = false;
  toggleMockKbBtnEl.addEventListener('click', () => {
    mockKbActive = !mockKbActive;
    mockKeyboardEl.classList.toggle('show', mockKbActive);
    toggleMockKbBtnEl.classList.toggle('btn-primary', mockKbActive);
    toggleMockKbBtnEl.classList.toggle('btn-outline-secondary', !mockKbActive);
    toggleMockKbBtnEl.textContent = mockKbActive ? '📱 关闭模拟键盘' : '📱 模拟手机键盘';
    viewport.setMockKeyboard(mockKbActive);
  });

  // 注册 Service Worker 启用离线能力
  registerServiceWorker();

  logEvent('APP_BOOT', {
    version: 'v0.5.0-pwa-export',
    tier: getTier(),
    phraseCount: allPhrases.length
  });

  window.__BABELPILL_DEBUG__ = Object.freeze({
    getAuditLogs: (limit = 20) => getRecentLogs(limit),
    getTier,
    setTier: (tier) => {
      setLocalTierForDev(tier);
      if (phraseModal) phraseModal.refreshList();
      toast.show(`🔧 已切换本地测试权益：${getTier().toUpperCase()}`);
    }
  });

  toast.show('✨ BabelPill v0.5.0 MVP 已就绪', 1500);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}