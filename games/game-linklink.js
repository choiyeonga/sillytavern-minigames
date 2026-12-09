export function init(container) {
    container.empty();

    const styleId = 'game-linklink-style';
    if (!$('#' + styleId).length) {
        const css = `
        .ll-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 460px; font-family: sans-serif; user-select: none; }
        .ll-top { display: flex; justify-content: space-between; align-items: center; width: 100%; margin-bottom: 10px; background: #313244; padding: 8px 12px; border-radius: 8px; box-sizing: border-box; }
        .ll-level { font-size: 14px; color: #a6adc8; }
        .ll-level b { font-size: 16px; color: #89b4fa; }
        .ll-time { font-size: 18px; font-weight: bold; color: #a6e3a1; font-variant-numeric: tabular-nums; transition: color 0.3s; }
        .ll-time.warn { color: #f9e2af; }
        .ll-time.danger { color: #f38ba8; animation: ll-pulse-text 0.5s infinite alternate; }
        @keyframes ll-pulse-text { from { opacity: 1; } to { opacity: 0.5; } }
        
        .ll-boardwrap { position: relative; width: 100%; display: flex; justify-content: center; }
        .ll-board { 
            position: relative; width: 100%; display: grid; gap: 2px; 
            background: #1e1e2e; padding: 6px; border-radius: 12px; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5); 
            touch-action: none; box-sizing: border-box;
        }
        .ll-tile { 
            background: #f8fafc; border-radius: 6px; border: none; font-size: 22px;
            display: flex; justify-content: center; align-items: center;
            box-shadow: 0 2px 4px rgba(0,0,0,0.3), inset 0 -2px 0 rgba(0,0,0,0.1); 
            transition: transform 0.1s, opacity 0.2s, background 0.2s; cursor: pointer;
            aspect-ratio: 1/1; padding: 0;
        }
        .ll-tile.empty { background: #1e1e2e; box-shadow: none; cursor: default; pointer-events: none; }
        .ll-tile.stone { background: #585b70; box-shadow: inset 0 4px 8px rgba(0,0,0,0.6); pointer-events: none; }
        .ll-tile.sel { transform: scale(0.9); background: #89b4fa; border: 2px solid #111; z-index: 2; }
        .ll-tile.hint { animation: ll-pulse 1s infinite alternate; }
        @keyframes ll-pulse { from { box-shadow: 0 0 0 rgba(166,227,161,0); } to { box-shadow: 0 0 15px #a6e3a1; } }
        .ll-tile.gone { opacity: 0; pointer-events: none; }
        
        .ll-line { position: absolute; inset: 0; pointer-events: none; z-index: 10; }
        .ll-line path { fill: none; stroke: #89b4fa; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5)); }
        
        .ll-tools { display: flex; gap: 10px; width: 100%; margin-top: 15px; }
        .ll-btn { flex: 1; padding: 10px; border-radius: 8px; border: none; background: #45475a; color: #cdd6f4; font-weight: bold; cursor: pointer; transition: 0.2s; }
        .ll-btn.active { background: #89b4fa; color: #11111b; }
        .ll-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        
        .ll-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; border-radius: 12px; backdrop-filter: blur(4px); }
        .ll-overlay h2 { color: #fff; margin-bottom: 10px; }
        .ll-overlay p { color: #a6adc8; margin-bottom: 20px; }
        .ll-btn-restart { padding: 10px 24px; border-radius: 20px; border: none; background: #4f8df7; color: #fff; font-weight: bold; font-size: 16px; cursor: pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="ll-wrapper">
        <div class="ll-top">
            <div class="ll-level">关卡 <b id="ll-level">1</b></div>
            <div class="ll-time" id="ll-time">03:00</div>
        </div>
        <div class="ll-boardwrap">
            <div class="ll-board" id="ll-board">
                <div class="ll-overlay" id="ll-overlay">
                    <h2 id="ll-overlay-title">游戏结束</h2>
                    <p id="ll-overlay-text"></p>
                    <button class="ll-btn-restart" id="ll-restart">重新开始</button>
                </div>
            </div>
        </div>
        <div class="ll-tools">
            <button class="ll-btn" id="ll-hint">提示 <span id="ll-hint-c">3</span></button>
            <button class="ll-btn" id="ll-shuffle">洗牌 <span id="ll-shuffle-c">3</span></button>
        </div>
    </div>
    `;
    container.html(html);

    const $board = $('#ll-board'), $overlay = $('#ll-overlay');
    const $levelEl = $('#ll-level'), $timeEl = $('#ll-time');
    const $hintBtn = $('#ll-hint'), $shuffleBtn = $('#ll-shuffle');
    const $hintC = $('#ll-hint-c'), $shuffleC = $('#ll-shuffle-c');

    const EMOJIS = ['🍓','🍊','🍋','🍎','🍇','🍉','🍒','🍑','🥝','🍄','🌻','🌙','⭐','☁️','🐟','🐚','🍬','🧁','🔔','🐾'];
    
    // 时间大幅增加：第一关180秒(3分钟)，后续保持150秒以上
    const LEVELS = [
        { rows: 6, cols: 6, time: 180, icons: 10, mode: 'none' },
        { rows: 6, cols: 8, time: 180, icons: 12, mode: 'none' },
        { rows: 6, cols: 8, time: 170, icons: 12, mode: 'down' },
        { rows: 8, cols: 8, time: 160, icons: 16, mode: 'left' },
        { rows: 8, cols: 10, time: 150, icons: 20, mode: 'hCenter' }
    ];

    let st = { rows: 6, cols: 6, board: [], level: 1, timeLeft: 180, combo: 0, maxCombo: 0, tools: { hint: 3, shuffle: 3 } };
    let selected = null, busy = false, over = false;
    let timer = null, fadingTiles = new Map();
    let lastMatchTime = 0; // 用于计算连击

    const delay = ms => new Promise(r => setTimeout(r, ms));
    const shuffleArray = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    // === 核心寻路算法 ===
    function inRange(r, c) { return r >= -1 && r <= st.rows && c >= -1 && c <= st.cols; }
    function passable(r, c, b, a, z) {
        if ((r === a.r && c === a.c) || (r === z.r && c === z.c)) return true;
        if (r < 0 || r >= st.rows || c < 0 || c >= st.cols) return true;
        return !b[r][c];
    }
    function findPath(a, z, b = st.board) {
        if (!a || !z || b[a.r]?.[a.c] !== b[z.r]?.[z.c]) return null;
        const dirs = [[0,1],[1,0],[0,-1],[-1,0]], q = []; let seq = 0; const seen = new Map();
        dirs.forEach((d, i) => {
            const nr = a.r + d[0], nc = a.c + d[1];
            if (inRange(nr, nc) && passable(nr, nc, b, a, z)) {
                q.push({ r: nr, c: nc, dir: i, turns: 0, len: 1, path: [a, { r: nr, c: nc }], seq: seq++ });
            }
        });
        while (q.length) {
            q.sort((x, y) => x.turns - y.turns || x.len - y.len || x.seq - y.seq);
            const cur = q.shift(), key = cur.r + ',' + cur.c + ',' + cur.dir + ',' + cur.turns;
            if (seen.has(key) && seen.get(key) <= cur.len) continue;
            seen.set(key, cur.len);
            if (cur.r === z.r && cur.c === z.c) return simplifyPath(cur.path);
            for (let i = 0; i < 4; i++) {
                const nt = cur.turns + (i === cur.dir ? 0 : 1);
                if (nt > 2) continue;
                const nr = cur.r + dirs[i][0], nc = cur.c + dirs[i][1];
                if (!inRange(nr, nc) || !passable(nr, nc, b, a, z)) continue;
                q.push({ r: nr, c: nc, dir: i, turns: nt, len: cur.len + 1, path: cur.path.concat([{ r: nr, c: nc }]), seq: seq++ });
            }
        }
        return null;
    }
    function simplifyPath(path) {
        const out = [];
        for (let i = 0; i < path.length; i++) {
            if (i > 0 && i < path.length - 1) {
                const p = path[i - 1], c = path[i], n = path[i + 1];
                if ((p.r === c.r && c.r === n.r) || (p.c === c.c && c.c === n.c)) continue;
            }
            out.push(path[i]);
        }
        return out;
    }

    // === 生成关卡 ===
    function startLevel(lv) {
        const levelCfg = LEVELS[Math.min(lv - 1, LEVELS.length - 1)];
        st.rows = levelCfg.rows; st.cols = levelCfg.cols; st.level = lv;
        st.timeLeft = levelCfg.time;
        st.tools = { hint: 3, shuffle: 3 };
        st.board = [];
        selected = null; fadingTiles.clear();

        $board.css({ 'grid-template-columns': `repeat(${st.cols}, 1fr)` });
        
        for (let r = 0; r < st.rows; r++) st.board.push(Array(st.cols).fill(null));

        const pairs = [];
        const icons = EMOJIS.slice(0, levelCfg.icons);
        let totalTiles = st.rows * st.cols;
        if (totalTiles % 2 !== 0) totalTiles--;
        for (let i = 0; i < totalTiles / 2; i++) {
            const icon = icons[i % icons.length];
            pairs.push(icon, icon);
        }
        const shuffledIcons = shuffleArray(pairs);

        let idx = 0;
        for (let r = 0; r < st.rows; r++) {
            for (let c = 0; c < st.cols; c++) {
                if (idx < shuffledIcons.length) st.board[r][c] = shuffledIcons[idx++];
            }
        }

        while (countLegalPairs() === 0) reshuffle();

        draw();
        startTimer();
    }

    function countLegalPairs(b = st.board) {
        const pairs = [];
        for (let r1 = 0; r1 < st.rows; r1++) for (let c1 = 0; c1 < st.cols; c1++) {
            const v = b[r1][c1]; if (!v) continue;
            for (let r2 = r1; r2 < st.rows; r2++) for (let c2 = 0; c2 < st.cols; c2++) {
                if (r1 === r2 && c2 <= c1) continue;
                if (b[r2][c2] === v) {
                    const p = findPath({ r: r1, c: c1 }, { r: r2, c: c2 }, b);
                    if (p) pairs.push({ a: { r: r1, c: c1 }, b: { r: r2, c: c2 }, path: p });
                }
            }
        }
        return pairs;
    }

    // === 交互 ===
    $board.on('click', async (e) => {
        if (busy || over) return;
        const $tile = $(e.target).closest('.ll-tile');
        if (!$tile.length) return;
        const r = +$tile.data('r'), c = +$tile.data('c');
        const v = st.board[r][c];
        if (!v) return;

        if (selected && selected.r === r && selected.c === c) {
            $(`.ll-tile[data-r="${r}"][data-c="${c}"]`).removeClass('sel');
            selected = null;
            return;
        }

        if (!selected) {
            selected = { r, c };
            $tile.addClass('sel');
            return;
        }

        if (st.board[selected.r][selected.c] === v) {
            const path = findPath(selected, { r, c });
            if (path) {
                busy = true;
                await removePair(selected, { r, c }, path);
                busy = false;
            } else {
                $(`.ll-tile[data-r="${selected.r}"][data-c="${selected.c}"]`).removeClass('sel');
                selected = { r, c };
                $tile.addClass('sel');
            }
        } else {
            $(`.ll-tile[data-r="${selected.r}"][data-c="${selected.c}"]`).removeClass('sel');
            selected = { r, c };
            $tile.addClass('sel');
        }
    });

    async function removePair(a, b, path) {
        drawLine(path);
        await delay(150);
        
        const av = st.board[a.r][a.c], bv = st.board[b.r][b.c];
        st.board[a.r][a.c] = null;
        st.board[b.r][b.c] = null;
        
        fadingTiles.set(a.r + ',' + a.c, av);
        fadingTiles.set(b.r + ',' + b.c, bv);
        selected = null;
        draw();
        
        await delay(200);
        fadingTiles.delete(a.r + ',' + a.c);
        fadingTiles.delete(b.r + ',' + b.c);

        // === 连击加时机制 ===
        const now = Date.now();
        if (now - lastMatchTime < 3000) {
            st.combo++;
        } else {
            st.combo = 1;
        }
        lastMatchTime = now;
        st.maxCombo = Math.max(st.maxCombo, st.combo);

        if (st.combo >= 2) {
            st.timeLeft += 2; // 连击奖励 2 秒
            showComboText(`连击 ×${st.combo} +2s`);
        }

        if (st.board.flat().filter(Boolean).length === 0) {
            levelClear();
            return;
        }
        if (countLegalPairs().length === 0) {
            reshuffle();
        }
        draw();
    }

    function showComboText(text) {
        const $el = $('<div style="position:absolute; top:30%; left:50%; transform:translate(-50%,-50%); color:#a6e3a1; font-size:24px; font-weight:bold; text-shadow:0 2px 5px rgba(0,0,0,0.8); pointer-events:none; z-index:50; transition:all 0.8s ease-out;">' + text + '</div>');
        $board.append($el);
        setTimeout(() => {
            $el.css({ top: '20%', opacity: 0 });
            setTimeout(() => $el.remove(), 800);
        }, 100);
    }

    function drawLine(path) {
        $('.ll-line').remove();
        const rect = $board[0].getBoundingClientRect();
        const svg = $(`<svg class="ll-line" viewBox="0 0 ${rect.width} ${rect.height}"></svg>`);
        let d = '';
        
        path.forEach((p, i) => {
            const cell = $(`.ll-tile[data-r="${Math.max(0, Math.min(st.rows-1, p.r))}"][data-c="${Math.max(0, Math.min(st.cols-1, p.c))}"]`);
            const cr = cell[0].getBoundingClientRect();
            
            let x = cr.left - rect.left + cr.width / 2;
            let y = cr.top - rect.top + cr.height / 2;
            
            if (p.c < 0) x = 0; else if (p.c >= st.cols) x = rect.width;
            if (p.r < 0) y = 0; else if (p.r >= st.rows) y = rect.height;
            
            if (i === 0) d += `M ${x} ${y}`;
            else d += ` L ${x} ${y}`;
        });
        
        svg.append(`<path d="${d}"></path>`);
        $board.append(svg);
        setTimeout(() => svg.fadeOut(200, () => svg.remove()), 300);
    }

    // === 洗牌与结算 ===
    function reshuffle() {
        const cells = [];
        for (let r = 0; r < st.rows; r++) for (let c = 0; c < st.cols; c++) if (st.board[r][c]) cells.push({ r, c });
        const vals = cells.map(p => st.board[p.r][p.c]);
        for (let i = 0; i < 50; i++) {
            const shuffled = shuffleArray(vals);
            cells.forEach((p, idx) => st.board[p.r][p.c] = shuffled[idx]);
            if (countLegalPairs().length > 0) break;
        }
        draw();
    }

    async function levelClear() {
        stopTimer();
        $overlay.show();
        $('#ll-overlay-title').text('🎉 关卡通过！');
        $('#ll-overlay-text').text('即将进入下一关');
        await delay(1200);
        $overlay.hide();
        startLevel(st.level + 1);
    }

    function startTimer() {
        stopTimer();
        updateTimerDisplay();
        timer = setInterval(() => {
            if (busy || over) return;
            st.timeLeft--;
            updateTimerDisplay();

            if (st.timeLeft <= 0) {
                gameOver();
            }
        }, 1000);
    }

    function updateTimerDisplay() {
        const m = Math.floor(st.timeLeft / 60), s = st.timeLeft % 60;
        $timeEl.text(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
        $timeEl.removeClass('warn danger');
        if (st.timeLeft <= 10) $timeEl.addClass('danger');
        else if (st.timeLeft <= 30) $timeEl.addClass('warn');
    }

    function stopTimer() { if (timer) clearInterval(timer); timer = null; }

    function gameOver() {
        over = true;
        stopTimer();
        $overlay.show();
        $('#ll-overlay-title').text('⏰ 时间到');
        $('#ll-overlay-text').text(`最高连击：${st.maxCombo}`);
        $hintBtn.prop('disabled', true);
        $shuffleBtn.prop('disabled', true);
    }

    // === 渲染 ===
    function draw() {
        $levelEl.text(st.level);
        $hintC.text(st.tools.hint);
        $shuffleC.text(st.tools.shuffle);
        $hintBtn.prop('disabled', st.tools.hint <= 0 || over);
        $shuffleBtn.prop('disabled', st.tools.shuffle <= 0 || over);

        let html = '';
        for (let r = 0; r < st.rows; r++) for (let c = 0; c < st.cols; c++) {
            const key = r + ',' + c, v = st.board[r][c] || fadingTiles.get(key);
            const isSel = !fadingTiles.get(key) && selected && selected.r === r && selected.c === c;
            
            html += `<button class="ll-tile ${!v ? 'empty' : fadingTiles.get(key) ? 'gone' : isSel ? 'sel' : ''}" data-r="${r}" data-c="${c}">
                ${v ? v : ''}
            </button>`;
        }
        $board.html(html).append($overlay);
    }

    $hintBtn.on('click', () => {
        if (busy || over || st.tools.hint <= 0) return;
        st.tools.hint--;
        const pairs = countLegalPairs();
        if (pairs.length) {
            const p = pairs[0];
            $(`.ll-tile[data-r="${p.a.r}"][data-c="${p.a.c}"]`).addClass('hint');
            $(`.ll-tile[data-r="${p.b.r}"][data-c="${p.b.c}"]`).addClass('hint');
            setTimeout(() => $('.ll-tile').removeClass('hint'), 1500);
        }
        draw();
    });

    $shuffleBtn.on('click', () => {
        if (busy || over || st.tools.shuffle <= 0) return;
        st.tools.shuffle--;
        reshuffle();
    });

    $('#ll-restart').on('click', () => {
        $overlay.hide();
        over = false;
        startLevel(1);
    });

    // 启动
    startLevel(1);
}
