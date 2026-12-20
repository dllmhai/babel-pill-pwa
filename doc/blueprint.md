# Project BabelPill (`babel-pill-pwa`) 全局架构蓝图 (Rev 1.1)

## 1. 产品定位与技术栈（RoD 面向复用模式）
- **定位**：轻量级、本地优先（Local-First）的跨语言词汇与短语胶囊 PWA 工具；面向商业化与社区演进预留清晰扩展接口。
- **核心交互**：
  1. 下 1/3 锚点搜索框（手机端自动吸附虚拟键盘上方 5-10px）。
  2. 双轨检索引擎：**精确缩写 Hook 拦截器（Pro 商业化核心）** + **方案 A 伪不规则“引力层”近义词胶囊云**。
  3. 单选/多选一体化：点击即填充底色并复制，再点即恢复线框并按项撤销剪贴板内容。
- **技术组合**：
  - 前端核心（MVP）：HTML5 + CSS3 + Vanilla JS（原生 ES Modules，零构建）
  - 复用组件：Bootstrap 5.3、Fuse.js 7、idb（IndexedDB 封装）
  - 原生 Web API：VisualViewport API、Clipboard API、Web Speech API、MediaRecorder API、Service Worker
  - 独立后端服务（Post-MVP 延迟实现）：Auth 认证与云同步服务 + 边缘防滥用风控网关（建议复用 Supabase / Cloudflare Workers + Turnstile）

---

## 2. 全局分层架构图（含 Post-MVP 后端边界）

```text
================================ 前端 PWA (MVP 阶段实现) ================================
+-------------------------------------------------------------------+
|                         index.html + sw.js                        |
+-------------------------------------------------------------------+
                                  |
                             src/app.js
                        (应用引导与事件总装层)
                                  |
          +-----------------------+-----------------------+
          v                                               v
+-------------------------+                     +-------------------------+
|       UI 表现层          |                     |       Core 核心引擎层    |
|  (src/ui/* + styles/*)  |                     |       (src/core/*)      |
+-------------------------+                     +-------------------------+
| - ambientBg.js (动态背景)|                     | - db.js (IndexedDB)     |
| - viewport.js  (键盘适配)|                     | - search.js (Hook+Fuse) |
| - capsuleCloud.js (胶囊) |                     | - clipboard.js (多选撤销)|
| - phraseModal.js (CRUD) |                     | - entitlement.js (权益) |
| - toast.js (状态/预览条) |                     | - audio.js (TTS+录音)   |
+-------------------------+                     | - exporter.js (备份/IME)|
                                                | - auditLogger.js (探针) |
                                                +-------------------------+
                                                          |
                                                src/config/constants.js
================================ 独立后端 (Post-MVP 扩展) ================================
   [Auth & Sync Service]           [Anti-Abuse & Risk Service]
   - 账号注册/登录/Token            - IP/地区注册速率限流 + Turnstile
   - 云端个人词库同步               - 异常建词频次检测 & 垃圾文本熵值过滤
   - 订阅权益核验 (Pro)             - 账号信誉分 & 影子封禁 (Shadow Ban)