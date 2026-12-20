/**
 * 商业化权益守门员（Feature Gate / Entitlement）
 * - MVP 阶段支持本地切换 free / pro 便于自测商业化卡位体验
 * - Post-MVP 接入独立 Auth & 订阅后端时，仅需替换本文件内部数据源，业务层零改动
 */

import { APP_CONFIG } from '../config/constants.js';

const TIER_STORAGE_KEY = 'babelpill_dev_tier_v1';

/**
 * 获取当前用户权益等级
 * @returns {'free' | 'pro'}
 */
export function getTier() {
  try {
    const saved = localStorage.getItem(TIER_STORAGE_KEY);
    return saved === 'pro' ? 'pro' : 'free';
  } catch {
    return 'free';
  }
}

/**
 * 开发/演示期本地切换权益等级
 * @param {'free' | 'pro'} tier
 */
export function setLocalTierForDev(tier) {
  const normalized = tier === 'pro' ? 'pro' : 'free';
  try {
    localStorage.setItem(TIER_STORAGE_KEY, normalized);
  } catch {
    // 隐私模式静默忽略
  }
}

/**
 * 校验当前是否允许新增/启用精确缩写 Hook
 * @param {number} currentHookCount 当前词库中已启用 isExactHook 的词条数量
 * @returns {{ allowed: boolean, limit: number, tier: 'free' | 'pro' }}
 */
export function canUseExactHook(currentHookCount = 0) {
  const tier = getTier();
  if (tier === 'pro') {
    return { allowed: true, limit: Infinity, tier };
  }
  const limit = APP_CONFIG.FREE_HOOK_LIMIT;
  return {
    allowed: currentHookCount < limit,
    limit,
    tier
  };
}

/**
 * 获取精确 Hook 触发前缀（默认 '/'）
 * @returns {string}
 */
export function getHookPrefix() {
  return APP_CONFIG.HOOK_PREFIX;
}