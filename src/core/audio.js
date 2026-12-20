/**
 * 双轨发音核心引擎：
 * - 轨道 1（零成本默认）：Web Speech API (TTS)，按 LANG_META 自动匹配多语种口音
 * - 轨道 2（自定义原声）：MediaRecorder 真人录音（32kbps Opus/MP4 压缩，最长 15 秒，自动释放麦克风）
 */

import { LANG_META } from '../config/constants.js';

const MAX_RECORD_SECONDS = 15;

let mediaRecorder = null;
let mediaStream = null;
let audioChunks = [];
let recordStartTime = 0;
let tickTimer = null;
let stopResolver = null;
let currentAudioEl = null;

/** 协商浏览器支持的最佳低体积人声录制格式 */
function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

/** 释放麦克风轨道与定时器，确保浏览器红点指示灯立即熄灭 */
function cleanupRecorderResources() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }
  mediaRecorder = null;
  audioChunks = [];
}

/**
 * 轨道 1：使用系统 Web Speech API 朗读文本
 * @param {string} text 要朗读的词汇或短语
 * @param {string} [langTag='日'] 语言短标签（对应 LANG_META）
 * @returns {boolean} 是否成功触发朗读
 */
export function speakTTS(text, langTag = '日') {
  const content = String(text || '').trim();
  if (!content) return false;
  if (!('speechSynthesis' in window)) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(content);
    utterance.lang = LANG_META[langTag]?.locale || 'ja-JP';
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/**
 * 播放本地 IndexedDB 存储的音频 Blob（自动回收 ObjectURL 防内存泄漏）
 * @param {Blob} blob
 * @returns {Promise<void>}
 */
export function playAudioBlob(blob) {
  if (!blob) return Promise.resolve();

  // 停止上一个正在播放的音频
  if (currentAudioEl) {
    currentAudioEl.pause();
    currentAudioEl = null;
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudioEl = audio;

    const finalize = (err) => {
      URL.revokeObjectURL(url);
      if (currentAudioEl === audio) currentAudioEl = null;
      if (err) reject(err);
      else resolve();
    };

    audio.addEventListener('ended', () => finalize(null), { once: true });
    audio.addEventListener('error', () => finalize(new Error('音频播放失败')), { once: true });

    audio.play().catch((err) => finalize(err));
  });
}

/**
 * 当前是否正在录音
 * @returns {boolean}
 */
export function isRecording() {
  return Boolean(mediaRecorder && mediaRecorder.state === 'recording');
}

/**
 * 轨道 2：开始录制真人发音（默认上限 15 秒）
 * @param {Object} [options]
 * @param {number} [options.maxDurationSec=15]
 * @param {(elapsedSec: number) => void} [options.onTick]
 * @param {(result: { blob: Blob, mimeType: string, duration: number }) => void} [options.onAutoStop]
 * @returns {Promise<void>}
 */
export async function startRecording({
  maxDurationSec = MAX_RECORD_SECONDS,
  onTick,
  onAutoStop
} = {}) {
  if (isRecording()) return;

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('当前浏览器不支持麦克风录音（需在 localhost 或 HTTPS 下使用）');
  }

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    throw new Error(
      err?.name === 'NotAllowedError'
        ? '麦克风权限被拒绝，请在浏览器地址栏允许录音权限'
        : '无法访问麦克风设备'
    );
  }

  const mimeType = pickSupportedMimeType();
  const recorderOptions = { audioBitsPerSecond: 32000 };
  if (mimeType) recorderOptions.mimeType = mimeType;

  audioChunks = [];
  mediaRecorder = new MediaRecorder(mediaStream, recorderOptions);
  recordStartTime = Date.now();

  mediaRecorder.addEventListener('dataavailable', (event) => {
    if (event.data && event.data.size > 0) {
      audioChunks.push(event.data);
    }
  });

  mediaRecorder.addEventListener('stop', () => {
    const duration = Math.max(
      0.5,
      Number(((Date.now() - recordStartTime) / 1000).toFixed(1))
    );
    const finalMime = mediaRecorder?.mimeType || mimeType || 'audio/webm';
    const blob = new Blob(audioChunks, { type: finalMime });
    const result = { blob, mimeType: finalMime, duration };

    const resolver = stopResolver;
    stopResolver = null;
    cleanupRecorderResources();

    if (resolver) {
      resolver(result);
    } else if (typeof onAutoStop === 'function') {
      onAutoStop(result);
    }
  });

  mediaRecorder.start();

  tickTimer = setInterval(() => {
    const elapsed = (Date.now() - recordStartTime) / 1000;
    if (typeof onTick === 'function') onTick(elapsed);
    if (elapsed >= maxDurationSec && isRecording()) {
      mediaRecorder.stop();
    }
  }, 200);
}

/**
 * 手动停止录音并返回音频 Blob 与时长
 * @returns {Promise<{ blob: Blob, mimeType: string, duration: number } | null>}
 */
export function stopRecording() {
  if (!isRecording()) return Promise.resolve(null);

  return new Promise((resolve) => {
    stopResolver = resolve;
    mediaRecorder.stop();
  });
}