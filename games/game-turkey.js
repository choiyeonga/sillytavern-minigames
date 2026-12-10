export function init(container) {
    container.empty();

    const styleId = 'game-turkey-original-final';
    if (!$('#' + styleId).length) {
        const css = `
        .tk-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 420px; height: 100%; font-family: sans-serif; user-select: none; touch-action: none; }
        .tk-top { width: 100%; display: flex; justify-content: space-between; margin-bottom: 10px; gap: 5px; }
        .tk-stat { background: var(--bg-card, #313244); padding: 5px 10px; border-radius: 8px; flex: 1; text-align: center; }
        .tk-stat small { display: block; color: var(--text-sub, #a6adc8); font-size: 11px; }
        .tk-stat b { color: var(--text-main, #cdd6f4); font-size: 16px; }
        
        .tk-board { 
            position: relative; width: 100%; flex: 1; min-height: 350px; max-height: 500px; aspect-ratio: 8 / 10; 
            background: var(--bg-play, #1e1e2e); border-radius: 12px; 
            overflow: hidden; margin-bottom: 10px; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5); 
            touch-action: none;
        }
        
        .tk-block { 
            position: absolute; border-radius: 6px; border: 2px solid rgba(255,255,255,0.2);
            display: flex; justify-content: center; align-items: center;
            font-size: 16px; font-weight: bold; color: #fff;
            box-shadow: inset 0 -3px 0 rgba(0,0,0,0.2); cursor: grab;
            transition: left 0.15s, top 0.15s, transform 0.15s;
            touch-action: none;
            will-change: left, top;
        }
        /* 原版的上推动画 */
        .tk-block.row-push { transition: none; }
        .tk-block.row-push.run { transition: top 0.24s ease-in-out; }
        
        .tk-block.sel { transform: scale(1.05); z-index: 10; box-shadow: 0 0 10px #fff; border-color: #fff; cursor: grabbing; }
        .tk-block.dim { opacity: 0.4; pointer-events: none; }
        .tk-block.shatter { animation: tk-shatter 0.3s forwards; pointer-events: none; }
        @keyframes tk-shatter { 100% { transform: scale(0) rotate(45deg); opacity: 0; } }
        
        .tk-tools { display: flex; gap: 10px; width: 100%; padding-bottom: 10px; }
        .tk-btn { flex: 1; padding: 10px; border-radius: 8px; border: none; background: var(--bg-card, #45475a); color: var(--text-main, #cdd6f4); font-weight: bold; cursor: pointer; transition: 0.2s; }
        .tk-btn.active { background: var(--accent, #89b4fa); color: #11111b; }
        .tk-btn:disabled { opacity: 0.5; }
        
        .tk-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; border-radius: 12px; backdrop-filter: blur(4px); }
        .tk-overlay h2 { color: #fff; margin-bottom: 20px; }
        .tk-btn-restart { padding: 10px 24px; border-radius: 20px; border: none; background: var(--accent, #4f8df7); color: #fff; font-weight: bold; font-size: 16px; cursor: pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="tk-wrapper">
        <div class="tk-top">
            <div class="tk-stat"><small>分数</small><b id="tk-score">0</b></div>
            <div class="tk-stat"><small>消除</small><b id="tk-lines">0</b></div>
            <div class="tk-stat"><small>连击</small><b id="tk-combo">0</b></div>
        </div>
        <div class="tk-board" id="tk-board">
            <div class="tk-overlay" id="tk-overlay">
                <h2 id="tk-overlay-title">游戏结束</h2>
                <button class="tk-btn-restart" id="tk-restart">再来一局</button>
            </div>
        </div>
        <div class="tk-tools">
            <button class="tk-btn" data-tool="thunder">☁ 云雷 <span id="tk-thunder">3</span></button>
            <button class="tk-btn" data-tool="stardust">✦ 星尘 <span id="tk-stardust">3</span></button>
            <button class="tk-btn" data-tool="hammer">🔨 粉碎 <span id="tk-hammer">3</span></button>
        </div>
    </div>
    `;
    container.html(html);

    const $board = $('#tk-board'), $overlay = $('#tk-overlay');
    const $score = $('#tk-score'), $lines = $('#tk-lines'), $combo = $('#tk-combo');

    const W = 8, H = 10, COLORS = ['#FF7B7B','#FFD66B','#5FD1C8','#6CA8FF','#B28DFF'];
    const delay = ms => new Promise(r => setTimeout(r, ms));
    const rid = () => 'tk_' + Math.random().toString(36).slice(2, 8);

    let st = { blocks: [], score: 0, moves: 0, combo: 0, tools: { thunder: 3, stardust: 3, hammer: 3 }, details: { clearedLines: 0, maxCombo: 0 }, over: false };
    let busy = false, selectedTool = '', drag = null;
    let pushResolve = null;

    const blockElements = new Map();

    function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

    function rowBlocks(row, opts={}) {
        const maxOcc = 7, needOne = opts.needOne || false;
        for (let tries = 0; tries < 80; tries++) {
            const occ = Math.max(4, Math.min(maxOcc, 4 + Math.floor(Math.random() * 4)));
            let lengths = [], left = occ;
            if (needOne) { lengths.push(1); left--; }
            while (left > 0 && lengths.length < 4) {
                const maxLen = Math.min(4, left), l = Math.min(left, 1 + Math.floor(Math.random() * maxLen));
                lengths.push(l); left -= l;
            }
            if (left > 0) continue;
            lengths = shuffleArray(lengths);
            const cells = Array(W).fill(0), blocks = [];
            for (const len of lengths) {
                let starts = [];
                for (let c = 0; c <= W - len; c++) {
                    let ok = true; for (let k = 0; k < len; k++) if (cells[c + k]) ok = false;
                    if (ok) starts.push(c);
                }
                if (!starts.length) break;
                const col = starts[Math.floor(Math.random() * starts.length)];
                for (let k = 0; k < len; k++) cells[col + k] = 1;
                blocks.push({ id: rid(), row, col, len, color: COLORS[Math.floor(Math.random() * COLORS.length)] });
            }
            if (blocks.length === lengths.length) return blocks;
        }
        return [{ id: rid(), row, col: 0, len: 1, color: COLORS[0] }, { id: rid(), row, col: 3, len: 2, color: COLORS[1] }];
    }

    function grid(ignore) {
        const g = Array.from({ length: H }, () => Array(W).fill(null));
        st.blocks.forEach(b => { if (b.id === ignore) return; for (let c = b.col; c < b.col + b.len; c++) if (b.row >= 0 && b.row < H) g[b.row][c] = b; });
        return g;
    }

    function canAt(b, col) {
        if (col < 0 || col + b.len > W) return false;
        const g = grid(b.id);
        for (let c = col; c < col + b.len; c++) if (g[b.row][c]) return false;
        return true;
    }

    function highest() { return st.blocks.length ? Math.min(...st.blocks.map(b => b.row)) : H; }
    function occupiedRows() { return new Set(st.blocks.map(b => b.row).filter(r => r >= 0 && r < H)).size; }

    function gravity() {
        let moved = false, any = true;
        while (any) {
            any = false;
            const bs = st.blocks.slice().sort((a, b) => b.row - a.row);
            for (const b of bs) {
                if (b.row >= H - 1) continue;
                const g = grid(b.id); 
                let ok = true;
                for (let c = b.col; c < b.col + b.len; c++) {
                    if (g[b.row + 1] && g[b.row + 1][c]) ok = false;
                }
                if (ok) { b.row++; moved = any = true; }
            }
        }
        return moved;
    }

    function fullRows() {
        const g = grid(), rows = [];
        for (let r = 0; r < H; r++) {
            let full = true;
            for (let c = 0; c < W; c++) if (!g[r][c]) { full = false; break; }
            if (full) rows.push(r);
        }
        return rows;
    }

    async function settle(countCombo) {
        let chain = 0, total = 0;
        gravity(); draw(); await delay(120);
        let rows = fullRows();
        while (rows.length) {
            chain++; total += rows.length;
            rows.forEach(r => {
                const els = st.blocks.filter(b => b.row === r);
                els.forEach(b => blockElements.get(b.id)?.classList.add('shatter'));
            });
            await delay(200);
            const set = new Set(rows);
            st.blocks = st.blocks.filter(b => !set.has(b.row));
            const base = 100 * rows.length * rows.length, mult = 1 + (chain - 1) * .5;
            st.score += Math.round(base * mult);
            st.details.clearedLines += rows.length;
            gravity(); draw(); await delay(120);
            rows = fullRows();
        }
        if (countCombo) {
            if (total) { st.combo++; if (st.combo >= 2) st.score += 50 * (st.combo - 1); }
            else st.combo = 0;
            st.details.maxCombo = Math.max(st.details.maxCombo, st.combo);
        }
        return total;
    }

    // === 核心还原：原版推入与补牌逻辑 ===
    function addRow() {
        st.blocks.forEach(b => b.row--);
        const needOne = highest() <= 1;
        const bs = rowBlocks(9, { needOne });
        st.blocks.push(...bs);
        if (st.blocks.some(b => b.row < 0)) gameOver();
    }

    function refillToThreeRows() {
        gravity(); 
        const rows = Array.from(new Set(st.blocks.map(b => b.row))).sort((a,b)=>a-b); 
        const keepRows = rows.slice(-1); 
        if(keepRows.length){ 
            st.blocks = st.blocks.filter(b => b.row === keepRows[0]).map(b => Object.assign(b, { row: 7 })); 
            for(let r = 8; r < 10; r++) addGeneratedRow(r); 
        } else { 
            st.blocks = []; 
            for(let r = 7; r < 10; r++) addGeneratedRow(r); 
        } 
    }

    function addGeneratedRow(row) {
        const bs = rowBlocks(row);
        st.blocks.push(...bs);
    }

    async function refillIfAlmostClear() {
        if (st.over) return false;
        gravity();
        if (occupiedRows() > 1) return false;
        
        st.score += 300;
        for (let attempt = 0; attempt < 3 && !st.over && occupiedRows() <= 1; attempt++) {
            refillToThreeRows();
            draw();
            await delay(360);
            await settle(false);
            gravity();
        }
        if (!st.over && occupiedRows() <= 1) { refillToThreeRows(); draw(); }
        return true;
    }

    function animateRowPush() {
        const blocks = $board.find('.tk-block').toArray();
        if (!blocks.length) return Promise.resolve();
        
        // 强制清除之前的动画残留
        $(blocks).removeClass('row-push run');
        void $board[0].offsetHeight; 
        
        return new Promise(resolve => {
            pushResolve = resolve;
            $(blocks).addClass('row-push');
            requestAnimationFrame(() => {
                if (st.over) { if(pushResolve) pushResolve(); return; }
                $(blocks).addClass('run');
                setTimeout(() => {
                    $(blocks).removeClass('row-push run');
                    if (pushResolve) { pushResolve(); pushResolve = null; }
                }, 240);
            });
        });
    }

    async function afterMove() {
        const cleared = await settle(true);
        if (st.over) return;
        
        // 如果消除了，检查是否快空了
        const refilled = cleared ? await refillIfAlmostClear() : false;
        if (st.over) return;

        if (!refilled) {
            addRow(); // 整体上移，底部生成新行
            if (!st.over) {
                draw();
                await animateRowPush(); // 播放被顶上去的动画
                if (!st.over) {
                    await settle(false);
                    await refillIfAlmostClear();
                }
            }
        }
        draw();
    }

    function gameOver() {
        st.over = true;
        $('#tk-overlay-title').text(`游戏结束 得分:${st.score}`);
        $overlay.css('display', 'flex');
        if (window.saveMinigameScore) window.saveMinigameScore('turkey', st.score);
    }

    function draw() {
        if (st.over) return;
        const cell = $board.width() / W;
        
        $score.text(st.score); $lines.text(st.details.clearedLines); $combo.text(st.combo);

        $('.tk-btn').each(function () {
            const t = $(this).data('tool');
            $(this).toggleClass('active', selectedTool === t);
            $(this).prop('disabled', st.tools[t] <= 0);
            $(`#tk-${t}`).text(st.tools[t]);
        });

        const live = new Set(st.blocks.map(b => b.id));
        blockElements.forEach((el, id) => { if (!live.has(id)) { el.remove(); blockElements.delete(id); } });

        st.blocks.forEach(b => {
            let el = blockElements.get(b.id);
            if (!el) {
                el = $(`<div class="tk-block" data-id="${b.id}"><span>${['-v-','^v^','owo','-u-','>v<','^_^','ouo','-ᴗ-','>u<','uvu'][Math.floor(Math.random()*10)]}</span></div>`);
                el.on('pointerdown', e => { e.preventDefault(); startDrag(e, b.id); });
                el.on('click', e => { if (selectedTool) useTool(b); });
                $board.append(el);
                blockElements.set(b.id, el);
            }
            el.toggleClass('dim', selectedTool === 'hammer' && b.len <= 1);
            el.css({
                left: (b.col * cell + 2) + 'px', top: (b.row * cell + 2) + 'px',
                width: (b.len * cell - 4) + 'px', height: (cell - 4) + 'px',
                background: b.color
            });
        });
    }

    function startDrag(e, id) {
        if (busy || st.over || selectedTool) return;
        const b = st.blocks.find(x => x.id === id);
        if (!b) return;
        const cell = $board.width() / W;
        drag = { id, startX: e.clientX, startCol: b.col, col: b.col, cell };
        blockElements.get(id)?.addClass('sel');
        
        $(document).off('pointermove.tk pointerup.tk pointercancel.tk')
                   .on('pointermove.tk', moveDrag)
                   .on('pointerup.tk pointercancel.tk', endDrag);
    }

    function moveDrag(e) {
        if (!drag) return;
        e.preventDefault();
        
        const b = st.blocks.find(x => x.id === drag.id);
        if (!b) return;
        
        let col = drag.startCol + Math.round((e.clientX - drag.startX) / drag.cell);
        col = Math.max(0, Math.min(W - b.len, col));
        
        if (canAt(b, col)) { drag.col = col; }
        
        const el = blockElements.get(b.id);
        if(el) el.css('left', (drag.col * drag.cell + 2) + 'px');
    }

    async function endDrag(e) {
        $(document).off('pointermove.tk pointerup.tk pointercancel.tk');
        const d = drag; 
        drag = null;
        if (!d) return;
        
        const b = st.blocks.find(x => x.id === d.id);
        blockElements.get(d.id)?.removeClass('sel');
        
        if (!b || d.col === b.col || !canAt(b, d.col)) { 
            draw(); 
            return; 
        }
        
        busy = true;
        b.col = d.col;
        st.moves++;
        draw();
        
        try {
            await delay(150);
            await afterMove();
        } finally {
            busy = false; 
        }
    }

    async function useTool(b) {
        if (busy || st.over || !selectedTool) return;
        if (selectedTool === 'hammer' && b.len <= 1) return;
        
        const t = selectedTool;
        selectedTool = ''; st.tools[t]--;
        busy = true;

        try {
            if (t === 'thunder') {
                const cx = b.col + Math.floor(b.len / 2), cy = b.row;
                const doomed = st.blocks.filter(x => {
                    for (let c = x.col; c < x.col + x.len; c++) if (Math.abs(c - cx) <= 1 && Math.abs(x.row - cy) <= 1) return true;
                    return false;
                });
                doomed.forEach(x => blockElements.get(x.id)?.classList.add('shatter'));
                await delay(300);
                st.blocks = st.blocks.filter(x => !doomed.some(y => y.id === x.id));
            } 
            else if (t === 'stardust') {
                st.blocks = st.blocks.filter(x => x.color !== b.color);
            } 
            else if (t === 'hammer') {
                st.blocks = st.blocks.filter(x => x.id !== b.id);
                for (let c = 0; c < b.len; c++) st.blocks.push({ id: rid(), row: b.row, col: b.col + c, len: 1, color: b.color });
            }
            await settle(false);
            await refillIfAlmostClear();
        } finally {
            draw();
            busy = false;
        }
    }

    $('.tk-btn').on('click', function () {
        if (busy || st.over) return;
        const t = $(this).data('tool');
        if (st.tools[t] <= 0) return;
        selectedTool = selectedTool === t ? '' : t;
        draw();
    });

    $('#tk-restart').on('click', () => {
        $overlay.hide();
        st = { blocks: [], score: 0, moves: 0, combo: 0, tools: { thunder: 3, stardust: 3, hammer: 3 }, details: { clearedLines: 0, maxCombo: 0 }, over: false };
        busy = false; selectedTool = ''; drag = null;
        blockElements.forEach(el => el.remove());
        blockElements.clear();
        for (let r = 7; r < 10; r++) addGeneratedRow(r);
        gravity();
        draw();
    });

    // 启动，原版初始给3行
    for (let r = 7; r < 10; r++) addGeneratedRow(r);
    gravity();
    draw();
    $(window).off('resize.tk').on('resize.tk', draw);
}
