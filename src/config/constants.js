/**
 * Project BabelPill 全局常量、语言映射与标准种子词库
 * 严格遵循 doc/blueprint.md (Rev 1.1) PhraseRecord 契约
 */

export const APP_CONFIG = Object.freeze({
  APP_NAME: 'BabelPill',
  DB_NAME: 'BabelPillDB',
  DB_VERSION: 1,
  HOOK_PREFIX: '/',          // 精确缩写 Hook 触发前缀（如 /arigato）
  FREE_HOOK_LIMIT: 5,        // 免费版精确 Hook 槽位上限（Pro 无限制）
  MAX_CLOUD_RESULTS: 14,     // 胶囊云单次最多展示数量（防手机屏拥挤）
  KB_HEIGHT_THRESHOLD: 120,  // 视口压缩超过 120px 判定为虚拟键盘弹起
  AUDIT_STORAGE_KEY: 'babelpill_audit_logs_v1',
  AUDIT_MAX_LOGS: 200        // 本地循环日志最大条数
});

/** 语言短标签与 Web Speech API (TTS) BCP-47 映射 */
export const LANG_META = Object.freeze({
  日: { label: '日语', locale: 'ja-JP' },
  英: { label: '英语', locale: 'en-US' },
  台: { label: '台语/闽南语', locale: 'zh-TW' },
  韩: { label: '韩语', locale: 'ko-KR' },
  法: { label: '法语', locale: 'fr-FR' },
  西: { label: '西班牙语', locale: 'es-ES' },
  德: { label: '德语', locale: 'de-DE' },
  中: { label: '中文', locale: 'zh-CN' }
});

/**
 * 标准 PhraseRecord 工厂函数（统一兜底缺失字段，防止契约漂移）
 * @param {Partial<import('../../doc/blueprint.md').PhraseRecord>} data
 */
