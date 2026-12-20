/**
 * 动态多语种半透明背景渲染器
 * - 纯 CSS GPU 动画驱动，仅负责生成分布均匀的文字节点
 * - 后续 v0.3.0 用户新增词条后，可再次调用刷新背景文字池
 */

/**
 * 渲染动态背景文字层
 * @param {HTMLElement} containerEl 背景容器 (#ambientBg)
 * @param {Array<{ text: string }>} phrases 词条数据源
 * @param {number} [maxWords=18] 同屏最大漂浮文字数量（控制 DOM 数量以保流畅）
 */
export function renderAmbientBg(containerEl, phrases = [], maxWords = 18) {
  if (!containerEl) return;

  containerEl.innerHTML = '';
  const pool = phrases.slice(0, maxWords);
  if (pool.length === 0) return;

  const fragment = document.createDocumentFragment();
  const cols = 3;

  pool.forEach((item, idx) => {
    const span = document.createElement('span');
    span.className = 'ambient-word';
    span.textContent = item.text;

    // 3 列网格均匀打散 + 随机微扰，防止文字扎堆
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const leftPct = col * 32 + (Math.random() * 18 + 4);
    const topPct = row * 16 + (Math.random() * 10 + 2);

    span.style.left = `${Math.min(leftPct, 86)}%`;
    span.style.top = `${Math.min(topPct, 90)}%`;
    span.style.fontSize = `${(0.95 + Math.random() * 1.05).toFixed(2)}rem`;
    span.style.setProperty('--dur', `${(15 + Math.random() * 12).toFixed(1)}s`);
    span.style.setProperty('--delay', `${(-Math.random() * 18).toFixed(1)}s`);
    span.style.setProperty('--dx', `${((Math.random() - 0.5) * 44).toFixed(0)}px`);
    span.style.setProperty('--max-op', (0.045 + Math.random() * 0.055).toFixed(3));

    fragment.appendChild(span);
  });

  containerEl.appendChild(fragment);
}