jQuery(async () => {
    console.log("[Minigames] 扩展加载...");

           // 1. 注入 HTML (无底色 + 虚线外圈悬浮球)
    const html = `
    <!-- 🎯 悬浮球：透明底 + 虚线外圈 + 阴影 -->
    <div id="mg-open-btn" style="position:fixed; top:60%; left:10px; width:50px; height:50px; border: 2px dashed rgba(255,255,255,0.6); background-color: transparent; border-radius:50%; display:flex; justify-content:center; align-items:center; font-size:24px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); cursor:pointer; z-index:999999; transition: all 0.2s; text-shadow: 0px 2px 4px rgba(0,0,0,0.6);" title="打开游戏大厅">🎲</div>
    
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
    
    if ($('#mg-open-btn').length === 0) {
        $('body').append(html);
    }

    // ==========================================
    // 🎯 悬浮球拖拽逻辑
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
        
        this.style.bottom = 'auto';
        this.style.right = 'auto';
        this.style.left = initialLeft + 'px';
        this.style.top = initialTop + 'px';
        this.style.transition = 'none'; 
    }, { passive: false });

    $btn[0].addEventListener('touchmove', function(e) {
        if (!isDragging) return;
        e.preventDefault(); 
        let touch = e.touches[0];
        let dx = touch.clientX - startX;
        let dy = touch.clientY - startY;
        
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            hasMoved = true;
        }
        
        this.style.left = (initialLeft + dx) + 'px';
        this.style.top = (initialTop + dy) + 'px';
    }, { passive: false });

    $btn[0].addEventListener('touchend', function(e) {
        isDragging = false;
        this.style.transition = 'all 0.3s ease'; 
        
        let rect = this.getBoundingClientRect();
        let screenWidth = window.innerWidth;
        
        if (rect.left < screenWidth / 2) {
            this.style.left = '10px';
        } else {
            this.style.left = (screenWidth - rect.width - 10) + 'px';
        }
        
        if (rect.top < 50) this.style.top = '50px';
        if (rect.top > window.innerHeight - 100) this.style.top = (window.innerHeight - 100) + 'px';
    });

    $btn.off('click').on('click', function() {
        if (hasMoved) return; 
        $('#minigames-app').css('display', 'flex');
        $(this).hide(); 
    });

    // ==========================================
    // 🎨 主题切换逻辑
    // ==========================================
    const themes = ['theme-dark', 'theme-light', 'theme-sakura', 'theme-cyber'];
    const themeNames = ['深色', '浅色', '樱花粉', '赛博朋克'];
    let currentThemeIndex = 0;

    // 读取本地保存的主题
    const savedTheme = localStorage.getItem('st_minigames_theme');
    if (savedTheme && themes.includes(savedTheme)) {
        currentThemeIndex = themes.indexOf(savedTheme);
        $('#minigames-app').attr('data-theme', savedTheme);
    } else {
        $('#minigames-app').attr('data-theme', themes[0]);
    }

    $('#mg-theme-btn').off('click').on('click', function() {
        currentThemeIndex = (currentThemeIndex + 1) % themes.length;
        const newTheme = themes[currentThemeIndex];
        
        // 应用新主题
        $('#minigames-app').attr('data-theme', newTheme);
        // 保存到本地
        localStorage.setItem('st_minigames_theme', newTheme);
        
        // 简单的提示反馈（可选）
        console.log(`[Minigames] 切换主题为: ${themeNames[currentThemeIndex]}`);
    });

    // ==========================================
    // 🕹️ 菜单与游戏加载逻辑
    // ==========================================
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

    async function loadGame(gameId) {
        const container = $('#mg-game-container');
        container.empty(); 
        container.html('<h2 style="text-align:center; margin-top:20px;">加载中...</h2>');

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
                <div style="text-align: center; padding: 20px;">
                    <h2>🚧 开发中 🚧</h2>
                </div>
            `);
        }
    }
});
