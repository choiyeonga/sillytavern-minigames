jQuery(async () => {
    console.log("[Minigames] 加载成功...");

    const html = `
    <div id="mg-open-btn" style="position:fixed; bottom: 120px; left: 10px; width:50px; height:50px; border: 2px dashed rgba(255,255,255,0.6); background-color: transparent; border-radius:50%; display:flex; justify-content:center; align-items:center; font-size:24px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); cursor:pointer; z-index:999999; transition: transform 0.2s; text-shadow: 0px 2px 4px rgba(0,0,0,0.6); touch-action: none;" title="打开游戏大厅">🎲</div>
    
    <div id="minigames-app">
        <div class="mg-container">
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
        </div>
    </div>`;
    
    if ($('#mg-open-btn').length === 0) {
        $('body').append(html);
    }

    // === 悬浮球拖拽 ===
    const $btn = $('#mg-open-btn');
    let isDragging = false;
    let hasMoved = false;
    let startX, startY, initialLeft, initialTop;

    $btn[0].addEventListener('pointerdown', function(e) {
        isDragging = true; hasMoved = false;
        startX = e.clientX; startY = e.clientY;
        let rect = this.getBoundingClientRect();
        initialLeft = rect.left; initialTop = rect.top;
        this.style.bottom = 'auto'; this.style.right = 'auto';
        this.style.left = initialLeft + 'px'; this.style.top = initialTop + 'px';
        this.style.transition = 'none'; 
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

    $btn[0].addEventListener('pointerup', function(e) {
        if (!isDragging) return;
        isDragging = false; this.style.transition = 'all 0.3s ease'; 
        let rect = this.getBoundingClientRect();
        if (rect.left < window.innerWidth / 2) this.style.left = '10px';
        else this.style.left = (window.innerWidth - rect.width - 10) + 'px';
        this.style.top = Math.max(10, Math.min(rect.top, window.innerHeight - rect.height - 10)) + 'px';
    });

    $btn.off('click').on('click', function() {
        if (hasMoved) return; 
        $('#minigames-app').css('display', 'flex');
        $(this).hide(); 
    });

    // === 主题切换逻辑 ===
    const themes = ['theme-dark', 'theme-light', 'theme-sakura', 'theme-cyber'];
    let currentThemeIndex = 0;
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
        $('#minigames-app').attr('data-theme', newTheme);
        localStorage.setItem('st_minigames_theme', newTheme);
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

    // === 界面切换 ===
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

    // === 动态加载 ===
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
