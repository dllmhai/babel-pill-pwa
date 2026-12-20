/**
 * 词库管理弹窗 UI 模块（新增 / 编辑 / 删除）
 * - 动态挂载按钮到 #topActions、挂载 Bootstrap 5 Modal 到 #modalRoot
 * - 不直接依赖 db.js，通过回调与 app.js 通信，保持高内聚低耦合
 * - 表单内预留 #pmAudioSlot 插槽供 v0.4.0 音频模块挂载
 */

import { LANG_META } from '../config/constants.js';
import { canUseExactHook, getHookPrefix } from '../core/entitlement.js';
import { logEvent, checkBurstAnomaly } from '../core/auditLogger.js';

function buildLangOptionsHTML() {
  return Object.entries(LANG_META)
    .map(([code, meta]) => `<option value="${code}">${code} · ${meta.label}</option>`)
    .join('');
}

function buildModalHTML() {
  const prefix = getHookPrefix();
  return `
    <div class="modal fade" id="phraseManagerModal" tabindex="-1" aria-labelledby="pmTitle" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content border-0 shadow-lg" style="border-radius: 18px;">
          <div class="modal-header border-bottom-0 pb-2">
            <h5 class="modal-title fw-semibold fs-6" id="pmTitle">✨ 词库管理 · BabelPill</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="关闭"></button>
          </div>

          <div class="px-3">
            <ul class="nav nav-pills nav-fill bg-light rounded-pill p-1" style="font-size: 0.86rem;">
              <li class="nav-item">
                <button class="nav-link active rounded-pill py-1" id="pmTabFormBtn" type="button">📝 新增 / 编辑</button>
              </li>
              <li class="nav-item">
                <button class="nav-link rounded-pill py-1" id="pmTabListBtn" type="button">
                  📚 我的词库 (<span id="pmTotalCount">0</span>)
                </button>
              </li>
            </ul>
          </div>

          <div class="modal-body pt-3">
            <!-- 视图 1：新增 / 编辑表单 -->
            <form id="pmForm" autocomplete="off">
              <input type="hidden" id="pmEditId" value="" />

              <div class="mb-2">
                <label class="form-label small fw-medium mb-1">词汇或短语主体 <span class="text-danger">*</span></label>
                <input type="text" class="form-control form-control-sm" id="pmText" placeholder="例如：ありがとうございます" required />
              </div>

              <div class="row g-2 mb-2">
                <div class="col-5">
                  <label class="form-label small fw-medium mb-1">语言标签</label>
                  <select class="form-select form-select-sm" id="pmLang">${buildLangOptionsHTML()}</select>
                </div>
                <div class="col-7">
                  <label class="form-label small fw-medium mb-1">字母缩写快捷键</label>
                  <input type="text" class="form-control form-control-sm" id="pmShortcut" placeholder="如 arigato（选填）" />
                </div>
              </div>

              <div class="form-check form-switch mb-2 py-1 px-3 bg-light rounded-3 d-flex align-items-center justify-content-between">
                <div>
                  <input class="form-check-input ms-0 me-2" type="checkbox" id="pmExactHook" />
                  <label class="form-check-label small fw-medium" for="pmExactHook">
                    ⚡ 启用精确缩写 Hook（输入 <code>${prefix}缩写</code> 磁吸置顶）
                  </label>
                </div>
                <span class="badge rounded-pill text-bg-secondary" id="pmHookQuota" style="font-size: 0.7rem;"></span>
              </div>

              <div class="mb-2">
                <label class="form-label small fw-medium mb-1">中文含义 / 附加描述（检索主字段）</label>
                <input type="text" class="form-control form-control-sm" id="pmDesc" placeholder="例如：谢谢 非常感谢 礼貌用语" />
              </div>

              <div class="row g-2 mb-2">
                <div class="col-6">
                  <label class="form-label small fw-medium mb-1">相似写法（逗号分隔）</label>
                  <input type="text" class="form-control form-control-sm" id="pmSimilar" placeholder="ありがとう, 感謝" />
                </div>
                <div class="col-6">
                  <label class="form-label small fw-medium mb-1">场景标签（逗号分隔）</label>
                  <input type="text" class="form-control form-control-sm" id="pmTags" placeholder="职场, 高频" />
                </div>
              </div>

              <!-- 预留音频插槽（供 v0.4.0 audio.js 挂载 TTS 试听与真人录音控件） -->
              <div id="pmAudioSlot" class="mb-2"></div>

              <div class="d-flex gap-2 mt-3">
                <button type="submit" class="btn btn-primary btn-sm rounded-pill flex-grow-1" id="pmSubmitBtn">保存词条</button>
                <button type="button" class="btn btn-outline-secondary btn-sm rounded-pill d-none" id="pmCancelEditBtn">取消编辑</button>
              </div>
            </form>

            <!-- 视图 2：词库列表 -->
            <div id="pmListView" class="d-none">
              <input type="text" class="form-control form-control-sm rounded-pill mb-2" id="pmListFilter" placeholder="筛选词条、缩写或中文含义..." />
              <div id="pmListContainer" class="d-flex flex-column gap-2" style="max-height: 46vh; overflow-y: auto;"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * 初始化词库管理弹窗模块
 * @param {Object} opts
 * @param {HTMLElement} opts.topActionsEl 顶部按钮插槽 (#topActions)
 * @param {HTMLElement} opts.modalRootEl 弹窗挂载容器 (#modalRoot)
 * @param {() => Array<Object>} opts.getPhrases 获取最新全量词条
 * @param {(recordData: Object, isEdit: boolean) => Promise<void>} opts.onSave 保存回调
 * @param {(id: string) => Promise<void>} opts.onDelete 删除回调
 * @param {(msg: string) => void} [opts.onNotify] 轻提示回调
 */
export function initPhraseModal({
  topActionsEl,
  modalRootEl,
  getPhrases,
  onSave,
  onDelete,
  onNotify
}) {
  // 1. 挂载顶部「＋ 词库」入口按钮
  const triggerBtn = document.createElement('button');
  triggerBtn.type = 'button';
  triggerBtn.className = 'btn btn-sm btn-primary rounded-pill shadow-sm';
  triggerBtn.style.fontSize = '0.76rem';
  triggerBtn.textContent = '＋ 词库';
  topActionsEl.prepend(triggerBtn);

  // 2. 挂载 Modal HTML
  modalRootEl.insertAdjacentHTML('beforeend', buildModalHTML());
  const modalEl = document.getElementById('phraseManagerModal');
  const bsModal = new globalThis.bootstrap.Modal(modalEl);

  // 3. 缓存内部节点
  const tabFormBtn = document.getElementById('pmTabFormBtn');
  const tabListBtn = document.getElementById('pmTabListBtn');
  const totalCountEl = document.getElementById('pmTotalCount');
  const formEl = document.getElementById('pmForm');
  const listViewEl = document.getElementById('pmListView');
  const editIdEl = document.getElementById('pmEditId');
  const textEl = document.getElementById('pmText');
  const langEl = document.getElementById('pmLang');
  const shortcutEl = document.getElementById('pmShortcut');
  const exactHookEl = document.getElementById('pmExactHook');
  const hookQuotaEl = document.getElementById('pmHookQuota');
  const descEl = document.getElementById('pmDesc');
  const similarEl = document.getElementById('pmSimilar');
  const tagsEl = document.getElementById('pmTags');
  const submitBtn = document.getElementById('pmSubmitBtn');
  const cancelEditBtn = document.getElementById('pmCancelEditBtn');
  const listFilterEl = document.getElementById('pmListFilter');
  const listContainerEl = document.getElementById('pmListContainer');
  const audioSlotEl = document.getElementById('pmAudioSlot');

  let editingOriginal = null;

  function notify(msg) {
    if (typeof onNotify === 'function') onNotify(msg);
  }

  function countActiveHooks(excludeId = '') {
    return getPhrases().filter((p) => p.isExactHook && p.id !== excludeId).length;
  }

  function updateQuotaBadge() {
    const used = countActiveHooks();
    const { limit, tier } = canUseExactHook(used);
    hookQuotaEl.textContent =
      tier === 'pro' ? `PRO · 已用 ${used}` : `Free ${used}/${limit}`;
    hookQuotaEl.className = `badge rounded-pill ${
      tier === 'pro' ? 'text-bg-warning' : used >= limit ? 'text-bg-danger' : 'text-bg-secondary'
    }`;
  }

  function switchTab(mode) {
    const isForm = mode === 'form';
    tabFormBtn.classList.toggle('active', isForm);
    tabListBtn.classList.toggle('active', !isForm);
    formEl.classList.toggle('d-none', !isForm);
    listViewEl.classList.toggle('d-none', isForm);
    if (!isForm) renderList();
  }

  function resetForm() {
    editingOriginal = null;
    editIdEl.value = '';
    formEl.reset();
    submitBtn.textContent = '保存词条';
    cancelEditBtn.classList.add('d-none');
    updateQuotaBadge();
  }

  function fillFormForEdit(item) {
    editingOriginal = item;
    editIdEl.value = item.id;
    textEl.value = item.text || '';
    langEl.value = item.lang || '日';
    shortcutEl.value = item.shortcut || '';
    exactHookEl.checked = Boolean(item.isExactHook);
    descEl.value = item.desc || '';
    similarEl.value = (item.similar || []).join(', ');
    tagsEl.value = (item.tags || []).join(', ');
    submitBtn.textContent = '更新词条';
    cancelEditBtn.classList.remove('d-none');
    updateQuotaBadge();
    switchTab('form');
  }

  function splitCSV(raw) {
    return String(raw || '')
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function renderList() {
    const all = getPhrases();
    totalCountEl.textContent = String(all.length);
    const kw = listFilterEl.value.trim().toLowerCase();

    const filtered = kw
      ? all.filter((p) =>
          `${p.text} ${p.shortcut} ${p.desc} ${p.lang}`.toLowerCase().includes(kw)
        )
      : all;

    listContainerEl.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-center text-muted small py-4';
      empty.textContent = '暂无匹配词条';
      listContainerEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'border rounded-3 p-2 d-flex align-items-center justify-content-between gap-2 bg-white';

      const info = document.createElement('div');
      info.className = 'overflow-hidden';

      const titleLine = document.createElement('div');
      titleLine.className = 'fw-medium small text-truncate';
      titleLine.textContent = item.text;

      const metaLine = document.createElement('div');
      metaLine.className = 'text-muted text-truncate';
      metaLine.style.fontSize = '0.74rem';
      const hookPart = item.isExactHook && item.shortcut ? `⚡/${item.shortcut} · ` : item.shortcut ? `${item.shortcut} · ` : '';
      metaLine.textContent = `[${item.lang}] ${hookPart}${item.desc || '无描述'}`;

      info.appendChild(titleLine);
      info.appendChild(metaLine);

      const actions = document.createElement('div');
      actions.className = 'd-flex gap-1 flex-shrink-0';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-outline-primary btn-sm py-0 px-2 rounded-pill';
      editBtn.style.fontSize = '0.72rem';
      editBtn.textContent = '编辑';
      editBtn.addEventListener('click', () => fillFormForEdit(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-outline-danger btn-sm py-0 px-2 rounded-pill';
      delBtn.style.fontSize = '0.72rem';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`确定删除词条「${item.text}」吗？`)) return;
        await onDelete(item.id);
        if (editIdEl.value === item.id) resetForm();
        renderList();
        updateQuotaBadge();
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      row.appendChild(info);
      row.appendChild(actions);
      frag.appendChild(row);
    });

    listContainerEl.appendChild(frag);
  }

  // 4. 事件绑定
  triggerBtn.addEventListener('click', () => {
    totalCountEl.textContent = String(getPhrases().length);
    updateQuotaBadge();
    bsModal.show();
  });

  tabFormBtn.addEventListener('click', () => switchTab('form'));
  tabListBtn.addEventListener('click', () => switchTab('list'));
  cancelEditBtn.addEventListener('click', resetForm);
  listFilterEl.addEventListener('input', renderList);

  // 实时拦截超出免费额度的 Hook 开关勾选
  exactHookEl.addEventListener('change', () => {
    if (!exactHookEl.checked) return;
    const otherHooks = countActiveHooks(editIdEl.value);
    const check = canUseExactHook(otherHooks);
    if (!check.allowed) {
      exactHookEl.checked = false;
      notify(`🔒 免费版最多启用 ${check.limit} 个精确 Hook（可升级 Pro 解锁无限槽位）`);
      logEvent('HOOK_QUOTA_BLOCKED', { used: otherHooks, limit: check.limit });
    }
  });

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();

    const text = textEl.value.trim();
    if (!text) return;

    const shortcut = shortcutEl.value.trim().toLowerCase();
    const isExactHook = exactHookEl.checked;
    const isEdit = Boolean(editIdEl.value);

    if (isExactHook && !shortcut) {
      notify('⚠️ 启用精确 Hook 时请先填写字母缩写快捷键');
      shortcutEl.focus();
      return;
    }

    // 新增词条时运行本地短时高频建词异常探针（60 秒内超过 8 次触发告警记录）
    if (!isEdit && checkBurstAnomaly('PHRASE_CREATE', 60_000, 8)) {
      notify('🛡️ 检测到短时间内频繁建词，已记录安全审计事件');
    }

    const payload = {
      ...(editingOriginal || {}),
      text,
      lang: langEl.value,
      shortcut,
      isExactHook,
      desc: descEl.value.trim(),
      similar: splitCSV(similarEl.value),
      tags: splitCSV(tagsEl.value)
    };

    await onSave(payload, isEdit);
    resetForm();
    totalCountEl.textContent = String(getPhrases().length);
    updateQuotaBadge();
    bsModal.hide();
  });

  return {
    openCreate() {
      resetForm();
      switchTab('form');
      bsModal.show();
    },
    openList() {
      switchTab('list');
      bsModal.show();
    },
    refreshList() {
      totalCountEl.textContent = String(getPhrases().length);
      updateQuotaBadge();
      if (!listViewEl.classList.contains('d-none')) renderList();
    },
    getAudioSlotEl() {
      return audioSlotEl;
    }
  };
}