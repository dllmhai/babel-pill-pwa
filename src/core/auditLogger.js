/**
 * 独立日志与本地异常频次检测探针模块
 * - 隐私原则：仅记录行为类型与脱敏元信息（不记录用户私密词条正文）
 * - Post-MVP 接入后端风控网关时，可直接复用同一套 AuditEvent 结构上报
 */

import { APP_CONFIG } from '../config/constants.js';

let memoryLogs = loadInitialLogs();

function loadInitialLogs() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLogs() {
  try {
    localStorage.setItem(APP_CONFIG.AUDIT_STORAGE_KEY, JSON.stringify(memoryLogs));
  } catch {
    // 隐私模式或存储配额满时静默降级为纯内存缓冲
  }
}

function generateEventId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 记录一条结构化审计事件
 * @param {string} type 事件类型（如 "APP_BOOT" | "PHRASE_CREATE" | "HOOK_TRIGGER" | "ANOMALY_BURST"）
 * @param {Object} [meta={}] 脱敏上下文摘要
 * @param {string} [actorId='local'] 操作者标识
 */
export function logEvent(type, meta = {}, actorId = 'local') {
  const event = {
    id: generateEventId(),
    type: String(type || 'UNKNOWN'),
    actorId,
    meta,
    timestamp: Date.now()
  };

  memoryLogs.push(event);
  if (memoryLogs.length > APP_CONFIG.AUDIT_MAX_LOGS) {
    memoryLogs = memoryLogs.slice(-APP_CONFIG.AUDIT_MAX_LOGS);
  }
  persistLogs();
  return event;
}

/**
 * 本地短时高频异常行为探针（防刷建词 / 异常暴击检测）
 * @param {string} type 要检测的事件类型
 * @param {number} windowMs 检测时间窗口（毫秒）
 * @param {number} maxCount 窗口内允许的最大次数
 * @returns {boolean} true 表示触发异常阈值
 */
export function checkBurstAnomaly(type, windowMs, maxCount) {
  const cutoff = Date.now() - windowMs;
  const recentCount = memoryLogs.filter(
    (evt) => evt.type === type && evt.timestamp >= cutoff
  ).length;

  const isAnomaly = recentCount >= maxCount;
  if (isAnomaly) {
    logEvent('ANOMALY_BURST', {
      targetType: type,
      recentCount,
      windowMs,
      maxCount
    });
  }
  return isAnomaly;
}

/**
 * 获取最近 N 条审计日志
 * @param {number} [limit=50]
 */
export function getRecentLogs(limit = 50) {
  return memoryLogs.slice(-limit);
}

/**
 * 导出审计日志为 JSON 字符串（便于排错或未来批量上报后端风控）
 */
export function exportAuditLogs() {
  return JSON.stringify(
    {
      app: APP_CONFIG.APP_NAME,
      exportedAt: new Date().toISOString(),
      count: memoryLogs.length,
      events: memoryLogs
    },
    null,
    2
  );
}