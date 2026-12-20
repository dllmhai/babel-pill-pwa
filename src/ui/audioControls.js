/**
 * 双轨发音 UI 控件模块（v0.4.1-capsule-audio）
 * - 专注服务 #pmAudioSlot（表单内 TTS 试听 / 真人录音 / 回放 / 清除）
 * - 向外暴露 playPhrase(item) 供胶囊末尾 🔊 图标直接调用
 */

import {
  speakTTS,
  playAudioBlob,
  startRecording,
  stopRecording,
  isRecording
} from '../core/audio.js';

function buildSlotHTML() {
  return `
    <div class="bg-light border rounded-3 p-2">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <span class="small fw-medium text-secondary">🎧 发音设置（TTS 默认 + 可选真人录音）</span>
        <span class="badge rounded-pill text-bg-secondary" id="acStatusBadge" style="font-size: 0.7rem;">默认 TTS</span>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-outline-primary btn-sm rounded-pill py-0 px-2" id="acTtsBtn" style="font-size: 0.76rem;">
          🗣️ 试听 TTS
        </button>
        <button type="button" class="btn btn-outline-danger btn-sm rounded-pill py-0 px-2" id="acRecBtn" style="font-size: 0.76rem;">
          🎙️ 录制真人音
        </button>
        <button type="button" class="btn btn-outline-success btn-sm rounded-pill py-0 px-2 d-none" id="acPlayBtn" style="font-size: 0.76rem;">
          ▶️ 播放录音
        </button>
        <button type="button" class="btn btn-outline-secondary btn-sm rounded-pill py-0 px-2 d-none" id="acClearBtn" style="font-size: 0.76rem;">
          🗑️ 清除录音
        </button>
      </div>
    </div>
  `;
}

/**
 * 初始化音频 UI 控件
 * @param {Object} opts
 * @param {HTMLElement} opts.audioSlotEl 词条表单预留插槽 (#pmAudioSlot)
 * @param {(id: string) => Promise<Object | undefined>} opts.getAudioById 从 DB 读取音频
 * @param {(msg: string) => void} [opts.onNotify]
 */
