// lib/wb-store.js —— 断点存档层
// 主存储：IndexedDB（容量大，不受 localStorage 5MB 配额限制）
// 兜底：localStorage（老存档仍可读）
// 大厅"继续游戏"标记：内存索引 + localStorage 极小标记，避免大存档被配额卡死时整片没标记

const DB_NAME = 'st_minigames';
const STORE = 'saves';
const SAVE_PREFIX = 'st_minigame_save_';
const MARK_PREFIX = 'st_minigame_mark_';

let dbPromise = null;
let indexCache = new Set();
export let storageBroken = false;

function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        try {
            if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
            const rq = window.indexedDB.open(DB_NAME, 1);
            rq.onupgradeneeded = () => {
                const db = rq.result;
                if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
            };
            rq.onsuccess = () => resolve(rq.result);
            rq.onerror = () => reject(rq.error || new Error('idb open failed'));
            rq.onblocked = () => reject(new Error('idb blocked'));
        } catch (e) { reject(e); }
    });
    return dbPromise;
}

function idbGet(id) {
    return openDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const rq = tx.objectStore(STORE).get(id);
        rq.onsuccess = () => resolve(rq.result);
        rq.onerror = () => reject(rq.error);
    }));
}
function idbPut(id, val) {
    return openDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(val, id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('aborted'));
    }));
}
function idbDelete(id) {
    return openDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
    }));
}
function idbKeys() {
    return openDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const rq = tx.objectStore(STORE).getAllKeys();
        rq.onsuccess = () => resolve(rq.result || []);
        rq.onerror = () => reject(rq.error);
    }));
}

function lsHas(id) {
    try {
        return !!(localStorage.getItem(MARK_PREFIX + id) || localStorage.getItem(SAVE_PREFIX + id));
    } catch (e) { return false; }
}

/** 从 IDB 与 localStorage 汇总"有存档"的游戏 id */
export async function refreshSaveIndex() {
    const set = new Set();
    try {
        const keys = await idbKeys();
        keys.forEach(k => set.add(String(k)));
    } catch (e) { }
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i) || '';
            if (k.startsWith(MARK_PREFIX)) set.add(k.slice(MARK_PREFIX.length));
            else if (k.startsWith(SAVE_PREFIX)) set.add(k.slice(SAVE_PREFIX.length));
        }
    } catch (e) { }
    indexCache = set;
    return set;
}

export function hasSave(id) {
    return indexCache.has(id) || lsHas(id);
}

export function markSaved(id) {
    indexCache.add(id);
    try { localStorage.setItem(MARK_PREFIX + id, String(Date.now())); } catch (e) { }
}

export function markCleared(id) {
    indexCache.delete(id);
    try {
        localStorage.removeItem(MARK_PREFIX + id);
        localStorage.removeItem(SAVE_PREFIX + id);
    } catch (e) { }
}

/** 读存档：IDB 优先，其次老 localStorage */
export async function loadSave(id) {
    try {
        const v = await idbGet(id);
        if (v !== undefined && v !== null) return v;
    } catch (e) { }
    try {
        const s = localStorage.getItem(SAVE_PREFIX + id);
        return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
}

/** 写存档：IDB 为主 + localStorage 兜底，至少成功一个就算成功 */
export async function saveState(id, state) {
    if (state === undefined || state === null) { await clearSave(id); return false; }
    let ok = false;
    try { await idbPut(id, state); ok = true; } catch (e) { }
    try { localStorage.setItem(SAVE_PREFIX + id, JSON.stringify(state)); ok = true; } catch (e) { }
    if (ok) markSaved(id);
    else storageBroken = true;
    return ok;
}

export async function clearSave(id) {
    markCleared(id);
    try { await idbDelete(id); } catch (e) { }
}

/** 探针：真正走一遍存档通道，判断本环境到底能不能存 */
export async function probeStorageAsync() {
    let ok = false;
    try { ok = await saveState('__probe__', { t: Date.now() }); } catch (e) { ok = false; }
    try { await clearSave('__probe__'); } catch (e) { }
    indexCache.delete('__probe__');
    storageBroken = !ok;
    return ok;
}

/**
 * 判断一份存档是否含有实质进展（避免"刚点开就走"也显示继续游戏、点开是空盘）。
 * 只看计数类字段，任何一项 > 0 就算有进展。
 */
const PROGRESS_KEYS = /^(score|totalScore|levelScore|lines|cleared|clearedLines|placed|placements|moves|pairs|pairsCleared|combo|maxCombo|revealed|flags|steps|round|stage|eliminated|removed|pops|matches|moveouts|shots|pushes|merges|clears)$/i;
export function stateHasProgress(state, depth) {
    if (!state || typeof state !== 'object') return false;
    if ((depth || 0) > 4) return false;
    // 扫雷：单元格是 [是否雷, 是否翻开, 是否插旗, 周围雷数]，翻开或插旗过才算有进度
    if (Array.isArray(state.b) && Array.isArray(state.b[0]) && Array.isArray(state.b[0][0])) {
        for (const row of state.b) {
            if (!Array.isArray(row)) continue;
            for (const cell of row) {
                if (Array.isArray(cell) && (cell[1] || cell[2])) return true;
            }
        }
    }
    for (const k of Object.keys(state)) {
        const v = state[k];
        if (typeof v === 'number' && PROGRESS_KEYS.test(k) && v > 0) return true;
        if (v && typeof v === 'object' && !Array.isArray(v) && stateHasProgress(v, (depth || 0) + 1)) return true;
    }
    return false;
}

/** 探针（同步，只看 localStorage） */
export function probeStorage() {
    let ok = false;
    try {
        const k = 'st_minigame_probe';
        localStorage.setItem(k, '1');
        ok = localStorage.getItem(k) === '1';
        localStorage.removeItem(k);
    } catch (e) { ok = false; }
    storageBroken = !ok ? storageBroken : false;
    return ok;
}