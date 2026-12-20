/**
 * 数据备份、输入法自定义短语导出与 PWA 安装面板（v0.5.0-pwa-export）
 * - 动态挂载「📤 导出」按钮至 #topActions，挂载 Modal 至 #modalRoot
 * - 不直接依赖 db.js，导入结果通过 onImportRecords 交由 app.js 持久化
 */

import { exportJSON, importJSON, exportIMEFormat } from '../core/exporter.js';
import { logEvent } from '../core/auditLogger.js';

function buildExportModalHTML() {
  return `
    <div class="modal fade" id="exportManagerModal" tabindex="-1" aria-labelledby="emTitle" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content border-0 shadow-lg" style="border-radius: 18px;">
          <div class="modal-header border-bottom-0 pb-2">
            <h5 class="modal-title fw-semibold fs-6" id="emTitle">📤 备份与输入法导出</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="关闭"></button>
          </div>

          <div class="modal-body pt-1 d-flex flex-column gap-3">
            <!-- 区块 1：本地 JSON 备份与恢复 -->
            <div class="p-3 bg-light rounded-3 border">
              <div class="small fw-semibold mb-1">💾 本地词库完整备份（JSON）</div>
              <div class="text-muted mb-2" style="font-size: 0.76rem;">
                防止浏览器清理缓存导致数据丢失，支持跨设备导入合并（纯文本词条）。
              </div>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-primary btn-sm rounded-pill flex-grow-1" id="emExportJsonBtn">
                  ⬇️ 导出 JSON 备份
                </button>
                <button type="button" class="btn btn-outline-primary btn-sm rounded-pill flex-grow-1" id="emImportJsonBtn">
                  ⬆️ 导入 JSON 恢复
                </button>
                <input type="file" id="emFileInput" accept=".json,application/json" class="d-none" />
              </div>
            </div>

            <!-- 区块 2：主流输入法自定义短语导出 -->
            <div class="p-3 bg-light rounded-3 border">
              <div class="small fw-semibold mb-1">⌨️ 导出为输入法「自定义短语」</div>
              <div class="text-muted mb-2" style="font-size: 0.76rem;">
                仅导出已填写字母缩写的词条。若注重隐私，建议继续使用本应用独立复制粘贴。
              </div>
              <div class="d-grid gap-2">
                <button type="button" class="btn btn-outline-dark btn-sm rounded-pill text-start px-3" data-ime-format="sogou">
                  📄 搜狗 / 百度 / 微信输入法通用（.txt）
                </button>
                <button type="button" class="btn btn-outline-dark btn-sm rounded-pill text-start px-3" data-ime-format="rime">
                  📄 Rime 小狼毫 / 鼠须管词典（.dict.yaml）
                </button>
                <button type="button" class="btn btn-outline-dark btn-sm rounded-pill text-start px-3" data-ime-format="apple_plist">
                  🍎 Apple macOS / iOS 文本替换（.plist）
                </button>
              </div>
            </div>

            <!-- 区块 3：PWA 一键安装（浏览器支持时自动显现） -->
            <div id="emPwaInstallBox" class="p-3 bg-primary bg-opacity-10 rounded-3 border border-primary-subtle d-none">
              <div class="d-flex align-items-center justify-content-between gap-2">
                <div class="small fw-medium text-primary">📲 可安装为独立离线应用</div>
                <button type="button" class="btn btn-primary btn-sm rounded-pill px-3" id="emInstallBtn">
                  立即安装
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * 初始化导出与备份弹窗模块
 * @param {Object} opts
 * @param {HTMLElement} opts.topActionsEl 顶部按钮插槽 (#topActions)
 * @param {HTMLElement} opts.modalRootEl 弹窗挂载容器 (#modalRoot)
 * @param {() => Array<Object>} opts.getPhrases 获取最新全量词条
 * @param {(records: Array<Object>) => Promise<number>} opts.onImportRecords 批量持久化导入回调
 * @param {(msg: string) => void} [opts.onNotify]
 */
export function initExportModal({
  topActionsEl,
  modalRootEl,
  getPhrases,
  onImportRecords,
  onNotify
}) {
  let deferredInstallPrompt = null;

  const notify = (msg) => {
    if (typeof onNotify === 'function') onNotify(msg);
  };

  // 1. 挂载顶部「📤 导出」按钮
  const triggerBtn = document.createElement('button');
  triggerBtn.type = 'button';
  triggerBtn.className = 'btn btn-sm btn-outline-secondary rounded-pill bg-white bg-opacity-75';
  triggerBtn.style.fontSize = '0.76rem';
  triggerBtn.textContent = '📤 导出';
  topActionsEl.appendChild(triggerBtn);

  // 2. 挂载 Modal HTML
  modalRootEl.insertAdjacentHTML('beforeend', buildExportModalHTML());
  const modalEl = document.getElementById('exportManagerModal');
  const bsModal = new globalThis.bootstrap.Modal(modalEl);

  const exportJsonBtn = document.getElementById('emExportJsonBtn');
  const importJsonBtn = document.getElementById('emImportJsonBtn');
  const fileInput = document.getElementById('emFileInput');
  const pwaInstallBox = document.getElementById('emPwaInstallBox');
  const installBtn = document.getElementById('emInstallBtn');

  triggerBtn.addEventListener('click', () => bsModal.show());

  // 3. JSON 备份导出
  exportJsonBtn.addEventListener('click', () => {
    const phrases = getPhrases();
    if (!phrases.length) {
      notify('⚠️ 当前词库为空，暂无可导出内容');
      return;
    }
    const { exportedCount, filename } = exportJSON(phrases);
    logEvent('EXPORT_JSON', { count: exportedCount });
    notify(`✅ 已导出 ${exportedCount} 条词库备份：${filename}`);
    bsModal.hide();
  });

  // 4. JSON 备份导入恢复
  importJsonBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    try {
      const records = await importJSON(file);
      const savedCount = await onImportRecords(records);
      logEvent('IMPORT_JSON', { count: savedCount });
      notify(`✅ 成功导入并合并 ${savedCount} 条词条`);
      bsModal.hide();
    } catch (err) {
      notify(`⚠️ 导入失败：${err.message || '未知错误'}`);
    }
  });

  // 5. 三大输入法自定义短语导出
  modalEl.querySelectorAll('[data-ime-format]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const format = btn.getAttribute('data-ime-format');
      try {
        const { exportedCount, skippedCount, filename } = exportIMEFormat(
          getPhrases(),
          format
        );
        logEvent('EXPORT_IME', { format, exportedCount, skippedCount });
        const skipTip = skippedCount > 0 ? `（跳过 ${skippedCount} 条无缩写词条）` : '';
        notify(`✅ 已导出 ${exportedCount} 条至 ${filename}${skipTip}`, 2400);
        bsModal.hide();
      } catch (err) {
        notify(`⚠️ ${err.message || '导出失败'}`);
      }
    });
  });

  // 6. 捕获浏览器 PWA 安装事件
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    pwaInstallBox.classList.remove('d-none');
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    logEvent('PWA_INSTALL_PROMPT', { outcome });
    deferredInstallPrompt = null;
    pwaInstallBox.classList.add('d-none');
  });

  window.addEventListener('appinstalled', () => {
    pwaInstallBox.classList.add('d-none');
    notify('🎉 BabelPill 已成功安装为离线应用！');
    logEvent('PWA_INSTALLED');
  });

  return {
    open() {
      bsModal.show();
    }
  };
}