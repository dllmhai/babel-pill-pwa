/**
 * 轻量状态提示条（Toast）与顶部已选剪贴板预览微条控制器
 */

/**
 * 初始化提示与预览条 UI
 * @param {Object} els
 * @param {HTMLElement} els.toastEl
 * @param {HTMLElement} els.trayEl
 * @param {HTMLElement} els.countEl
 * @param {HTMLElement} els.previewEl
 * @param {HTMLElement} els.clearBtnEl
 * @param {() => void} [els.onClearAll]
 */
export function initToast({
  toastEl,
  trayEl,
  countEl,
  previewEl,
  clearBtnEl,
  onClearAll
}) {
  let toastTimer = null;

  if (clearBtnEl) {
    clearBtnEl.addEventListener('click', () => {
      if (typeof onClearAll === 'function') {
        onClearAll();
      }
    });
  }

  return {
    /**
     * 弹出顶部轻提示
     * @param {string} msg
     * @param {number} [durationMs=1800]
     */
    show(msg, durationMs = 1800) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove('show');
      }, durationMs);
    },

    /**
     * 刷新顶部已选词条预览微条
     * @param {Array<{ text: string }>} selectedItems
     */
    updateSelectionTray(selectedItems = []) {
      if (!trayEl || !countEl || !previewEl) return;
      const count = selectedItems.length;
      countEl.textContent = String(count);
      previewEl.textContent = selectedItems.map((i) => i.text).join(' ');
      trayEl.classList.toggle('active', count > 0);
    }
  };
}