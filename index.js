/* ==========================================================================
   小游戏合集 (Mini Game Collection) — SillyTavern 第三方扩展
   包含：2048 / 贪吃蛇 / 记忆翻牌 / 猜数字
   入口：魔杖菜单「小游戏合集」，或斜杠命令 /小游戏
   ========================================================================== */

(() => {
    'use strict';

    const PANEL_ID = 'mgc-overlay';
    const MENU_ID = 'mgc_menu_item';
    const KEY_PREFIX = 'mgc:';

    /* ---------------------------------------------------------------- 工具 */

    const LS = {
        get(k, fallback) {
            try {
                const raw = localStorage.getItem(KEY_PREFIX + k);
                return raw === null ? fallback : JSON.parse(raw);
            } catch {
                return fallback;
            }
        },
        set(k, v) {
            try {
                localStorage.setItem(KEY_PREFIX + k, JSON.stringify(v));
            } catch {
                /* ignore */
            }
        },
    };

    const randInt = (n) => Math.floor(Math.random() * n);

    function roundRect(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    /* 通用方向键面板（移动端友好） */
    function makePad(onDir) {
        const pad = document.createElement('div');
        pad.className = 'mgc-pad';
        pad.innerHTML = `
            <div class="mgc-pad-row"><button type="button" data-dir="up">▲</button></div>
            <div class="mgc-pad-row">
                <button type="button" data-dir="left">◀</button>
                <button type="button" data-dir="down">▼</button>
                <button type="button" data-dir="right">▶</button>
            </div>`;
        pad.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-dir]');
            if (btn) onDir(btn.dataset.dir);
        });
        pad.addEventListener('mousedown', (e) => e.preventDefault());
        return pad;
    }

    /* 手指/鼠标滑动识别 */
    function bindSwipe(target, onSwipe) {
        let sx = 0, sy = 0, tracking = false;
        const start = (x, y) => { sx = x; sy = y; tracking = true; };
        const end = (x, y) => {
            if (!tracking) return;
            tracking = false;
            const dx = x - sx, dy = y - sy;
            if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) onSwipe(dx > 0 ? 'right' : 'left');
            else onSwipe(dy > 0 ? 'down' : 'up');
        };

        target.addEventListener('touchstart', (e) => {
            const t = e.touches[0];
            start(t.clientX, t.clientY);
        }, { passive: true });
        target.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
        target.addEventListener('touchend', (e) => {
            const t = e.changedTouches[0];
            end(t.clientX, t.clientY);
        });

        target.addEventListener('mousedown', (e) => start(e.clientX, e.clientY));
        target.addEventListener('mouseup', (e) => end(e.clientX, e.clientY));
    }

    /* ------------------------------------------------------------- 2048 */

    function createGame2048(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-2048">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>最高</span><b data-role="best">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn" data-role="new">重新开始</button>
                </div>
                <div class="mgc-board-wrap">
                    <div class="mgc-board" data-role="board"></div>
                    <div class="mgc-msg" data-role="msg"></div>
                </div>
                <div data-role="pad-slot"></div>
                <p class="mgc-tip">方向键 / WASD / 滑动合并相同数字，拼出 2048。</p>
            </div>`;

        const SIZE = 4;
        const boardEl = view.querySelector('[data-role="board"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const bestEl = view.querySelector('[data-role="best"]');

        let grid, score, best, over, won, newIdx;

        const slideLine = (vals) => {
            const nz = vals.filter((v) => v !== 0);
            const out = [];
            let gain = 0;
            for (let i = 0; i < nz.length; i++) {
                if (i + 1 < nz.length && nz[i] === nz[i + 1]) {
                    const merged = nz[i] * 2;
                    out.push(merged);
                    gain += merged;
                    i++;
                } else {
                    out.push(nz[i]);
                }
            }
            while (out.length < vals.length) out.push(0);
            return { out, gain, changed: out.some((v, i) => v !== vals[i]) };
        };

        const linePositions = (dir) => {
            const lines = [];
            for (let i = 0; i < SIZE; i++) {
                const line = [];
                for (let j = 0; j < SIZE; j++) {
                    if (dir === 'left') line.push([i, j]);
                    else if (dir === 'right') line.push([i, SIZE - 1 - j]);
                    else if (dir === 'up') line.push([j, i]);
                    else line.push([SIZE - 1 - j, i]);
                }
                lines.push(line);
            }
            return lines;
        };

        function addTile() {
            const empty = [];
            for (let r = 0; r < SIZE; r++) {
                for (let c = 0; c < SIZE; c++) {
                    if (!grid[r][c]) empty.push([r, c]);
                }
            }
            if (!empty.length) return;
            const [r, c] = empty[randInt(empty.length)];
            grid[r][c] = Math.random() < 0.9 ? 2 : 4;
            newIdx = r * SIZE + c;
        }

        function render() {
            boardEl.innerHTML = '';
            for (let r = 0; r < SIZE; r++) {
                for (let c = 0; c < SIZE; c++) {
                    const value = grid[r][c];
                    const cell = document.createElement('div');
                    cell.className = 'mgc-cell';
                    if (value) {
                        const tile = document.createElement('div');
                        const big = value > 2048;
                        tile.className = 'mgc-tile' + (r * SIZE + c === newIdx ? ' pop' : '');
                        tile.dataset.v = big ? 'big' : String(value);
                        if (big) tile.classList.add('is-big');
                        tile.textContent = value;
                        cell.appendChild(tile);
                    }
                    boardEl.appendChild(cell);
                }
            }
            scoreEl.textContent = score;
            bestEl.textContent = best;
        }

        function showMsg(text) {
            msgEl.textContent = text;
            msgEl.classList.add('mgc-show');
        }

        function canMove() {
            for (let r = 0; r < SIZE; r++) {
                for (let c = 0; c < SIZE; c++) {
                    if (!grid[r][c]) return true;
                    const v = grid[r][c];
                    if (c + 1 < SIZE && grid[r][c + 1] === v) return true;
                    if (r + 1 < SIZE && grid[r + 1][c] === v) return true;
                }
            }
            return false;
        }

        function checkState() {
            if (!won && grid.flat().some((v) => v >= 2048)) {
                won = true;
                showMsg('🎉 拼出 2048！还可以继续冲更高分');
                return;
            }
            if (!canMove()) {
                over = true;
                showMsg('没有可移动的方向了 · 点击「重新开始」再来一局');
            }
        }

        function move(dir) {
            if (over) return;
            let changed = false;
            let gained = 0;

            for (const line of linePositions(dir)) {
                const vals = line.map(([r, c]) => grid[r][c]);
                const res = slideLine(vals);
                if (res.changed) changed = true;
                gained += res.gain;
                line.forEach(([r, c], i) => { grid[r][c] = res.out[i]; });
            }

            if (!changed) return;

            score += gained;
            if (score > best) {
                best = score;
                LS.set('2048best', best);
            }
            addTile();
            render();
            checkState();
        }

        function reset() {
            grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
            score = 0;
            over = false;
            won = false;
            newIdx = -1;
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            addTile();
            addTile();
            render();
        }

        best = LS.get('2048best', 0);

        view.querySelector('[data-role="new"]').addEventListener('click', reset);

        const padSlot = view.querySelector('[data-role="pad-slot"]');
        padSlot.replaceWith(makePad((dir) => move(dir)));

        bindSwipe(boardEl, (dir) => move(dir));

        /* 键盘拦截：返回 true 表示已处理 */
        function onKey(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return false;
            const map = {
                ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
                w: 'up', s: 'down', a: 'left', d: 'right',
                W: 'up', S: 'down', A: 'left', D: 'right',
            };
            const dir = map[e.key];
            if (!dir) return false;
            move(dir);
            return true;
        }

        reset();

        return {
            activate() { render(); },
            deactivate() {},
            onKey,
        };
    }

    /* ------------------------------------------------------------ 贪吃蛇 */

    function createGameSnake(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-snake">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>得分</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>最高</span><b data-role="best">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn" data-role="new">重新开始</button>
                </div>
                <div class="mgc-canvas-wrap" data-role="wrap">
                    <canvas data-role="canvas"></canvas>
                    <div class="mgc-msg mgc-show" data-role="msg">按方向键 / 滑动开始</div>
                </div>
                <div data-role="pad-slot"></div>
                <p class="mgc-tip">吃到红色果实变长，撞墙或撞到自己就结束。空格键暂停/继续。</p>
            </div>`;

        const GRID = 18;
        const wrap = view.querySelector('[data-role="wrap"]');
        const canvas = view.querySelector('[data-role="canvas"]');
        const ctx = canvas.getContext('2d');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const bestEl = view.querySelector('[data-role="best"]');

        let cell = 20;
        let size = GRID * cell;
        let body = [];
        let food = null;
        let dir = { x: 1, y: 0 };
        let nextDir = null;
        let state = 'idle'; // idle | running | paused | over
        let score = 0;
        let best = LS.get('snakeBest', 0);
        let stepMs = 190;
        let rafId = null;
        let lastTs = 0;
        let acc = 0;

        bestEl.textContent = best;

        function resize() {
            if (!view.classList.contains('mgc-active')) return;
            const w = wrap.clientWidth || 320;
            const target = Math.min(Math.max(w, 240), 420);
            cell = Math.floor(target / GRID);
            size = cell * GRID;
            const dpr = window.devicePixelRatio || 1;
            canvas.style.width = size + 'px';
            canvas.style.height = size + 'px';
            canvas.width = Math.floor(size * dpr);
            canvas.height = Math.floor(size * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            draw();
        }

        function placeFood() {
            const free = [];
            for (let y = 0; y < GRID; y++) {
                for (let x = 0; x < GRID; x++) {
                    if (!body.some((s) => s.x === x && s.y === y)) free.push({ x, y });
                }
            }
            food = free.length ? free[randInt(free.length)] : null;
        }

        function draw() {
            ctx.clearRect(0, 0, size, size);
            ctx.fillStyle = '#0f1319';
            ctx.fillRect(0, 0, size, size);

            ctx.strokeStyle = 'rgba(255,255,255,0.05)';
            ctx.lineWidth = 1;
            for (let i = 1; i < GRID; i++) {
                ctx.beginPath();
                ctx.moveTo(i * cell, 0);
                ctx.lineTo(i * cell, size);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(0, i * cell);
                ctx.lineTo(size, i * cell);
                ctx.stroke();
            }

            if (food) {
                const cx = (food.x + 0.5) * cell;
                const cy = (food.y + 0.5) * cell;
                const r = cell * 0.32;
                ctx.fillStyle = '#ff5c6c';
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,0.6)';
                ctx.beginPath();
                ctx.arc(cx - r * 0.32, cy - r * 0.36, r * 0.26, 0, Math.PI * 2);
                ctx.fill();
            }

            for (let i = body.length - 1; i >= 0; i--) {
                const seg = body[i];
                const head = i === 0;
                ctx.fillStyle = head ? '#7bf0a8' : `rgba(64,190,124,${0.92 - i * 0.012})`;
                roundRect(ctx, seg.x * cell + 1.5, seg.y * cell + 1.5, cell - 3, cell - 3, cell * 0.26);
                ctx.fill();
            }

            /* 蛇头眼睛：沿朝向偏移，并以朝向的法线左右分开 */
            if (body.length) {
                const h = body[0];
                const cx = (h.x + 0.5) * cell;
                const cy = (h.y + 0.5) * cell;
                const side = { x: -dir.y, y: dir.x };
                const ahead = cell * 0.12;
                const spread = cell * 0.2;
                const eyeR = cell * 0.085;
                ctx.fillStyle = '#0f1319';
                for (const s of [1, -1]) {
                    ctx.beginPath();
                    ctx.arc(
                        cx + dir.x * ahead + side.x * spread * s,
                        cy + dir.y * ahead + side.y * spread * s,
                        eyeR, 0, Math.PI * 2,
                    );
                    ctx.fill();
                }
            }
        }

        function setMsg(text, show) {
            msgEl.textContent = text;
            msgEl.classList.toggle('mgc-show', !!show);
        }

        function stopLoop() {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = null;
            lastTs = 0;
            acc = 0;
        }

        function loop(ts) {
            if (state !== 'running') { stopLoop(); return; }
            rafId = requestAnimationFrame(loop);
            if (!lastTs) lastTs = ts;
            const dt = Math.min(ts - lastTs, 200);
            lastTs = ts;
            acc += dt;
            while (acc >= stepMs) {
                acc -= stepMs;
                step();
                if (state !== 'running') { stopLoop(); draw(); return; }
            }
            draw();
        }

        function step() {
            if (nextDir) { dir = nextDir; nextDir = null; }
            const head = { x: body[0].x + dir.x, y: body[0].y + dir.y };

            if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID ||
                body.some((s) => s.x === head.x && s.y === head.y)) {
                gameOver('撞到啦 · 得分 ' + score);
                return;
            }

            body.unshift(head);

            if (food && head.x === food.x && head.y === food.y) {
                score += 1;
                scoreEl.textContent = score;
                if (score > best) {
                    best = score;
                    LS.set('snakeBest', best);
                    bestEl.textContent = best;
                }
                stepMs = Math.max(85, 190 - score * 5);
                placeFood();
                if (!food) {
                    gameOver('🎉 铺满全场通关！');
                }
            } else {
                body.pop();
            }
        }

        function gameOver(reason) {
            state = 'over';
            stopLoop();
            draw();
            setMsg(reason + ' · 点「重新开始」或按方向键重来', true);
        }

        function start() {
            body = [{ x: 6, y: Math.floor(GRID / 2) }, { x: 5, y: Math.floor(GRID / 2) }, { x: 4, y: Math.floor(GRID / 2) }];
            dir = { x: 1, y: 0 };
            nextDir = null;
            score = 0;
            stepMs = 190;
            scoreEl.textContent = '0';
            placeFood();
            state = 'idle';
            stopLoop();
            draw();
            setMsg('按方向键 / 滑动开始', true);
        }

        function turn(nx, ny) {
            if (state === 'over') { start(); }
            if (state === 'idle' || state === 'paused') {
                state = 'running';
                setMsg('', false);
                stopLoop();
                lastTs = 0;
                acc = 0;
                rafId = requestAnimationFrame(loop);
            }
            const base = nextDir || dir;
            if ((base.x === nx && base.y === ny) || (base.x === -nx && base.y === -ny)) return;
            nextDir = { x: nx, y: ny };
        }

        function togglePause() {
            if (state === 'running') {
                state = 'paused';
                stopLoop();
                setMsg('已暂停 · 按方向键或空格继续', true);
            } else if (state === 'paused' || state === 'idle') {
                state = 'running';
                setMsg('', false);
                stopLoop();
                lastTs = 0;
                acc = 0;
                rafId = requestAnimationFrame(loop);
            }
        }

        view.querySelector('[data-role="new"]').addEventListener('click', start);

        const padSlot = view.querySelector('[data-role="pad-slot"]');
        padSlot.replaceWith(makePad((d) => {
            const map = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
            const [x, y] = map[d];
            turn(x, y);
        }));

        bindSwipe(canvas, (d) => {
            const map = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
            const [x, y] = map[d];
            turn(x, y);
        });

        function onKey(e) {
            const key = e.key;
            if (key === ' ') {
                togglePause();
                return true;
            }
            const map = {
                ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
                w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
                W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
            };
            const v = map[key];
            if (!v) return false;
            turn(v[0], v[1]);
            return true;
        }

        const onResize = () => resize();
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);

        start();
        requestAnimationFrame(resize);

        return {
            activate() {
                requestAnimationFrame(resize);
                if (state === 'running') {
                    stopLoop();
                    lastTs = 0;
                    acc = 0;
                    rafId = requestAnimationFrame(loop);
                } else if (state === 'paused') {
                    setMsg('已暂停 · 按方向键或空格继续', true);
                }
            },
            deactivate() {
                if (state === 'running') {
                    state = 'paused';
                    stopLoop();
                    setMsg('已暂停 · 按方向键或空格继续', true);
                } else {
                    stopLoop();
                }
            },
            onKey,
        };
    }

    /* ---------------------------------------------------------- 记忆翻牌 */

    function createGameMemory(view) {
        const ICONS = ['🍎', '🍋', '🍇', '🍒', '🥝', '🍑', '🍍', '🍉'];
        const LOCK_MS = 650;

        view.innerHTML = `
            <div class="mgc-game mgc-memory">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>步数</span><b data-role="moves">0</b></div>
                    <div class="mgc-stat"><span>配对</span><b data-role="pairs">0/8</b></div>
                    <div class="mgc-stat"><span>用时</span><b data-role="time">0s</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn" data-role="new">重新开始</button>
                </div>
                <div class="mgc-mem-grid" data-role="grid"></div>
                <div class="mgc-msg" data-role="msg"></div>
                <p class="mgc-tip">翻开两张相同的水果即可消除，全部配对成功通关。</p>
            </div>`;

        const gridEl = view.querySelector('[data-role="grid"]');
        const movesEl = view.querySelector('[data-role="moves"]');
        const pairsEl = view.querySelector('[data-role="pairs"]');
        const timeEl = view.querySelector('[data-role="time"]');
        const msgEl = view.querySelector('[data-role="msg"]');

        let cards = [];
        let firstIdx = -1;
        let lock = false;
        let moves = 0;
        let matched = 0;
        let elapsed = 0;
        let timer = null;
        let started = false;
        let finished = false;

        function renderGrid() {
            gridEl.innerHTML = '';
            cards.forEach((card, i) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'mgc-card';
                btn.dataset.i = String(i);
                btn.innerHTML = `
                    <span class="mgc-card-inner">
                        <span class="mgc-face mgc-face-back">?</span>
                        <span class="mgc-face mgc-face-front">${card.icon}</span>
                    </span>`;
                if (card.matched) btn.classList.add('matched', 'flipped');
                gridEl.appendChild(btn);
            });
        }

        function updateStats() {
            movesEl.textContent = moves;
            pairsEl.textContent = `${matched}/8`;
            timeEl.textContent = `${Math.floor(elapsed / 1000)}s`;
        }

        function startTimer() {
            if (timer) return;
            started = true;
            timer = setInterval(() => {
                if (finished) return;
                elapsed += 100;
                updateStats();
            }, 100);
        }

        function stopTimer() {
            if (timer) clearInterval(timer);
            timer = null;
        }

        function reset() {
            stopTimer();
            const deck = [];
            ICONS.forEach((icon) => {
                deck.push({ icon, matched: false });
                deck.push({ icon, matched: false });
            });
            for (let i = deck.length - 1; i > 0; i--) {
                const j = randInt(i + 1);
                [deck[i], deck[j]] = [deck[j], deck[i]];
            }
            cards = deck;
            firstIdx = -1;
            lock = false;
            moves = 0;
            matched = 0;
            elapsed = 0;
            started = false;
            finished = false;
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            renderGrid();
            updateStats();
        }

        gridEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.mgc-card');
            if (!btn || lock) return;
            const idx = Number(btn.dataset.i);
            const card = cards[idx];
            if (!card || card.matched) return;
            if (idx === firstIdx) return;

            startTimer();

            btn.classList.add('flipped');

            if (firstIdx === -1) {
                firstIdx = idx;
                return;
            }

            moves += 1;
            const a = cards[firstIdx];
            const b = card;

            if (a.icon === b.icon) {
                a.matched = true;
                b.matched = true;
                matched += 1;
                firstIdx = -1;
                const elA = gridEl.querySelector(`.mgc-card[data-i="${idx}"]`);
                const elB = gridEl.querySelector(`.mgc-card[data-i="${cards.indexOf(a)}"]`);
                if (elA) elA.classList.add('matched');
                if (elB) elB.classList.add('matched');
                updateStats();
                if (matched === ICONS.length) {
                    finished = true;
                    stopTimer();
                    msgEl.textContent = `🎉 全部配对完成！${moves} 步，${Math.floor(elapsed / 1000)} 秒`;
                    msgEl.classList.add('mgc-show');
                }
            } else {
                lock = true;
                const idxA = firstIdx;
                firstIdx = -1;
                updateStats();
                setTimeout(() => {
                    gridEl.querySelectorAll('.mgc-card').forEach((el) => {
                        const i = Number(el.dataset.i);
                        if (!cards[i].matched) el.classList.remove('flipped');
                    });
                    void idxA;
                    lock = false;
                    updateStats();
                }, LOCK_MS);
            }
        });

        view.querySelector('[data-role="new"]').addEventListener('click', reset);

        reset();

        return {
            activate() {
                if (started && !finished) startTimer();
            },
            deactivate() {
                stopTimer();
            },
            onKey() { return false; },
        };
    }

    /* ------------------------------------------------------------ 猜数字 */

    function createGameGuess(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-guess">
                <p class="mgc-guess-title">我心里想了一个 <b>1 ~ 100</b> 之间的整数，猜猜看？</p>
                <div class="mgc-guess-input">
                    <input type="number" min="1" max="100" data-role="input" placeholder="输入数字" inputmode="numeric">
                    <button type="button" class="mgc-btn mgc-primary" data-role="submit">提交</button>
                </div>
                <div class="mgc-guess-hint" data-role="hint">还没开始猜，试试 50 吧。</div>
                <div class="mgc-guess-log" data-role="log"></div>
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>次数</span><b data-role="count">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn" data-role="new">重新开始</button>
                </div>
            </div>`;

        const input = view.querySelector('[data-role="input"]');
        const hintEl = view.querySelector('[data-role="hint"]');
        const logEl = view.querySelector('[data-role="log"]');
        const countEl = view.querySelector('[data-role="count"]');

        let target = 0;
        let low = 1;
        let high = 100;
        let count = 0;
        let done = false;

        function reset() {
            target = 1 + randInt(100);
            low = 1;
            high = 100;
            count = 0;
            done = false;
            countEl.textContent = '0';
            hintEl.textContent = '还没开始猜，试试 50 吧。';
            logEl.innerHTML = '';
            input.value = '';
        }

        function submit() {
            if (done) return;
            const raw = input.value.trim();
            const n = Number(raw);
            if (!raw || !Number.isInteger(n) || n < 1 || n > 100) {
                hintEl.textContent = '请输入 1 ~ 100 之间的整数。';
                return;
            }

            count += 1;
            countEl.textContent = count;

            const row = document.createElement('div');
            row.className = 'mgc-log-row';

            if (n === target) {
                done = true;
                hintEl.textContent = `🎉 猜对了！答案就是 ${target}，共用了 ${count} 次。`;
                row.innerHTML = `<span class="mgc-log-n">${n}</span><span class="mgc-log-r ok">正确</span>`;
                logEl.prepend(row);
                input.value = '';
                return;
            }

            if (n < target) {
                low = Math.max(low, n + 1);
                hintEl.textContent = `小了，再大一点。当前范围 ${low} ~ ${high}`;
                row.innerHTML = `<span class="mgc-log-n">${n}</span><span class="mgc-log-r up">偏小 ↑</span>`;
            } else {
                high = Math.min(high, n - 1);
                hintEl.textContent = `大了，再小一点。当前范围 ${low} ~ ${high}`;
                row.innerHTML = `<span class="mgc-log-n">${n}</span><span class="mgc-log-r down">偏大 ↓</span>`;
            }
            logEl.prepend(row);
            input.value = '';
            input.focus();
        }

        view.querySelector('[data-role="submit"]').addEventListener('click', submit);
        view.querySelector('[data-role="new"]').addEventListener('click', reset);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                submit();
            }
        });

        reset();

        return {
            activate() {},
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* --------------------------------------------------------- 游戏注册 */

    const GAMES = [
        { key: 'g2048', label: '2048', factory: createGame2048 },
        { key: 'snake', label: '贪吃蛇', factory: createGameSnake },
        { key: 'memory', label: '记忆翻牌', factory: createGameMemory },
        { key: 'guess', label: '猜数字', factory: createGameGuess },
    ];

    const KEY_ALIAS = {
        '2048': 'g2048',
        'g2048': 'g2048',
        'snake': 'snake',
        '蛇': 'snake',
        '贪吃蛇': 'snake',
        'memory': 'memory',
        '翻牌': 'memory',
        '记忆翻牌': 'memory',
        'guess': 'guess',
        '猜数字': 'guess',
    };

    /* ------------------------------------------------------------- 面板 */

    let panel = null;
    let activeKey = null;
    let activeInstance = null;
    const instances = {};

    function buildPanel() {
        const root = document.createElement('div');
        root.id = PANEL_ID;
        root.className = 'mgc-overlay';
        root.innerHTML = `
            <div class="mgc-panel" role="dialog" aria-modal="true" aria-label="小游戏合集">
                <div class="mgc-header">
                    <div class="mgc-title"><span class="mgc-logo">🎮</span><span>小游戏合集</span></div>
                    <div class="mgc-tabs">
                        ${GAMES.map((g) => `<button type="button" class="mgc-tab" data-key="${g.key}">${g.label}</button>`).join('')}
                    </div>
                    <button type="button" class="mgc-close" data-role="close" aria-label="关闭">✕</button>
                </div>
                <div class="mgc-body">
                    ${GAMES.map((g) => `<div class="mgc-view" data-view="${g.key}"></div>`).join('')}
                </div>
            </div>`;

        root.querySelector('[data-role="close"]').addEventListener('click', closePanel);
        root.addEventListener('click', (e) => {
            if (e.target === root) closePanel();
        });
        root.querySelectorAll('.mgc-tab').forEach((tab) => {
            tab.addEventListener('click', () => switchGame(tab.dataset.key));
        });

        document.body.appendChild(root);
        return root;
    }

    function switchGame(key) {
        if (!panel) return;
        const entry = GAMES.find((g) => g.key === key) || GAMES[0];

        if (activeInstance && activeInstance.deactivate) activeInstance.deactivate();

        activeKey = entry.key;

        panel.querySelectorAll('.mgc-tab').forEach((t) => {
            t.classList.toggle('mgc-active', t.dataset.key === entry.key);
        });
        panel.querySelectorAll('.mgc-view').forEach((v) => {
            v.classList.toggle('mgc-active', v.dataset.view === entry.key);
        });

        const view = panel.querySelector(`.mgc-view[data-view="${entry.key}"]`);

        if (!instances[entry.key]) {
            instances[entry.key] = entry.factory(view);
        }

        activeInstance = instances[entry.key];
        if (activeInstance.activate) activeInstance.activate();
    }

    function openPanel(key) {
        if (!panel) panel = buildPanel();
        panel.classList.add('mgc-open');

        const normalized = key ? (KEY_ALIAS[String(key).toLowerCase()] || KEY_ALIAS[key]) : null;
        const target = normalized || activeKey || 'g2048';
        switchGame(target);
    }

    function closePanel() {
        if (!panel) return;
        if (activeInstance && activeInstance.deactivate) activeInstance.deactivate();
        panel.classList.remove('mgc-open');
    }

    function togglePanel(key) {
        if (panel && panel.classList.contains('mgc-open')) {
            closePanel();
        } else {
            openPanel(key);
        }
    }

    /* 键盘：捕获阶段拦截，避免方向键跑到聊天输入框 */
    function onDocumentKey(e) {
        if (!panel || !panel.classList.contains('mgc-open')) return;

        if (e.key === 'Escape') {
            closePanel();
            e.stopPropagation();
            return;
        }

        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;

        if (activeInstance && activeInstance.onKey) {
            if (activeInstance.onKey(e) === true) {
                e.preventDefault();
                e.stopPropagation();
            }
        }
    }

    /* ------------------------------------------------------------ 注册 */

    function registerMenuButton() {
        let tries = 0;
        const attempt = () => {
            const menu = document.getElementById('extensionsMenu');
            if (!menu) {
                if (tries++ < 40) setTimeout(attempt, 250);
                return;
            }
            if (document.getElementById(MENU_ID)) return;

            const item = document.createElement('div');
            item.id = MENU_ID;
            item.className = 'list-group-item flex-container flexGap5 interactable';
            item.tabIndex = 0;
            item.setAttribute('role', 'button');
            item.innerHTML = '<span class="mgc-menu-icon">🎮</span><span>小游戏合集</span>';
            item.addEventListener('click', () => openPanel());
            item.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openPanel();
                }
            });
            menu.appendChild(item);
        };
        attempt();
    }

    async function registerSlashCommand() {
        const bases = ['../../../slash-commands/', '/scripts/slash-commands/'];
        for (const base of bases) {
            try {
                const { SlashCommandParser } = await import(base + 'SlashCommandParser.js');
                const { SlashCommand } = await import(base + 'SlashCommand.js');
                if (!SlashCommandParser || !SlashCommand) continue;

                SlashCommandParser.addCommandObject(SlashCommand.fromProps({
                    name: '小游戏',
                    aliases: ['mg'],
                    callback: (_args, value) => {
                        const v = value ? String(value).trim() : '';
                        if (v) openPanel(v);
                        else togglePanel();
                        return '';
                    },
                    helpString: '打开/关闭小游戏面板。可选参数：2048 / snake / memory / guess',
                }));
                console.log('[mgc] 斜杠命令 /小游戏 已注册');
                return;
            } catch {
                /* 尝试下一个路径 */
            }
        }
        console.warn('[mgc] 未注册斜杠命令，可通过魔杖菜单打开。');
    }

    function init() {
        document.addEventListener('keydown', onDocumentKey, true);
        registerMenuButton();
        registerSlashCommand();
        window.mgcOpenMiniGames = openPanel;
        console.log('[mgc] 小游戏合集已加载');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
