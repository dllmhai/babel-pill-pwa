/**
 * 词库数据备份（JSON 导入/导出）与主流输入法自定义短语格式导出引擎
 * - 隐私说明：所有转换与下载均在浏览器本地内存完成，零网络上传
 */

import { APP_CONFIG, createPhraseRecord } from '../config/constants.js';

/** 生成 YYYYMMDD 日期戳 */
function getDateStamp() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/** XML 实体转义（确保 Apple .plist 遇到 & < > 等符号不损坏） */
function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** 清理单行短语中的意外换行符 */
function sanitizeSingleLine(str) {
  return String(str || '').replace(/[\r\n]+/g, ' ').trim();
}

/** 触发浏览器本地文件下载并回收 ObjectURL */
function triggerDownload(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 导出全量词库为标准 JSON 备份文件
 * @param {Array<Object>} phrases
 * @returns {{ exportedCount: number, filename: string }}
 */
export function exportJSON(phrases = []) {
  const filename = `babelpill-backup-${getDateStamp()}.json`;
  const payload = {
    app: APP_CONFIG.APP_NAME,
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    count: phrases.length,
    phrases
  };

  triggerDownload(
    JSON.stringify(payload, null, 2),
    filename,
    'application/json;charset=utf-8'
  );

  return { exportedCount: phrases.length, filename };
}

/**
 * 读取并校验导入的 JSON 备份文件，返回标准化的 PhraseRecord 数组
 * @param {File} file
 * @returns {Promise<Array<Object>>}
 */
export async function importJSON(file) {
  if (!file) throw new Error('未选择任何备份文件');

  const rawText = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('JSON 文件格式损坏，无法解析');
  }

  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.phrases)
      ? parsed.phrases
      : null;

  if (!list) {
    throw new Error('文件结构不符合 BabelPill 词库备份规范');
  }

  const validRecords = [];
  for (const item of list) {
    if (!item || !String(item.text || '').trim()) continue;
    validRecords.push(createPhraseRecord(item));
  }

  if (validRecords.length === 0) {
    throw new Error('备份文件中未检测到有效词条');
  }

  return validRecords;
}

/**
 * 导出为主流输入法「自定义短语」格式文件
 * @param {Array<Object>} phrases
 * @param {'sogou' | 'rime' | 'apple_plist'} format
 * @returns {{ exportedCount: number, skippedCount: number, filename: string }}
 */
export function exportIMEFormat(phrases = [], format = 'sogou') {
  const eligible = [];
  let skippedCount = 0;

  for (const item of phrases) {
    const shortcut = sanitizeSingleLine(item.shortcut).toLowerCase();
    const text = sanitizeSingleLine(item.text);
    if (shortcut && text) {
      eligible.push({ shortcut, text });
    } else {
      skippedCount += 1;
    }
  }

  if (eligible.length === 0) {
    throw new Error('没有可导出的词条（仅支持已填写“字母缩写快捷键”的词条）');
  }

  const stamp = getDateStamp();

  // 1. 搜狗 / 百度 / 微信输入法通用纯文本格式（缩写,排序位=短语）
  if (format === 'sogou') {
    const filename = `babelpill-sogou-${stamp}.txt`;
    const lines = eligible.map((e) => `${e.shortcut},1=${e.text}`);
    triggerDownload(lines.join('\r\n') + '\r\n', filename, 'text/plain;charset=utf-8');
    return { exportedCount: eligible.length, skippedCount, filename };
  }

  // 2. Rime（小狼毫 / 鼠须管）标准词典格式（短语<TAB>缩写<TAB>权重）
  if (format === 'rime') {
    const filename = `babelpill_rime_${stamp}.dict.yaml`;
    const header = [
      '# Rime dictionary exported by Project BabelPill',
      '---',
      'name: babelpill_custom',
      `version: "${stamp}"`,
      'sort: by_weight',
      '...',
      ''
    ].join('\n');
    const body = eligible.map((e) => `${e.text}\t${e.shortcut}\t100`).join('\n');
    triggerDownload(header + body + '\n', filename, 'text/yaml;charset=utf-8');
    return { exportedCount: eligible.length, skippedCount, filename };
  }

  // 3. Apple macOS / iOS 系统文本替换（标准 .plist XML）
  if (format === 'apple_plist') {
    const filename = `babelpill-apple-${stamp}.plist`;
    const dictBlocks = eligible
      .map(
        (e) =>
          `\t<dict>\n\t\t<key>phrase</key>\n\t\t<string>${escapeXml(e.text)}</string>\n\t\t<key>shortcut</key>\n\t\t<string>${escapeXml(e.shortcut)}</string>\n\t</dict>`
      )
      .join('\n');

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0">',
      '<array>',
      dictBlocks,
      '</array>',
      '</plist>',
      ''
    ].join('\n');

    triggerDownload(xml, filename, 'application/xml;charset=utf-8');
    return { exportedCount: eligible.length, skippedCount, filename };
  }

  throw new Error(`不支持的输入法导出格式：${format}`);
}