export function createPhraseRecord(data = {}) {
  const now = Date.now();
  const fallbackId = `p_${now}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id: data.id || (globalThis.crypto?.randomUUID ? crypto.randomUUID() : fallbackId),
    shortcut: (data.shortcut || '').trim().toLowerCase(),
    isExactHook: Boolean(data.isExactHook),
    text: (data.text || '').trim(),
    similar: Array.isArray(data.similar) ? data.similar : [],
    lang: data.lang || '日',
    desc: (data.desc || '').trim(),
    tags: Array.isArray(data.tags) ? data.tags : [],
    hasAudio: Boolean(data.hasAudio),
    usageCount: Number.isFinite(data.usageCount) ? data.usageCount : 0,
    ownerId: data.ownerId || 'local',
    syncStatus: data.syncStatus || 'local',
    visibility: data.visibility || 'private',
    createdAt: data.createdAt || now,
    updatedAt: data.updatedAt || now
  };
}

/** 首次启动默认种子词库（涵盖谢谢、问候、道歉、日常美食） */
const RAW_SEEDS = [
  // 「谢谢」相关
  { id: 'seed_01', shortcut: 'arigato', isExactHook: true, text: 'ありがとうございます', lang: '日', desc: '谢谢 非常感谢 礼貌', similar: ['ありがとう', '感謝'], tags: ['礼貌', '高频'] },
  { id: 'seed_02', shortcut: 'thx', isExactHook: true, text: 'Thx', lang: '英', desc: '谢谢 简写 感谢', similar: ['thanks'], tags: ['口语'] },
  { id: 'seed_03', shortcut: 'ty', isExactHook: false, text: 'Thank you', lang: '英', desc: '谢谢 感谢', similar: ['Thank you very much'], tags: ['高频'] },
  { id: 'seed_04', shortcut: 'laoli', isExactHook: false, text: '勞力(台语)', lang: '台', desc: '谢谢 辛苦了 感谢 闽南语', similar: ['多謝'], tags: ['方言'] },
  { id: 'seed_05', shortcut: 'ari', isExactHook: false, text: 'ありがとう', lang: '日', desc: '谢谢 口语 朋友间', similar: ['ありがと'], tags: ['口语'] },
  { id: 'seed_06', shortcut: 'merci', isExactHook: false, text: 'Merci', lang: '法', desc: '谢谢 感谢', similar: ['Merci beaucoup'], tags: ['常用'] },
  { id: 'seed_07', shortcut: 'gracias', isExactHook: false, text: 'Gracias', lang: '西', desc: '谢谢 感谢', similar: ['Muchas gracias'], tags: ['常用'] },
  { id: 'seed_08', shortcut: 'otsu', isExactHook: true, text: 'お疲れ様です', lang: '日', desc: '辛苦了 谢谢 打招呼 职场', similar: ['お疲れ様'], tags: ['职场', '高频'] },
  { id: 'seed_09', shortcut: 'kamsa', isExactHook: false, text: '감사합니다', lang: '韩', desc: '谢谢 感谢 敬语', similar: ['고마워'], tags: ['礼貌'] },
  { id: 'seed_10', shortcut: 'tasukaru', isExactHook: false, text: '助かります', lang: '日', desc: '帮大忙了 谢谢 职场', similar: ['助かった'], tags: ['职场'] },

  // 「你好 / 问候」相关
  { id: 'seed_11', shortcut: 'konni', isExactHook: false, text: 'こんにちは', lang: '日', desc: '你好 日间问候 打招呼', similar: ['こんにちわ'], tags: ['问候'] },
  { id: 'seed_12', shortcut: 'konban', isExactHook: false, text: 'こんばんは', lang: '日', desc: '晚上好 你好 打招呼', similar: [], tags: ['问候'] },
  { id: 'seed_13', shortcut: 'ohayo', isExactHook: false, text: 'おはようございます', lang: '日', desc: '早上好 你好 敬语', similar: ['おはよう'], tags: ['问候'] },
  { id: 'seed_14', shortcut: 'hello', isExactHook: false, text: 'Hello', lang: '英', desc: '你好 打招呼', similar: ['Hi', 'Hey'], tags: ['问候'] },
  { id: 'seed_15', shortcut: 'yoroshiku', isExactHook: true, text: 'よろしくお願いします', lang: '日', desc: '请多关照 拜托了 你好 职场', similar: ['よろしく'], tags: ['职场', '高频'] },

  // 「抱歉 / 道歉」相关
  { id: 'seed_16', shortcut: 'sumi', isExactHook: true, text: 'すみません', lang: '日', desc: '不好意思 抱歉 对不起 打扰一下', similar: ['すいません'], tags: ['高频'] },
  { id: 'seed_17', shortcut: 'gomen', isExactHook: false, text: 'ごめんなさい', lang: '日', desc: '对不起 抱歉 口语', similar: ['ごめん'], tags: ['口语'] },
  { id: 'seed_18', shortcut: 'sorry', isExactHook: false, text: 'Sorry', lang: '英', desc: '抱歉 对不起', similar: ['My bad'], tags: ['常用'] },
  { id: 'seed_19', shortcut: 'moushi', isExactHook: false, text: '申し訳ございません', lang: '日', desc: '非常抱歉 十分对不起 正式道歉', similar: ['申し訳ありません'], tags: ['职场'] },

  // 「美食 / 日常」相关
  { id: 'seed_20', shortcut: 'ramen', isExactHook: false, text: 'ラーメン', lang: '日', desc: '拉面 美食 吃面', similar: ['らーめん'], tags: ['美食'] },
  { id: 'seed_21', shortcut: 'oishii', isExactHook: false, text: 'おいしい！', lang: '日', desc: '好吃 美味 拉面 美食', similar: ['美味しい'], tags: ['美食'] },
  { id: 'seed_22', shortcut: 'itada', isExactHook: false, text: 'いただきます', lang: '日', desc: '我开动了 吃饭 美食', similar: [], tags: ['美食'] }
];

export const SEED_PHRASES = RAW_SEEDS.map((item) => createPhraseRecord(item));