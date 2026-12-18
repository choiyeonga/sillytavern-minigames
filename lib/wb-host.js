// 玩伴小屋小游戏移植宿主：还原原版的弹窗外壳 + 全局工具函数
// 逻辑来自 wanban-app.js 的运行时层，仅做宿主适配（酒馆插件容器 / 存档接口）
import { saveState, clearSave } from './wb-store.js?v=2.4.19';

const POPUP_ID = 'wanbanXiaowu-popup';
const STYLE_ID = 'wb-port-style';
const OVERRIDE_ID = 'wb-port-override';

export const GAME_TITLES = {
    snake: '贪吃蛇', '2048': '2048', game1010: '1010!', linklink: '连连看', turkey: '土耳其方块',
    spider: '无尽蜘蛛纸牌', paopao: '泡泡龙', uyangle: 'U了个U', popstar: '消灭星星', screw: '拧螺丝',
    flappybird: '像素鸟', watersort: '倒瓶子', minesweeper: '扫雷'
};

const GAME_CHOICES = {
    uyangle: [
        { id: 'easy', title: '普通模式', sub: '可通关的正常关卡', multiplier: 1, cards: 144, compact: false },
        { id: 'endless', title: '无尽模式', sub: '一直玩就会一直爽！', multiplier: 1.55, cards: 210, compact: true, endless: true }
    ],
    popstar: [
        { id: 'easy', title: '简单模式', sub: '我想爽玩消消乐', multiplier: 1, limitedMoves: false },
        { id: 'hard', title: '困难模式', sub: '我想要步数限制', multiplier: 2, limitedMoves: true }
    ],
    spider: [
        { id: 'easy', title: '简单', sub: '单花色，全部黑桃', multiplier: 1, suits: 1 },
        { id: 'hard', title: '困难', sub: '双花色，黑桃与红桃', multiplier: 2, suits: 2 }
    ],
    game2048: [
        { id: 'normal', title: '正常版', sub: '4×4，标准计分', multiplier: 1, size: 4 },
        { id: 'fun', title: '爽玩版', sub: '6×6，更容易，分数减半', multiplier: 0.5, size: 6 }
    ],
    linklink: [
        { id: 'easy', title: '简单模式', sub: '无时间限制，可以随意通关', multiplier: 1, noTimeLimit: true },
        { id: 'hard', title: '困难模式', sub: '有时间限制，挑战更高分', multiplier: 1, noTimeLimit: false }
    ],
    screw: [
        { id: 'normal', title: '普通模式', sub: '可通关的正常关卡', multiplier: 1 },
        { id: 'endless', title: '无尽模式', sub: '一直玩就会一直爽！', multiplier: 1 }
    ]
};

const DEFAULT_LINES = { game2048: { tile_64: 1, tile_128: 1, tile_256: 1, tile_512: 1, tile_1024: 1, tile_2048: 1, tile_big: 1, move: 1, stuck: 1, gameover: 1 } };

export const THEMES = ['day','night','mono','arcade','spring','cyber','tavern'];
const PALETTES = {
    day: { top:'#fff1f5', mid:'#fde7ee', bottom:'#f8dce7', pattern:'rgba(216,112,147,.045)', grid:'rgba(174,82,115,.14)', border:'rgba(174,82,115,.18)', text:'#6f5b45' },
    night: { top:'#1b1020', mid:'#211426', bottom:'#120b17', pattern:'rgba(244,194,215,.04)', grid:'rgba(244,194,215,.12)', border:'rgba(244,194,215,.16)', text:'#f7dce7' },
    mono: { top:'#f4f4f4', mid:'#dedede', bottom:'#c8c8c8', pattern:'rgba(0,0,0,.06)', grid:'rgba(0,0,0,.24)', border:'rgba(0,0,0,.48)', text:'#171717' },
    arcade: { top:'#FFFFFF', mid:'#F3FBFF', bottom:'#D8F0FF', pattern:'rgba(43,148,209,.055)', grid:'rgba(43,148,209,.16)', border:'rgba(43,148,209,.28)', text:'#18364D' },
    spring: { top:'#F4F1D3', mid:'#EAF6D4', bottom:'#D8EDB2', pattern:'rgba(111,168,90,.075)', grid:'rgba(76,59,42,.16)', border:'rgba(111,83,45,.32)', text:'#4C3B2A' },
    cyber: { top:'#101A1D', mid:'#14201B', bottom:'#0D1512', pattern:'rgba(241,232,91,.07)', grid:'rgba(25,211,197,.18)', border:'rgba(241,232,91,.34)', text:'#F6F5DE' }
};
const NIGHT_PALETTE = { top:'#1b1020', mid:'#211426', bottom:'#120b17', pattern:'rgba(244,194,215,.04)', grid:'rgba(244,194,215,.12)', border:'rgba(244,194,215,.16)', text:'#f7dce7' };
const DAY_PALETTE = { top: '#fff1f5', mid: '#fde7ee', bottom: '#f8dce7', pattern: 'rgba(216,112,147,.045)', grid: 'rgba(174,82,115,.14)', border: 'rgba(174,82,115,.18)', text: '#6f5b45' };