export function initAudioControls({ audioSlotEl, getAudioById, onNotify }) {
  let pendingAudio = null;
  let loadedAudio = null;
  let markedForDelete = false;
  let lastSyncedEditId = '__INIT__';

  const notify = (msg) => {
    if (typeof onNotify === 'function') onNotify(msg);
  };

  audioSlotEl.innerHTML = buildSlotHTML();
  const statusBadgeEl = document.getElementById('acStatusBadge');
  const ttsBtn = document.getElementById('acTtsBtn');
  const recBtn = document.getElementById('acRecBtn');
  const playBtn = document.getElementById('acPlayBtn');
  const clearBtn = document.getElementById('acClearBtn');

  const modalEl = document.getElementById('phraseManagerModal');
  const editIdEl = document.getElementById('pmEditId');
  const textEl = document.getElementById('pmText');
  const langEl = document.getElementById('pmLang');
  const cancelEditBtn = document.getElementById('pmCancelEditBtn');
  const listContainerEl = document.getElementById('pmListContainer');

  function getActiveBlob() {
    if (markedForDelete) return null;
    if (pendingAudio?.blob) return pendingAudio.blob;
    if (loadedAudio?.blob) return loadedAudio.blob;
    return null;
  }

  function refreshAudioUI() {
    const recording = isRecording();
    const activeBlob = getActiveBlob();

    recBtn.textContent = recording ? '⏹️ 停止录音' : '🎙️ 录制真人音';
    recBtn.classList.toggle('btn-danger', recording);
    recBtn.classList.toggle('btn-outline-danger', !recording);

    playBtn.classList.toggle('d-none', !activeBlob || recording);
    clearBtn.classList.toggle('d-none', !activeBlob || recording);

    if (recording) {
      statusBadgeEl.className = 'badge rounded-pill text-bg-danger';
      return;
    }

    if (pendingAudio) {
      statusBadgeEl.textContent = `待保存 ${pendingAudio.duration}s`;
      statusBadgeEl.className = 'badge rounded-pill text-bg-success';
    } else if (loadedAudio && !markedForDelete) {
      statusBadgeEl.textContent = `已存真人音 ${loadedAudio.duration}s`;
      statusBadgeEl.className = 'badge rounded-pill text-bg-primary';
    } else {
      statusBadgeEl.textContent = '默认 TTS';
      statusBadgeEl.className = 'badge rounded-pill text-bg-secondary';
    }
  }

  async function syncWithCurrentEditId(force = false) {
    const currentId = editIdEl?.value || '';
    if (!force && currentId === lastSyncedEditId) return;

    lastSyncedEditId = currentId;
    pendingAudio = null;
    loadedAudio = null;
    markedForDelete = false;

    if (currentId && typeof getAudioById === 'function') {
      try {
        loadedAudio = (await getAudioById(currentId)) || null;
      } catch {
        loadedAudio = null;
      }
    }
    refreshAudioUI();
  }

  /** 双轨播放单条词条（真人录音优先，无录音自动降级系统 TTS） */
  async function playPhrase(item) {
    if (!item) return 'none';

    if (item.hasAudio && typeof getAudioById === 'function') {
      try {
        const rec = await getAudioById(item.id);
        if (rec?.blob) {
          await playAudioBlob(rec.blob);
          return 'human';
        }
      } catch {
        // 降级为 TTS
      }
    }

    const ok = speakTTS(item.text, item.lang);
    if (!ok) {
      notify('⚠️ 当前浏览器不支持系统语音朗读');
      return 'none';
    }
    return 'tts';
  }

  ttsBtn.addEventListener('click', () => {
    const text = textEl?.value?.trim();
    if (!text) {
      notify('⚠️ 请先填写“词汇或短语主体”再试听');
      textEl?.focus();
      return;
    }
    if (!speakTTS(text, langEl?.value || '日')) {
      notify('⚠️ 当前浏览器不支持系统 TTS 朗读');
    }
  });

  recBtn.addEventListener('click', async () => {
    if (isRecording()) {
      const result = await stopRecording();
      if (result) {
        pendingAudio = result;
        markedForDelete = false;
        notify(`🎙️ 录音完成 (${result.duration}s)，点击“保存词条”即可持久化`);
      }
      refreshAudioUI();
      return;
    }

    try {
      await startRecording({
        maxDurationSec: 15,
        onTick(elapsed) {
          statusBadgeEl.textContent = `录音中 ${elapsed.toFixed(1)}s / 15s`;
        },
        onAutoStop(result) {
          pendingAudio = result;
          markedForDelete = false;
          notify('⏱️ 已达 15 秒上限自动停止，保存词条后持久化');
          refreshAudioUI();
        }
      });
      statusBadgeEl.textContent = '录音中 0.0s / 15s';
      refreshAudioUI();
    } catch (err) {
      notify(`⚠️ ${err.message || '无法启动录音'}`);
      refreshAudioUI();
    }
  });

  playBtn.addEventListener('click', async () => {
    const blob = getActiveBlob();
    if (!blob) return;
    try {
      await playAudioBlob(blob);
    } catch {
      notify('⚠️ 音频回放失败，请尝试重新录制');
    }
  });

  clearBtn.addEventListener('click', () => {
    pendingAudio = null;
    markedForDelete = true;
    refreshAudioUI();
    notify('🗑️ 已清除录音（保存词条后生效）');
  });

  if (modalEl) {
    modalEl.addEventListener('shown.bs.modal', () => syncWithCurrentEditId(true));
    modalEl.addEventListener('hidden.bs.modal', async () => {
      if (isRecording()) {
        await stopRecording();
        refreshAudioUI();
      }
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', () => {
      queueMicrotask(() => syncWithCurrentEditId(true));
    });
  }

  if (listContainerEl) {
    listContainerEl.addEventListener('click', () => {
      queueMicrotask(() => syncWithCurrentEditId(false));
    });
  }

  refreshAudioUI();

  return {
    consumePendingAction() {
      const snapshot = {
        pendingAudio,
        markedForDelete,
        hasExistingAudio: Boolean(loadedAudio)
      };
      pendingAudio = null;
      loadedAudio = null;
      markedForDelete = false;
      lastSyncedEditId = '__RESET__';
      refreshAudioUI();
      return snapshot;
    },
    playPhrase,
    reset() {
      syncWithCurrentEditId(true);
    }
  };
}