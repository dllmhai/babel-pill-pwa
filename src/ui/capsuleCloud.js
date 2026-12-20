/**
 * 方案 A：伪不规则“引力层”胶囊云渲染器（v0.4.1-capsule-audio）
 * - 点击胶囊主体：切换选中态并自动复制/撤销剪贴板
 * - 点击末尾 🔊 图标：独立朗读该词条，通过 stopPropagation 严禁干扰复制逻辑
 */

function getSeededNudgeY(id) {
  let hash = 0;
  const str = String(id || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
  }
  return (Math.abs(hash) % 11) - 5;
}

function createCapsuleNode(
  { item, score, matchType },
  idx,
  isSelectedFn,
  onToggle,
  onSpeak
) {
  // 使用语义化 div[role="button"] 包裹，确保内部嵌套独立 <button> 100% 符合 W3C 规范
  const capsule = document.createElement('div');
  capsule.setAttribute('role', 'button');
  capsule.tabIndex = 0;
  capsule.dataset.id = item.id;

  const isExact = matchType === 'exact_hook';
  const selected = typeof isSelectedFn === 'function' && isSelectedFn(item.id);

  capsule.className = 'word-capsule';
  if (isExact) capsule.classList.add('exact-hook');
  if (selected) capsule.classList.add('selected');

  if (isExact) {
    const badge = document.createElement('span');
    badge.className = 'hook-badge';
    badge.textContent = '⚡';
    badge.title = item.shortcut ? `精确 Hook：/${item.shortcut}` : '精确 Hook';
    capsule.appendChild(badge);
  }

  const textSpan = document.createElement('span');
  textSpan.textContent = item.text;
  capsule.appendChild(textSpan);

  if (item.lang) {
    const langSpan = document.createElement('span');
    langSpan.className = 'lang-dot';
    langSpan.textContent = item.lang;
    capsule.appendChild(langSpan);
  }

  // 胶囊末尾纯图标 🔊 朗读按钮（无文字描述，严格阻止事件冒泡）
  const speakBtn = document.createElement('button');
  speakBtn.type = 'button';
  speakBtn.className = 'capsule-speak-btn';
  speakBtn.setAttribute('aria-label', `朗读 ${item.text}`);
  speakBtn.textContent = '🔊';
  speakBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof onSpeak === 'function') {
      onSpeak(item);
    }
  });
  capsule.appendChild(speakBtn);

  // 引力层视觉权重
  const relScale = isExact ? 1.05 : Math.max(0.88, 1.03 - score * 0.35);
  const relOpacity = isExact ? 1 : Math.max(0.76, 1 - score * 0.45);

  capsule.style.setProperty('--nudge-y', `${getSeededNudgeY(item.id)}px`);
  capsule.style.setProperty('--rel-scale', relScale.toFixed(3));
  capsule.style.setProperty('--rel-opacity', relOpacity.toFixed(3));
  capsule.style.setProperty('--pop-delay', `${Math.min(idx * 24, 200)}ms`);

  capsule.addEventListener('click', () => {
    if (typeof onToggle === 'function') {
      onToggle(item, matchType);
    }
  });

  capsule.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (typeof onToggle === 'function') {
        onToggle(item, matchType);
      }
    }
  });

  return capsule;
}

/**
 * 渲染胶囊云
 */
export function renderCloud({
  upperEl,
  lowerEl,
  query,
  results = [],
  isKeyboardOpen = false,
  isSelectedFn,
  onToggle,
  onSpeak
}) {
  if (!upperEl || !lowerEl) return;

  upperEl.innerHTML = '';
  lowerEl.innerHTML = '';

  const trimmed = (query || '').trim();
  if (!trimmed) return;

  if (results.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'empty-hint';
    hint.textContent = `暂未找到与“${trimmed}”匹配的词条`;
    upperEl.appendChild(hint);
    return;
  }

  const upperFrag = document.createDocumentFragment();
  const lowerFrag = document.createDocumentFragment();

  results.forEach((entry, idx) => {
    const node = createCapsuleNode(entry, idx, isSelectedFn, onToggle, onSpeak);

    if (isKeyboardOpen) {
      upperFrag.appendChild(node);
    } else {
      const placeLower = entry.matchType !== 'exact_hook' && idx % 3 === 1;
      if (placeLower) {
        lowerFrag.appendChild(node);
      } else {
        upperFrag.appendChild(node);
      }
    }
  });

  upperEl.appendChild(upperFrag);
  lowerEl.appendChild(lowerFrag);
}

/**
 * 仅同步选中/未选中视觉态（避免重绘触发弹入动画闪烁）
 */
export function syncSelectedVisuals(isSelectedFn) {
  document.querySelectorAll('.word-capsule').forEach((el) => {
    const active = typeof isSelectedFn === 'function' && isSelectedFn(el.dataset.id);
    el.classList.toggle('selected', active);
  });
}