export function getTheme() { try { const t = localStorage.getItem('st_minigames_theme'); return THEMES.indexOf(t) >= 0 ? t : 'day'; } catch (e) { return 'day'; } }
export function setTheme(t) { try { localStorage.setItem('st_minigames_theme', THEMES.indexOf(t) >= 0 ? t : 'day'); } catch (e) {} }
const THEME_VAR_TABLE = {
    day: { '--wb-panel': '#fffefd', '--wb-soft': '#ffeaf1', '--wb-text': '#2f2430', '--wb-border': '#e8b9c5', '--wb-accent': '#c65b7c', '--wb-accent2': '#3a8f91', '--wb-board': '#fff2e6' },
    night: { '--wb-panel': '#191a28', '--wb-soft': '#252033', '--wb-text': '#f5eafa', '--wb-border': '#54425f', '--wb-accent': '#ff7aa8', '--wb-accent2': '#6ed6d1', '--wb-board': '#111827' },
    mono: { '--wb-panel': '#ffffff', '--wb-soft': '#dcdcdc', '--wb-text': '#151515', '--wb-border': '#8f8f8f', '--wb-accent': '#111111', '--wb-accent2': '#4d4d4d', '--wb-board': '#e6e6e6' },
    arcade: { '--wb-panel': '#FFFDF8', '--wb-soft': '#E5F4FF', '--wb-text': '#28435A', '--wb-border': '#B8DCEF', '--wb-accent': '#5FA8D7', '--wb-accent2': '#F6C8D8', '--wb-board': '#F8FCFF' },
    spring: { '--wb-panel': '#F6E7C8', '--wb-soft': '#D8EDB2', '--wb-text': '#4C3B2A', '--wb-border': '#BFA372', '--wb-accent': '#6FA85A', '--wb-accent2': '#7DB9D8', '--wb-board': '#E2F0BF' },
    cyber: { '--wb-panel': '#18231E', '--wb-soft': '#24352D', '--wb-text': '#F6F5DE', '--wb-border': '#4C5B4A', '--wb-accent': '#F1E85B', '--wb-accent2': '#19D3C5', '--wb-board': '#101A1D' }
};

// 只换皮，不重建：正在玩的游戏和进度都不动
export function retheme(theme) {
    const t = THEMES.indexOf(theme) >= 0 ? theme : 'day';
    const list = document.querySelectorAll('#' + POPUP_ID);
    for (const el of list) {
        el.className = 'wb-' + t;
        el.removeAttribute('style');
        const vars = THEME_VAR_TABLE[t];
        if (vars && !getComputedStyle(el).getPropertyValue('--wb-board').trim()) {
            Object.keys(vars).forEach(k => el.style.setProperty(k, vars[k]));
        }
    }
}

function paletteFor(theme, el) {
    if (theme === 'tavern') {
        try {
            const cs = getComputedStyle(el);
            const v = (n, f) => cs.getPropertyValue(n).trim() || f;
            return { top: v('--wb-screen', '#1f1f1f'), mid: v('--wb-board', '#252525'), bottom: v('--wb-bg', '#181818'), pattern: 'rgba(255,255,255,.05)', grid: v('--wb-border', 'rgba(255,255,255,.18)'), border: v('--wb-accent', 'rgba(255,255,255,.34)'), text: v('--wb-text', '#f5f5f5') };
        } catch (e) { return PALETTES.day; }
    }
    return PALETTES[theme] || PALETTES.day;
}

