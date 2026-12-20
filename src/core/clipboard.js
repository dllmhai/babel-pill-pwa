/**
 * 单选 / 多选一体化队列状态机与剪贴板同步引擎
 * - 首次点击：加入队列并写入剪贴板
 * - 再次点击：仅剔除该词，保留其余已选词并实时重写剪贴板（队列清空时撤销剪贴板内容）
 */

let selectedItems = [];

/**
 * 写入系统剪贴板（优先 Clipboard API，降级兼容非 HTTPS 本地环境）
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function writeToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 浏览器拦截或非安全上下文时降级
  }

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  ta.style.pointerEvents = 'none';
  document.body.appendChild(ta);
  ta.select();

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(ta);
  }
  return ok;
}

/**
 * 切换指定词条的选中状态并同步剪贴板
 * @param {Object} item PhraseRecord
 * @returns {Promise<{ selected: Array<Object>, action: 'added' | 'removed', text: string }>}
 */
export async function toggleItem(item) {
  const existingIdx = selectedItems.findIndex((s) => s.id === item.id);
  let action = 'added';

  if (existingIdx > -1) {
    selectedItems.splice(existingIdx, 1);
    action = 'removed';
  } else {
    selectedItems.push(item);
    action = 'added';
  }

  const combinedText = selectedItems.map((i) => i.text).join(' ');
  await writeToClipboard(combinedText);

  return {
    selected: [...selectedItems],
    action,
    text: combinedText
  };
}

/**
 * 清空所有已选词条并撤销剪贴板内容
 * @returns {Promise<void>}
 */
export async function clearAll() {
  selectedItems = [];
  await writeToClipboard('');
}

/**
 * 获取当前已选词条副本（按点击顺序）
 * @returns {Array<Object>}
 */
export function getSelected() {
  return [...selectedItems];
}

/**
 * 判断词条是否处于已选中态
 * @param {string} id
 * @returns {boolean}
 */
export function isSelected(id) {
  return selectedItems.some((s) => s.id === id);
}