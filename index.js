jQuery(async () => {
    const html = `
    <div id="mg-open-btn" style="position:fixed !important; top: 50% !important; left: 10px !important; transform: translateY(-50%) !important; width: 50px !important; height: 50px !important; border: 2px dashed rgba(255,255,255,0.7) !important; background-color: transparent !important; border-radius: 50% !important; display: flex !important; justify-content: center !important; align-items: center !important; font-size: 24px !important; box-shadow: 0 4px 10px rgba(0,0,0,0.3) !important; cursor: pointer !important; z-index: 2147483647 !important; text-shadow: 0px 2px 4px rgba(0,0,0,0.8) !important; touch-action: none;">🕹️</div>
    
    <div id="minigames-app">
        <div class="mg-header">
            <span class="mg-title">✨ 游戏大厅 ✨</span>
            <span class="mg-close" id="mg-close-btn">✖</span>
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

    // === 退出保存逻辑 ===
    let currentGameId = null;
    let activeSaveCallback = null;

    $('#mg-close-btn, #mg-back-btn').off('click').on('click', () => {
        // 如果游戏支持保存，退出时自动触发保存
        if (currentGameId && window.triggerMinigameSave) {
            window.triggerMinigameSave(currentGameId);
        }
        // 清空当前游戏标识
        currentGameId = null;
        activeSaveCallback = null;

        if ($(this).attr('id') === 'mg-back-btn') {
            $('#mg-play-area').css('display', 'none');
            $('#mg-menu').css('display', 'block');
            $('#mg-game-container').empty();
            renderMenu();
        } else {
            $('#minigames-app').css('display', 'none');
            $('#mg-open-btn').show();
        }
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
            // 检查是否有断点续玩的存档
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
        container.html('<h2 style="color:#89b4fa; text-align:center; margin-top:20px;">加载中...</h2>');
        
        // 尝试读取存档
        let savedState = null;
        const saveStr = localStorage.getItem('st_minigame_save_' + gameId);
        if (saveStr) {
            try { savedState = JSON.parse(saveStr); } catch(e){}
        }

        try {
            const module = await import(`./games/game-${gameId}.js`);
            if (module && typeof module.init === 'function') {
                container.empty(); 
                
                // 暴露保存接口给游戏内部
                activeSaveCallback = null;
                window.registerMinigameSave = (cb) => { activeSaveCallback = cb; };
                
                // 核心：把 savedState 传给游戏。
                // 老游戏（如现在的2048）不会写第二个参数，所以它不会崩溃，只是接收不到数据，会从头开始。
                module.init(container, savedState); 
            } else { throw new Error("未找到 init"); }
        } catch (error) {
            container.html(`<div style="text-align: center; color: #a6adc8; padding: 20px;"><h2>🚧 开发中 🚧</h2></div>`);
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
