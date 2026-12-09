export function init(container) {
    container.empty();

    const styleId = 'game-popstar-style';
    if (!$('#' + styleId).length) {
        const css = `
        .ps-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 420px; font-family: sans-serif; user-select: none; }
        .ps-top { display: flex; justify-content: space-between; width: 100%; margin-bottom: 10px; font-size: 13px; font-weight: bold; color: #cdd6f4; flex-wrap: wrap; gap: 5px; }
        .ps-stat { background: #313244; padding: 4px 10px; border-radius: 8px; }
        .ps-stat.target-met { color: #a6e3a1; box-shadow: 0 0 8px rgba(166,227,161,0.4); }
        
        .ps-stage { 
            position: relative; width: 100%; aspect-ratio: 1/1; 
            background: #1e1e2e; border-radius: 12px; overflow: hidden; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5); 
            touch-action: none; 
        }
        .ps-board { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
        
        .ps-cell { 
            position: absolute; width: 10%; height: 10%; 
            display: flex; justify-content: center; align-items: center;
            /* 丝滑下落与靠拢动画 */
            transition: top 0.25s ease-in, left 0.25s ease-in, transform 0.2s, opacity 0.2s;
            background: transparent; border: none; padding: 0; cursor: pointer;
        }
        .ps-star { width: 85%; height: 85%; filter: drop-shadow(0 2px 3px rgba(0,0,0,0.5)); }
        
        /* 消除特效 */
        .ps-cell.removing { transform: scale(1.5); opacity: 0; pointer-events: none; }
        .ps-cell.hint { animation: ps-shake 0.4s; }
        @keyframes ps-shake { 0%,100%{transform:translateX(0);} 25%{transform:translateX(-4px);} 75%{transform:translateX(4px);} }
        
        /* 分数飘字 */
        .ps-score-pop { position: absolute; color: #fff; font-weight: bold; font-size: 18px; text-shadow: 0 2px 4px rgba(0,0,0,0.8); pointer-events: none; animation: ps-float 0.8s ease-out forwards; z-index: 10; }
        @keyframes ps-float { 0%{ opacity: 1; transform: translateY(0) scale(1); } 100%{ opacity: 0; transform: translateY(-40px) scale(1.2); } }

        .ps-actions { display: flex; gap: 10px; width: 100%; margin-top: 15px; }
        .ps-btn { flex: 1; padding: 10px; border-radius: 8px; border: none; background: #45475a; color: #cdd6f4; font-weight: bold; cursor: pointer; transition: 0.2s; display: flex; justify-content: center; align-items: center; gap: 5px; }
        .ps-btn.active { background: #89b4fa; color: #11111b; }
        .ps-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        
        .ps-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; text-align: center; padding: 20px; box-sizing: border-box; backdrop-filter: blur(4px); }
        .ps-overlay h2 { color: #fff; margin-bottom: 10px; font-size: 24px; }
        .ps-overlay p { color: #cdd6f4; margin-bottom: 20px; font-size: 15px; }
        .ps-btn-restart { padding: 10px 24px; border-radius: 20px; border: none; background: #4f8df7; color: #fff; font-weight: bold; font-size: 16px; cursor: pointer; box-shadow: 0 4px 10px rgba(79,141,247,0.4); }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="ps-wrapper">
        <div class="ps-top">
            <div class="ps-stat" id="ps-level">第 1 关</div>
            <div class="ps-stat" id="ps-score">分数 0</div>
            <div class="ps-stat" id="ps-target">目标 1200</div>
            <div class="ps-stat" id="ps-moves">步数 25</div>
            <div class="ps-stat" id="ps-left">剩余 100</div>
        </div>
        <div class="ps-stage" id="ps-stage">
            <div class="ps-board" id="ps-board"></div>
            <div class="ps-overlay" id="ps-overlay">
                <h2 id="ps-overlay-title">关卡结束</h2>
                <p id="ps-overlay-text"></p>
                <button class="ps-btn-restart" id="ps-restart">继续 / 重新开始</button>
            </div>
        </div>
        <div class="ps-actions">
            <button class="ps-btn" id="ps-shuffle">打乱 <span id="ps-shuffle-left">3</span></button>
            <button class="ps-btn" id="ps-single">单消 <span id="ps-single-left">3</span></button>
        </div>
    </div>
    `;
    container.html(html);

    const N = 10;
    const COLORS = [
        { id:'red', hex:'#ff5d73' }, { id:'blue', hex:'#4f8df7' },
        { id:'green', hex:'#39c66f' }, { id:'yellow', hex:'#ffc94d' },
        { id:'purple', hex:'#a66bff' }
    ];
    const starPath = 'M50 8 L61 35 L90 36 L67 54 L75 84 L50 67 L25 84 L33 54 L10 36 L39 35 Z';

    // DOM 节点
    const $board = $('#ps-board'), $stage = $('#ps-stage');
    const $levelEl = $('#ps-level'), $scoreEl = $('#ps-score'), $targetEl = $('#ps-target'), $movesEl = $('#ps-moves'), $leftEl = $('#ps-left');
    const $shuffleBtn = $('#ps-shuffle'), $singleBtn = $('#ps-single');
    const $shuffleLeftEl = $('#ps-shuffle-left'), $singleLeftEl = $('#ps-single-left');
    const $overlay = $('#ps-overlay'), $overlayTitle = $('#ps-overlay-title'), $overlayText = $('#ps-overlay-text'), $restartBtn = $('#ps-restart');

    // 状态变量
    let level = 1, score = 0, movesLeft = 25;
    let shuffleLeft = 3, singleLeft = 3, toolMode = '';
    let isBusy = false, isGameOver = false;
    
    const popstarNodes = new Map(); // id -> DOM
    let nextId = 1;

    const targetScores = [1200, 3000, 5600, 8200, 11200, 14600, 18400];
    const levelTarget = lv => lv <= targetScores.length ? targetScores[lv - 1] : targetScores[targetScores.length - 1] + (lv - targetScores.length) * (3600 + Math.max(0, lv - targetScores.length - 1) * 250);
    const moveLimit = lv => Math.max(20, 25 - Math.floor(lv / 3));

    let board = [];

    // --- 核心逻辑 ---
    function colorHex(id) { return (COLORS.find(c => c.id === id) || COLORS[0]).hex; }
    function inBounds(r, c) { return r >= 0 && r < N && c >= 0 && c < N; }
    function cellAt(r, c) { return inBounds(r, c) ? board[r][c] : null; }
    
    function makeCell(color) { return { id: 'ps' + (nextId++), color }; }
    function makeBoard() {
        return Array.from({ length: N }, () => Array.from({ length: N }, () => makeCell(COLORS[Math.floor(Math.random() * COLORS.length)].id)));
    }

    function groupAt(r, c) {
        const start = cellAt(r, c);
        if (!start) return [];
        const seenKey = new Set(), q = [[r, c]], out = [];
        seenKey.add(r + ',' + c);
        while (q.length) {
            const cur = q.shift(), rr = cur[0], cc = cur[1], cell = cellAt(rr, cc);
            if (!cell || cell.color !== start.color) continue;
            out.push({ r: rr, c: cc, cell });
            [[1,0], [-1,0], [0,1], [0,-1]].forEach(d => {
                const nr = rr + d[0], nc = cc + d[1], key = nr + ',' + nc;
                if (!inBounds(nr, nc) || seenKey.has(key)) return;
                const next = cellAt(nr, nc);
                if (next && next.color === start.color) { seenKey.add(key); q.push([nr, nc]); }
            });
        }
        return out;
    }

    function hasMoves(bd) {
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const cell = bd[r][c];
            if (!cell) continue;
            if ((r + 1 < N && bd[r + 1][c] && bd[r + 1][c].color === cell.color) || 
                (c + 1 < N && bd[r][c + 1] && bd[r][c + 1].color === cell.color)) return true;
        }
        return false;
    }

    function remainingCount() { return board.flat().filter(Boolean).length; }
    function bigClearBonus(n) { return n >= 16 ? 600 : (n >= 12 ? 300 : (n >= 8 ? 100 : 0)); }
    function scoreFor(n) { return n * n * 5 + bigClearBonus(n); }

    function applyGravityAndCompact() {
        // 1. 下落
        for (let c = 0; c < N; c++) {
            const cells = [];
            for (let r = N - 1; r >= 0; r--) if (board[r][c]) cells.push(board[r][c]);
            for (let r = N - 1, i = 0; r >= 0; r--, i++) board[r][c] = cells[i] || null;
        }
        // 2. 靠拢（向左挤）
        const cols = [];
        for (let c = 0; c < N; c++) if (board.some(row => row[c])) cols.push(c);
        const next = Array.from({ length: N }, () => Array(N).fill(null));
        cols.forEach((oldC, newC) => { for (let r = 0; r < N; r++) next[r][newC] = board[r][oldC]; });
        board = next;
    }

    // --- 渲染与动画 ---
    function renderBoard() {
        const live = new Set();
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            live.add(cell.id);
            
            let el = popstarNodes.get(cell.id);
            if (!el) {
                el = document.createElement('button');
                el.className = 'ps-cell';
                el.innerHTML = `<svg class="ps-star" viewBox="0 0 100 100"><path d="${starPath}"></path></svg>`;
                el.onclick = () => clickCell(r, c);
                $board.append(el);
                popstarNodes.set(cell.id, el);
            }
            
            // 更新位置与颜色
            el.style.left = (c * 10) + '%';
            el.style.top = (r * 10) + '%';
            el.style.setProperty('--star-color', colorHex(cell.color));
            el.querySelector('path').setAttribute('fill', colorHex(cell.color));
            el.disabled = isBusy || isGameOver;
            
            // 绑定最新的坐标
            el.onclick = () => clickCell(r, c);
        }
        
        // 清理已经不存在的
        popstarNodes.forEach((el, id) => {
            if (!live.has(id) && !el.classList.contains('removing')) {
                el.remove();
                popstarNodes.delete(id);
            }
        });
        
        updateUI();
    }

    function updateUI() {
        const target = levelTarget(level), left = remainingCount();
        $levelEl.text(`第 ${level} 关`);
        $scoreEl.text(`分数 ${score}`);
        $targetEl.text(`目标 ${target}`);
        $movesEl.text(`步数 ${movesLeft}`);
        $leftEl.text(`剩余 ${left}`);
        
        if (score >= target) $targetEl.addClass('target-met');
        else $targetEl.removeClass('target-met');

        $shuffleLeftEl.text(shuffleLeft);
        $singleLeftEl.text(singleLeft);
        
        $shuffleBtn.prop('disabled', isBusy || isGameOver || shuffleLeft <= 0 || left <= 1 || movesLeft <= 0);
        $singleBtn.prop('disabled', isBusy || isGameOver || singleLeft <= 0 || left <= 0 || movesLeft <= 0);
        $shuffleBtn.toggleClass('active', toolMode === 'shuffle');
        $singleBtn.toggleClass('active', toolMode === 'single');
    }

    function addScorePop(text, r, c) {
        const el = document.createElement('div');
        el.className = 'ps-score-pop';
        el.style.left = (c * 10 + 5) + '%';
        el.style.top = (r * 10 + 5) + '%';
        el.textContent = text;
        $stage.append(el);
        setTimeout(() => el.remove(), 800);
    }

    function removeCells(items, points, avgR, avgC) {
        items.forEach(item => {
            const id = item.cell.id, el = popstarNodes.get(id);
            if (el) {
                el.classList.add('removing');
                setTimeout(() => { if (el.classList.contains('removing')) el.remove(); popstarNodes.delete(id); }, 220);
            }
            board[item.r][item.c] = null;
        });
        if (points && avgR !== undefined) {
            addScorePop('+' + points, avgR, avgC);
        }
    }

    // --- 交互逻辑 ---
    function clickCell(r, c) {
        if (isBusy || isGameOver) return;
        if (movesLeft <= 0) { finishLevel('步数用完'); return; }
        
        const cell = cellAt(r, c);
        if (!cell) return;

        if (toolMode === 'single') {
            isBusy = true;
            movesLeft = Math.max(0, movesLeft - 1);
            singleLeft--;
            toolMode = '';
            removeCells([{ r, c, cell }], 0);
            setTimeout(() => { isBusy = false; afterBoardChanged(); }, 220);
            updateUI();
            return;
        }

        const group = groupAt(r, c);
        if (group.length < 2) {
            const el = popstarNodes.get(cell.id);
            if (el) { el.classList.add('hint'); setTimeout(() => el.classList.remove('hint'), 650); }
            return;
        }

        isBusy = true;
        const points = scoreFor(group.length);
        score += points;
        movesLeft = Math.max(0, movesLeft - 1);
        
        // 计算中心点供飘字使用
        const avgR = group.reduce((s, x) => s + x.r, 0) / group.length;
        const avgC = group.reduce((s, x) => s + x.c, 0) / group.length;

        removeCells(group, points, avgR, avgC);
        
        setTimeout(() => {
            isBusy = false;
            afterBoardChanged();
        }, 260);
        updateUI();
    }

    function afterBoardChanged() {
        applyGravityAndCompact();
        renderBoard(); // 触发平滑下落
        
        const noMoves = !hasMoves(board);
        if (noMoves || movesLeft <= 0) {
            setTimeout(() => finishLevel(noMoves ? '死局' : '步数用完'), 500);
        }
    }

    // --- 结算与道具 ---
    function finishLevel(reason) {
        if (isGameOver) return;
        isBusy = true;
        
        const left = remainingCount();
        const bonus = left === 0 ? 1000 : (left <= 5 ? 500 : (left <= 10 ? 200 : 0));
        const target = levelTarget(level);
        const pass = (score + bonus) >= target;

        $overlayTitle.text(pass ? '🎉 关卡通过！' : '💥 挑战失败');
        $overlayText.html(`得分：${score} (+${bonus}分剩余奖励)<br>目标：${target}<br>原因：${reason}`);
        $overlay.css('display', 'flex');
        isGameOver = true;

        if (pass) {
            $restartBtn.text('进入下一关').off('click').on('click', () => {
                level++;
                movesLeft = moveLimit(level);
                score = 0; // 可选：进下一关分数清零，或者保留累积分。原版是累积的，但目标递增。这里保留分数。
                board = makeBoard();
                while (!hasMoves(board)) board = makeBoard();
                isGameOver = false;
                isBusy = false;
                $overlay.hide();
                renderBoard();
            });
        } else {
            $restartBtn.text('重新开始').off('click').on('click', () => startGame());
        }
    }

    // 打乱
    $shuffleBtn.on('click', () => {
        if (isBusy || isGameOver || shuffleLeft <= 0 || movesLeft <= 0) return;
        const slots = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (board[r][c]) slots.push({ r, c });
        if (slots.length <= 1) return;

        isBusy = true;
        movesLeft--;
        shuffleLeft--;
        
        for (let attempt = 0; attempt < 18; attempt++) {
            const shuffled = slots.map(pos => board[pos.r][pos.c]).sort(() => Math.random() - .5);
            const next = board.map(row => row.slice());
            slots.forEach((pos, i) => { next[pos.r][pos.c] = shuffled[i]; });
            if (hasMoves(next) || attempt === 17) { board = next; break; }
        }
        
        renderBoard();
        setTimeout(() => { isBusy = false; updateUI(); }, 300);
    });

    // 单消
    $singleBtn.on('click', () => {
        if (isBusy || isGameOver || singleLeft <= 0 || movesLeft <= 0) return;
        toolMode = toolMode === 'single' ? '' : 'single';
        updateUI();
    });

    function startGame() {
        level = 1;
        score = 0;
        movesLeft = moveLimit(level);
        shuffleLeft = 3;
        singleLeft = 3;
        toolMode = '';
        isGameOver = false;
        isBusy = false;
        nextId = 1;
        popstarNodes.forEach(el => el.remove());
        popstarNodes.clear();
        
        board = makeBoard();
        while (!hasMoves(board)) board = makeBoard();
        
        $overlay.hide();
        renderBoard();
    }

    startGame();
}
