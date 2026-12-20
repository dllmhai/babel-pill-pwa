/**
 * 双轨检索引擎：
 * - 轨道 1（Pre-Search Hook）：精确缩写拦截器（支持 `/缩写` 专属模式与直输精确缩写磁吸置顶）
 * - 轨道 2（Fuzzy Cloud）：RoD 复用 Fuse.js 实现中文含义/缩写/原文/相似写法加权模糊匹配
 */

import { APP_CONFIG } from '../config/constants.js';
import { getHookPrefix } from './entitlement.js';

let phraseStore = [];
let fuseInstance = null;

/**
 * 构建 / 重建内存检索索引
 * @param {Array<Object>} phrases 标准 PhraseRecord 数组
 */
export function buildIndex(phrases = []) {
  phraseStore = Array.isArray(phrases) ? phrases : [];

  if (typeof globalThis.Fuse === 'function') {
    fuseInstance = new globalThis.Fuse(phraseStore, {
      includeScore: true,
      threshold: 0.45,
      ignoreLocation: true,
      keys: [
        { name: 'desc', weight: 0.45 },     // 中文含义与描述权重最高
        { name: 'shortcut', weight: 0.30 }, // 缩写快捷键次之
        { name: 'text', weight: 0.15 },     // 词条主体
        { name: 'similar', weight: 0.10 }   // 相似写法
      ]
    });
  } else {
    fuseInstance = null;
  }
}

/**
 * 执行双轨检索
 * @param {string} query 用户输入文本
 * @param {Object} [options]
 * @param {number} [options.limit] 最大返回条数
 * @param {boolean} [options.allowExactHook=true] 是否启用精确 Hook 拦截
 * @returns {Array<{ item: Object, score: number, matchType: 'exact_hook' | 'fuzzy' }>}
 */
export function searchPhrases(query, options = {}) {
  const trimmed = (query || '').trim();
  if (!trimmed) return [];

  const limit = options.limit ?? APP_CONFIG.MAX_CLOUD_RESULTS;
  const allowExactHook = options.allowExactHook !== false;
  const prefix = getHookPrefix();

  // ================= 场景 A：显式输入 Hook 前缀（如 `/` 或 `/arigato`） =================
  if (trimmed.startsWith(prefix)) {
    if (!allowExactHook) return [];

    const hookKey = trimmed.slice(prefix.length).trim().toLowerCase();
    const hookCandidates = phraseStore.filter((p) => p.isExactHook && p.shortcut);

    // 仅输入 `/` 时，展示所有已绑定的精确 Hook 快捷词供即时预览
    if (!hookKey) {
      return hookCandidates.slice(0, limit).map((item) => ({
        item,
        score: 0.05,
        matchType: 'exact_hook'
      }));
    }

    const exactMatches = [];
    const prefixMatches = [];

    for (const item of hookCandidates) {
      if (item.shortcut === hookKey) {
        exactMatches.push({ item, score: 0, matchType: 'exact_hook' });
      } else if (item.shortcut.startsWith(hookKey)) {
        prefixMatches.push({ item, score: 0.08, matchType: 'exact_hook' });
      }
    }

    return [...exactMatches, ...prefixMatches].slice(0, limit);
  }

  // ================= 场景 B：常规检索（精确 Hook 前置磁吸 + Fuse 近义词云） =================
  const results = [];
  const seenIds = new Set();
  const lowerQuery = trimmed.toLowerCase();

  // 阶段 1：直输精确缩写拦截（无需打 `/` 也能瞬间磁吸置顶）
  if (allowExactHook) {
    for (const item of phraseStore) {
      if (item.isExactHook && item.shortcut && item.shortcut === lowerQuery) {
        results.push({ item, score: 0, matchType: 'exact_hook' });
        seenIds.add(item.id);
      }
    }
  }

  // 阶段 2：Fuse.js 加权模糊近义词检索
  if (fuseInstance) {
    const fuzzyHits = fuseInstance.search(trimmed);
    for (const hit of fuzzyHits) {
      if (seenIds.has(hit.item.id)) continue;
      results.push({
        item: hit.item,
        score: hit.score ?? 0.5,
        matchType: 'fuzzy'
      });
      seenIds.add(hit.item.id);
      if (results.length >= limit) break;
    }
  } else {
    // 极端离线且尚未缓存 Fuse CDN 时的极简降级匹配
    for (const item of phraseStore) {
      if (seenIds.has(item.id)) continue;
      const haystack = `${item.desc} ${item.shortcut} ${item.text} ${item.similar.join(' ')}`.toLowerCase();
      if (haystack.includes(lowerQuery)) {
        results.push({ item, score: 0.3, matchType: 'fuzzy' });
        seenIds.add(item.id);
        if (results.length >= limit) break;
      }
    }
  }

  return results.slice(0, limit);
}