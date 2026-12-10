jQuery(async () => {
    // 清除历史坐标
    localStorage.removeItem('st_minigames_btn_pos');

    const html = `
    <!-- 悬浮球：透明底色 + 白色虚线外圈 + 🕹️ 摇杆图标 -->
    <div id="mg-open-btn" style="position:fixed !important; top: 50% !important; left: 10px !important; transform: translateY(-50%) !important; width: 50px !important; height: 50px !important; border: 2px dashed rgba(255,255,255,0.7) !important; background-color: transparent !important; border-radius: 50% !important; display: flex !important; justify-content: center !important; align-items: center !important; font-size: 24px !important; box-shadow: 0 4px 10px rgba(0,0,0,0.3) !important; cursor: pointer !important; z-index: 2147483647 !important; text-shadow: 0px 2px 4px rgba(0,0,0,0.8) !important;">🕹️</div>
    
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
    
    if ($('#mg-open-btn').length === 0) {
        $('body').append(html);
    }

    // 打开大厅
    $('#mg-open-btn').off('click').on('click', function() {
        $('#minigames-app').css('display', 'block'); 
        $(this).hide(); 
    });

    // 关闭大厅
    $('#mg-close-btn').off('click').on('click', () => {
        $('#minigames-app').css('display', 'none');
        $('#mg-open-btn').show();
    });
    
    // 返回菜单
    $('#mg-back-btn').off('click').on('click', () => {
        $('#mg-play-area').css('display', 'none');
        $('#mg-menu').css('display', 'block');
        $('#mg-game-container').empty();
    });

    // === 游戏列表 ===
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

    let menuHtml = '';
    games.forEach(game => {
        menuHtml += `
        <div class="mg-game-card" data-id="${game.id}">
            <div class="mg-game-icon">${game.icon}</div>
            <div class="mg-game-name">${game.name}</div>
        </div>`;
    });
    $('#mg-menu').html(menuHtml);

    // 点击游戏
    $('.mg-game-card').off('click').on('click', function() {
        const gameId = $(this).data('id');
        $('#mg-menu').css('display', 'none');
        $('#mg-play-area').css('display', 'block');
        loadGame(gameId);
    });

    // 动态加载
    async function loadGame(gameId) {
        const container = $('#mg-game-container');
        container.empty(); 
        container.html('<h2 style="color:#89b4fa; text-align:center; margin-top:20px;">加载中...</h2>');

        try {
            const module = await import(`./games/game-${gameId}.js`);
            if (module && typeof module.init === 'function') {
                container.empty(); 
                module.init(container); 
            } else {
                throw new Error("未找到 init");
            }
        } catch (error) {
            console.warn(`[Minigames] 游戏 ${gameId} 加载失败:`, error);
            container.html(`
                <div style="text-align: center; color: #a6adc8; padding: 20px;">
                    <h2>🚧 开发中 🚧</h2>
                </div>
            `);
        }
    }
});
