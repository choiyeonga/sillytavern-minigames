jQuery(async () => {
    console.log("[Minigames] 手机端扩展开始加载...");

    // 1. 注入 HTML
    const html = `
    <div id="mg-open-btn" style="position:fixed; top:60%; left:10px; width:50px; height:50px; background-color:#89b4fa; color:#11111b; border-radius:50%; display:flex; justify-content:center; align-items:center; font-size:24px; box-shadow:0 4px 15px rgba(0,0,0,0.5); z-index:999999; opacity:0.9;" title="打开游戏大厅">🎮</div>
    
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

    // ==========================================
    // 🎯 核心逻辑：让悬浮球可以被手指拖拽
    // ==========================================
    const $btn = $('#mg-open-btn');
    let isDragging = false;
    let hasMoved = false;
    let startX, startY, initialLeft, initialTop;

    $btn[0].addEventListener('touchstart', function(e) {
        isDragging = true;
        hasMoved = false;
        let touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        
        let rect = this.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        
        // 切换定位方式为 left/top，方便计算
        this.style.bottom = 'auto';
        this.style.right = 'auto';
        this.style.left = initialLeft + 'px';
        this.style.top = initialTop + 'px';
        this.style.transition = 'none'; // 拖动时取消动画
    }, { passive: false });

    $btn[0].addEventListener('touchmove', function(e) {
        if (!isDragging) return;
        e.preventDefault(); // 阻止页面滚动
        let touch = e.touches[0];
        let dx = touch.clientX - startX;
        let dy = touch.clientY - startY;
        
        // 如果移动距离超过5px，说明是在拖拽，而不是点击
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            hasMoved = true;
        }
        
        this.style.left = (initialLeft + dx) + 'px';
        this.style.top = (initialTop + dy) + 'px';
    }, { passive: false });

    $btn[0].addEventListener('touchend', function(e) {
        isDragging = false;
        this.style.transition = 'all 0.3s ease'; // 松手时恢复动画
        
        // 松手后自动吸附到屏幕左边缘或右边缘
        let rect = this.getBoundingClientRect();
        let screenWidth = window.innerWidth;
        
        if (rect.left < screenWidth / 2) {
            // 吸附左边
            this.style.left = '10px';
        } else {
            // 吸附右边
            this.style.left = (screenWidth - rect.width - 10) + 'px';
        }
        
        // 防止拖出屏幕上下边界
        if (rect.top < 50) this.style.top = '50px';
        if (rect.top > window.innerHeight - 100) this.style.top = (window.innerHeight - 100) + 'px';
    });

    // 点击事件（区分是拖拽还是单纯点击）
    $btn.off('click').on('click', function() {
        if (hasMoved) return; // 如果刚才是在拖拽，就不打开大厅
        $('#minigames-app').css('display', 'flex');
        $(this).hide(); 
    });
    // ==========================================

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

    let menuHtml = '';
    games.forEach(game => {
        menuHtml += `
        <div class="mg-game-card" data-id="${game.id}">
            <div class="mg-game-icon">${game.icon}</div>
            <div class="mg-game-name">${game.name}</div>
        </div>`;
    });
    $('#mg-menu').html(menuHtml);

    // 3. 界面切换逻辑
    $('#mg-close-btn').off('click').on('click', () => {
        $('#minigames-app').css('display', 'none');
        $('#mg-open-btn').show();
    });
    
    $('#mg-back-btn').off('click').on('click', () => {
        $('#mg-play-area').css('display', 'none');
        $('#mg-menu').css('display', 'grid');
        $('#mg-game-container').empty();
    });

    $('.mg-game-card').off('click').on('click', function() {
        const gameId = $(this).data('id');
        $('#mg-menu').css('display', 'none');
        $('#mg-play-area').css('display', 'flex');
        loadGame(gameId);
    });

    // 4. 加载游戏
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
                </div>
            `);
        }
    }
});