let styleInjected = false;
function injectStyle(cssText, id) {
    if (document.getElementById(id)) return;
    const st = document.createElement('style');
    st.id = id;
    st.textContent = cssText;
    document.head.appendChild(st);
}

export function ensureTheme() {
    if (styleInjected) return;
    styleInjected = true;
    // 主题样式已并入插件 style.css；这里只注入适配酒馆容器的覆盖规则
    injectStyle(`
#${POPUP_ID}{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:none;max-height:none;border:0;border-radius:0;box-shadow:none;background:var(--wb-bg,#fff7fb);overflow:hidden}
#${POPUP_ID} #wb-body{height:100%;padding:6px;overflow:hidden;display:flex}
#${POPUP_ID} .wb-layout{flex:1;min-width:0;min-height:0;height:100%;display:flex}
#${POPUP_ID} .wb-panel.wb-game-main{flex:1;min-width:0;min-height:0;height:100%;display:flex;flex-direction:column;padding:6px}
#${POPUP_ID} #wb-gamebox{flex:1;min-height:0;overflow:auto;position:relative}
#${POPUP_ID} .wb-toolbar{flex:0 0 auto}
#${POPUP_ID} .wb-body{flex:1 1 auto;min-height:0}
#${POPUP_ID} .wb-layout{flex:1 1 auto;min-height:0}
#${POPUP_ID} .wb-panel{flex:1 1 auto;min-height:0;overflow:hidden}
#${POPUP_ID} .wb-board-wrap{flex:1 1 auto;min-height:0;overflow:hidden}
#${POPUP_ID} .wb-gamebox-screw canvas{height:100%;width:auto;max-width:100%}
#${POPUP_ID} .wb-stat #wb-high{display:inline-flex!important;align-items:center}
#${POPUP_ID} .wb-stat .wb-pill{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 2048：棋盘外框轻量跟随主题，空格为中性暖色，去掉重灰底与描边/虚线 */
#${POPUP_ID} .wb-grid2048{background:color-mix(in srgb, var(--wb-text) 16%, var(--wb-panel))!important;border-radius:14px;padding:10px;gap:10px;box-shadow:0 6px 16px rgba(90,70,60,.12)!important}
#${POPUP_ID} .wb-grid2048 .wb-tile{border:0!important;outline:none!important;border-radius:10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.35)!important;color:#6e5c4f}
#${POPUP_ID} .wb-grid2048 .wb-tile:empty{background:color-mix(in srgb, var(--wb-text) 9%, var(--wb-panel))!important;box-shadow:inset 0 1px 2px rgba(90,70,60,.10)!important}
@media (max-width:430px){
#${POPUP_ID} .wb-popstar-top{gap:4px!important}
#${POPUP_ID} .wb-popstar-stat{font-size:10px!important;padding:2px 3px!important;letter-spacing:-.2px!important}
}
@media (max-width:430px){
#${POPUP_ID} .wb-stat{gap:4px!important}
#${POPUP_ID} .wb-stat .wb-pill{font-size:11px!important;padding-left:5px!important;padding-right:5px!important;letter-spacing:0!important}
}
#${POPUP_ID} .wb-stat .wb-pill{white-space:nowrap}
#${POPUP_ID} .wb-modal-mask{position:absolute!important;inset:0!important;top:0!important;left:0!important;right:0!important;bottom:0!important;width:100%!important;height:100%!important;padding:14px!important;overflow:auto;z-index:60;border-radius:0}
#${POPUP_ID} .wb-modal-mask .wb-modal{max-width:min(360px,92%)!important;max-height:100%!important;overflow:auto}
#${POPUP_ID} .wb-game-over-mask{position:absolute;inset:0;z-index:40;display:grid;place-items:center;background:rgba(255,255,255,.55);backdrop-filter:blur(2px)}
#${POPUP_ID} .wb-game-over-card{min-width:min(260px,86%);padding:16px 18px;border-radius:14px;border:2px solid var(--wb-border);background:var(--wb-panel);box-shadow:0 12px 30px rgba(120,80,100,.18);text-align:center;color:var(--wb-text)}
#${POPUP_ID} .wb-game-over-card b{display:block;font-size:16px;margin-bottom:6px}
#${POPUP_ID} .wb-game-over-card p{margin:0 0 12px;font-size:13px;color:var(--wb-sub)}
#${POPUP_ID} .wb-game-over-card button{margin:0 4px;padding:8px 16px;border-radius:999px;border:1px solid var(--wb-border);background:var(--wb-soft);color:var(--wb-text);font-weight:800;cursor:pointer}
#${POPUP_ID} .wb-game-over-card button.primary{background:var(--wb-accent);border-color:var(--wb-accent);color:#fff}
#${POPUP_ID} .wb-start-cover{position:absolute;inset:0;display:none}
    `, OVERRIDE_ID);
}

