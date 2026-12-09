jQuery(async () => {
    // 1. 注入大厅 HTML
    const html = `
    <div id="mg-open-btn">🎮</div>
    <div id="minigames-app">
        <div class="mg-header">
            <span class="mg-title">✨ 酒馆小游戏合集 ✨</span>
            <span class="mg-close" id="mg-close-btn">✖</span>
        </div>
        <div id="mg-menu"></div>
        <div id="mg-play-area">
            <button class="mg-back-btn" id="mg-back-btn">⬅ 返回大厅</button>
            <div id="mg-game-container"></div>
        </div>
    </div>`;
    $('body').append(html);

    // 2. 游戏列表配置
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

    // 4. 界面切换逻辑
    $('#mg-open-btn').on('click', () => $('#minigames-app').css('display', 'flex'));
    $('#mg-close-btn').on('click', () => $('#minigames-app').css('display', 'none'));
    
    $('#mg-back-btn').on('click', () => {
        $('#mg-play-area').css('display', 'none');
        $('#mg-menu').css('display', 'grid');
        $('#mg-game-container').empty(); // 销毁当前游戏DOM
    });

    // 5. 点击卡片加载游戏
    $('.mg-game-card').on('click', function() {
        const gameId = $(this).data('id');
        $('#mg-menu').css('display', 'none');
        $('#mg-play-area').css('display', 'flex');
        loadGame(gameId);
    });

    // 6. 动态加载调度器
    async function loadGame(gameId) {
        const container = $('#mg-game-container');
        container.empty(); 
        
        // 显示加载提示
        container.html('<h2 style="color:#89b4fa;">加载中...</h2>');

        try {
            // 尝试动态加载 games 文件夹下的游戏模块
            // 路径：./games/game-2048.js
            const module = await import(`./games/game-${gameId}.js`);
            
            // 如果游戏模块导出了 init 方法，则执行
            if (module && typeof module.init === 'function') {
                container.empty(); // 清空提示
                module.init(container); // 把容器传进去，让游戏自己渲染
            } else {
                throw new Error("该游戏未导出 init 函数");
            }
        } catch (error) {
            console.warn(`[Minigames] 游戏 ${gameId} 加载失败，可能尚未开发:`, error);
            container.html(`
                <div style="text-align: center; color: #a6adc8;">
                    <h2>🚧 正在开发中 🚧</h2>
                    <p style="font-size: 12px; margin-top: 10px;">(请在仓库中创建 games/game-${gameId}.js)</p>
                </div>
            `);
        }
    }
});