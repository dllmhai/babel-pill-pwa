/**
 * IndexedDB 本地持久化存储层（BabelPillDB）
 * - 双 ObjectStore 设计：`phrases`（轻量文本词条）与 `audios`（独立音频 Blob 分表）
 * - 首次空库自动灌入 SEED_PHRASES；删除词条时自动级联清理对应音频
 * - 零外部 CDN 依赖，天然支持离线优先（Local-First）
 */

import { APP_CONFIG, SEED_PHRASES, createPhraseRecord } from '../config/constants.js';

const STORE_PHRASES = 'phrases';
const STORE_AUDIOS = 'audios';

let dbInstance = null;

/** 将原生 IDBRequest 包装为 Promise */
function reqToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** 等待单个事务彻底提交完成 */
function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

/** 确保数据库已打开 */
async function ensureDB() {
  if (!dbInstance) {
    await initDB();
  }
  return dbInstance;
}

/**
 * 初始化 IndexedDB 数据库，并在首次空库时自动写入默认种子词库
 * @returns {Promise<void>}
 */
export async function initDB() {
  if (dbInstance) return;

  dbInstance = await new Promise((resolve, reject) => {
    const request = indexedDB.open(APP_CONFIG.DB_NAME, APP_CONFIG.DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORE_PHRASES)) {
        const phraseStore = db.createObjectStore(STORE_PHRASES, { keyPath: 'id' });
        phraseStore.createIndex('shortcut', 'shortcut', { unique: false });
        phraseStore.createIndex('lang', 'lang', { unique: false });
        phraseStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_AUDIOS)) {
        db.createObjectStore(STORE_AUDIOS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  // 首次启动检测：若词库为空，自动原子化灌入种子词库
  const countTx = dbInstance.transaction(STORE_PHRASES, 'readonly');
  const count = await reqToPromise(countTx.objectStore(STORE_PHRASES).count());

  if (count === 0 && SEED_PHRASES.length > 0) {
    const seedTx = dbInstance.transaction(STORE_PHRASES, 'readwrite');
    const store = seedTx.objectStore(STORE_PHRASES);
    for (const item of SEED_PHRASES) {
      store.put(item);
    }
    await txDone(seedTx);
  }
}

/**
 * 获取全部词条（按最近更新倒序）
 * @returns {Promise<Array<Object>>}
 */
export async function getAllPhrases() {
  const db = await ensureDB();
  const tx = db.transaction(STORE_PHRASES, 'readonly');
  const list = await reqToPromise(tx.objectStore(STORE_PHRASES).getAll());
  return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

/**
 * 新增或更新单条词条（自动通过契约工厂补齐字段）
 * @param {Object} partialData
 * @returns {Promise<Object>}
 */
export async function savePhrase(partialData) {
  const db = await ensureDB();
  const normalized = createPhraseRecord({
    ...partialData,
    updatedAt: Date.now()
  });

  const tx = db.transaction(STORE_PHRASES, 'readwrite');
  tx.objectStore(STORE_PHRASES).put(normalized);
  await txDone(tx);
  return normalized;
}

/**
 * 批量保存词条（预留给 v0.5.0 JSON 备份导入复用）
 * @param {Array<Object>} records
 * @returns {Promise<number>} 实际写入条数
 */
export async function bulkSavePhrases(records = []) {
  if (!Array.isArray(records) || records.length === 0) return 0;
  const db = await ensureDB();
  const tx = db.transaction(STORE_PHRASES, 'readwrite');
  const store = tx.objectStore(STORE_PHRASES);

  let savedCount = 0;
  for (const item of records) {
    if (!item || !String(item.text || '').trim()) continue;
    store.put(createPhraseRecord({ ...item, updatedAt: Date.now() }));
    savedCount += 1;
  }
  await txDone(tx);
  return savedCount;
}

/**
 * 删除指定词条（单事务级联删除对应自定义音频）
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deletePhrase(id) {
  if (!id) return;
  const db = await ensureDB();
  const tx = db.transaction([STORE_PHRASES, STORE_AUDIOS], 'readwrite');
  tx.objectStore(STORE_PHRASES).delete(id);
  tx.objectStore(STORE_AUDIOS).delete(id);
  await txDone(tx);
}

/**
 * 保存/覆盖词条关联的真人录音 Blob（供 v0.4.0 audio.js 调用）
 * @param {{ id: string, blob: Blob, mimeType: string, duration: number }} audioRecord
 * @returns {Promise<void>}
 */
export async function saveAudio(audioRecord) {
  if (!audioRecord?.id || !audioRecord?.blob) return;
  const db = await ensureDB();
  const tx = db.transaction(STORE_AUDIOS, 'readwrite');
  tx.objectStore(STORE_AUDIOS).put({
    id: audioRecord.id,
    blob: audioRecord.blob,
    mimeType: audioRecord.mimeType || audioRecord.blob.type || 'audio/webm',
    duration: Number(audioRecord.duration) || 0,
    updatedAt: Date.now()
  });
  await txDone(tx);
}

/**
 * 读取词条关联的真人录音 Blob
 * @param {string} id
 * @returns {Promise<Object | undefined>}
 */
export async function getAudio(id) {
  if (!id) return undefined;
  const db = await ensureDB();
  const tx = db.transaction(STORE_AUDIOS, 'readonly');
  return reqToPromise(tx.objectStore(STORE_AUDIOS).get(id));
}

/**
 * 单独删除词条关联的真人录音
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteAudio(id) {
  if (!id) return;
  const db = await ensureDB();
  const tx = db.transaction(STORE_AUDIOS, 'readwrite');
  tx.objectStore(STORE_AUDIOS).delete(id);
  await txDone(tx);
}