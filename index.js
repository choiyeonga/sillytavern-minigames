jQuery(async () => {
    const html = `
    <div id="mg-open-btn" style="position:fixed !important; top: 50% !important; left: 10px !important; transform: translateY(-50%) !important; width: 50px !important; height: 50px !important; border: 2px dashed rgba(255,255,255,0.7) !important; background-color: transparent !important; border-radius: 50% !important; display: flex !important; justify-content: center !important; align-items: center !important; font-size: 24px !important; box-shadow: 0 4px 10px rgba(0,0,0,0.3) !important; cursor: pointer !important; z-index: 2147483647 !important; text-shadow: 0px 2px 4px rgba(0,0,0,0.8) !important; touch-action: none;">🕹️</div>
    
    <div id="minigames-app">
        <div class="mg-header">
            <span class="mg-title">✨ 游戏大厅 ✨</span>
            <div style="display:flex; gap:15px; align-items:center;">
                <span id="mg-theme-btn" style="cursor:pointer; font-size:20px;" title="切换主题">🎨</span>
                <span class="mg-close" id="mg-close-btn">✖</span>
            </div>
        </div>
        <div id="mg-menu"></div>
        <div id="mg-play-area">
            <button class="mg-back-btn" id="mg-back-btn">⬅ 返回</button>
            <div id="mg-game-container"></div>
        </div>
    </div>`;
    
    if ($('#mg-open-btn').length === 0) $('body').append(html);

    // === 悬浮球拖拽 ===
    const $btn = $('#mg-open-btn');
    let isDragging = false, hasMoved = false, startX, startY, initialLeft, initialTop;
    const savedPos = localStorage.getItem('st_minigames_btn_pos');
    if (savedPos) {
        try {
            const pos = JSON.parse(savedPos);
            $btn.css({ left: pos.left + 'px', top: pos.top + 'px', transform: 'none' });
        } catch(e) {}
    }

    $btn[0].addEventListener('pointerdown', function(e) {
        isDragging = true; hasMoved = false;
        startX = e.clientX; startY = e.clientY;
        let rect = this.getBoundingClientRect();
        initialLeft = rect.left; initialTop = rect.top;
        this.style.transform = 'none'; this.style.left = initialLeft + 'px'; this.style.top = initialTop + 'px';
        this.setPointerCapture(e.pointerId);
    });
    $btn[0].addEventListener('pointermove', function(e) {
        if (!isDragging) return;
        e.preventDefault(); 
        let dx = e.clientX - startX, dy = e.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) hasMoved = true;
        let newLeft = Math.max(0, Math.min(initialLeft + dx, window.innerWidth - this.offsetWidth));
        let newTop = Math.max(0, Math.min(initialTop + dy, window.innerHeight - this.offsetHeight));
        this.style.left = newLeft + 'px'; this.style.top = newTop + 'px';
    });
    $btn[0].addEventListener('pointerup', function() {
        if (!isDragging) return; isDragging = false;
        let rect = this.getBoundingClientRect();
        localStorage.setItem('st_minigames_btn_pos', JSON.stringify({ left: rect.left, top: rect.top }));
    });

    $btn.off('click').on('click', function() {
        if (hasMoved) return; 
        $('#minigames-app').css('display', 'block'); 
        $(this).hide(); 
        renderMenu();
    });

    // === 主题切换 ===
    const themes = ['theme-dark', 'theme-light', 'theme-sakura', 'theme-cyber'];
    let currentThemeIndex = 0;
    const savedTheme = localStorage.getItem('st_minigames_theme');
    if (savedTheme && themes.includes(savedTheme)) {
        currentThemeIndex = themes.indexOf(savedTheme);
        $('#minigames-app').attr('data-theme', savedTheme);
    } else {
        $('#minigames-app').attr('data-theme', themes[0]);
    }

    $('#mg-theme-btn').off('click').on('click', function(e) {
        e.stopPropagation(); 
        currentThemeIndex = (currentThemeIndex + 1) % themes.length;
        const newTheme = themes[currentThemeIndex];
        $('#minigames-app').attr('data-theme', newTheme);
        localStorage.setItem('st_minigames_theme', newTheme);
    });

    // === 退出与返回（加装防弹衣，绝不卡死） ===
    let currentGameId = null;
    let activeSaveCallback = null;

    function goBackToMenu() {
        // 强行清理当前游戏
        try {
            if (currentGameId && window.triggerMinigameSave) window.triggerMinigameSave(currentGameId);
        } catch(e) { console.warn("保存出错", e); } // 就算游戏保存代码炸了，也不影响下面返回
        
        currentGameId = null;
        activeSaveCallback = null;
        
        // 强行隐藏游玩区，清空内容
        $('#mg-play-area').css('display', 'none');
        $('#mg-game-container').empty();
        
        // 强行显示菜单
        $('#mg-menu').css('display', 'grid');
        renderMenu();
    }

    $('#mg-back-btn').off('click').on('click', goBackToMenu);

    $('#mg-close-btn').off('click').on('click', () => {
        try {
            if (currentGameId && window.triggerMinigameSave) window.triggerMinigameSave(currentGameId);
        } catch(e) { console.warn("保存出错", e); }
        
        currentGameId = null;
        activeSaveCallback = null;
        $('#minigames-app').css('display', 'none');
        $('#mg-open-btn').show();
    });

    const games = [
        { id: '2048', name: '2048', icon: '🔢' },
        { id: 'minesweeper', name: '扫雷', icon: '💣' },
        { id: 'screw', name: '拧螺丝', icon: '🔩' },
        { id: 'uyangle', name: 'U了个U', icon: '🀄' },
        { id: 'popstar', name: '消灭星星', icon: '⭐' },
        { id: 'paopao', name: '泡泡龙', icon: '🫧' },
        { id: 'turkey', name: '土耳其方块', icon: '🧱' },
        { id: 'linklink', name: '连连看', icon: '🔗' },
        { id: 'sudoku', name: '数独', icon: '9' },
        { id: 'flappybird', name: '像素小鸟', icon: '🐦' },
        { id: 'snake', name: '贪吃蛇', icon: '🐍' },
        { id: 'match3', name: '三消', icon: '💎' },
        { id: 'watersort', name: '倒水', icon: '🧪' },
        { id: 'spider', name: '蜘蛛纸牌', icon: '🕷️' },
        { id: 'watermelon', name: '合成大西瓜', icon: '🍉' }
    ];

    function renderMenu() {
        let menuHtml = '';
        games.forEach(game => {
            const best = localStorage.getItem('st_minigames_best_' + game.id);
            const bestHtml = best ? `<div style="font-size:10px; color:#f9e2af; background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:10px; margin-top:5px;">最高: ${best}</div>` : '';
            const hasSave = localStorage.getItem('st_minigame_save_' + game.id) ? `<div style="font-size:10px; color:#a6e3a1; background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:10px; margin-top:2px;">继续游戏</div>` : '';
            
            menuHtml += `
            <div class="mg-game-card" data-id="${game.id}">
                <div class="mg-game-icon">${game.icon}</div>
                <div class="mg-game-name">${game.name}</div>
                ${bestHtml}
                ${hasSave}
            </div>`;
        });
        $('#mg-menu').html(menuHtml);
        
        $('.mg-game-card').off('click').on('click', function() {
            currentGameId = $(this).data('id');
            $('#mg-menu').css('display', 'none');
            $('#mg-play-area').css('display', 'block');
            loadGame(currentGameId);
        });
    }
    renderMenu();

    async function loadGame(gameId) {
        const container = $('#mg-game-container');
        container.empty(); 
        container.html('<h2 style="color:var(--accent); text-align:center; margin-top:20px;">加载中...</h2>');
        
        let savedState = null;
        const saveStr = localStorage.getItem('st_minigame_save_' + gameId);
        if (saveStr) {
            try { savedState = JSON.parse(saveStr); } catch(e){}
        }

        try {
            const module = await import(`./games/game-${gameId}.js`);
            if (module && typeof module.init === 'function') {
                container.empty(); 
                activeSaveCallback = null;
                window.registerMinigameSave = (cb) => { activeSaveCallback = cb; };
                module.init(container, savedState); 
            } else { throw new Error("文件存在，但没有导出 init 函数"); }
        } catch (error) {
            console.error(`[小游戏] 加载 ${gameId} 失败:`, error);
            container.html(`
                <div style="text-align: center; color: var(--btn-close); padding: 20px;">
                    <h2>🚧 加载出错 🚧</h2>
                    <p style="font-size: 12px; margin-top: 10px; background: var(--bg-card); padding: 10px; border-radius: 5px; text-align: left; word-break: break-all; color: var(--text-main);">
                        ${error.message || error}
                    </p>
                </div>
            `);
        }
    }

    window.triggerMinigameSave = function(gameId) {
        if (activeSaveCallback) {
            const state = activeSaveCallback();
            if (state) {
                localStorage.setItem('st_minigame_save_' + gameId, JSON.stringify(state));
            } else {
                localStorage.removeItem('st_minigame_save_' + gameId);
            }
        }
    };

    window.saveMinigameScore = function(gameId, score) {
        if (!score || isNaN(score)) return;
        const bestKey = 'st_minigames_best_' + gameId;
        const currentBest = parseInt(localStorage.getItem(bestKey) || '0', 10);
        if (score > currentBest) localStorage.setItem(bestKey, score);
    };
});
