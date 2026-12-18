import { hasSave as hasSavedState, loadSave, clearSave, refreshSaveIndex, probeStorageAsync, stateHasProgress } from './lib/wb-store.js?v=2.4.19';

jQuery(async () => {
    // 存储可能被环境禁掉/写满：所有直读直写都走安全包一层，别让一条异常把整个大厅带崩
    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
    const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { } };
    // 定义全局的保存机制，确保不会报错
    window.registerMinigameSave = function(cb) {
        window._activeSaveCallback = cb;
    };
    window.triggerMinigameSave = function(gameId) {
        if (!window._activeSaveCallback) return;
        try {
            const state = window._activeSaveCallback();
            if (state) lsSet('st_minigame_save_' + gameId, JSON.stringify(state));
            else lsDel('st_minigame_save_' + gameId);
        } catch(e) {}
    };
    // 同一份逻辑再挂一个不重名的入口，防止旧版合集/别的扩展把上面那个名字覆盖成空函数
    window.stMinigamesTriggerSave = window.triggerMinigameSave;
    window.saveMinigameScore = function(gameId, score) {
        if (!score || isNaN(score)) return;
        const bestKey = 'st_minigames_best_' + gameId;
        const currentBest = parseInt(lsGet(bestKey) || '0', 10);
        if (score > currentBest) lsSet(bestKey, score);
    };

    const html = `
    <div id="mg-open-btn" style="position:fixed !important; top: 50% !important; left: 10px !important; transform: translateY(-50%) !important; width: 50px !important; height: 50px !important; border: 2px dashed rgba(255,255,255,0.7) !important; background-color: transparent !important; border-radius: 50% !important; display: flex !important; justify-content: center !important; align-items: center !important; font-size: 24px !important; box-shadow: 0 4px 10px rgba(0,0,0,0.3) !important; cursor: pointer !important; z-index: 2147483647 !important; text-shadow: 0px 2px 4px rgba(0,0,0,0.8) !important; touch-action: none;">🕹️</div>
    
    <div id="minigames-app" style="position:fixed !important; top:0 !important; left:0 !important; width:100vw !important; height:100vh !important; background-color:var(--bg-main, #1e1e2e) !important; z-index:2147483640 !important; display:none; font-family:sans-serif;">
        <div class="mg-header" style="position:absolute; top:0; left:0; right:0; height:50px; display:flex; justify-content:space-between; align-items:center; padding:0 15px; background-color:var(--bg-header, #313244); border-bottom:2px solid #45475a; box-sizing:border-box; z-index:100;">
            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                <button id="mg-back-btn" style="display:none; padding:5px 10px; border-radius:8px; border:none; background:rgba(243,139,168,.95); color:#fff; font-size:13px; font-weight:bold; line-height:1; cursor:pointer; white-space:nowrap;">⬅ 返回</button>
                <span style="font-size: 15px; font-weight: bold; color: var(--accent, #89b4fa); white-space:nowrap;">✨ 游戏大厅 <span id="mg-ver" style="font-size:11px; opacity:.6; font-weight:normal;">v2.4.19</span> ✨</span>
            </div>
            <div style="display:flex; gap:15px; align-items:center;">
                <span id="mg-theme-btn" style="cursor:pointer; font-size:20px;" title="切换日间/夜间">🌙</span>
                <span class="mg-close" id="mg-close-btn" style="cursor: pointer; font-size: 22px; color: var(--btn-close, #f38ba8);">✖</span>
            </div>
        </div>
        <div id="mg-menu"></div>
        <div id="mg-play-area" style="position:absolute; top:50px; left:0; right:0; bottom:0; display:none; background-color:var(--bg-play, #1e1e2e); overflow:hidden; box-sizing:border-box; z-index:1;">
            
            <div id="mg-game-container" style="width:100%; height:100%; padding:8px; box-sizing:border-box; display:block; overflow:hidden;"></div>
        </div>
    </div>`;
    
    if ($('#mg-open-btn').length === 0) $('body').append(html);

    // 悬浮球拖拽
    const $btn = $('#mg-open-btn');
    let isDragging = false, hasMoved = false, startX, startY, initialLeft, initialTop;
    const savedPos = lsGet('st_minigames_btn_pos');
    if (savedPos) { try { const pos = JSON.parse(savedPos); $btn.css({ left: pos.left + 'px', top: pos.top + 'px', transform: 'none' }); } catch(e) {} }

    $btn[0].addEventListener('pointerdown', function(e) {
        isDragging = true; hasMoved = false; startX = e.clientX; startY = e.clientY;
        let rect = this.getBoundingClientRect(); initialLeft = rect.left; initialTop = rect.top;
        this.style.transform = 'none'; this.style.left = initialLeft + 'px'; this.style.top = initialTop + 'px';
        this.setPointerCapture(e.pointerId);
    });
    $btn[0].addEventListener('pointermove', function(e) {
        if (!isDragging) return;
        e.preventDefault(); let dx = e.clientX - startX, dy = e.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) hasMoved = true;
        let newLeft = Math.max(0, Math.min(initialLeft + dx, window.innerWidth - this.offsetWidth));
        let newTop = Math.max(0, Math.min(initialTop + dy, window.innerHeight - this.offsetHeight));
        this.style.left = newLeft + 'px'; this.style.top = newTop + 'px';
    });
    $btn[0].addEventListener('pointerup', function() {
        if (!isDragging) return; isDragging = false;
        let rect = this.getBoundingClientRect();
        lsSet('st_minigames_btn_pos', JSON.stringify({ left: rect.left, top: rect.top }));
    });

    const fitViewport = () => {
        const vv = window.visualViewport;
        const h = Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight);
        const top = Math.round((vv && vv.offsetTop) || 0);
        const app = document.getElementById('minigames-app');
        if (!app) return;
        app.style.setProperty('height', h + 'px', 'important');
        app.style.setProperty('top', top + 'px', 'important');
    };
    fitViewport();
    window.addEventListener('resize', fitViewport);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', fitViewport);
        window.visualViewport.addEventListener('scroll', fitViewport);
    }

    $btn.off('click').on('click', function() {
        if (hasMoved) return;
        fitViewport();
        $('#minigames-app').css('display', 'block'); $(this).hide();
        $('#mg-play-area').css('display', 'none'); $('#mg-back-btn').hide();
        applyThemeIcon();
        $('#mg-menu').css('display', 'grid');
        refreshHall();
    });

    let activeHost = null;
    // 内存兜底存档：即使这个环境的 localStorage / IndexedDB 都被禁用，
    // 只要页面没刷新，"继续游戏"也能接着上一局（存不进磁盘时至少别丢当前会话）
    const memorySaves = new Map();

    function cleanUpGame() {
        // 退出前先把当前局面抓进内存，磁盘写不进去时也能续上
        try {
            if (currentGameId) {
                let snap = null;
                if (activeHost && typeof activeHost.snapshot === 'function') snap = activeHost.snapshot();
                if (!snap && typeof window._activeSaveCallback === 'function') { try { snap = window._activeSaveCallback(); } catch (e) { } }
                if (snap && stateHasProgress(snap)) memorySaves.set(String(currentGameId), snap);
            }
        } catch (e) { }
        try { if (currentGameId) (window.stMinigamesTriggerSave || window.triggerMinigameSave)(currentGameId); } catch(e) {}
        // 只销毁当前游戏自己的定时器/监听：以前这里 clearInterval(1..9999) 会把整个酒馆页面的定时器一起清掉
        try { if (activeHost && typeof activeHost.destroy === 'function') activeHost.destroy(); } catch(e) {}
        activeHost = null;
        currentGameId = null;
        $('#mg-game-container').empty();
    }

    // 主题：原版 7 套（日间/夜间/单色/街机/春日/赛博/酒馆），存在本地
    const THEMES = [
        { id: 'day', icon: '🌙', name: '日间', bg: '#fff7fa', header: '#f6dbe4', card: '#ffffff', text: '#4a3540', sub: '#a3868f', border: '#f0cdd8', accent: '#d07e9b', accent2: '#5f8fb0' },
        { id: 'night', icon: '☀️', name: '夜间', bg: '#11121d', header: '#1b1c2a', card: '#242538', text: '#e8e4f2', sub: '#8d88a3', border: '#3a3b52', accent: '#89b4fa', accent2: '#f38ba8' },
        { id: 'mono', icon: '◐', name: '单色', bg: '#f2f2f2', header: '#e2e2e2', card: '#ffffff', text: '#151515', sub: '#6a6a6a', border: '#d2d2d2', accent: '#3a3a3a', accent2: '#7a7a7a' },
        { id: 'arcade', icon: '👾', name: '街机', bg: '#F3FAFF', header: '#DCEFFF', card: '#FFFFFF', text: '#28435A', sub: '#6F8EA3', border: '#B8DCEF', accent: '#4a9bd1', accent2: '#f2955c' },
        { id: 'spring', icon: '🌿', name: '春日', bg: '#EAF6D4', header: '#DDEBC0', card: '#F8F3E2', text: '#4C3B2A', sub: '#7A6752', border: '#C7D8A6', accent: '#6FA85A', accent2: '#D97B54' },
        { id: 'cyber', icon: '⚡', name: '赛博', bg: '#0D1512', header: '#16211C', card: '#1D2A24', text: '#F6F5DE', sub: '#8FA396', border: '#33463C', accent: '#19D3C5', accent2: '#F1E85B' },
        { id: 'tavern', icon: '🎴', name: '酒馆', bg: '', header: '', card: '', text: '', sub: '', border: '', accent: '', accent2: '' }
    ];
    const themeOf = () => {
        const t = lsGet('st_minigames_theme');
        return THEMES.find(x => x.id === t) || THEMES[0];
    };
    let themeTipEl = null;
    const showThemeTip = (name) => {
        if (!themeTipEl) {
            themeTipEl = $('<div id="mg-theme-tip" style="position:fixed; left:50%; top:58px; transform:translateX(-50%); padding:6px 14px; border-radius:20px; background:rgba(0,0,0,.72); color:#fff; font-size:13px; z-index:2147483646; pointer-events:none; transition:opacity .2s;"></div>').appendTo('body');
        }
        themeTipEl.text(name).css('opacity', 1);
        clearTimeout(themeTipEl.data('t'));
        themeTipEl.data('t', setTimeout(() => themeTipEl.css('opacity', 0), 900));
    };
    const applyThemeVars = (t) => {
        const app = document.getElementById('minigames-app');
        if (!app) return;
        const map = {
            '--ms-bg': t.bg || '#fff7fa',
            '--ms-header': t.header || '#f6dbe4',
            '--ms-card': t.card || '#ffffff',
            '--ms-text': t.text || '#4a3540',
            '--ms-sub': t.sub || '#a3868f',
            '--ms-border': t.border || '#f0cdd8',
            '--ms-accent': t.accent || '#d07e9b',
            '--ms-accent2': t.accent2 || '#5f8fb0'
        };
        Object.keys(map).forEach(k => { if (map[k]) app.style.setProperty(k, map[k]); });
    };
    const applyThemeIcon = () => {
        const t = themeOf();
        applyThemeVars(t);
        $('#mg-theme-btn').text(THEMES[(THEMES.indexOf(t) + 1) % THEMES.length].icon);
        $('#mg-theme-btn').attr('title', '当前主题：' + t.name + '（点击切换）');
        if (t.bg) {
            document.getElementById('minigames-app').style.setProperty('background-color', t.bg, 'important');
            $('#mg-menu, #mg-play-area').css('background-color', t.bg);
            $('.mg-header').css('background-color', t.header).css('border-bottom-color', t.border);
            $('#mg-open-btn').css('color', '#fff');
        } else {
            document.getElementById('minigames-app').style.removeProperty('background-color');
            $('#mg-menu, #mg-play-area').css('background-color', '');
            $('.mg-header').css('background-color', '').css('border-bottom-color', '');
        }
    };
    applyThemeIcon();
    $('#mg-theme-btn').off('click').on('click', () => {
        const cur0 = themeOf();
        const next = THEMES[(THEMES.indexOf(cur0) + 1) % THEMES.length];
        lsSet('st_minigames_theme', next.id);
        applyThemeIcon();
        showThemeTip(next.name);
        renderMenu();
        import('./lib/wb-host.js?v=2.4.19').then(m => { try { m.retheme && m.retheme(next.id); } catch (e) {} }).catch(() => {});
    });

    $('#mg-back-btn').off('click').on('click', () => {
        cleanUpGame(); $('#mg-play-area').css('display', 'none'); $('#mg-back-btn').hide();
        $('#mg-menu').css('display', 'grid'); refreshHall();
    });

    $('#mg-close-btn').off('click').on('click', () => {
        cleanUpGame();
        $('#mg-game-container').empty();
        $('#mg-play-area').css('display', 'none'); $('#mg-back-btn').hide();
        $('#mg-menu').css('display', 'grid');
        $('#minigames-app').css('display', 'none'); $('#mg-open-btn').show();
    });

    const CHOICES = {
        screw: [
            { id: 'normal', title: '普通模式', sub: '可通关的正常关卡' },
            { id: 'endless', title: '无尽模式', sub: '一直玩就会一直爽！' }
        ],
        popstar: [
            { id: 'easy', title: '简单模式', sub: '我想爽玩消消乐' },
            { id: 'hard', title: '困难模式', sub: '我想要步数限制' }
        ],
        linklink: [
            { id: 'easy', title: '简单模式', sub: '无时间限制，可以随意通关' },
            { id: 'hard', title: '困难模式', sub: '有时间限制，挑战更高分' }
        ],
        spider: [
            { id: 'easy', title: '简单', sub: '单花色，全部黑桃' },
            { id: 'hard', title: '困难', sub: '双花色，黑桃与红桃' }
        ],
        uyangle: [
            { id: 'easy', title: '普通模式', sub: '可通关的正常关卡' },
            { id: 'endless', title: '无尽模式', sub: '一直玩就会一直爽！' }
        ],
        '2048': [
            { id: 'normal', title: '正常版', sub: '4×4，标准计分' },
            { id: 'fun', title: '爽玩版', sub: '6×6，更容易，分数减半' }
        ]
    };

    const games = [
        { id: 'snake', name: '贪吃蛇', icon: '🐍' }, { id: '2048', name: '2048', icon: '🔢' },
        { id: 'uyangle', name: 'U了个U', icon: '🀄' }, { id: 'screw', name: '拧螺丝', icon: '🔩' },
        { id: 'popstar', name: '消灭星星', icon: '⭐' }, { id: 'paopao', name: '泡泡龙', icon: '🫧' },
        { id: '1010', name: '1010!', icon: '🧩' }, { id: 'turkey', name: '土耳其方块', icon: '🧱' },
        { id: 'spider', name: '无尽蜘蛛纸牌', icon: '🕷️' }, { id: 'linklink', name: '连连看', icon: '🔗' },
        { id: 'minesweeper', name: '扫雷', icon: '💣' },
        { id: 'watersort', name: '倒瓶子', icon: '🧪' },
        { id: 'flappybird', name: '像素鸟', icon: '🐤' }
    ];

    function renderMenu() {
        applyThemeIcon();
        let menuHtml = '';
        games.forEach(game => {
            const best = lsGet('st_minigames_best_' + game.id);
            const bestHtml = best ? `<div style="font-size:10px; color:#f9e2af; background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:10px; margin-top:5px;">最高: ${best}</div>` : '';
            const hasSave = (meaningfulSaves.has(game.id) || memorySaves.has(game.id)) ? `<div class="mg-save-badge" style="font-size:10px; color:#a6e3a1; background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:10px; margin-top:2px;">继续游戏</div>` : '';
            
            const th = themeOf();
            const cardBg = th.card || 'var(--bg-card, #45475a)';
            const cardFg = th.text || 'var(--text-main, #cdd6f4)';
            const cardBd = th.border || 'transparent';
            menuHtml += `<div class="mg-game-card" data-id="${game.id}" style="background-color:${cardBg}; border:1px solid ${cardBd}; border-radius:10px; display:flex; flex-direction:column; justify-content:center; align-items:center; padding:16px 8px; cursor:pointer; height:auto; min-height:108px; box-sizing:border-box;"><div style="font-size:34px; margin-bottom:8px;">${game.icon}</div><div style="font-size:13px; font-weight:bold; text-align:center; color:${cardFg};">${game.name}</div>${bestHtml}${hasSave}</div>`;
        });
        if (!storageOk) menuHtml += '<div style="grid-column:1/-1;font-size:11px;opacity:.8;text-align:center;padding:6px 4px;">⚠ 当前环境禁止本地存储，进度无法保存</div>';
        $('#mg-menu').html(menuHtml);
        
        $('#mg-menu').off('click', '.mg-game-card').on('click', '.mg-game-card', function() {
            cleanUpGame(); currentGameId = String($(this).data('id') || '');
            $('#mg-menu').css('display', 'none'); $('#mg-play-area').css('display', 'block');
            $('#mg-back-btn').css('display', 'block');
            const list = CHOICES[currentGameId];
            const hasSave = meaningfulSaves.has(currentGameId) || memorySaves.has(currentGameId);
            if (list && !hasSave) { showChoice(currentGameId, list, null); }
            else { loadGame(currentGameId); }
        });
    }
    let currentGameId = null;
    // 兜底：不管游戏模块里的宿主是不是被浏览器缓存成了旧版，
    // “再来一局”在有难度选择的游戏上都要回到选择模式页（捕获阶段先拦下点击）。
    (function bindAgainFallback() {
        const cont = document.getElementById('mg-game-container');
        if (!cont || cont.__mgAgainBound) return;
        cont.__mgAgainBound = true;
        cont.addEventListener('click', function (ev) {
            const t = ev.target;
            const btn = t && t.closest ? t.closest('[data-act="again"]') : null;
            if (!btn) return;
            const id = currentGameId;
            if (!id || !CHOICES[id]) return;
            ev.preventDefault();
            ev.stopPropagation();
            try { clearSave(id); } catch (e) { }
            currentGameId = null;
            cleanUpGame();
            currentGameId = id;
            $('#mg-menu').css('display', 'none');
            $('#mg-play-area').css('display', 'block');
            $('#mg-back-btn').css('display', 'block');
            showChoice(id, CHOICES[id], null);
        }, true);
    })();
    let storageOk = true;
    // 只有真打过的存档才算"继续游戏"：空盘（刚点开就退出）不算
    let meaningfulSaves = new Set();
    async function refreshHall() {
        try { await refreshSaveIndex(); } catch (e) { }
        try { storageOk = await probeStorageAsync(); } catch (e) { storageOk = true; }
        meaningfulSaves = new Set();
        for (const g of games) {
            if (!hasSavedState(g.id)) continue;
            try {
                const st = await loadSave(g.id);
                if (st && stateHasProgress(st)) meaningfulSaves.add(g.id);
            } catch (e) { }
        }
        renderMenu();
    }
    refreshHall();

    function showChoice(gameId, list, backTo) {
        const box = $('#mg-game-container');
        const th = themeOf();
        const fg = th.text || '#cdd6f4';
        const sub = th.sub || '#8d88a3';
        const bg = th.card || 'rgba(255,255,255,.6)';
        const bd = th.border || 'rgba(127,127,127,.4)';
        box.empty().html(
            '<div class="mg-choice">' +
            '<div class="mg-choice-title" style="color:' + fg + ';">选择模式</div>' +
            list.map(function(c, i) {
                return '<button type="button" class="mg-choice-item" data-i="' + i + '" style="background:' + bg + ';border-color:' + bd + ';color:' + fg + ';">' +
                    '<b>' + c.title + '</b><span style="color:' + sub + ';">' + c.sub + '</span></button>';
            }).join('') +
            '</div>'
        );
        box.off('click', '.mg-choice-item').on('click', '.mg-choice-item', function() {
            const c = list[Number($(this).data('i'))] || list[0];
            box.off('click', '.mg-choice-item');
            try { localStorage.setItem('st_minigame_choice_' + gameId, c.id); } catch (e) { }
            memorySaves.delete(gameId);
            loadGame(gameId, { choice: c.id, difficulty: c.id });
        });
    }

    async function loadGame(gameId, overrideState) {
        gameId = String(gameId);
        const container = $('#mg-game-container');
        container.empty(); container.html('<h2 style="color:var(--accent); text-align:center; margin-top:20px;">加载中...</h2>');
        
        let savedState = null;
        if (overrideState) { savedState = overrideState; }
        else {
            try { savedState = await loadSave(gameId); } catch(e) { savedState = null; }
            // 磁盘没有（或环境禁存储）就看内存里这一局
            if (!savedState) { const mem = memorySaves.get(String(gameId)); if (mem && stateHasProgress(mem)) savedState = mem; }
        }
        // 存档没有实质进展（空盘）就当新局，顺手清掉，别让人以为"继续了却还是新开"
        if (savedState && !stateHasProgress(savedState)) { try { clearSave(gameId); } catch (e) { } savedState = null; }

        try {
            const module = await import(`./games/game-${gameId}.js?v=2.4.19`);
            if (module && typeof module.init === 'function') {
                container.empty();
                const mounted = module.init(container, savedState);
                activeHost = (mounted && typeof mounted.then === 'function') ? (await mounted) : mounted;
                activeHost = activeHost || null;
                if (activeHost) {
                    const mountedId = gameId;
                    activeHost.againHook = function () {
                        const list = CHOICES[mountedId];
                        if (!list) { activeHost && activeHost.restart && activeHost.restart(); return; }
                        // 这局已经结束，先把残留存档清掉，别让它出现在“继续游戏”里
                        try { clearSave(mountedId); } catch (e) { }
                        currentGameId = null;   // 置空，避免 cleanUpGame 又把已结束的一局写回存档
                        cleanUpGame();
                        currentGameId = mountedId;
                        $('#mg-menu').css('display', 'none');
                        $('#mg-play-area').css('display', 'block');
                        $('#mg-back-btn').css('display', 'block');
                        showChoice(mountedId, list, null);
                    };
                }
            } else { throw new Error("未导出 init"); }
        } catch (error) {
            console.error('[minigames] load fail:', gameId, error);
            container.html(`<div style="text-align:center;color:var(--btn-close);padding:20px;">
                <h2 style="margin:8px 0;">🚧 加载出错 🚧</h2>
                <p style="font-size:13px;margin:6px 0;">游戏：${gameId}</p>
                <p style="font-size:12px;background:var(--bg-card);padding:10px;border-radius:6px;word-break:break-all;color:#cdd6f4;">${(error && (error.message || error)) || ''}</p>
                <p style="font-size:12px;opacity:.75;margin-top:10px;">多半是 games/ 或 lib/ 没传全，按 F12 看 Console 里 [minigames] load fail 一行。</p>
            </div>`);
        }
    }

    // 关页面 / 切后台时也把进度落盘，避免“退出重进要重玩”
    const flushSave = () => { try { if (currentGameId) (window.stMinigamesTriggerSave || window.triggerMinigameSave)(currentGameId); } catch(e) {} };
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
});