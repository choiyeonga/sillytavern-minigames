export function init(container) {
    // 清理旧的内容
    container.empty();
    
    // 1. 注入 2048 专属的 CSS 样式（带有命名空间防污染）
    const styleId = 'game-2048-style';
    if (!$('#' + styleId).length) {
        const css = `
        .g2048-wrapper {
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            max-width: 400px;
            font-family: 'Segoe UI', Arial, sans-serif;
            user-select: none;
        }
        .g2048-header {
            display: flex;
            justify-content: space-between;
            width: 100%;
            margin-bottom: 15px;
            align-items: center;
        }
        .g2048-title {
            font-size: 36px;
            font-weight: 900;
            color: #776e65;
        }
        .g2048-scores {
            display: flex;
            gap: 10px;
        }
        .g2048-score-box {
            background-color: #bbada0;
            padding: 5px 15px;
            border-radius: 5px;
            color: white;
            text-align: center;
            min-width: 60px;
        }
        .g2048-score-box span {
            display: block;
            font-size: 11px;
            color: #eee4da;
            text-transform: uppercase;
            font-weight: bold;
        }
        .g2048-score-box strong {
            font-size: 20px;
        }
        .g2048-restart {
            background-color: #8f7a66;
            color: white;
            border: none;
            padding: 10px 15px;
            border-radius: 5px;
            font-weight: bold;
            cursor: pointer;
            transition: 0.2s;
        }
        .g2048-restart:hover {
            background-color: #9f8b77;
        }
        .g2048-board {
            position: relative;
            background-color: #bbada0;
            border-radius: 8px;
            padding: 10px;
            width: 380px;
            height: 380px;
            box-sizing: border-box;
            touch-action: none; /* 防止滑动时页面跟着滚动 */
        }
        .g2048-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            grid-template-rows: repeat(4, 1fr);
            gap: 10px;
            width: 100%;
            height: 100%;
        }
        .g2048-cell {
            background-color: rgba(238, 228, 218, 0.35);
            border-radius: 5px;
            display: flex;
            justify-content: center;
            align-items: center;
            font-weight: bold;
            font-size: 40px;
            color: #776e65;
            position: relative;
        }
        /* 各种数字的配色 */
        .g2048-cell[data-val="2"] { background: #eee4da; }
        .g2048-cell[data-val="4"] { background: #ede0c8; }
        .g2048-cell[data-val="8"] { background: #f2b179; color: #f9f6f2; }
        .g2048-cell[data-val="16"] { background: #f59563; color: #f9f6f2; }
        .g2048-cell[data-val="32"] { background: #f67c5f; color: #f9f6f2; }
        .g2048-cell[data-val="64"] { background: #f65e3b; color: #f9f6f2; }
        .g2048-cell[data-val="128"] { background: #edcf72; color: #f9f6f2; font-size: 35px; }
        .g2048-cell[data-val="256"] { background: #edcc61; color: #f9f6f2; font-size: 35px; }
        .g2048-cell[data-val="512"] { background: #edc850; color: #f9f6f2; font-size: 35px; }
        .g2048-cell[data-val="1024"] { background: #edc53f; color: #f9f6f2; font-size: 28px; }
        .g2048-cell[data-val="2048"] { background: #edc22e; color: #f9f6f2; font-size: 28px; box-shadow: 0 0 30px 10px rgba(243, 215, 116, 0.5); }
        .g2048-cell.super { background: #3c3a32; color: #f9f6f2; font-size: 24px; }
        
        /* 出现和合并的动画 */
        .g2048-cell.new { animation: g2048-pop 0.2s ease; }
        .g2048-cell.merged { animation: g2048-bump 0.2s ease; }
        @keyframes g2048-pop {
            0% { transform: scale(0); opacity: 0; }
            50% { transform: scale(1.1); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
        }
        @keyframes g2048-bump {
            0% { transform: scale(1); }
            50% { transform: scale(1.2); }
            100% { transform: scale(1); }
        }
        
        /* 游戏结束遮罩 */
        .g2048-gameover {
            position: absolute;
            top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(238, 228, 218, 0.8);
            display: none;
            justify-content: center;
            align-items: center;
            flex-direction: column;
            border-radius: 8px;
            z-index: 10;
            animation: g2048-fadein 0.5s ease;
        }
        @keyframes g2048-fadein {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        .g2048-gameover h2 { font-size: 45px; color: #776e65; margin: 0 0 20px 0; }
        
        /* 手机端小屏幕适配 */
        @media (max-width: 500px) {
            .g2048-board { width: 320px; height: 320px; padding: 8px; }
            .g2048-grid { gap: 8px; }
            .g2048-cell { font-size: 30px; }
            .g2048-cell[data-val="128"], .g2048-cell[data-val="256"], .g2048-cell[data-val="512"] { font-size: 26px; }
            .g2048-cell[data-val="1024"], .g2048-cell[data-val="2048"] { font-size: 22px; }
            .g2048-title { font-size: 28px; }
        }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    // 2. 渲染基础 HTML 结构
    const html = `
    <div class="g2048-wrapper">
        <div class="g2048-header">
            <div class="g2048-title">2048</div>
            <div class="g2048-scores">
                <div class="g2048-score-box"><span>分数</span><strong id="score-2048">0</strong></div>
                <div class="g2048-score-box"><span>最高分</span><strong id="best-2048">0</strong></div>
            </div>
        </div>
        <div style="display:flex; justify-content: space-between; width: 100%; margin-bottom: 15px; align-items:center;">
            <span style="color:#776e65; font-size:13px; font-weight:bold;">使用方向键或滑动屏幕</span>
            <button class="g2048-restart" id="restart-2048">新游戏</button>
        </div>
        <div class="g2048-board" id="board-2048">
            <div class="g2048-grid" id="grid-2048"></div>
            <div class="g2048-gameover" id="gameover-2048">
                <h2>游戏结束</h2>
                <button class="g2048-restart" id="try-again-2048">再来一局</button>
            </div>
        </div>
    </div>
    `;
    container.html(html);

    // 3. 核心状态变量
    const size = 4;
    let board = [];
    let score = 0;
    let bestScore = parseInt(localStorage.getItem('st_2048_best') || '0');
    let isGameOver = false;
    let isAnimating = false; // 防止连续按键导致的状态冲突

    const $grid = $('#grid-2048');
    const $score = $('#score-2048');
    const $best = $('#best-2048');
    const $gameover = $('#gameover-2048');

    $best.text(bestScore);

    // 初始化16个格子的 DOM
    for (let i = 0; i < size * size; i++) {
        $grid.append(`<div class="g2048-cell" id="cell-2048-${i}" data-val="0"></div>`);
    }

    // 4. 核心逻辑函数
    function initGame() {
        board = Array.from({ length: size }, () => Array(size).fill(0));
        score = 0;
        isGameOver = false;
        isAnimating = false;
        $score.text(score);
        $gameover.hide();
        
        addRandomNumber();
        addRandomNumber();
        renderBoard(true);
    }

    function addRandomNumber() {
        let emptyCells = [];
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (board[r][c] === 0) emptyCells.push({ r, c });
            }
        }
        if (emptyCells.length === 0) return false;
        
        let randomCell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
        board[randomCell.r][randomCell.c] = Math.random() < 0.9 ? 2 : 4;
        return true;
    }

    // 渲染棋盘（带样式动画）
    function renderBoard(isInit = false) {
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                let val = board[r][c];
                let index = r * size + c;
                let $cell = $(`#cell-2048-${index}`);
                let prevVal = parseInt($cell.attr('data-val'));
                
                $cell.attr('data-val', val);
                $cell.text(val === 0 ? '' : val);
                
                if (val > 2048) {
                    $cell.addClass('super');
                } else {
                    $cell.removeClass('super');
                }
                
                // 动画处理
                if (!isInit) {
                    if (prevVal === 0 && val !== 0) {
                        // 新生成的数字
                        $cell.removeClass('new merged');
                        void $cell[0].offsetWidth; // 触发浏览器重绘
                        $cell.addClass('new');
                    } else if (prevVal !== 0 && val > prevVal) {
                        // 合并产生的数字
                        $cell.removeClass('new merged');
                        void $cell[0].offsetWidth;
                        $cell.addClass('merged');
                    }
                }
            }
        }
    }

    // 将一维数组向左滑动合并
    function slideLeft(row) {
        let newRow = row.filter(val => val !== 0);
        for (let i = 0; i < newRow.length - 1; i++) {
            if (newRow[i] === newRow[i + 1]) {
                newRow[i] *= 2;
                score += newRow[i];
                newRow[i + 1] = 0;
                i++; // 跳过一个，防止连续合并
            }
        }
        newRow = newRow.filter(val => val !== 0);
        while (newRow.length < size) newRow.push(0);
        return newRow;
    }

    // 检查是否还能移动
    function checkGameOver() {
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (board[r][c] === 0) return false;
                if (r < size - 1 && board[r][c] === board[r + 1][c]) return false;
                if (c < size - 1 && board[r][c] === board[r][c + 1]) return false;
            }
        }
        return true;
    }

    // 执行移动
    function move(direction) {
        if (isGameOver || isAnimating) return;
        let moved = false;
        let oldBoardStr = JSON.stringify(board);

        if (direction === 'left') {
            for (let r = 0; r < size; r++) board[r] = slideLeft(board[r]);
        } else if (direction === 'right') {
            for (let r = 0; r < size; r++) {
                let reversed = [...board[r]].reverse();
                board[r] = slideLeft(reversed).reverse();
            }
        } else if (direction === 'up') {
            for (let c = 0; c < size; c++) {
                let col = [];
                for (let r = 0; r < size; r++) col.push(board[r][c]);
                let newCol = slideLeft(col);
                for (let r = 0; r < size; r++) board[r][c] = newCol[r];
            }
        } else if (direction === 'down') {
            for (let c = 0; c < size; c++) {
                let col = [];
                for (let r = 0; r < size; r++) col.push(board[r][c]);
                let reversed = col.reverse();
                let newCol = slideLeft(reversed).reverse();
                for (let r = 0; r < size; r++) board[r][c] = newCol[r];
            }
        }

        // 如果棋盘发生了改变
        if (JSON.stringify(board) !== oldBoardStr) {
            isAnimating = true;
            addRandomNumber();
            renderBoard();
            
            $score.text(score);
            if (score > bestScore) {
                bestScore = score;
                localStorage.setItem('st_2048_best', bestScore);
                $best.text(bestScore);
            }

            setTimeout(() => {
                isAnimating = false;
                if (checkGameOver()) {
                    isGameOver = true;
                    $gameover.css('display', 'flex');
                }
            }, 150); // 等动画稍微播放一下
        }
    }

    // 5. 事件监听
    // 键盘事件
    $(document).off('keydown.2048').on('keydown.2048', (e) => {
        // 只在 2048 界面显示且没有其他模态框遮挡时响应
        if ($('#mg-play-area').css('display') === 'none') return;
        
        const key = e.key;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
            e.preventDefault(); // 阻止页面滚动
            if (key === 'ArrowUp') move('up');
            if (key === 'ArrowDown') move('down');
            if (key === 'ArrowLeft') move('left');
            if (key === 'ArrowRight') move('right');
        }
    });

    // 触摸/鼠标滑动事件
    let touchStartX = 0;
    let touchStartY = 0;
    let $boardEl = $('#board-2048');

    $boardEl.on('touchstart mousedown', (e) => {
        let clientX = e.type === 'touchstart' ? e.originalEvent.touches[0].clientX : e.clientX;
        let clientY = e.type === 'touchstart' ? e.originalEvent.touches[0].clientY : e.clientY;
        touchStartX = clientX;
        touchStartY = clientY;
    });

    $boardEl.on('touchend mouseup', (e) => {
        if (!touchStartX || !touchStartY) return;
        
        let clientX = e.type === 'touchend' ? e.originalEvent.changedTouches[0].clientX : e.clientX;
        let clientY = e.type === 'touchend' ? e.originalEvent.changedTouches[0].clientY : e.clientY;
        
        let dx = clientX - touchStartX;
        let dy = clientY - touchStartY;
        
        // 如果滑动距离太小，忽略
        if (Math.abs(dx) < 30 && Math.abs(dy) < 30) return;

        if (Math.abs(dx) > Math.abs(dy)) {
            // 左右滑动
            if (dx > 0) move('right');
            else move('left');
        } else {
            // 上下滑动
            if (dy > 0) move('down');
            else move('up');
        }
        
        touchStartX = 0;
        touchStartY = 0;
    });

    // 阻止滑动屏幕时页面跟着滚动 (通过原生js设置 passive: false)
    $boardEl[0].addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    // 绑定重新开始按钮
    $('.g2048-restart').off('click').on('click', () => {
        initGame();
    });

    // 启动游戏
    initGame();
}
