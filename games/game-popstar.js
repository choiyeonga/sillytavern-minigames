export function init(container) {
    container.empty();

    const styleId = 'game-popstar-original';
    if (!$('#' + styleId).length) {
        const css = `
        .popstar-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 460px; height: 100%; padding: 10px; box-sizing: border-box; font-family: sans-serif; user-select: none; }
        
        /* 顶部信息栏 */
        .popstar-top { display: flex; justify-content: space-between; width: 100%; gap: 5px; margin-bottom: 10px; flex-wrap: wrap; }
        .popstar-stat { background: #313244; padding: 4px 8px; border-radius: 6px; font-size: 12px; color: #cdd6f4; font-weight: bold; flex: 1; text-align: center; }
        .popstar-stat.target-met { color: #a6e3a1; border: 1px solid #a6e3a1; }
        
        /* 棋盘区 */
        .popstar-stage { position: relative; width: 100%; flex: 1; display: flex; justify-content: center; align-items: center; overflow: hidden; }
        .popstar-board { 
            position: relative; width: 100%; max-width: min(100%, 460px); aspect-ratio: 1/1; 
            background: #11111b; border-radius: 8px; box-shadow: inset 0 4px 15px rgba(0,0,0,0.5);
        }
        
        /* 星星节点 */
        .popstar-cell {
            position: absolute; width: 10%; height: 10%;
            display: flex; justify-content: center; align-items: center;
            transition: top 0.3s cubic-bezier(0.5, 0, 0.5, 1), left 0.3s cubic-bezier(0.5, 0, 0.5, 1), transform 0.2s, opacity 0.2s;
            cursor: pointer; z-index: 1; border: none; background: transparent; padding: 0;
        }
        .popstar-cell.removing { transform: scale(1.5); opacity: 0; pointer-events: none; z-index: 2; }
        .popstar-cell.hint { animation: ps-shake 0.4s; }
        @keyframes ps-shake { 0%,100%{transform:translateX(0);} 25%{transform:translateX(-4px);} 75%{transform:translateX(4px);} }
        
        .popstar-star { width: 85%; height: 85%; filter: drop-shadow(0 2px 3px rgba(0,0,0,0.6)); }
        
        /* 飘分特效 */
        .popstar-score-pop { position: absolute; color: #fff; font-weight: bold; font-size: 18px; text-shadow: 0 2px 4px rgba(0,0,0,0.8); pointer-events: none; animation: ps-float 0.8s ease-out forwards; z-index: 10; }
        @keyframes ps-float { 0%{ opacity: 1; transform: translateY(0) scale(1); } 100%{ opacity: 0; transform: translateY(-40px) scale(1.2); } }
        
        /* 底部道具 */
        .popstar-actions { display: flex; gap: 10px; width: 100%; margin-top: 15px; }
        .popstar-btn { flex: 1; padding: 10px; border-radius: 8px; border: none; background: #45475a; color: #cdd6f4; font-weight: bold; cursor: pointer; transition: 0.2s; }
        .popstar-btn.active { background: #89b4fa; color: #11111b; }
        .popstar-btn:disabled { opacity: 0.5; }
        
        /* 弹窗 */
        .popstar-modal { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; border-radius: 8px; backdrop-filter: blur(4px); }
        .popstar-modal h2 { color: #fff; margin-bottom: 10px; font-size: 22px; }
        .popstar-modal p { color: #a6adc8; margin-bottom: 20px; text-align: center; font-size: 14px; line-height: 1.5; }
        .popstar-btn-restart { padding: 10px 24px; border-radius: 20px; border: none; background: #89b4fa; color: #111; font-weight: bold; font-size: 16px; cursor: pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="popstar-wrapper">
        <div class="popstar-top">
            <div class="popstar-stat" id="ps-level">第 1 关</div>
            <div class="popstar-stat" id="ps-score">分数 0</div>
            <div class="popstar-stat" id="ps-target">目标 1200</div>
            <div class="popstar-stat" id="ps-moves">步数 25</div>
            <div class="popstar-stat" id="ps-left">剩余 100</div>
        </div>
        <div class="popstar-stage">
            <div class="popstar-board" id="ps-board">
                <div class="popstar-modal" id="ps-modal">
                    <h2 id="ps-modal-title">游戏结束</h2>
                    <p id="ps-modal-text"></p>
                    <button class="popstar-btn-restart" id="ps-restart">确定</button>
                </div>
            </div>
        </div>
        <div class="popstar-actions">
            <button class="popstar-btn" id="ps-shuffle">打乱 <span id="ps-shuffle-left">3</span></button>
            <button class="popstar-btn" id="ps-single">单消 <span id="ps-single-left">3</span></button>
        </div>
    </div>
    `;
    container.html(html);

    const N = 10;
    const COLORS = [
        { id: 'red', hex: '#ff5d73' }, { id: 'blue', hex: '#4f8df7' },
        { id: 'green', hex: '#39c66f' }, { id: 'yellow', hex: '#ffc94d' },
        { id: 'purple', hex: '#a66bff' }
    ];
    const starPath = 'M50 8 L61 35 L90 36 L67 54 L75 84 L50 67 L25 84 L33 54 L10 36 L39 35 Z';
    
    const $board = $('#ps-board'), $modal = $('#ps-modal');
    const $levelEl = $('#ps-level'), $scoreEl = $('#ps-score'), $targetEl = $('#ps-target'), $movesEl = $('#ps-moves'), $leftEl = $('#ps-left');
    const $shuffleBtn = $('#ps-shuffle'), $singleBtn = $('#ps-single');
    const $shuffleLeftEl = $('#ps-shuffle-left'), $singleLeftEl = $('#ps-single-left');

    const targetScores = [1200, 3000, 5600, 8200, 11200, 14600, 18400];
    const levelTarget = lv => lv <= targetScores.length ? targetScores[lv - 1] : targetScores[targetScores.length - 1] + (lv - targetScores.length) * (3600 + Math.max(0, lv - targetScores.length - 1) * 250);
    const moveLimit = lv => Math.max(20, 25 - Math.floor(lv / 3));

    let nextId = 1;
    let level = 1, score = 0, movesLeft = 25;
    let shuffleLeft = 3, singleLeft = 3, toolMode = '';
    let busy = false, over = false;
    let board = [];
    const popstarNodes = new Map();

    // === 原版核心数据逻辑 ===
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
        // 原版下落逻辑
        for (let c = 0; c < N; c++) {
            const cells = [];
            for (let r = N - 1; r >= 0; r--) if (board[r][c]) cells.push(board[r][c]);
            for (let r = N - 1, i = 0; r >= 0; r--, i++) board[r][c] = cells[i] || null;
        }
        // 原版靠拢逻辑
        const cols = [];
        for (let c = 0; c < N; c++) if (board.some(row => row[c])) cols.push(c);
        const next = Array.from({ length: N }, () => Array(N).fill(null));
        cols.forEach((oldC, newC) => { for (let r = 0; r < N; r++) next[r][newC] = board[r][oldC]; });
        board = next;
    }

    // === 渲染与动画 ===
    function renderBoard() {
        const live = new Set();
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            live.add(cell.id);
            
            let el = popstarNodes.get(cell.id);
            if (!el) {
                el = document.createElement('button');
                el.className = 'popstar-cell';
                el.innerHTML = `<svg class="popstar-star" viewBox="0 0 100 100"><path d="${starPath}"></path></svg>`;
                el.onclick = (e) => { e.preventDefault(); clickCell(r, c); };
                $board.append(el);
                popstarNodes.set(cell.id, el);
            }
            // 原版使用 CSS 变量计算坐标
            el.style.left = (c * 10) + '%';
            el.style.top = (r * 10) + '%';
            el.querySelector('path').setAttribute('fill', colorHex(cell.color));
            el.disabled = busy || over;
            
            // 更新点击事件里的坐标
            el.onclick = (e) => { e.preventDefault(); clickCell(r, c); };
        }
        
        popstarNodes.forEach((el, id) => {
            if (!live.has(id) && !el.classList.contains('removing')) {
                el.remove();
                popstarNodes.delete(id);
            }
        });
        
        drawUI();
    }

    function drawUI() {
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
        
        $shuffleBtn.prop('disabled', busy || over || shuffleLeft <= 0 || left <= 1 || movesLeft <= 0);
        $singleBtn.prop('disabled', busy || over || singleLeft <= 0 || left <= 0 || movesLeft <= 0);
        $shuffleBtn.toggleClass('active', toolMode === 'shuffle');
        $singleBtn.toggleClass('active', toolMode === 'single');
    }

    function addScorePop(text, r, c) {
        const el = document.createElement('div');
        el.className = 'popstar-score-pop';
        el.style.left = (c * 10 + 5) + '%';
        el.style.top = (r * 10 + 5) + '%';
        el.textContent = text;
        $board.append(el);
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

    // === 交互逻辑 ===
    function clickCell(r, c) {
        if (busy || over) return;
        if (movesLeft <= 0) { finishLevel('步数用完'); return; }
        
        const cell = cellAt(r, c);
        if (!cell) return;

        if (toolMode === 'single') {
            busy = true;
            movesLeft = Math.max(0, movesLeft - 1);
            singleLeft--;
            toolMode = '';
            removeCells([{ r, c, cell }], 0);
            setTimeout(() => { busy = false; afterBoardChanged(); }, 220);
            drawUI();
            return;
        }

        const group = groupAt(r, c);
        if (group.length < 2) {
            const el = popstarNodes.get(cell.id);
            if (el) { el.classList.add('hint'); setTimeout(() => el.classList.remove('hint'), 650); }
            return;
        }

        busy = true;
        const points = scoreFor(group.length);
        score += points;
        movesLeft = Math.max(0, movesLeft - 1);
        
        const avgR = group.reduce((s, x) => s + x.r, 0) / group.length;
        const avgC = group.reduce((s, x) => s + x.c, 0) / group.length;

        removeCells(group, points, avgR, avgC);
        
        setTimeout(() => {
            busy = false;
            afterBoardChanged();
        }, 260);
        drawUI();
    }

    function afterBoardChanged() {
        applyGravityAndCompact();
        renderBoard(); 
        
        const noMoves = !hasMoves(board);
        if (noMoves || movesLeft <= 0) {
            setTimeout(() => finishLevel(noMoves ? '死局' : '步数用完'), 500);
        }
    }

    function finishLevel(reason) {
        if (over) return;
        busy = true;
        
        const left = remainingCount();
        const bonus = left === 0 ? 1000 : (left <= 5 ? 500 : (left <= 10 ? 200 : 0));
        const target = levelTarget(level);
        const pass = (score + bonus) >= target;

        $('#ps-modal-title').text(pass ? '🎉 关卡通过！' : '💥 挑战失败');
        $('#ps-modal-text').html(`得分：${score} (+${bonus}分奖励)<br>目标：${target}<br>原因：${reason}`);
        $('#ps-restart').text(pass ? '进入下一关' : '重新开始');
        $modal.css('display', 'flex');
        
        if (pass) {
            $('#ps-restart').off('click').on('click', () => {
                level++;
                movesLeft = moveLimit(level);
                board = makeBoard();
                while (!hasMoves(board)) board = makeBoard();
                over = false;
                busy = false;
                $modal.hide();
                renderBoard();
            });
        } else {
            over = true;
            $('#ps-restart').off('click').on('click', () => startGame());
        }
    }

    $shuffleBtn.on('click', () => {
        if (busy || over || shuffleLeft <= 0 || movesLeft <= 0) return;
        const slots = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (board[r][c]) slots.push({ r, c });
        if (slots.length <= 1) return;

        busy = true;
        movesLeft--;
        shuffleLeft--;
        
        for (let attempt = 0; attempt < 18; attempt++) {
            const shuffled = slots.map(pos => board[pos.r][pos.c]).sort(() => Math.random() - .5);
            const next = board.map(row => row.slice());
            slots.forEach((pos, i) => { next[pos.r][pos.c] = shuffled[i]; });
            if (hasMoves(next) || attempt === 17) { board = next; break; }
        }
        
        renderBoard();
        setTimeout(() => { busy = false; drawUI(); }, 300);
    });

    $singleBtn.on('click', () => {
        if (busy || over || singleLeft <= 0 || movesLeft <= 0) return;
        toolMode = toolMode === 'single' ? '' : 'single';
        drawUI();
    });

    function startGame() {
        level = 1;
        score = 0;
        movesLeft = moveLimit(level);
        shuffleLeft = 3;
        singleLeft = 3;
        toolMode = '';
        over = false;
        busy = false;
        popstarNodes.forEach(el => el.remove());
        popstarNodes.clear();
        $modal.hide();
        
        board = makeBoard();
        while (!hasMoves(board)) board = makeBoard();
        
        renderBoard();
    }

    startGame();
}