function bestKey(game) { return 'st_minigames_best_' + game; }
function readBest(game) {
    let v = 0; try { v = parseInt(localStorage.getItem(bestKey(game)) || '0', 10); } catch (e) { v = 0; }
    return Number.isFinite(v) ? v : 0;
}

export function createHost(container, gameId, savedState) {
    ensureTheme();
    const root = container && container.jquery ? container[0] : container;
    if (!root) throw new Error('容器不存在');
    const GAME_ID_ALIAS = { game2048: '2048', game1010: '1010' };
    gameId = GAME_ID_ALIAS[gameId] || gameId;
    const title = GAME_TITLES[gameId] || GAME_TITLES[gameId === '1010' ? 'game1010' : gameId] || gameId;
    const wrap = document.createElement('div');
    wrap.id = POPUP_ID;
    const THEME = getTheme();
    wrap.className = 'wb-' + THEME;
    wrap.innerHTML = `
      <div class="wb-body" id="wb-body">
        <div class="wb-layout no-companion">
          <div class="wb-panel wb-game-main">
            <div class="wb-toolbar">
              <div class="wb-stat">
                <span class="wb-pill wb-title-row"><span class="wb-game-title-text">${title}</span></span>
                <span class="wb-pill" id="wb-score">本局：0</span>
                <span class="wb-pill" id="wb-high">最高：${readBest(gameId)}</span>
              </div>
              <div class="wb-actions">
                <button class="wb-btn" id="wb-restart" type="button">重开</button>
              </div>
            </div>
            <div class="wb-board-wrap wb-gamebox-${gameId}" id="wb-gamebox"></div>
          </div>
        </div>
      </div>`;
    root.innerHTML = '';
    root.appendChild(wrap);


    const box = wrap.querySelector('#wb-gamebox');
    const timers = new Set(), intervals = new Set(), rafs = new Set(), docHandlers = new Map(), winHandlers = new Map();
    let over = false, destroyed = false;
    const startedAt = Date.now();
    const host = {};
    // —— 兜底：给宿主一个确定高度，避免酒馆里祖先高度为 auto 时
    //     .wb-board-wrap 的 container-type:size 塌成 0，棋子全部不可见 ——
    const THEME_VARS = {
        mono: { '--wb-panel': '#ffffff', '--wb-soft': '#dcdcdc', '--wb-text': '#151515', '--wb-border': '#8f8f8f', '--wb-accent': '#111111', '--wb-accent2': '#4d4d4d', '--wb-board': '#e6e6e6' },
        arcade: { '--wb-panel': '#FFFDF8', '--wb-soft': '#E5F4FF', '--wb-text': '#28435A', '--wb-border': '#B8DCEF', '--wb-accent': '#5FA8D7', '--wb-accent2': '#F6C8D8', '--wb-board': '#F8FCFF' },
        spring: { '--wb-panel': '#F6E7C8', '--wb-soft': '#D8EDB2', '--wb-text': '#4C3B2A', '--wb-border': '#BFA372', '--wb-accent': '#6FA85A', '--wb-accent2': '#7DB9D8', '--wb-board': '#E2F0BF' },
        cyber: { '--wb-panel': '#18231E', '--wb-soft': '#24352D', '--wb-text': '#F6F5DE', '--wb-border': '#4C5B4A', '--wb-accent': '#F1E85B', '--wb-accent2': '#19D3C5', '--wb-board': '#101A1D' }
    };
    const NIGHT_VARS = { '--wb-panel': '#191a28', '--wb-soft': '#252033', '--wb-text': '#f5eafa', '--wb-border': '#54425f', '--wb-accent': '#ff7aa8', '--wb-accent2': '#6ed6d1', '--wb-board': '#111827' };
    const DAY_VARS = {
        '--wb-panel': '#fffefd', '--wb-soft': '#ffeaf1', '--wb-text': '#2f2430',
        '--wb-border': '#e8b9c5', '--wb-accent': '#c65b7c', '--wb-accent2': '#3a8f91',
        '--wb-board': '#fff2e6'
    };
    const VARS = THEME === 'night' ? NIGHT_VARS : (THEME_VARS[THEME] || DAY_VARS);
    let varsMissing = false;
    try { varsMissing = !getComputedStyle(wrap).getPropertyValue('--wb-board').trim(); } catch (e) { varsMissing = true; }
    if (varsMissing) Object.keys(VARS).forEach(k => wrap.style.setProperty(k, VARS[k]));
    function fitWrap() {
        if (destroyed) return;
        const cs = window.getComputedStyle(root);
        const padT = parseFloat(cs.paddingTop) || 0;
        const padB = parseFloat(cs.paddingBottom) || 0;
        const inner = (root.clientHeight || 0) - padT - padB;
        const avail = Math.round(inner - 4);
        const h = avail > 260 ? avail : Math.max(300, Math.round((window.visualViewport && window.visualViewport.height || window.innerHeight) - 150));
        wrap.style.height = h + 'px';
        wrap.style.width = '100%';
        wrap.style.minHeight = '0';
        wrap.style.overflow = 'hidden';
    }
    fitWrap();
    window.addEventListener('resize', fitWrap);
    winHandlers.set('resize', fitWrap);

    // ---- 存档：直接写 localStorage，避免依赖可能被覆盖的全局桥 ----
    let writeChain = Promise.resolve();
    function markRestartCleared(gameId) { try { clearSave(gameId); } catch (e) { } }
    const SAVE_PREFIX = 'st_minigame_save_';
    function writeSave(id, state) {
        try {
            const key = SAVE_PREFIX + id;
            try { if (state == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(state)); } catch (e) { }
        } catch (e) { }
    }
    // ---- 存档 ----
    let latest = savedState || null;
    const saveGuards = [];
    function registerSave(fn) { saveGuards.push(fn); return fn; }
    host.registerSave = registerSave;
    host.snapshot = snapshot;
    function snapshot() {
        if (over || destroyed) return null;
        let out = latest;
        for (const fn of saveGuards) { try { const v = fn(); if (v) out = v; } catch (e) { } }
        return out;
    }
    window.registerMinigameSave && window.registerMinigameSave(snapshot);

    // ---- 工具 ----
    const doc = document;
    const docProxy = new Proxy(doc, {
        get(t, p) { const v = t[p]; return typeof v === 'function' ? v.bind(t) : v; },
        set(t, p, v) {
            if (typeof p === 'string' && p.startsWith('on') && typeof v === 'function') {
                const type = p.slice(2);
                const old = docHandlers.get(type);
                if (old) doc.removeEventListener(type, old);
                const h = ev => { if (!destroyed) v(ev); };
                docHandlers.set(type, h);
                doc.addEventListener(type, h);
                return true;
            }
            t[p] = v;
            return true;
        }
    });
    const winProxy = new Proxy(window, {
        get(t, p) { const v = t[p]; return typeof v === 'function' ? v.bind(t) : v; },
        set(t, p, v) {
            if (typeof p === 'string' && p.startsWith('on') && typeof v === 'function') {
                const type = p.slice(2);
                const old = winHandlers.get(type);
                if (old) win.removeEventListener(type, old);
                const h = ev => { if (!destroyed) v(ev); };
                winHandlers.set(type, h);
                win.addEventListener(type, h);
                return true;
            }
            t[p] = v;
            return true;
        }
    });
    const win = window;

    const api = {
        getHostDocument: () => docProxy,
        getHostWindow: () => winProxy,
        qs: (s, r) => (r || wrap).querySelector(s),
        qsa: (s, r) => Array.from((r || wrap).querySelectorAll(s)),
        esc: s => String(s == null ? '' : s).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c])),
        currentTheme: () => THEME,
        isNightTheme: () => ['night','cyber','tavern'].indexOf(THEME) >= 0,
        canvasThemePalette: () => paletteFor(THEME, wrap),
        choiceForState(game, state) {
            const list = GAME_CHOICES[game] || [];
            let remembered = '';
            const ck = game === 'game2048' ? '2048' : game;
            try { remembered = localStorage.getItem('st_minigame_choice_' + ck) || ''; } catch (e) { }
            let id = (state && (state.choice || state.difficulty)) || remembered || (list[0] && list[0].id);
            if (game === 'uyangle' && id === 'hard') id = 'endless';
            if (game === 'linklink' && state && !state.choice && !state.difficulty && state.level) id = 'hard';
            return list.find(x => x.id === id) || list[0] || { id: 'normal', title: '普通', sub: '', multiplier: 1 };
        },
        choiceSavePatch(game, choice) { return { choice: choice.id, difficulty: choice.id }; },
        scoreWithChoice(game, rawScore, stateOrChoice) {
            const choice = stateOrChoice && stateOrChoice.multiplier ? stateOrChoice : api.choiceForState(game, stateOrChoice || {});
            return Math.max(0, Math.round((Number(rawScore) || 0) * Number(choice.multiplier || 1)));
        },
        DEFAULT_LINES,
        SCRIPT_ID: 'wanbanXiaowu',
        currentGame: gameId,
        scores: (function () {
            const fn = function () { const o = {}; Object.keys(GAME_TITLES).forEach(k => { o[k] = readBest(k); }); return o; };
            return fn;
        })(),
        GAME_ICON_BASE: new URL('../assets/game-icons/', import.meta.url).href,
        gameCardIcon: filename => new URL('../assets/game-icons/', import.meta.url).href + filename,
        shuffleArray(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; },
        isMobileHost() { return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints || 0) > 1; },
        cloneCheatState: o => JSON.parse(JSON.stringify(o || {})),
        setScore(game, score) {
            game = GAME_ID_ALIAS[game] || game;
            const val = Math.max(0, Math.round(Number(score) || 0));
            const el = wrap.querySelector('#wb-score');
            if (el) el.textContent = '本局：' + val;
            const best = readBest(game);
            if (val > best) {
                try { localStorage.setItem(bestKey(game), String(val)); } catch (e) { }
                const h = wrap.querySelector('#wb-high');
                if (h) h.textContent = '最高：' + val;
                window.saveMinigameScore && window.saveMinigameScore(game, val);
            }
            return val;
        },
        saveProgress(game, state) {
            latest = state;
            const id = GAME_ID_ALIAS[game] || game;
            // 断点存档：写 IndexedDB（容量大），localStorage 只做兜底。
            // 不依赖 window.triggerMinigameSave —— 那个全局入口在装着旧版合集时会被覆盖成空函数。
            writeChain = writeChain.then(() => saveState(id, state)).catch(() => { });
        },
        registerLegacyGameSave(game, fn) {
            registerSave(fn);
            const wrapped = fn;
            wrapped.setLifecycle = () => { };
            wrapped.isActive = () => !over && !destroyed;
            return wrapped;
        },
        speak() { },
        toast() { },
        afterNextPaint(cb) { requestAnimationFrame(() => setTimeout(cb, 0)); },
        modalMaskClass() { return 'wb-modal-mask wb-' + THEME; },
        appendModalMask(mask) {
            if (!mask) return mask;
            const rawRemove = mask.remove.bind(mask);
            mask.remove = function () { rawRemove(); };
            (box || wrap).appendChild(mask);
            return mask;
        },
        showConfirm(title, message, onConfirm, onCancel) {
            const old = wrap.querySelector('#wb-confirm-mask'); if (old) old.remove();
            const mask = document.createElement('div');
            mask.className = api.modalMaskClass();
            mask.id = 'wb-confirm-mask';
            mask.innerHTML = '<div class="wb-modal"><div class="wb-modal-title">' + api.esc(title) + '</div><div style="margin-bottom:14px;line-height:1.7;">' + api.esc(message) + '</div><div class="wb-actions"><button class="wb-btn primary" id="wb-confirm-ok">确定</button><button class="wb-btn" id="wb-confirm-cancel">取消</button></div></div>';
            api.appendModalMask(mask);
            mask.querySelector('#wb-confirm-ok').onclick = () => { mask.remove(); onConfirm && onConfirm(); };
            mask.querySelector('#wb-confirm-cancel').onclick = () => { mask.remove(); if (onCancel) onCancel(); };
        },
        formatDuration(ms) { const sec = Math.max(0, Math.round((ms || 0) / 1000)); const m = Math.floor(sec / 60), s = sec % 60; return (m ? m + '分' : '') + s + '秒'; },
        loadJSON(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } },
        saveJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { } },
        safeObject(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; },
        currentGameDurationMs() { return Math.max(0, Date.now() - startedAt); },
        patchElementHTML(el, html) { if (el) el.innerHTML = html; },
        scheduleFitGameSurface() { },
        showGameOver(game, titleText, msg, buttons, payload) {
            over = true;
            const mask = document.createElement('div');
            mask.className = 'wb-game-over-mask';
            mask.innerHTML = '<div class="wb-game-over-card"><b>' + (titleText || '游戏结束') + '</b><p>' + (msg || '') + '</p><button class="primary" data-act="again" type="button">再来一局</button></div>';
            box.appendChild(mask);
            mask.querySelector('[data-act="again"]').onclick = () => {
                mask.remove();
                over = false;
                // 有选择模式的游戏：回到“选择模式”页重新挑难度；没有的照旧就地重开
                if (typeof host.againHook === 'function') {
                    try { host.againHook(); return; } catch (e) { }
                }
                host.restart && host.restart();
            };
        },
        addSwipe(el, cb) {
            if (!el) return;
            let sx = 0, sy = 0, active = false;
            const down = e => { const t = (e.touches && e.touches[0]) || e; sx = t.clientX; sy = t.clientY; active = true; };
            const up = e => {
                if (!active) return; active = false;
                const t = (e.changedTouches && e.changedTouches[0]) || e;
                const dx = t.clientX - sx, dy = t.clientY - sy;
                if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
                cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
            };
            el.addEventListener('pointerdown', down);
            el.addEventListener('pointerup', up);
            el.addEventListener('pointercancel', () => { active = false; });
        },
        addTapDirection(el, enabledFn, cb, opts) {
            if (!el) return;
            el.addEventListener('pointerdown', e => {
                if (enabledFn && !enabledFn()) return;
                const r = el.getBoundingClientRect();
                const x = e.clientX - r.left, y = e.clientY - r.top;
                const horizontal = Math.abs(x - r.width / 2) > Math.abs(y - r.height / 2);
                cb(horizontal ? (x > r.width / 2 ? 'right' : 'left') : (y > r.height / 2 ? 'down' : 'up'));
            });
        },
        nextControlMode(cur, list) {
            const i = list.indexOf(cur);
            return list[(i + 1) % list.length];
        },
        controlModeLabel(mode) { return ({ keys: '按键', swipe: '滑动', tap: '点按' })[mode] || mode; },
        trackedTimeout(fn, ms) { const id = setTimeout(() => { timers.delete(id); if (!destroyed) fn(); }, ms); timers.add(id); return id; },
        trackedInterval(fn, ms) { const id = setInterval(() => { if (!destroyed) fn(); }, ms); intervals.add(id); return id; },
        trackedRaf(fn) { const id = requestAnimationFrame(t => { rafs.delete(id); if (!destroyed) fn(t); }); rafs.add(id); return id; }
    };
    api.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    host.api = api;
    host.box = box;

    host.destroy = function () {
        destroyed = true;
        timers.forEach(clearTimeout); intervals.forEach(clearInterval); rafs.forEach(cancelAnimationFrame);
        timers.clear(); intervals.clear(); rafs.clear();
        docHandlers.forEach((h, type) => doc.removeEventListener(type, h));
        winHandlers.forEach((h, type) => win.removeEventListener(type, h));
        docHandlers.clear(); winHandlers.clear();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        if (container && container.jquery) container.empty();
        else if (root) root.innerHTML = '';
    };
    host.restart = null;
    wrap.querySelector('#wb-restart').onclick = () => {
        try { window.triggerMinigameSave && window.triggerMinigameSave(gameId); } catch (e) { }
        markRestartCleared(gameId);
        host.restart && host.restart();
    };
    return host;
}