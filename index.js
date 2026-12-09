jQuery(async () => {
    console.log("[Minigames] 手机端扩展开始加载...");

    // 1. 注入大厅 HTML 和悬浮球
    const html = `
    <!-- 悬浮球移到左侧中间，防止被输入框遮挡 -->
    <div id="mg-open-btn" style="position:fixed; top:50%; left:10px; transform:translateY(-50%); width:45px; height:45px; background-color:#89b4fa; color:#11111b; border-radius:50%; display:flex; justify-content:center; align-items:center; font-size:24px; cursor:pointer; box-shadow:0 4px 15px rgba(0,0,0,0.5); z-index:999999; opacity:0.8;" title="打开游戏大厅">🎮</div>
    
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
        console.log("[Minigames] 悬浮按钮已注入。");
    }

    // 2. 游戏列表
    const games = [
        { id: '2048', name: '2048', icon: '🔢' },
        { id: 'watermelon', name: '合成大西瓜', icon: '🍉' },
        { id: 'screw', name: '拧螺丝', icon: '🔩' },
        { id: 'popstar', name: '消灭星星', icon: '⭐' },
        { id: 'bubble', name: '泡泡龙', icon: '🫧' },
        { id: 'zuma', name: '祖玛', icon: '🐸' },
        { id: 'minesweeper', name: '扫雷', icon: '💣' },
        { id: 'match', name: 'U了个U', icon: '🀄' },
        { id: 'tetris', name: '土耳其方块', icon: '🧱' },
        { id: 'flappy', name: '像素小鸟', icon: '🐦' },
        { id: 'snake', name: '贪吃蛇', icon: '🐍' },
        { id: 'link', name: '连连看', icon: '🔗' },
        { id: 'match3', name: '三消', icon: '💎' },
        { id: 'water', name: '倒水', icon: '🧪' },
        { id: 'spider', name: '蜘蛛纸牌', icon: '🕷️' }
    ];

    // 3. 渲染菜单
    let menuHtml = '';
    games.forEach(game => {
        menuHtml += `
        <div class="mg-game-card" data-id="${game.id}">
            <div class="mg-game-icon">${game.icon}</div>
            <div class="mg-game-name">${game.name}</div>
        </div>`;
    });
    $('#mg-menu').html(menuHtml);

    // 4. 界面切换
    $('#mg-open-btn').off('click').on('click', function() {
        $(this).hide(); // 打开大厅时隐藏悬浮球，防止遮挡
        $('#minigames-app').css('display', 'flex');
    });
    
    $('#mg-close-btn').off('click').on('click', () => {
        $('#minigames-app').css('display', 'none');
        $('#mg-open-btn').show(); // 关闭大厅时恢复悬浮球
    });
    
    $('#mg-back-btn').off('click').on('click', () => {
        $('#mg-play-area').css('display', 'none');
        $('#mg-menu').css('display', 'grid');
        $('#mg-game-container').empty();
    });

    // 5. 点击卡片
    $('.mg-game-card').off('click').on('click', function() {
        const gameId = $(this).data('id');
        $('#mg-menu').css('display', 'none');
        $('#mg-play-area').css('display', 'flex');
        loadGame(gameId);
    });

    // 6. 加载游戏（针对手机端做了兼容）
    async function loadGame(gameId) {
        const container = $('#mg-game-container');
        container.empty(); 
        container.html('<h2 style="color:#89b4fa; margin-top:20px;">加载中...</h2>');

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
                    <p style="font-size: 12px; margin-top: 10px;">(或者文件加载失败，请检查控制台)</p>
                </div>
            `);
        }
    }
});
