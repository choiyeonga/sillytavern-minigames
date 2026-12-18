import { saveState, loadSave, clearSave } from '../lib/wb-store.js?v=2.4.19';

export async function init(container) {
    container.empty();
    
    // 1. 注入扫雷专属 CSS
    const styleId = 'game-minesweeper-style';
    if (!$('#' + styleId).length) {
        const css = `
        .ms-wrapper {
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            max-width: 500px;
            height: 100%;
            min-height: 0;
            font-family: 'Segoe UI', Arial, sans-serif;
            user-select: none;
            -webkit-user-select: none;
        }
        .ms-wrapper > .ms-controls,
        .ms-wrapper > .ms-status,
        .ms-wrapper > .ms-mode-toggle,
        .ms-wrapper > .ms-zoombar { flex: 0 0 auto; }
        .ms-controls {
            display: flex;
            justify-content: space-between;
            width: 100%;
            margin-bottom: 10px;
            gap: 5px;
            flex-wrap: wrap;
        }
        .ms-select, .ms-btn {
            padding: 8px 12px;
            border-radius: 5px;
            border: none;
            font-weight: bold;
            font-size: 14px;
            cursor: pointer;
            background-color: var(--ms-card, #45475a);
            color: var(--ms-text, #cdd6f4);
            border: 1px solid var(--ms-border, #585b70);
            outline: none;
        }
        .ms-status {
            display: flex;
            justify-content: space-between;
            width: 100%;
            margin-bottom: 10px;
            font-size: 16px;
            font-weight: bold;
            color: var(--ms-accent2, #f38ba8);
            background: var(--ms-header, #313244);
            padding: 10px;
            border-radius: 5px;
            box-sizing: border-box;
        }
        .ms-mode-toggle {
            display: flex;
            gap: 4px;
            padding: 4px;
            background: var(--ms-header, #313244);
            border: 1px solid var(--ms-border, #585b70);
            border-radius: 8px;
            margin-bottom: 10px;
            width: 100%;
            box-sizing: border-box;
        }
        .ms-mode-btn {
            flex: 1;
            padding: 10px 6px;
            border: 1px dashed transparent;
            border-radius: 6px;
            background: transparent;
            color: var(--ms-sub, #a6adc8);
            font-weight: bold;
            font-size: 16px;
            cursor: pointer;
            transition: 0.18s;
            opacity: .5;
            filter: grayscale(.5);
        }
        .ms-mode-btn.active-dig,
        .ms-mode-btn.active-flag {
            opacity: 1;
            filter: none;
            color: #fff;
            border-style: solid;
            border-color: rgba(255,255,255,.85);
            box-shadow: inset 0 0 0 2px rgba(255,255,255,.55), 0 3px 8px rgba(0,0,0,.22);
            transform: translateY(-1px);
        }
        .ms-mode-btn.active-dig { background: var(--ms-accent, #89b4fa); }
        .ms-mode-btn.active-flag { background: var(--ms-accent2, #f38ba8); }
        .ms-mode-btn.active-dig::after,
        .ms-mode-btn.active-flag::after {
            content: ' ✓';
            font-size: 13px;
            opacity: .95;
        }
        
        .ms-viewport {
            width: 100%;
            flex: 1 1 auto;
            min-height: 0;
            overflow: auto;
            -webkit-overflow-scrolling: touch;
            touch-action: pan-x pan-y;
            display: flex;
            align-items: flex-start;
            justify-content: flex-start;
            padding: 2px 0 6px;
            box-sizing: border-box;
        }
        .ms-zoombar {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            width: 100%;
            margin: 0 0 8px;
        }
        .ms-zoom-btn {
            width: 40px;
            height: 30px;
            border-radius: 5px;
            border: 1px solid var(--ms-border, #585b70);
            background: var(--ms-card, #45475a);
            color: var(--ms-text, #cdd6f4);
            font-weight: bold;
            font-size: 16px;
            line-height: 1;
            cursor: pointer;
            padding: 0;
        }
        .ms-zoom-val {
            min-width: 52px;
            text-align: center;
            font-size: 12px;
            font-weight: bold;
            opacity: .8;
            color: var(--ms-sub, #a6adc8);
        }
        .ms-board {
            display: grid;
            width: max-content;
            margin: auto;
            gap: 2px;
            background: var(--ms-header, #313244);
            padding: 4px;
            border-radius: 5px;
            margin: 0 auto;
        }
        .ms-cell {
            width: 100%;
            aspect-ratio: 1 / 1;
            background-color: var(--ms-border, #585b70);
            border-radius: 2px;
            display: flex;
            justify-content: center;
            align-items: center;
            font-weight: bold;
            font-size: 15px;
            cursor: pointer;
            box-shadow: inset 2px 2px 0px rgba(255,255,255,0.2), inset -2px -2px 0px rgba(0,0,0,0.3);
            transition: background 0.1s;
        }
        .ms-cell:active {
            background-color: var(--ms-header, #45475a);
        }
        .ms-cell.revealed {
            background-color: var(--ms-bg, #1e1e2e);
            box-shadow: none;
            cursor: default;
        }
        .ms-cell.mine {
            background-color: var(--ms-accent2, #f38ba8);
            color: #fff;
        }
        .ms-cell.wrong-flag {
            background-color: #e8c15a;
            color: #3a2d10;
        }
        
        /* 经典数字颜色 */
        .ms-cell[data-val="1"] { color: #3f7fd0; }
        .ms-cell[data-val="2"] { color: #3d9a55; }
        .ms-cell[data-val="3"] { color: #cf4c47; }
        .ms-cell[data-val="4"] { color: #7a52c7; }
        .ms-cell[data-val="5"] { color: #b3701f; }
        .ms-cell[data-val="6"] { color: #1f8f86; }
        .ms-cell[data-val="7"] { color: var(--ms-text, #cdd6f4); }
        .ms-cell[data-val="8"] { color: var(--ms-sub, #6c7086); }

        /* 游戏结束遮罩 */
        .ms-overlay {
            position: absolute;
            top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.7);
            display: none;
            justify-content: center;
            align-items: center;
            flex-direction: column;
            z-index: 10;
            border-radius: 8px;
        }
        .ms-overlay h2 { font-size: 2rem; color: white; margin-bottom: 20px; }
        .ms-overlay button {
            padding: 10px 20px;
            font-size: 16px;
            background: var(--ms-accent, #89b4fa);
            color: #fff;
            border: none;
            border-radius: 5px;
            font-weight: bold;
            cursor: pointer;
        }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    // 2. 难度配置 (难度越来越高)
    const difficulties = [
        { name: '1. 萌新 (9x9)', rows: 9, cols: 9, mines: 10 },
        { name: '2. 初级 (12x12)', rows: 12, cols: 12, mines: 20 },
        { name: '3. 中级 (16x16)', rows: 16, cols: 16, mines: 40 },
        { name: '4. 高级 (16x20)', rows: 16, cols: 20, mines: 70 },
        { name: '5. 专家 (20x20)', rows: 20, cols: 20, mines: 90 },
        { name: '6. 地狱 (24x24)', rows: 24, cols: 24, mines: 140 },
        { name: '7. 噩梦 (28x28)', rows: 28, cols: 28, mines: 200 },
        { name: '8. 深渊 (32x32)', rows: 32, cols: 32, mines: 280 }
    ];
    let currentDiffIndex = 0;

    // 3. 渲染 HTML
    const html = `
    <div class="ms-wrapper" style="position:relative;">
        <div class="ms-controls">
            <select class="ms-select" id="ms-diff-select">
                ${difficulties.map((d, i) => `<option value="${i}">${d.name}</option>`).join('')}
            </select>
            <button class="ms-btn" id="ms-reset-btn">🔄 重开</button>
        </div>
        
        <div class="ms-status">
            <span>💣 剩余: <span id="ms-mine-count">0</span></span>
            <span>⏱️ 时间: <span id="ms-timer">0</span>s</span>
        </div>
        
        <div class="ms-mode-toggle">
            <button class="ms-mode-btn active-dig" id="ms-mode-dig">⛏️ 挖雷</button>
            <button class="ms-mode-btn" id="ms-mode-flag">🚩 插旗</button>
        </div>
        
        <div class="ms-zoombar">
            <button class="ms-zoom-btn" id="ms-zoom-out">－</button>
            <span class="ms-zoom-val" id="ms-zoom-val">100%</span>
            <button class="ms-zoom-btn" id="ms-zoom-in">＋</button>
        </div>

        <div class="ms-viewport" id="ms-viewport">
            <div class="ms-board" id="ms-board"></div>
        </div>
        
        <div class="ms-overlay" id="ms-overlay">
            <h2 id="ms-overlay-text">游戏结束</h2>
            <button id="ms-overlay-btn">再来一局</button>
        </div>
    </div>
    `;
    container.html(html);

    // 4. 状态变量
    let board = [];
    let rows = 9, cols = 9, totalMines = 10;
    let isGameOver = false;
    let isFirstClick = true;
    let isDigMode = true; // true: 挖雷, false: 插旗
    let flagsPlaced = 0;
    let revealedCount = 0;
    let timer = null;
    let timeElapsed = 0;

    const MS_KEY = 'st_minigame_save_minesweeper';
    function msSnapshot() {
        if (isGameOver) return null;
        return {
            d: currentDiffIndex, t: timeElapsed, mode: isDigMode, first: isFirstClick, z: zoom,
            b: board.map(row => row.map(c => [c.isMine ? 1 : 0, c.isRevealed ? 1 : 0, c.isFlagged ? 1 : 0, c.neighborMines]))
        };
    }
    try { if (window.registerMinigameSave) window.registerMinigameSave(msSnapshot); } catch (e) { }
    function msSave() {
        const snap = msSnapshot();
        try { saveState('minesweeper', snap); } catch (e) { }
    }

    const $board = $('#ms-board');
    const CELL = 30;   // 固定格宽（缩放后仍清晰）
    let zoom = 1;
    function applyZoom() {
        $board.css('zoom', zoom);
        $('#ms-zoom-val').text(Math.round(zoom * 100) + '%');
    }
    function fitZoom() {
        // 大棋盘自动缩到整盘可见，再让玩家自己放大看细节
        const avail = Math.max(200, ($('#ms-viewport').width() || 340) - 10);
        const need = cols * (CELL + 2) + 8;
        const fit = avail / need;
        return Math.max(0.3, Math.min(1.6, Math.floor(fit * 20) / 20));
    }
    const $mineCount = $('#ms-mine-count');
    const $timer = $('#ms-timer');
    const $overlay = $('#ms-overlay');
    const $overlayText = $('#ms-overlay-text');

    // 5. 初始化游戏
    function initGame() {
        clearInterval(timer);
        timeElapsed = 0;
        $timer.text(0);
        isGameOver = false;
        isFirstClick = true;
        flagsPlaced = 0;
        revealedCount = 0;
        $overlay.css('display', 'none');
        $board.empty();

        let diff = difficulties[currentDiffIndex];
        rows = diff.rows;
        cols = diff.cols;
        totalMines = diff.mines;

        // 固定格宽，棋盘放不下就自动缩小 + 可手动放大（大难度棋盘靠缩放/拖动查看）
        const cellSize = CELL;
        zoom = fitZoom();
        applyZoom();
        $board.css({
            'grid-template-columns': `repeat(${cols}, ${cellSize}px)`,
            'grid-template-rows': `repeat(${rows}, ${cellSize}px)`
        });

        board = [];
        for (let r = 0; r < rows; r++) {
            let row = [];
            for (let c = 0; c < cols; c++) {
                row.push({
                    r, c,
                    isMine: false,
                    isRevealed: false,
                    isFlagged: false,
                    neighborMines: 0,
                    el: null
                });
            }
            board.push(row);
        }

        // 渲染格子 DOM
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                let $cell = $(`<div class="ms-cell" id="ms-${r}-${c}"></div>`);
                $cell.on('click', () => handleCellClick(r, c));
                $board.append($cell);
                board[r][c].el = $cell;
            }
        }

        $mineCount.text(totalMines);
        try { clearSave('minesweeper'); } catch (e) { }
    }

    // 6. 布雷逻辑 (首次点击后布雷，保证第一下不踩雷)
    function placeMines(firstR, firstC) {
        let minesPlaced = 0;
        while (minesPlaced < totalMines) {
            let r = Math.floor(Math.random() * rows);
            let c = Math.floor(Math.random() * cols);
            
            // 不能布雷在第一次点击的位置及周围 9 宫格
            if (Math.abs(r - firstR) <= 1 && Math.abs(c - firstC) <= 1) continue;
            
            if (!board[r][c].isMine) {
                board[r][c].isMine = true;
                minesPlaced++;
            }
        }

        // 计算周围雷数
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (board[r][c].isMine) continue;
                let count = 0;
                for (let i = -1; i <= 1; i++) {
                    for (let j = -1; j <= 1; j++) {
                        let nr = r + i, nc = c + j;
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc].isMine) {
                            count++;
                        }
                    }
                }
                board[r][c].neighborMines = count;
            }
        }
    }

    // 7. 游戏计时器
    function startTimer() {
        timer = setInterval(() => {
            timeElapsed++;
            $timer.text(timeElapsed);
        }, 1000);
    }

    // 8. 点击格子逻辑
    function handleCellClick(r, c) {
        if (isGameOver) return;
        let cell = board[r][c];
        if (cell.isRevealed) return;

        // 插旗模式
        if (!isDigMode) {
            if (!cell.isFlagged && flagsPlaced < totalMines) {
                cell.isFlagged = true;
                cell.el.text('🚩');
                flagsPlaced++;
                $mineCount.text(totalMines - flagsPlaced);
            } else if (cell.isFlagged) {
                cell.isFlagged = false;
                cell.el.text('');
                flagsPlaced--;
                $mineCount.text(totalMines - flagsPlaced);
            }
            msSave();
            return;
        }

        // 挖雷模式
        if (cell.isFlagged) return; // 插了旗不能挖
        
        if (isFirstClick) {
            isFirstClick = false;
            placeMines(r, c);
            startTimer();
        }

        if (cell.isMine) {
            // 踩雷了
            gameOver(false);
            return;
        }

        // 翻开格子
        revealCell(r, c);

        // 检查是否胜利
        if (revealedCount === rows * cols - totalMines) {
            gameOver(true);
        }
        msSave();
    }

    // 9. 递归翻开格子 (空白扩散)
    function revealCell(r, c) {
        if (r < 0 || r >= rows || c < 0 || c >= cols) return;
        let cell = board[r][c];
        if (cell.isRevealed || cell.isFlagged) return;

        cell.isRevealed = true;
        revealedCount++;
        cell.el.addClass('revealed');

        if (cell.neighborMines > 0) {
            cell.el.text(cell.neighborMines);
            cell.el.attr('data-val', cell.neighborMines);
        } else {
            // 如果是空白，递归翻开周围 8 个格子
            for (let i = -1; i <= 1; i++) {
                for (let j = -1; j <= 1; j++) {
                    if (i !== 0 || j !== 0) {
                        revealCell(r + i, c + j);
                    }
                }
            }
        }
    }

    // 10. 游戏结束逻辑
    function gameOver(isWin) {
        isGameOver = true;
        clearInterval(timer);

        // 显示所有雷
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                let cell = board[r][c];
                if (cell.isMine && !cell.isFlagged) {
                    cell.el.addClass('revealed');
                    cell.el.text('💣');
                }
                if (!cell.isMine && cell.isFlagged) {
                    cell.el.addClass('wrong-flag');
                    cell.el.text('❌');
                }
            }
        }

        if (isWin) {
            $overlayText.text('🎉 扫雷成功！');
        } else {
            $overlayText.text('💥 踩雷了！');
        }
        $overlay.css('display', 'flex');
    }

    // 11. 事件绑定
    $('#ms-diff-select').on('change', function() {
        currentDiffIndex = parseInt($(this).val());
        initGame();
    });

    $('#ms-reset-btn').on('click', initGame);

    $('#ms-zoom-in').on('click', function() {
        zoom = Math.min(2, Math.round((zoom + 0.1) * 10) / 10);
        applyZoom(); msSave();
    });
    $('#ms-zoom-out').on('click', function() {
        zoom = Math.max(0.3, Math.round((zoom - 0.1) * 10) / 10);
        applyZoom(); msSave();
    });
    $('#ms-overlay-btn').on('click', initGame);

    $('#ms-mode-dig').on('click', function() {
        isDigMode = true;
        $(this).addClass('active-dig').removeClass('active-flag');
        $('#ms-mode-flag').removeClass('active-flag active-dig');
    });

    $('#ms-mode-flag').on('click', function() {
        isDigMode = false;
        $(this).addClass('active-flag').removeClass('active-dig');
        $('#ms-mode-dig').removeClass('active-flag active-dig');
        msSave();
    });

    // 启动游戏：有存档就接着玩
    function msRestore(data) {
        const raw = data && data.b;
        if (!Array.isArray(raw)) return false;
        currentDiffIndex = Math.min(difficulties.length - 1, Math.max(0, Number(data.d) || 0));
        $('#ms-diff-select').val(String(currentDiffIndex));
        initGame();
        if (data && typeof data.z === 'number') { zoom = Math.max(0.3, Math.min(2, data.z)); applyZoom(); }
        if (raw.length !== rows) { initGame(); return false; }
        flagsPlaced = 0; revealedCount = 0;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const v = raw[r] && raw[r][c] || [0, 0, 0, 0];
                const cell = board[r][c];
                cell.isMine = !!v[0];
                cell.isRevealed = !!v[1];
                cell.isFlagged = !!v[2];
                cell.neighborMines = Number(v[3]) || 0;
                if (cell.isFlagged) { flagsPlaced++; cell.el.text('🚩'); }
                if (cell.isRevealed) {
                    revealedCount++;
                    cell.el.addClass('revealed');
                    if (cell.neighborMines > 0) { cell.el.text(cell.neighborMines); cell.el.attr('data-val', cell.neighborMines); }
                }
            }
        }
        isFirstClick = !!data.first;
        timeElapsed = Number(data.t) || 0;
        isDigMode = data.mode !== false;
        $('#ms-timer').text(timeElapsed);
        $mineCount.text(Math.max(0, totalMines - flagsPlaced));
        $('#ms-mode-dig').toggleClass('active-dig', isDigMode).removeClass('active-flag');
        $('#ms-mode-flag').toggleClass('active-flag', !isDigMode).removeClass('active-dig');
        if (!isFirstClick && !isGameOver) startTimer();
        return true;
    }

    let savedRaw = null;
    try { savedRaw = await loadSave('minesweeper'); } catch (e) { savedRaw = null; }
    if (!savedRaw || !msRestore(savedRaw)) initGame();
}
