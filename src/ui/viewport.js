/**
 * 虚拟键盘高度实时适配引擎（VisualViewport API）
 * - 默认态：搜索框稳居屏幕下方 1/3
 * - 键盘弹起态：搜索框平滑吸附键盘上方 8px，并触发模式切换回调
 */

import { APP_CONFIG } from '../config/constants.js';

/**
 * 初始化视口与键盘追踪
 * @param {Object} options
 * @param {HTMLElement} options.stageEl 主舞台容器 (#appStage)
 * @param {(isKeyboardOpen: boolean) => void} [options.onModeChange] 键盘状态变化回调
 */
export function initViewport({ stageEl, onModeChange }) {
  let mockKbOpen = false;
  let lastKbState = false;

  function sync() {
    const vv = window.visualViewport;
    let visibleHeight = window.innerHeight;
    let offsetTop = 0;

    if (vv) {
      visibleHeight = vv.height;
      offsetTop = vv.offsetTop;
    }

    // 桌面端模拟手机键盘模式（占用底部 40% 高度）
    if (mockKbOpen) {
      visibleHeight = window.innerHeight * 0.6;
      offsetTop = 0;
    }

    document.documentElement.style.setProperty('--vvh', `${visibleHeight}px`);
    document.documentElement.style.setProperty('--vvt', `${offsetTop}px`);

    const realKbOpen = vv
      ? window.innerHeight - vv.height > APP_CONFIG.KB_HEIGHT_THRESHOLD
      : false;
    const isKbOpen = realKbOpen || mockKbOpen;

    stageEl.classList.toggle('keyboard-open', isKbOpen);

    // 仅在状态真正翻转时通知外部，避免冗余重绘
    if (isKbOpen !== lastKbState) {
      lastKbState = isKbOpen;
      if (typeof onModeChange === 'function') {
        onModeChange(isKbOpen);
      }
    }
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', sync);
    window.visualViewport.addEventListener('scroll', sync);
  }
  window.addEventListener('resize', sync);

  // 启动即刻同步一次
  sync();

  return {
    /** 开关桌面模拟手机键盘 */
    setMockKeyboard(enabled) {
      mockKbOpen = Boolean(enabled);
      sync();
    },
    /** 获取当前是否处于键盘弹起态 */
    isKeyboardOpen() {
      return lastKbState;
    },
    /** 手动触发一次视口重算 */
    sync
  };
}