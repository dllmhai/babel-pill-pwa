# Project BabelPill 开发记忆胶囊 (dev-memory)

## 【当前版本号与阶段名称】
- **版本号**：`v0.5.1-mvp-complete`
- **阶段名称**：PWA 离线安装、JSON 备份、三大输入法导出与极光动态背景 / 弹窗自动关闭打磨（MVP 全量验收通过）

## 【已竣工并锁死的文件列表（严禁后续随意修改）】
- `doc/blueprint.md`（Rev 1.1 全局架构蓝图与接口契约）
- `index.html`（语义骨架，已挂载 Manifest、SVG 图标、`#topActions` 与 `#modalRoot`）
- `manifest.json`（PWA 独立应用清单）
- `sw.js`（Service Worker 离线缓存 `babelpill-cache-v0.5.1`）
- `assets/icons/icon.svg`（BabelPill 矢量图标）
- `styles/main.css`（下 1/3 锚点 Grid、键盘 8px 贴合、Hook 模式高亮样式）
- `styles/ambient.css`（双层呼吸极光光晕 + 清晰漂浮多语种文字 CSS 动画）
- `styles/capsules.css`（方案 A 引力层、线框/实心态、精确 Hook 态、胶囊末尾 `.capsule-speak-btn`）
- `src/config/constants.js`（全局配置、语言映射、`PhraseRecord` 工厂函数、22 条种子词库）
- `src/core/auditLogger.js`（脱敏审计日志环缓冲与短时高频异常探针）
- `src/core/entitlement.js`（Free/Pro 权益守门员与精确 Hook 槽位控制）
- `src/core/search.js`（双轨检索：`/` 精确 Hook 前置拦截器 + Fuse.js 加权模糊近义词）
- `src/core/clipboard.js`（单选/多选统一队列状态机、剪贴板自动同步与按项撤销）
- `src/core/db.js`（IndexedDB `BabelPillDB` 双表 `phrases` + `audios` 零依赖持久化引擎）
- `src/core/audio.js`（Web Speech TTS 朗读、32kbps Opus/MP4 15 秒录音与 Blob 播放引擎）
- `src/core/exporter.js`（JSON 备份导入/导出 + 搜狗 `.txt` / Rime `.dict.yaml` / Apple `.plist` 导出）
- `src/ui/ambientBg.js`（动态背景多语种节点渲染器）
- `src/ui/viewport.js`（`VisualViewport` 虚拟键盘追踪与桌面模拟键盘切换）
- `src/ui/toast.js`（顶部轻提示与已选剪贴板预览微条控制器）
- `src/ui/capsuleCloud.js`（方案 A 引力层胶囊云渲染器，支持胶囊末尾独立 `🔊` 朗读不干扰复制）
- `src/ui/phraseModal.js`（词库 CRUD 弹窗、Hook 额度拦截、高频建词异常探针、保存自动关闭）
- `src/ui/audioControls.js`（表单 `#pmAudioSlot` 录音/TTS 控件及双轨 `playPhrase(item)` 调度）
- `src/ui/exportModal.js`（备份/导入/输入法导出与 PWA 安装面板、操作后自动关闭）

> **装配层说明**：`src/app.js` 为应用总装胶水层；其余上述已锁死文件未经明确“受控解锁”严禁改动。

## 【各模块暴露的核心接口摘要】
- **`src/config/constants.js`**：`APP_CONFIG`、`LANG_META`、`createPhraseRecord(data)`、`SEED_PHRASES`
- **`src/core/auditLogger.js`**：`logEvent`、`checkBurstAnomaly`、`getRecentLogs`、`exportAuditLogs`
- **`src/core/entitlement.js`**：`getTier`、`setLocalTierForDev`、`canUseExactHook`、`getHookPrefix`
- **`src/core/search.js`**：`buildIndex(phrases)`、`searchPhrases(query, options)`
- **`src/core/clipboard.js`**：`toggleItem(item)`、`clearAll()`、`getSelected()`、`isSelected(id)`
- **`src/core/db.js`**：`initDB`、`getAllPhrases`、`savePhrase`、`bulkSavePhrases`、`deletePhrase`、`saveAudio`、`getAudio`、`deleteAudio`
- **`src/core/audio.js`**：`speakTTS(text, langTag)`、`playAudioBlob(blob)`、`isRecording()`、`startRecording(opts)`、`stopRecording()`
- **`src/core/exporter.js`**：`exportJSON(phrases)`、`importJSON(file)`、`exportIMEFormat(phrases, format)`
- **`src/ui/ambientBg.js`**：`renderAmbientBg(containerEl, phrases, maxWords)`
- **`src/ui/viewport.js`**：`initViewport({ stageEl, onModeChange })` → `{ setMockKeyboard, isKeyboardOpen, sync }`
- **`src/ui/toast.js`**：`initToast({ toastEl, trayEl, countEl, previewEl, clearBtnEl, onClearAll })` → `{ show, updateSelectionTray }`
- **`src/ui/capsuleCloud.js`**：`renderCloud({ upperEl, lowerEl, query, results, isKeyboardOpen, isSelectedFn, onToggle, onSpeak })`、`syncSelectedVisuals(isSelectedFn)`
- **`src/ui/phraseModal.js`**：`initPhraseModal({ topActionsEl, modalRootEl, getPhrases, onSave, onDelete, onNotify })` → `{ openCreate, openList, refreshList, getAudioSlotEl }`
- **`src/ui/audioControls.js`**：`initAudioControls({ audioSlotEl, getAudioById, onNotify })` → `{ consumePendingAction, playPhrase, reset }`
- **`src/ui/exportModal.js`**：`initExportModal({ topActionsEl, modalRootEl, getPhrases, onImportRecords, onNotify })` → `{ open }`

## 【下一阶段待开发目标】
- **当前状态**：MVP 前端离线版已全量封版，等待深度实测反馈（含真机测试与细节调优）。
- **Post-MVP 规划（`v1.0.0-backend-cloud`）**：独立后端 Auth 账号体系（账号下拉菜单收敛词库管理）+ 云端个人词库同步 + 社区词包点赞/收藏/Fork + 独立 IP/内容反滥用风控网关。