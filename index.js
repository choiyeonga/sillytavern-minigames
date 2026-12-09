        function artPath() {
            const p = new Path2D();
            p.ellipse(210, 218, 82, 98, 0, 0, Math.PI * 2);
            p.ellipse(210, 152, 94, 56, 0, 0, Math.PI * 2);
            p.arc(128, 160, 31, 0, Math.PI * 2);
            p.arc(292, 160, 31, 0, Math.PI * 2);
            p.rect(188, 292, 44, 104);
            p.moveTo(74, 480);
            p.lineTo(112, 396);
            p.lineTo(308, 396);
            p.lineTo(346, 480);
            p.closePath();
            return p;
        }

/* ==========================================================================
   小游戏合集 (Mini Game Collection) — SillyTavern 第三方扩展
   包含：2048 / 贪吃蛇 / 扫雷（含自定义）/ 连连看（30 关）/ 三消（15 关）/ 倒水（8 关）/ 记忆翻牌（5 关）/ 猜数字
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
            const darkBg = (typeof effectiveTheme === 'function' ? effectiveTheme() : 'dark') === 'dark';
            const bgCol = darkBg ? '#0f1319' : '#eef1f6';
            ctx.fillStyle = bgCol;
            ctx.fillRect(0, 0, size, size);

            ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.05)' : 'rgba(20,24,32,0.09)';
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
                ctx.fillStyle = bgCol;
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

    /* -------------------------------------------------------------- 像素小鸟 */
    const FL_MAX = 30;

    function createGameFlappy(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-flappy">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1/30</b></div>
                    <div class="mgc-stat"><span>得分</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>最高</span><b data-role="best">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="endless">♾ 无尽</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" aria-label="重新开始">⟳</button>
                </div>
                <div class="mgc-canvas-wrap mgc-fl-wrap" data-role="wrap">
                    <canvas data-role="canvas"></canvas>
                    <div class="mgc-msg mgc-show" data-role="msg">点一下让小鸟起飞</div>
                </div>
            </div>`;

        const wrapEl = view.querySelector('[data-role="wrap"]');
        const canvas = view.querySelector('[data-role="canvas"]');
        const ctx = canvas.getContext('2d');
        const msgEl = view.querySelector('[data-role="msg"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const bestEl = view.querySelector('[data-role="best"]');
        const endlessBtn = view.querySelector('[data-role="endless"]');

        let W = 360;
        let H = 440;
        let scale = 1;             /* 供跳跃/重力按高度缩放 */
        let groundH = 26;

        let mode = 'levels';
        let level = Math.min(Math.max(LS.get('flappyLevel', 1), 1), FL_MAX);
        let best = Math.max(0, Number(LS.get('flappyBest', 0)) || 0);

        let state = 'ready';       /* ready | playing | paused | dead | won */
        let bird = { x: 90, y: 200, vy: 0, r: 13, rot: 0 };
        let pipes = [];
        let passed = 0;
        let target = 8;
        let gapH = 120;
        let speed = 2.6;
        let spacing = 190;
        let pipeW = 50;
        let gravity = 0.4;
        let flapV = -6.4;
        let rafId = null;
        let lastTs = 0;
        let acc = 0;
        let msgTimer = 0;
        let groundY = 0;

        bestEl.textContent = String(best);

        function cfg() {
            if (mode === 'endless') {
                const stage = Math.floor(passed / 6);
                return {
                    gap: Math.max(96, 176 - stage * 6),
                    speed: 2.5 + Math.min(2.4, stage * 0.22),
                    spacingFrac: Math.max(0.44, 0.66 - stage * 0.008),
                    target: Infinity,
                };
            }
            const n = level;
            return {
                gap: Math.max(100, 174 - n * 2.2),
                speed: 2.35 + n * 0.045,
                spacingFrac: Math.max(0.42, 0.70 - n * 0.009),
                target: Math.min(40, 6 + n),
            };
        }

        function applySizes() {
            const w = wrapEl.clientWidth || 320;
            W = Math.max(260, Math.min(460, w));
            H = Math.max(300, Math.min(468, Math.round(W * 1.26)));
            scale = H / 512;
            groundY = H - groundH;
            const dpr = window.devicePixelRatio || 1;
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
            canvas.width = Math.floor(W * dpr);
            canvas.height = Math.floor(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            aimDirty = true;
        }

        function makePipe(x) {
            const margin = 54 * scale;
            const minY = margin + gapH / 2;
            const maxY = groundY - gapH / 2 - margin;
            const gapY = Math.round(minY + Math.random() * Math.max(1, maxY - minY));
            return { x, gapY, scored: false };
        }

        function reset() {
            const c = cfg();
            applySizes();
            pipeW = Math.max(40, Math.round(W * 0.14));
            gapH = c.gap * scale;
            speed = c.speed * (W / 288);
            spacing = Math.round(c.spacingFrac * W);
            target = c.target;
            gravity = 0.44 * scale;
            flapV = -7.3 * scale;
            bird.r = Math.max(10, 14 * scale);
            bird.x = Math.round(W * 0.26);
            bird.y = Math.round(H * 0.4);
            bird.vy = 0;
            bird.rot = 0;
            pipes = [];
            let x = W + Math.round(pipeW * 1.2);
            for (let i = 0; i < 3; i += 1) {
                pipes.push(makePipe(x + i * spacing));
            }
            passed = 0;
            stopLoop();
            state = 'ready';
            setMsg('点一下让小鸟起飞', true);
            updateBar();
            draw();
        }

        function updateBar() {
            lvEl.textContent = mode === 'endless' ? '无尽' : `${level}/${FL_MAX}`;
            scoreEl.textContent = mode === 'endless'
                ? String(passed)
                : `${Math.min(passed, target)}/${target}`;
            bestEl.textContent = String(best);
            endlessBtn.textContent = mode === 'endless' ? '♾ 退出' : '♾ 无尽';
            endlessBtn.classList.toggle('on', mode === 'endless');
        }

        function setMsg(text, show) {
            clearTimeout(msgTimer);
            if (text && /^</.test(text)) {
                msgEl.innerHTML = text;
            } else {
                msgEl.textContent = text || '';
            }
            msgEl.classList.toggle('mgc-show', !!show);
            if (show && !/^</.test(text || '')) {
                msgTimer = setTimeout(() => {
                    if (state === 'playing') msgEl.classList.remove('mgc-show');
                }, 1600);
            }
        }

        function draw() {
            const dark = (typeof effectiveTheme === 'function' ? effectiveTheme() : 'dark') === 'dark';
            ctx.clearRect(0, 0, W, H);

            const sky = ctx.createLinearGradient(0, 0, 0, groundY);
            if (dark) {
                sky.addColorStop(0, '#101725');
                sky.addColorStop(1, '#1a2333');
            } else {
                sky.addColorStop(0, '#bcdcff');
                sky.addColorStop(1, '#eaf5ff');
            }
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, W, groundY);

            /* 云：两层小圆，随管子速度慢慢飘 */
            ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.75)';
            const drift = (passed * 12 + (pipes.length ? pipes[0].x * 0.08 : 0)) % (W + 120);
            [[W * 0.18, H * 0.16, 1], [W * 0.62, H * 0.1, 0.82], [W * 0.85, H * 0.3, 0.66]].forEach(([cx, cy, k], i) => {
                const x = ((cx - drift * (0.5 + i * 0.2)) % (W + 140) + (W + 140)) % (W + 140) - 70;
                ctx.beginPath();
                ctx.arc(x, cy, 22 * k, 0, Math.PI * 2);
                ctx.arc(x + 22 * k, cy + 4 * k, 16 * k, 0, Math.PI * 2);
                ctx.arc(x - 22 * k, cy + 5 * k, 14 * k, 0, Math.PI * 2);
                ctx.fill();
            });

            /* 水管 */
            const body = dark ? '#2f8f4e' : '#5fc46f';
            const edge = dark ? '#1e6236' : '#3aa653';
            const cap = dark ? '#39a75c' : '#7bd489';
            pipes.forEach((p) => {
                const topH = Math.max(0, p.gapY - gapH / 2);
                const botY = p.gapY + gapH / 2;
                ctx.fillStyle = body;
                ctx.fillRect(p.x, 0, pipeW, topH);
                ctx.fillRect(p.x, botY, pipeW, groundY - botY);
                ctx.fillStyle = edge;
                ctx.fillRect(p.x, 0, 4, topH);
                ctx.fillRect(p.x, botY, 4, groundY - botY);
                ctx.fillStyle = cap;
                ctx.fillRect(p.x - 4, Math.max(0, topH - 14 * scale), pipeW + 8, 14 * scale);
                ctx.fillRect(p.x - 4, botY, pipeW + 8, 14 * scale);
            });

            /* 地面 */
            ctx.fillStyle = dark ? '#202b3a' : '#cbb58a';
            ctx.fillRect(0, groundY, W, groundH);
            ctx.fillStyle = dark ? '#2b3a4d' : '#bda471';
            for (let x = 0; x < W; x += 18) ctx.fillRect(x, groundY, 9, 4);

            /* 小鸟：圆润卡通造型，头朝右 */
            ctx.save();
            ctx.translate(bird.x, bird.y);
            ctx.rotate(Math.max(-0.25, Math.min(0.55, bird.rot)));
            const u = bird.r / 10;             /* 单位：以半径为基准 */
            const bodyC = dark ? '#ffd76a' : '#f7c948';
            const bodyD = dark ? '#e6ae2b' : '#dfa31f';
            const bellyC = dark ? '#fff0b8' : '#ffe9a3';
            const beakC = '#f4822c';
            const dark2 = '#2a2f3a';
            /* 尾巴 */
            ctx.fillStyle = bodyD;
            ctx.beginPath();
            ctx.moveTo(-8.6 * u, -2.2 * u);
            ctx.lineTo(-12.4 * u, -5.4 * u);
            ctx.lineTo(-11.2 * u, 0.2 * u);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-8.6 * u, 1.4 * u);
            ctx.lineTo(-12.2 * u, 4.2 * u);
            ctx.lineTo(-10.4 * u, 0.6 * u);
            ctx.closePath();
            ctx.fill();
            /* 身体 */
            ctx.fillStyle = bodyC;
            ctx.beginPath();
            ctx.ellipse(-1.6 * u, 0.6 * u, 8.6 * u, 7.2 * u, -0.12, 0, Math.PI * 2);
            ctx.fill();
            /* 肚皮 */
            ctx.fillStyle = bellyC;
            ctx.beginPath();
            ctx.ellipse(0.2 * u, 2.6 * u, 5.6 * u, 4.2 * u, -0.1, 0, Math.PI * 2);
            ctx.fill();
            /* 翅膀 */
            ctx.fillStyle = bodyD;
            ctx.beginPath();
            ctx.ellipse(-4.2 * u, -0.4 * u, 4.2 * u, 2.6 * u, -0.45, 0, Math.PI * 2);
            ctx.fill();
            /* 头 */
            ctx.fillStyle = bodyC;
            ctx.beginPath();
            ctx.arc(5.6 * u, -4.2 * u, 5.4 * u, 0, Math.PI * 2);
            ctx.fill();
            /* 喙：朝右的三角 */
            ctx.fillStyle = beakC;
            ctx.beginPath();
            ctx.moveTo(9.8 * u, -3.6 * u);
            ctx.lineTo(15.2 * u, -1.9 * u);
            ctx.lineTo(9.6 * u, -0.2 * u);
            ctx.closePath();
            ctx.fill();
            /* 眼睛：白眼球 + 黑瞳 */
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(7.4 * u, -5.8 * u, 2.3 * u, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = dark2;
            ctx.beginPath();
            ctx.arc(8.2 * u, -5.8 * u, 1.25 * u, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            /* 分数 */
            if (state === 'playing' || state === 'paused' || state === 'dead' || state === 'won') {
                ctx.fillStyle = dark ? '#ffffff' : '#1f2937';
                ctx.font = `800 ${Math.round(34 * scale)}px system-ui,-apple-system,sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                ctx.fillText(String(passed), W / 2, 14);
            }
        }

        function stopLoop() {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = null;
            lastTs = 0;
            acc = 0;
        }

        function flap() {
            if (state === 'ready') {
                state = 'playing';
                setMsg('', false);
                startLoop();
            } else if (state === 'paused') {
                state = 'playing';
                setMsg('', false);
                startLoop();
            } else if (state === 'dead' || state === 'won') {
                reset();
                state = 'playing';
                setMsg('', false);
                startLoop();
            } else if (state === 'playing') {
                /* 正常扇翅膀 */
            } else {
                return;
            }
            bird.vy = flapV;
        }

        function startLoop() {
            stopLoop();
            rafId = requestAnimationFrame(loop);
        }

        function loop(ts) {
            if (state !== 'playing') {
                stopLoop();
                return;
            }
            rafId = requestAnimationFrame(loop);
            if (!lastTs) lastTs = ts;
            let dt = Math.min(ts - lastTs, 60);
            lastTs = ts;
            acc += dt;
            let guard = 0;
            while (acc >= 16.7 && guard < 6) {
                acc -= 16.7;
                guard += 1;
                tick();
                if (state !== 'playing') break;
            }
            draw();
            if (state !== 'playing') stopLoop();
        }

        function tick() {
            bird.vy += gravity;
            bird.y += bird.vy;
            bird.rot = Math.max(-0.25, Math.min(0.55, bird.vy / (13 * scale)));

            if (bird.y < bird.r) {
                bird.y = bird.r;
                bird.vy = 0.6;
            }
            if (bird.y + bird.r * 0.8 > groundY) {
                bird.y = groundY - bird.r * 0.8;
                bird.rot = 1.2;
                die('掉到地上啦');
                return;
            }

            pipes.forEach((p) => { p.x -= speed; });

            const last = pipes[pipes.length - 1];
            if (!last || last.x < W - spacing) pipes.push(makePipe(last ? last.x + spacing : W + pipeW));

            while (pipes.length && pipes[0].x + pipeW < -8) pipes.shift();

            /* 过管计分 */
            pipes.forEach((p) => {
                if (!p.scored && p.x + pipeW < bird.x - bird.r) {
                    p.scored = true;
                    passed += 1;
                    updateBar();
                    if (mode === 'endless' && passed % 6 === 0) {
                        const c2 = cfg();
                        gapH = c2.gap * scale;
                        speed = c2.speed * (W / 288);
                        spacing = Math.round(c2.spacingFrac * W);
                    }
                    if (mode === 'levels' && passed >= target) {
                        winLevel();
                    }
                }
            });

            /* 碰撞：鸟按矩形近似 */
            const bl = bird.x - bird.r * 0.82;
            const br = bird.x + bird.r * 0.82;
            const bt = bird.y - bird.r * 0.7;
            const bb = bird.y + bird.r * 0.7;
            for (let i = 0; i < pipes.length; i += 1) {
                const p = pipes[i];
                if (br < p.x || bl > p.x + pipeW) continue;
                const gapTop = p.gapY - gapH / 2;
                const gapBot = p.gapY + gapH / 2;
                if (bt < gapTop || bb > gapBot) {
                    die('撞到水管了');
                    return;
                }
            }
        }

        function recordBest() {
            if (passed > best) {
                best = passed;
                LS.set('flappyBest', best);
                bestEl.textContent = String(best);
            }
        }

        function die(reason) {
            state = 'dead';
            stopLoop();
            recordBest();
            draw();
            setMsg(`<span>${reason} · 过了 ${passed} 根</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">重来</button>`, true);
        }

        function winLevel() {
            state = 'won';
            stopLoop();
            recordBest();
            level = Math.min(FL_MAX, level + 1);
            if (level > FL_MAX) level = FL_MAX;
            LS.set('flappyLevel', level);
            draw();
            const last = level >= FL_MAX && passed >= target;
            setMsg(last
                ? '<span>🏆 30 关全通！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">再飞一次</button>'
                : `<span>🎉 第 ${level} 关前的目标达成！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="next">下一关 →</button>`, true);
            updateBar();
        }

        function nextLevel() {
            if (mode === 'endless') {
                /* 无尽：过关即继续，不重置分数 */
                state = 'playing';
                setMsg('', false);
                startLoop();
                return;
            }
            reset();
        }

        function toggleEndless() {
            mode = mode === 'endless' ? 'levels' : 'endless';
            if (mode === 'endless') passed = 0;
            reset();
        }

        canvas.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            flap();
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            msgEl.classList.remove('mgc-show');
            if (btn.dataset.act === 'next') nextLevel();
            else { reset(); state = 'playing'; setMsg('', false); startLoop(); bird.vy = flapV; }
        });

        endlessBtn.addEventListener('click', toggleEndless);
        view.querySelector('[data-role="new"]').addEventListener('click', () => { reset(); });

        function onKey(e) {
            if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
                flap();
                return true;
            }
            return false;
        }

        const onResize = () => {
            if (!view.classList.contains('mgc-active')) return;
            const prevW = W;
            const prevH = H;
            applySizes();
            if (prevW && prevH && (Math.abs(W - prevW) > 2 || Math.abs(H - prevH) > 2)) {
                const kx = W / prevW;
                const ky = H / prevH;
                pipes.forEach((p) => { p.x *= kx; p.gapY *= ky; });
                bird.x = Math.round(bird.x * kx);
                bird.y = Math.round(bird.y * ky);
                bird.r = Math.max(10, 14 * scale);
                draw();
            }
        };
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);

        reset();

        if (window.__MGC_DEBUG) {
            window.__flappy = {
                flap,
                reset,
                info: () => ({
                    state, mode, level, passed, target, gapH, W, H, groundY,
                    bird: { x: bird.x, y: bird.y, vy: bird.vy, r: bird.r },
                    pipes: pipes.map((p) => ({ x: p.x, gapY: p.gapY, scored: p.scored })),
                }),
            };
        }

        return {
            activate() {
                requestAnimationFrame(() => {
                    applySizes();
                    draw();
                });
                if (state === 'playing') {
                    startLoop();
                }
            },
            deactivate() {
                if (state === 'playing') {
                    state = 'paused';
                    stopLoop();
                    draw();
                    setMsg('已暂停 · 点一下继续', true);
                } else {
                    stopLoop();
                }
            },
            onKey,
        };
    }

    /* -------------------------------------------------------------- 数字华容道 */
    function createGameKlotski(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-kl">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>步数</span><b data-role="moves">0</b></div>
                    <div class="mgc-stat"><span>用时</span><b data-role="time">0:00</b></div>
                    <div class="mgc-stat"><span>最佳</span><b data-role="best">—</b></div>
                    <div class="mgc-grow"></div>
                    <div class="mgc-seg" data-role="sizes">
                        <button type="button" data-n="4" class="on">4×4</button>
                        <button type="button" data-n="5">5×5</button>
                        <button type="button" data-n="6">6×6</button>
                    </div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="undo">↶ 撤回</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" aria-label="重新打乱">⟳</button>
                </div>
                <div class="mgc-kl-wrap" data-role="wrap">
                    <div class="mgc-kl-board" data-role="board"></div>
                    <div class="mgc-msg" data-role="msg"></div>
                </div>
            </div>`;

        const wrapEl = view.querySelector('[data-role="wrap"]');
        const boardEl = view.querySelector('[data-role="board"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const movesEl = view.querySelector('[data-role="moves"]');
        const timeEl = view.querySelector('[data-role="time"]');
        const bestEl = view.querySelector('[data-role="best"]');
        const undoBtn = view.querySelector('[data-role="undo"]');
        const sizesEl = view.querySelector('[data-role="sizes"]');

        let N = 4;
        let tiles = [];
        let moves = 0;
        let startTs = 0;
        let timerId = null;
        let hist = [];
        let done = false;
        let cell = 70;
        let els = new Map();
        let msgTimer = 0;

        function bestKey() { return `klotskiBest:${N}`; }

        function readBest() { return Number(LS.get(bestKey(), 0)) || 0; }

        function fmt(sec) {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            return `${m}:${String(s).padStart(2, '0')}`;
        }

        function elapsed() {
            return startTs ? Math.floor((Date.now() - startTs) / 1000) : 0;
        }

        function stopTimer() {
            if (timerId) clearInterval(timerId);
            timerId = null;
        }

        function tickTimer() {
            timeEl.textContent = fmt(elapsed());
        }

        function flash(text, hold) {
            msgEl.innerHTML = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            if (!hold) msgTimer = setTimeout(() => msgEl.classList.remove('mgc-show'), 1600);
        }

        function layout() {
            const w = Math.max(240, Math.min(430, wrapEl.clientWidth || 320));
            const gap = 4;
            const availH = wrapEl.clientHeight > 200
                ? wrapEl.clientHeight - 12
                : Math.min(720, Math.max(320, window.innerHeight * 0.72));
            cell = Math.max(28, Math.min(
                Math.floor((w - (N + 1) * gap) / N),
                Math.floor((availH - (N + 1) * gap) / N),
                76,
            ));
            boardEl.style.width = `${N * cell + (N + 1) * gap}px`;
            boardEl.style.height = `${N * cell + (N + 1) * gap}px`;
            boardEl.style.setProperty('--kl-gap', gap + 'px');
            boardEl.style.setProperty('--kl-cell', cell + 'px');
        }

        function indexOfBlank() { return tiles.indexOf(0); }

        function posOf(idx) {
            const gap = 4;
            return {
                left: gap + (idx % N) * (cell + gap),
                top: gap + Math.floor(idx / N) * (cell + gap),
            };
        }

        function render(animate) {
            const gap = 4;
            tiles.forEach((v, idx) => {
                if (v === 0) return;
                let el = els.get(v);
                if (!el) {
                    el = document.createElement('div');
                    el.className = 'mgc-kl-t';
                    el.dataset.v = String(v);
                    el.textContent = String(v);
                    boardEl.appendChild(el);
                    els.set(v, el);
                }
                const p = posOf(idx);
                if (!animate) el.style.transition = 'none';
                el.style.width = `${cell}px`;
                el.style.height = `${cell}px`;
                el.style.left = `${p.left}px`;
                el.style.top = `${p.top}px`;
                el.style.fontSize = `${Math.round(cell * 0.36)}px`;
                if (!animate) {
                    void el.offsetWidth;
                    el.style.transition = '';
                }
            });
            movesEl.textContent = String(moves);
            undoBtn.disabled = !hist.length || done;
        }

        function shuffle() {
            tiles = [];
            for (let i = 0; i < N * N - 1; i += 1) tiles.push(i + 1);
            tiles.push(0);
            let blank = N * N - 1;
            let last = -1;
            const steps = N === 4 ? 1200 : N === 5 ? 2000 : 2800;
            for (let i = 0; i < steps; i += 1) {
                const nb = [];
                const r = Math.floor(blank / N);
                const c = blank % N;
                if (r > 0) nb.push(blank - N);
                if (r < N - 1) nb.push(blank + N);
                if (c > 0) nb.push(blank - 1);
                if (c < N - 1) nb.push(blank + 1);
                let pick = nb[randInt(nb.length)];
                if (nb.length > 1 && pick === last) pick = nb[(nb.indexOf(pick) + 1) % nb.length];
                const t = tiles[blank];
                tiles[blank] = tiles[pick];
                tiles[pick] = t;
                last = blank;
                blank = pick;
            }
            if (isSolved()) {
                /* 极少数情况打乱回到完成态，再走一步 */
                const b = indexOfBlank();
                const nb = b > 0 ? b - 1 : b + 1;
                const t = tiles[b];
                tiles[b] = tiles[nb];
                tiles[nb] = t;
            }
        }

        function isSolved() {
            for (let i = 0; i < N * N - 1; i += 1) if (tiles[i] !== i + 1) return false;
            return tiles[N * N - 1] === 0;
        }

        function startGame(keepSize) {
            if (!keepSize) { /* 尺寸不变 */ }
            stopTimer();
            done = false;
            moves = 0;
            hist = [];
            startTs = 0;
            timeEl.textContent = '0:00';
            els.forEach((el) => el.remove());
            els = new Map();
            boardEl.innerHTML = '';
            shuffle();
            layout();
            render(false);
            bestEl.textContent = readBest() ? `${readBest()} 步` : '—';
            msgEl.classList.remove('mgc-show');
            undoBtn.disabled = true;
        }

        function moveTile(idx) {
            if (done) return false;
            const blank = indexOfBlank();
            const r1 = Math.floor(idx / N);
            const c1 = idx % N;
            const r2 = Math.floor(blank / N);
            const c2 = blank % N;
            if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;
            tiles[blank] = tiles[idx];
            tiles[idx] = 0;
            moves += 1;
            hist.push({ from: idx, to: blank });
            if (hist.length > 200) hist.shift();
            if (!startTs) {
                startTs = Date.now();
                stopTimer();
                timerId = setInterval(tickTimer, 1000);
            }
            render(true);
            checkWin();
            return true;
        }

        /* 方向：数字滑动的方向 */
        function slideDir(dir) {
            const blank = indexOfBlank();
            const r = Math.floor(blank / N);
            const c = blank % N;
            let idx = -1;
            if (dir === 'left') idx = c < N - 1 ? blank + 1 : -1;
            if (dir === 'right') idx = c > 0 ? blank - 1 : -1;
            if (dir === 'up') idx = r < N - 1 ? blank + N : -1;
            if (dir === 'down') idx = r > 0 ? blank - N : -1;
            if (idx < 0) return;
            moveTile(idx);
        }

        function checkWin() {
            if (!isSolved()) return;
            done = true;
            stopTimer();
            const sec = elapsed();
            const best = readBest();
            const isBest = !best || moves < best;
            if (isBest) LS.set(bestKey(), moves);
            bestEl.textContent = `${moves} 步`;
            flash(`<span>🎉 ${N}×${N} 完成 · ${moves} 步 · ${fmt(sec)}${isBest ? ' · 新纪录' : ''}</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">再来一局</button>`, true);
            undoBtn.disabled = true;
        }

        boardEl.addEventListener('click', (e) => {
            const t = e.target.closest('.mgc-kl-t');
            if (!t) return;
            const idx = tiles.indexOf(Number(t.dataset.v));
            moveTile(idx);
        });

        msgEl.addEventListener('click', (e) => {
            if (!e.target.closest('button[data-act]')) return;
            msgEl.classList.remove('mgc-show');
            startGame(true);
        });

        undoBtn.addEventListener('click', () => {
            if (!hist.length || done) return;
            const last = hist.pop();
            tiles[last.from] = tiles[last.to];
            tiles[last.to] = 0;
            moves = Math.max(0, moves - 1);
            render(true);
        });

        sizesEl.addEventListener('click', (e) => {
            const b = e.target.closest('button[data-n]');
            if (!b) return;
            N = Number(b.dataset.n);
            sizesEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
            startGame(true);
        });

        view.querySelector('[data-role="new"]').addEventListener('click', () => startGame(true));

        /* 滑动 */
        let sx = 0; let sy = 0; let tracking = false;
        boardEl.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; tracking = true; });
        boardEl.addEventListener('pointerup', (e) => {
            if (!tracking) return;
            tracking = false;
            const dx = e.clientX - sx;
            const dy = e.clientY - sy;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            slideDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        });

        const onResize = () => {
            if (!view.classList.contains('mgc-active')) return;
            layout();
            render(false);
        };
        window.addEventListener('resize', onResize);

        function onKey(e) {
            const map = {
                ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
                a: 'left', d: 'right', w: 'up', s: 'down',
                A: 'left', D: 'right', W: 'up', S: 'down',
            };
            const dir = map[e.key];
            if (!dir) return false;
            slideDir(dir);
            return true;
        }

        startGame(false);

        if (window.__MGC_DEBUG) {
            window.__klotski = {
                info: () => ({ N, moves, done, tiles: tiles.slice() }),
                set: (arr) => {
                    tiles = arr.slice();
                    moves = 0;
                    done = false;
                    hist = [];
                    stopTimer();
                    startTs = 0;
                    timeEl.textContent = '0:00';
                    els.forEach((el) => el.remove());
                    els = new Map();
                    boardEl.innerHTML = '';
                    layout();
                    render(false);
                },
                moveTile,
            };
        }

        return {
            activate() { requestAnimationFrame(() => { layout(); render(false); }); },
            deactivate() { stopTimer(); },
            onKey,
        };
    }

    /* -------------------------------------------------------------- 1010! */
    function createGameT1010(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-t1010">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>最高</span><b data-role="best">0</b></div>
                    <div class="mgc-stat"><span>消行</span><b data-role="lines">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">重新开始</button>
                </div>
                <div class="mgc-t1010-wrap" data-role="wrap">
                    <div class="mgc-t1010-board" data-role="board"></div>
                    <div class="mgc-msg" data-role="msg"></div>
                </div>
                <div class="mgc-t1010-tray" data-role="tray"></div>
            </div>`;

        const wrapEl = view.querySelector('[data-role="wrap"]');
        const boardEl = view.querySelector('[data-role="board"]');
        const trayEl = view.querySelector('[data-role="tray"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const bestEl = view.querySelector('[data-role="best"]');
        const linesEl = view.querySelector('[data-role="lines"]');

        const SIZE = 10;
        const COLORS = ['#7aa7ff', '#69c98d', '#f0a44b', '#e8779b', '#8f7bf0'];
        const SHAPES = [
            [[0, 0]],
            [[0, 0], [0, 1]],
            [[0, 0], [0, 1], [0, 2]],
            [[0, 0], [0, 1], [0, 2], [0, 3]],
            [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
            [[0, 0], [1, 0]],
            [[0, 0], [1, 0], [2, 0]],
            [[0, 0], [1, 0], [2, 0], [3, 0]],
            [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
            [[0, 0], [0, 1], [1, 0], [1, 1]],
            [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
            [[0, 0], [1, 0], [1, 1]],
            [[0, 0], [0, 1], [1, 0]],
            [[0, 1], [1, 0], [1, 1]],
            [[0, 0], [0, 1], [1, 1]],
            [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
            [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]],
            [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]],
            [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
        ];

        let grid = [];
        let tray = [];
        let sel = -1;
        let score = 0;
        let lines = 0;
        let cell = 33;
        let over = false;
        let busy = false;
        let msgTimer = 0;
        let best = Math.max(0, Number(LS.get('t1010Best', 0)) || 0);

        bestEl.textContent = String(best);

        function flash(text, hold) {
            msgEl.innerHTML = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            if (!hold) msgTimer = setTimeout(() => msgEl.classList.remove('mgc-show'), 1500);
        }

        function shapeBounds(shape) {
            let r = 0;
            let c = 0;
            shape.forEach(([sr, sc]) => {
                r = Math.max(r, sr);
                c = Math.max(c, sc);
            });
            return { rows: r + 1, cols: c + 1 };
        }

        function makePiece() {
            const shape = SHAPES[randInt(SHAPES.length)];
            return { shape, color: COLORS[randInt(COLORS.length)], used: false };
        }

        function refillTray() {
            tray = [makePiece(), makePiece(), makePiece()];
            sel = -1;
            renderTray();
        }

        function layout() {
            const w = Math.max(240, Math.min(430, wrapEl.clientWidth || 320));
            cell = Math.max(24, Math.floor((w - 26) / SIZE));
            boardEl.style.setProperty('--t-cell', cell + 'px');
        }

        function renderBoard() {
            boardEl.innerHTML = '';
            for (let r = 0; r < SIZE; r += 1) {
                for (let c = 0; c < SIZE; c += 1) {
                    const d = document.createElement('div');
                    const v = grid[r][c];
                    d.className = 'mgc-t1010-cell' + (v ? ' fill' : '');
                    d.dataset.r = String(r);
                    d.dataset.c = String(c);
                    if (v) d.style.background = v;
                    boardEl.appendChild(d);
                }
            }
        }

        function renderTray() {
            trayEl.innerHTML = '';
            tray.forEach((p, i) => {
                const slot = document.createElement('button');
                slot.type = 'button';
                slot.className = 'mgc-t1010-slot' + (p.used ? ' used' : '') + (i === sel ? ' sel' : '');
                slot.dataset.i = String(i);
                if (!p.used) {
                    const b = shapeBounds(p.shape);
                    const mini = document.createElement('div');
                    mini.className = 'mgc-t1010-mini';
                    const box = Math.max(b.cols, b.rows);
                    const ms = box >= 5 ? 11 : (box >= 4 ? 12 : (box >= 3 ? 14 : 16));
                    mini.style.gridTemplateColumns = `repeat(${b.cols}, ${ms}px)`;
                    mini.style.gridTemplateRows = `repeat(${b.rows}, ${ms}px)`;
                    mini.dataset.s = String(ms);
                    for (let r = 0; r < b.rows; r += 1) {
                        for (let c = 0; c < b.cols; c += 1) {
                            const on = p.shape.some(([sr, sc]) => sr === r && sc === c);
                            const d = document.createElement('div');
                            d.className = 'mgc-t1010-dot' + (on ? ' on' : '');
                            if (on) d.style.background = p.color;
                            mini.appendChild(d);
                        }
                    }
                    slot.appendChild(mini);
                }
                trayEl.appendChild(slot);
            });
        }

        function canPlace(shape, r0, c0) {
            return shape.every(([sr, sc]) => {
                const r = r0 + sr;
                const c = c0 + sc;
                return r >= 0 && r < SIZE && c >= 0 && c < SIZE && !grid[r][c];
            });
        }

        function fitsAnywhere(p) {
            const b = shapeBounds(p.shape);
            for (let r = 0; r <= SIZE - b.rows; r += 1) {
                for (let c = 0; c <= SIZE - b.cols; c += 1) {
                    if (canPlace(p.shape, r, c)) return true;
                }
            }
            return false;
        }

        function clearLines() {
            const rows = [];
            const cols = [];
            for (let r = 0; r < SIZE; r += 1) {
                if (grid[r].every((v) => v)) rows.push(r);
            }
            for (let c = 0; c < SIZE; c += 1) {
                let full = true;
                for (let r = 0; r < SIZE; r += 1) if (!grid[r][c]) { full = false; break; }
                if (full) cols.push(c);
            }
            if (!rows.length && !cols.length) return 0;
            rows.forEach((r) => { for (let c = 0; c < SIZE; c += 1) grid[r][c] = ''; });
            cols.forEach((c) => { for (let r = 0; r < SIZE; r += 1) grid[r][c] = ''; });
            const n = rows.length + cols.length;
            lines += n;
            linesEl.textContent = String(lines);
            score += n * 100 + (n > 1 ? (n - 1) * 50 : 0);
            scoreEl.textContent = String(score);
            return n;
        }

        function endGame() {
            over = true;
            LS.set('t1010State', null);
            if (score > best) {
                best = score;
                LS.set('t1010Best', best);
                bestEl.textContent = String(best);
            }
            flash(`<span>放不下了 · 本局 ${score} 分 · 消了 ${lines} 行</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">再来一局</button>`, true);
        }

        function place(idx, r0, c0) {
            if (over || busy) return;
            const p = tray[idx];
            if (!p || p.used) return;
            if (!canPlace(p.shape, r0, c0)) {
                flash('这里放不下');
                return;
            }
            p.used = true;
            sel = -1;
            let count = 0;
            p.shape.forEach(([sr, sc]) => {
                grid[r0 + sr][c0 + sc] = p.color;
                count += 1;
            });
            score += count;
            scoreEl.textContent = String(score);
            renderBoard();
            renderTray();
            const cleared = clearLines();
            if (cleared) {
                busy = true;
                setTimeout(() => {
                    renderBoard();
                    busy = false;
                    afterTurn();
                }, 160);
            } else {
                afterTurn();
            }
        }

        function afterTurn() {
            if (tray.every((p) => p.used)) refillTray();
            const alive = tray.filter((p) => !p.used);
            if (!alive.length) return;
            if (!alive.some((p) => fitsAnywhere(p))) { endGame(); return; }
            saveState();
        }

        function saveState() {
            LS.set('t1010State', {
                grid: grid.map((row) => row.slice()),
                tray: tray.map((p) => ({ shape: p.shape.map(([a, b]) => [a, b]), color: p.color, used: !!p.used })),
                score,
                lines,
            });
        }

        function validState(st) {
            if (!st || !Array.isArray(st.grid) || st.grid.length !== SIZE) return false;
            if (!st.grid.every((row) => Array.isArray(row) && row.length === SIZE)) return false;
            if (!Array.isArray(st.tray) || st.tray.length !== 3) return false;
            if (!st.tray.every((p) => p && Array.isArray(p.shape) && p.shape.length && typeof p.color === 'string')) return false;
            if (!Number.isFinite(st.score) || !Number.isFinite(st.lines)) return false;
            return true;
        }

        function startGame(fresh) {
            const saved = fresh ? null : LS.get('t1010State', null);
            over = false;
            busy = false;
            layout();
            if (validState(saved)) {
                grid = saved.grid.map((row) => row.map((v) => (typeof v === 'string' ? v : '')));
                tray = saved.tray.map((p) => ({ shape: p.shape.map(([a, b]) => [a, b]), color: p.color, used: !!p.used }));
                sel = -1;
                score = saved.score;
                lines = saved.lines;
                scoreEl.textContent = String(score);
                linesEl.textContent = String(lines);
                msgEl.classList.remove('mgc-show');
                renderBoard();
                renderTray();
                afterTurn();
                return;
            }
            score = 0;
            lines = 0;
            grid = [];
            for (let r = 0; r < SIZE; r += 1) {
                const row = [];
                for (let c = 0; c < SIZE; c += 1) row.push('');
                grid.push(row);
            }
            scoreEl.textContent = '0';
            linesEl.textContent = '0';
            msgEl.classList.remove('mgc-show');
            renderBoard();
            refillTray();
            saveState();
        }

        let drag = null;

        function ghostFor(p) {
            const b = shapeBounds(p.shape);
            const g = document.createElement('div');
            g.className = 'mgc-t1010-ghost';
            g.style.gridTemplateColumns = `repeat(${b.cols}, ${cell}px)`;
            g.style.gridTemplateRows = `repeat(${b.rows}, ${cell}px)`;
            for (let r = 0; r < b.rows; r += 1) {
                for (let c = 0; c < b.cols; c += 1) {
                    const on = p.shape.some(([sr, sc]) => sr === r && sc === c);
                    const d = document.createElement('div');
                    d.className = 'mgc-t1010-dot' + (on ? ' on' : '');
                    if (on) d.style.background = p.color;
                    g.appendChild(d);
                }
            }
            document.body.appendChild(g);
            return g;
        }

        function clearPreview() {
            boardEl.querySelectorAll('.mgc-t1010-cell.prev-ok, .mgc-t1010-cell.prev-bad').forEach((el) => {
                el.classList.remove('prev-ok');
                el.classList.remove('prev-bad');
            });
        }

        function cellAt(clientX, clientY) {
            const b = boardEl.getBoundingClientRect();
            const step = cell + 2;
            const slack = cell;
            const x = clientX - b.left - 3;
            const y = clientY - b.top - 3;
            if (x < -slack || y < -slack) return null;
            if (x > SIZE * step + slack || y > SIZE * step + slack) return null;
            const cc = Math.max(0, Math.min(SIZE - 1, Math.floor(x / step)));
            const rr = Math.max(0, Math.min(SIZE - 1, Math.floor(y / step)));
            return { r: rr, c: cc };
        }

        function anchorFor(p, at) {
            const b = shapeBounds(p.shape);
            const gr = Math.floor((b.rows - 1) / 2);
            const gc = Math.floor((b.cols - 1) / 2);
            return {
                r0: Math.max(0, Math.min(SIZE - b.rows, at.r - gr)),
                c0: Math.max(0, Math.min(SIZE - b.cols, at.c - gc)),
            };
        }


        function showPreview(p, at) {
            clearPreview();
            if (!at) return { r0: 0, c0: 0, ok: false };
            const a = anchorFor(p, at);
            const ok = canPlace(p.shape, a.r0, a.c0);
            p.shape.forEach(([sr, sc]) => {
                const rr = a.r0 + sr;
                const cc = a.c0 + sc;
                if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) return;
                const el = boardEl.querySelector(`.mgc-t1010-cell[data-r="${rr}"][data-c="${cc}"]`);
                if (el) el.classList.add(ok ? 'prev-ok' : 'prev-bad');
            });
            return { r0: a.r0, c0: a.c0, ok };
        }

        trayEl.addEventListener('pointerdown', (e) => {
            const slot = e.target.closest('.mgc-t1010-slot');
            if (!slot || over || busy) return;
            const i = Number(slot.dataset.i);
            if (!tray[i] || tray[i].used) return;
            sel = i;
            renderTray();
            drag = { idx: i, moved: false, sx: e.clientX, sy: e.clientY, ghost: null, target: null };
            e.preventDefault();
        });

        window.addEventListener('pointermove', (e) => {
            if (!drag) return;
            if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) return;
            drag.moved = true;
            const p = tray[drag.idx];
            if (!p) return;
            if (!drag.ghost) drag.ghost = ghostFor(p);
            const b = shapeBounds(p.shape);
            const at = cellAt(e.clientX, e.clientY);
            drag.target = showPreview(p, at);
            const step = cell + 2;
            const br = boardEl.getBoundingClientRect();
            if (at && drag.target) {
                /* 拖影吸附到格子，和落点预览完全对齐 */
                drag.ghost.style.left = `${br.left + 3 + drag.target.c0 * step}px`;
                drag.ghost.style.top = `${br.top + 3 + drag.target.r0 * step}px`;
            } else {
                drag.ghost.style.left = `${e.clientX - (b.cols * cell + (b.cols - 1) * 1) / 2}px`;
                drag.ghost.style.top = `${e.clientY - (b.rows * cell + (b.rows - 1) * 1) / 2}px`;
            }
        });

        window.addEventListener('pointerup', (e) => {
            if (!drag) return;
            const d = drag;
            drag = null;
            if (d.ghost) d.ghost.remove();
            clearPreview();
            if (!d.moved) return;       /* 只是点了一下：保持选中，等点击棋盘 */
            if (!d.target) return;
            if (d.target.ok) place(d.idx, d.target.r0, d.target.c0);
            else flash('这里放不下');
        });

        window.addEventListener('pointercancel', () => {
            if (!drag) return;
            if (drag.ghost) drag.ghost.remove();
            clearPreview();
            drag = null;
        });

        boardEl.addEventListener('click', (e) => {
            const c = e.target.closest('.mgc-t1010-cell');
            if (!c || over) return;
            if (sel < 0) {
                flash('先点下面选一个方块');
                return;
            }
            const r = Number(c.dataset.r);
            const col = Number(c.dataset.c);
            const p = tray[sel];
            if (!p) return;
            const b = shapeBounds(p.shape);
            const r0 = Math.max(0, Math.min(SIZE - b.rows, r - Math.floor((b.rows - 1) / 2)));
            const c0 = Math.max(0, Math.min(SIZE - b.cols, col - Math.floor((b.cols - 1) / 2)));
            place(sel, r0, c0);
        });

        msgEl.addEventListener('click', (e) => {
            if (!e.target.closest('button[data-act]')) return;
            msgEl.classList.remove('mgc-show');
            startGame(true);
        });

        view.querySelector('[data-role="new"]').addEventListener('click', () => startGame(true));

        const onResize = () => {
            if (!view.classList.contains('mgc-active')) return;
            layout();
            renderBoard();
        };
        window.addEventListener('resize', onResize);

        function onKey(e) {
            if (e.key === 'Escape' && sel >= 0) {
                sel = -1;
                renderTray();
                return true;
            }
            return false;
        }

        startGame(false);

        return {
            activate() { requestAnimationFrame(() => { layout(); renderBoard(); }); },
            deactivate() {},
            onKey,
        };
    }

    /* -------------------------------------------------------------- 连连看 */

    /* 图案池：六类同一画风（水果 / 蔬菜 / 小动物 / 甜点 / 饮品零食），按关卡逐批登场 */
    const LLK_ICONS = [
        '🍎', '🍋', '🍇', '🍒', '🥝', '🍑', '🍍', '🍉', '🍊', '🥥', '🫐', '🍓',
        '🥕', '🌽', '🍄', '🍅', '🥑', '🌶️',
        '🐱', '🐶', '🐼', '🐰', '🐷', '🐵', '🐸', '🐻',
        '🍰', '🍩', '🍪', '🍫', '🍬', '🧁',
        '🧃', '🍵', '🍿', '🍭',
    ];

    /* 36 关：难度推进明显加快——第 3 关整盘滑动、第 5 关起叠层、第 10 关三层、第 15 关四层 */
    const LLK_LEVELS = [
        { id: 1, name: '初次上手', rows: 6, cols: 6, kinds: 9, depth: 1, cover: 0, move: null },
        { id: 2, name: '轻车熟路', rows: 6, cols: 8, kinds: 10, depth: 1, cover: 0, move: null },
        { id: 3, name: '宽阔一些', rows: 8, cols: 8, kinds: 11, depth: 1, cover: 0, move: null },
        { id: 4, name: '四角开花', rows: 8, cols: 8, kinds: 12, depth: 1, cover: 0, move: null },
        { id: 5, name: '十格高', rows: 8, cols: 10, kinds: 14, depth: 1, cover: 0, move: null },
        { id: 6, name: '大盘起步', rows: 10, cols: 10, kinds: 16, depth: 1, cover: 0, move: null },
        { id: 7, name: '花样渐多', rows: 10, cols: 10, kinds: 18, depth: 1, cover: 0, move: null },
        { id: 8, name: '满屏初现', rows: 10, cols: 12, kinds: 20, depth: 1, cover: 0, move: null },
        { id: 9, name: '薄薄一层', rows: 8, cols: 8, kinds: 14, depth: 2, cover: 0.3, move: null },
        { id: 10, name: '叠成一片', rows: 8, cols: 10, kinds: 16, depth: 2, cover: 0.4, move: null },
        { id: 11, name: '半盘被盖', rows: 8, cols: 10, kinds: 18, depth: 2, cover: 0.5, move: null },
        { id: 12, name: '越盖越多', rows: 10, cols: 10, kinds: 20, depth: 2, cover: 0.6, move: null },
        { id: 13, name: '七成覆盖', rows: 10, cols: 10, kinds: 22, depth: 2, cover: 0.7, move: null },
        { id: 14, name: '几乎全盖', rows: 10, cols: 10, kinds: 24, depth: 2, cover: 0.85, move: null },
        { id: 15, name: '两层封顶', rows: 10, cols: 12, kinds: 26, depth: 2, cover: 0.95, move: null },
        { id: 16, name: '第三层', rows: 10, cols: 10, kinds: 28, depth: 3, cover: 0.4, move: null },
        { id: 17, name: '三层过半', rows: 10, cols: 10, kinds: 30, depth: 3, cover: 0.55, move: null },
        { id: 18, name: '三层七成', rows: 10, cols: 12, kinds: 30, depth: 3, cover: 0.7, move: null },
        { id: 19, name: '三成覆盖', rows: 10, cols: 12, kinds: 32, depth: 3, cover: 0.85, move: null },
        { id: 20, name: '三满', rows: 12, cols: 12, kinds: 34, depth: 3, cover: 0.95, move: null },
        { id: 21, name: '四层登场', rows: 10, cols: 12, kinds: 34, depth: 4, cover: 0.4, move: null },
        { id: 22, name: '四层六成', rows: 10, cols: 12, kinds: 34, depth: 4, cover: 0.6, move: null },
        { id: 23, name: '四层八成', rows: 12, cols: 12, kinds: 36, depth: 4, cover: 0.8, move: null },
        { id: 24, name: '四层封顶', rows: 12, cols: 12, kinds: 36, depth: 4, cover: 0.95, move: null },
        { id: 25, name: '向下掉', rows: 8, cols: 8, kinds: 12, depth: 1, cover: 0, move: 'down' },
        { id: 26, name: '向上挤', rows: 8, cols: 8, kinds: 12, depth: 1, cover: 0, move: 'up' },
        { id: 27, name: '往左滑', rows: 8, cols: 10, kinds: 14, depth: 1, cover: 0, move: 'left' },
        { id: 28, name: '往右滑', rows: 8, cols: 10, kinds: 14, depth: 1, cover: 0, move: 'right' },
        { id: 29, name: '掉得更高', rows: 8, cols: 10, kinds: 16, depth: 1, cover: 0, move: 'down' },
        { id: 30, name: '挤得更高', rows: 8, cols: 10, kinds: 16, depth: 1, cover: 0, move: 'up' },
        { id: 31, name: '大盘左滑', rows: 10, cols: 10, kinds: 18, depth: 1, cover: 0, move: 'left' },
        { id: 32, name: '大盘右滑', rows: 10, cols: 10, kinds: 18, depth: 1, cover: 0, move: 'right' },
        { id: 33, name: '大盘下落', rows: 10, cols: 10, kinds: 18, depth: 1, cover: 0, move: 'down' },
        { id: 34, name: '大盘上挤', rows: 10, cols: 10, kinds: 20, depth: 1, cover: 0, move: 'up' },
        { id: 35, name: '宽盘左滑', rows: 10, cols: 12, kinds: 22, depth: 1, cover: 0, move: 'left' },
        { id: 36, name: '宽盘右滑', rows: 10, cols: 12, kinds: 22, depth: 1, cover: 0, move: 'right' },
        { id: 37, name: '上下分离', rows: 10, cols: 12, kinds: 24, depth: 1, cover: 0, move: 'split-v' },
        { id: 38, name: '左右分离', rows: 10, cols: 12, kinds: 24, depth: 1, cover: 0, move: 'split-h' },
        { id: 39, name: '上下收拢', rows: 10, cols: 12, kinds: 26, depth: 1, cover: 0, move: 'converge-v' },
        { id: 40, name: '左右收拢', rows: 10, cols: 12, kinds: 26, depth: 1, cover: 0, move: 'converge-h' },
        { id: 41, name: '大盘下落', rows: 12, cols: 12, kinds: 28, depth: 1, cover: 0, move: 'down' },
        { id: 42, name: '大盘上挤', rows: 12, cols: 12, kinds: 28, depth: 1, cover: 0, move: 'up' },
        { id: 43, name: '大盘分离', rows: 12, cols: 12, kinds: 30, depth: 1, cover: 0, move: 'split-v' },
        { id: 44, name: '大盘收拢', rows: 12, cols: 12, kinds: 30, depth: 1, cover: 0, move: 'converge-v' },
        { id: 45, name: '四层满盖', rows: 12, cols: 12, kinds: 36, depth: 4, cover: 1.0, move: null, hints: 3, shuffles: 2 },
        { id: 46, name: '第五层', rows: 12, cols: 12, kinds: 36, depth: 5, cover: 0.5, move: null, hints: 3, shuffles: 2 },
        { id: 47, name: '五层七成', rows: 12, cols: 12, kinds: 36, depth: 5, cover: 0.7, move: null, hints: 3, shuffles: 2 },
        { id: 48, name: '五层九成', rows: 12, cols: 12, kinds: 36, depth: 5, cover: 0.9, move: null, hints: 2, shuffles: 2 },
        { id: 49, name: '五层宽盘', rows: 12, cols: 14, kinds: 36, depth: 5, cover: 0.95, move: null, hints: 2, shuffles: 2 },
        { id: 50, name: '五层封顶', rows: 12, cols: 14, kinds: 36, depth: 5, cover: 1.0, move: null, hints: 2, shuffles: 1 },
        { id: 51, name: '第六层', rows: 12, cols: 12, kinds: 36, depth: 6, cover: 0.5, move: null, hints: 2, shuffles: 1 },
        { id: 52, name: '六层七成', rows: 12, cols: 12, kinds: 36, depth: 6, cover: 0.7, move: null, hints: 1, shuffles: 1 },
        { id: 53, name: '六层九成', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 0.85, move: null, hints: 1, shuffles: 1 },
        { id: 54, name: '六层封顶', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 1, shuffles: 1 },
        { id: 55, name: '满盘乱局', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 1, shuffles: 1 },
        { id: 56, name: '只剩一次重排', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 0, shuffles: 1 },
        { id: 57, name: '无提示', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 0, shuffles: 1 },
        { id: 58, name: '硬碰硬', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 0, shuffles: 0 },
        { id: 59, name: '最后一格', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 0, shuffles: 0 },
        { id: 60, name: '终局之战', rows: 12, cols: 14, kinds: 36, depth: 6, cover: 1.0, move: null, hints: 0, shuffles: 0 },
    ];

    function createGameLink(view) {
        const GAP = 2;
        const DIRS = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };

        view.innerHTML = `
            <div class="mgc-game mgc-llk">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1/30</b></div>
                    <div class="mgc-stat"><span>剩余</span><b data-role="left">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="hint">💡 3</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="shuffle">重排 2</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" title="重玩本关" aria-label="重玩本关">⟳</button>
                </div>
                <div class="mgc-llk-wrap" data-role="wrap">
                    <div class="mgc-llk-board" data-role="board">
                        <svg class="mgc-llk-lines" data-role="lines" xmlns="http://www.w3.org/2000/svg"></svg>
                    </div>
                </div>
                <div class="mgc-msg" data-role="msg"></div>
                <div class="mgc-llk-foot">
                    <div class="mgc-llk-tag" data-role="rule">本关：无变化</div>
                    <div class="mgc-llk-theme" style="display:none"></div>
                </div>
            </div>`;

        const wrapEl = view.querySelector('[data-role="wrap"]');
        const boardEl = view.querySelector('[data-role="board"]');
        const linesEl = view.querySelector('[data-role="lines"]');
        const leftEl = view.querySelector('[data-role="left"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const ruleEl = view.querySelector('[data-role="rule"]');
        const hintBtn = view.querySelector('[data-role="hint"]');
        const shufBtn = view.querySelector('[data-role="shuffle"]');

        let unlocked = Math.min(Math.max(LS.get('llkLevel', 1), 1), LLK_LEVELS.length);
        let bgMode = effectiveTheme();
        let level = LLK_LEVELS[0];
        let rows = 6;
        let cols = 6;
        let cell = 40;
        /* board[r][c] = 图标下标的栈，末尾是顶层；空栈 = [] */
        let board = [];
        let elMap = [];
        let remaining = 0;
        let sel = null;
        let finished = false;
        let busy = false;
        let hints = 3;
        let shuffles = 2;

        /* ---------- 连通判定 ---------- */

        function topIcon(r, c) {
            const st = board[r][c];
            return st.length ? st[st.length - 1] : -1;
        }

        function isEmpty(x, y) {
            if (x < 0 || y < 0 || x >= cols || y >= rows) return true;
            return board[y][x].length === 0;
        }

        function lineClear(x1, y1, x2, y2) {
            if (x1 === x2) {
                const from = Math.min(y1, y2);
                const to = Math.max(y1, y2);
                for (let y = from + 1; y < to; y++) if (!isEmpty(x1, y)) return false;
                return true;
            }
            if (y1 === y2) {
                const from = Math.min(x1, x2);
                const to = Math.max(x1, x2);
                for (let x = from + 1; x < to; x++) if (!isEmpty(x, y1)) return false;
                return true;
            }
            return false;
        }

        function connect(a, b) {
            const x1 = a.c;
            const y1 = a.r;
            const x2 = b.c;
            const y2 = b.r;
            if (x1 === x2 && y1 === y2) return null;

            if (lineClear(x1, y1, x2, y2)) return [[x1, y1], [x2, y2]];

            if (x1 !== x2 && y1 !== y2) {
                if (isEmpty(x1, y2) && lineClear(x1, y1, x1, y2) && lineClear(x1, y2, x2, y2)) {
                    return [[x1, y1], [x1, y2], [x2, y2]];
                }
                if (isEmpty(x2, y1) && lineClear(x1, y1, x2, y1) && lineClear(x2, y1, x2, y2)) {
                    return [[x1, y1], [x2, y1], [x2, y2]];
                }
            }

            for (let x = -1; x <= cols; x++) {
                if (x === x1 || x === x2) continue;
                if (!isEmpty(x, y1) || !isEmpty(x, y2)) continue;
                if (lineClear(x1, y1, x, y1) && lineClear(x, y1, x, y2) && lineClear(x, y2, x2, y2)) {
                    return [[x1, y1], [x, y1], [x, y2], [x2, y2]];
                }
            }

            for (let y = -1; y <= rows; y++) {
                if (y === y1 || y === y2) continue;
                if (!isEmpty(x1, y) || !isEmpty(x2, y)) continue;
                if (lineClear(x1, y1, x1, y) && lineClear(x1, y, x2, y) && lineClear(x2, y, x2, y2)) {
                    return [[x1, y1], [x1, y], [x2, y], [x2, y2]];
                }
            }

            return null;
        }

        function findMove() {
            const groups = new Map();
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const v = topIcon(r, c);
                    if (v === -1) continue;
                    if (!groups.has(v)) groups.set(v, []);
                    groups.get(v).push({ r, c });
                }
            }
            for (const list of groups.values()) {
                for (let i = 0; i < list.length; i++) {
                    for (let j = i + 1; j < list.length; j++) {
                        const path = connect(list[i], list[j]);
                        if (path) return { a: list[i], b: list[j], path };
                    }
                }
            }
            return null;
        }

        /* ---------- 生成 / 渲染 ---------- */

        function shuffleArr(arr) {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = randInt(i + 1);
                [arr[i], arr[j]] = [arr[j], arr[i]];
            }
        }

        function genBoard() {
            const maxDepth = level.depth || 1;

            board = [];
            for (let r = 0; r < rows; r++) {
                board[r] = [];
                for (let c = 0; c < cols; c++) {
                    let d = 1;
                    if (maxDepth > 1 && Math.random() < (level.cover || 0)) {
                        d = 1 + randInt(maxDepth);
                    }
                    board[r][c] = new Array(d).fill(-1);
                }
            }

            /* 总牌数必须是偶数，否则配不成对 */
            let total = 0;
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) total += board[r][c].length;
            if (total % 2) {
                for (let r = 0; r < rows && total % 2; r++) {
                    for (let c = 0; c < cols && total % 2; c++) {
                        const st = board[r][c];
                        if (st.length < maxDepth) { st.push(-1); total += 1; }
                        else if (st.length > 1) { st.pop(); total -= 1; }
                    }
                }
            }

            const pairs = total / 2;
            const kinds = Math.min(level.kinds || 9, Math.max(4, Math.floor(pairs / 2)));
            const pool = [];
            for (let i = 0; i < pairs; i++) {
                const icon = i % kinds;
                pool.push(icon, icon);
            }
            shuffleArr(pool);

            let k = 0;
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const st = board[r][c];
                    for (let i = 0; i < st.length; i++) st[i] = pool[k++];
                }
            }

            remaining = total;

            /* 保证开局就有能连的 */
            let tries = 0;
            while (!findMove() && tries < 80) {
                shuffleArr(pool);
                k = 0;
                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        const st = board[r][c];
                        for (let i = 0; i < st.length; i++) st[i] = pool[k++];
                    }
                }
                tries += 1;
            }
        }

        const margin = () => Math.round(cell / 2);

        function stackTiles(r, c, n) {
            const list = [];
            const m = margin();
            const baseL = m + c * cell + GAP;
            const baseT = m + r * cell + GAP;
            for (let k = 0; k < n; k++) {
                const el = document.createElement('div');
                const isTop = k === n - 1;
                el.className = 'mgc-ltile' + (isTop ? ' mgc-ltile-top' : ' mgc-ltile-under');
                el.dataset.r = String(r);
                el.dataset.c = String(c);
                el.dataset.k = String(k);
                el.textContent = LLK_ICONS[board[r][c][k]];
                const off = (n - 1 - k);
                const shrink = isTop ? 0 : Math.min(off * 1.6, 5);
                el.style.left = `${baseL - shrink}px`;
                el.style.top = `${baseT - shrink}px`;
                el.style.width = `${cell - GAP * 2 + shrink}px`;
                el.style.height = `${cell - GAP * 2 + shrink}px`;
                el.style.zIndex = String(k + 1);
                el.style.fontSize = `${Math.round((cell - GAP * 2 + shrink) * 0.52)}px`;
                if (isTop && sel && sel.r === r && sel.c === c) el.classList.add('sel');
                list.push(el);
                boardEl.appendChild(el);
            }
            return list;
        }

        function render() {
            boardEl.querySelectorAll('.mgc-ltile').forEach((el) => el.remove());
            elMap = [];
            const m = margin();
            const w = cols * cell + m * 2;
            const h = rows * cell + m * 2;
            const effBg = typeof effectiveTheme === 'function' ? effectiveTheme() : bgMode;
            boardEl.classList.toggle('theme-light', effBg === 'light');
            boardEl.classList.toggle('theme-dark', effBg === 'dark');
            boardEl.style.width = `${w}px`;
            boardEl.style.height = `${h}px`;
            boardEl.style.setProperty('--lcell', `${cell}px`);
            linesEl.setAttribute('width', String(w));
            linesEl.setAttribute('height', String(h));
            linesEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

            for (let r = 0; r < rows; r++) {
                elMap[r] = [];
                for (let c = 0; c < cols; c++) {
                    const st = board[r][c];
                    if (!st.length) { elMap[r][c] = null; continue; }
                    elMap[r][c] = stackTiles(r, c, st.length);
                }
            }
        }

        function layout(force) {
            if (!force && !view.classList.contains('mgc-active')) return;
            const avail = wrapEl.clientWidth - 2;
            const next = avail > 0
                ? Math.min(84, Math.max(18, Math.floor(avail / (cols + 1))))
                : cell;
            if (force || next !== cell) {
                cell = next;
                render();
            }
        }

        if (typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver(() => layout(false));
            ro.observe(wrapEl);
        }

        /* ---------- 提示 / 消息 ---------- */

        function showMsg(text, ok) {
            msgEl.innerHTML = `<span>${text}</span>`;
            msgEl.classList.toggle('mgc-ok', !!ok);
            msgEl.classList.add('mgc-show');
        }

        function clearMsg() {
            msgEl.classList.remove('mgc-show');
            msgEl.classList.remove('mgc-ok');
            msgEl.innerHTML = '';
        }

        function lag(ms) {
            return new Promise((res) => setTimeout(res, ms));
        }

        /* ---------- 整盘滑动 ---------- */

        /* 每张牌沿方向一格一格挪，撞到别的牌或撞到墙就停（不循环、不重叠） */
        let shiftAnim = null;

        /* 消掉一对后，牌按这一关的规则往指定方向压实、把空位补掉（经典连连看的移动方式） */
        function shiftBoard(mode) {
            const next = [];
            for (let r = 0; r < rows; r += 1) {
                next[r] = [];
                for (let c = 0; c < cols; c += 1) next[r][c] = [];
            }
            const movers = [];
            const packLine = (cells, toEnd) => {
                const items = cells.filter((p) => board[p.r][p.c].length);
                if (!items.length) return;
                const n = cells.length;
                const startAt = toEnd ? n - items.length : 0;
                items.forEach((p, i) => {
                    const d = cells[startAt + i];
                    next[d.r][d.c] = board[p.r][p.c].slice();
                    if (d.r !== p.r || d.c !== p.c) movers.push([d.r, d.c, p.c - d.c, p.r - d.r]);
                });
            };

            const allR = [];
            const allC = [];
            for (let r = 0; r < rows; r += 1) allR.push(r);
            for (let c = 0; c < cols; c += 1) allC.push(c);
            const halfR = Math.floor(rows / 2);
            const halfC = Math.floor(cols / 2);

            if (mode === 'down' || mode === 'up') {
                allC.forEach((c) => packLine(allR.map((r) => ({ r, c })), mode === 'down'));
            } else if (mode === 'left' || mode === 'right') {
                allR.forEach((r) => packLine(allC.map((c) => ({ r, c })), mode === 'right'));
            } else if (mode === 'split-v') {
                allC.forEach((c) => {
                    packLine(allR.slice(0, halfR).map((r) => ({ r, c })), false);
                    packLine(allR.slice(halfR).map((r) => ({ r, c })), true);
                });
            } else if (mode === 'split-h') {
                allR.forEach((r) => {
                    packLine(allC.slice(0, halfC).map((c) => ({ r, c })), false);
                    packLine(allC.slice(halfC).map((c) => ({ r, c })), true);
                });
            } else if (mode === 'converge-v') {
                allC.forEach((c) => {
                    packLine(allR.slice(0, halfR).map((r) => ({ r, c })), true);
                    packLine(allR.slice(halfR).map((r) => ({ r, c })), false);
                });
            } else if (mode === 'converge-h') {
                allR.forEach((r) => {
                    packLine(allC.slice(0, halfC).map((c) => ({ r, c })), true);
                    packLine(allC.slice(halfC).map((c) => ({ r, c })), false);
                });
            }

            board = next;
            shiftAnim = new Map();
            movers.forEach(([r, c, dx, dy]) => shiftAnim.set(r + ',' + c, [dx, dy]));
            return movers.length > 0;
        }

        /* 只动牌，不动棋盘背景 */
        function slideAnim() {
            if (!shiftAnim) return Promise.resolve();
            const map = shiftAnim;
            shiftAnim = null;
            const tiles = Array.from(boardEl.querySelectorAll('.mgc-ltile'));
            const touched = [];
            tiles.forEach((el) => {
                const key = el.dataset.r + ',' + el.dataset.c;
                const d = map.get(key);
                if (!d) return;
                el.style.transition = 'none';
                el.style.transform = `translate(${d[0] * cell}px, ${d[1] * cell}px)`;
                touched.push(el);
            });
            return new Promise((res) => {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        touched.forEach((el) => {
                            el.style.transition = 'transform .13s ease-out';
                            el.style.transform = '';
                        });
                        setTimeout(() => {
                            touched.forEach((el) => { el.style.transition = ''; });
                            res();
                        }, 140);
                    });
                });
            });
        }

        const DIR_LABEL = {
            left: '整体左移', right: '整体右移', up: '整体上移', down: '整体下落',
            'split-v': '上下分离', 'split-h': '左右分离',
            'converge-v': '上下收拢', 'converge-h': '左右收拢',
        };

        function applyMove() {
            const mode = level.move;
            if (!mode) return Promise.resolve();
            const movedAny = shiftBoard(mode);
            render();
            if (!movedAny) return lag(40);
            return slideAnim().then(() => lag(30));
        }

        /* ---------- 消除 ---------- */

        function drawPath(path) {
            linesEl.innerHTML = '';
            const points = path
                .map(([x, y]) => {
                    const m = margin() + cell / 2;
                    return `${m + x * cell},${m + y * cell}`;
                })
                .join(' ');
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
            line.setAttribute('points', points);
            line.setAttribute('class', 'mgc-llk-line');
            linesEl.appendChild(line);
            setTimeout(() => {
                if (line.parentNode) line.parentNode.removeChild(line);
            }, 320);
        }

        function doShuffle(silent) {
            const stacks = [];
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const st = board[r][c];
                    if (st.length) { stacks.push({ r, c, st: st.slice() }); board[r][c] = []; }
                }
            }
            const icons = [];
            stacks.forEach((s) => icons.push(...s.st));
            let tries = 0;
            do {
                shuffleArr(icons);
                let k = 0;
                stacks.forEach((s) => {
                    s.st = icons.slice(k, k + s.st.length);
                    k += s.st.length;
                    board[s.r][s.c] = s.st;
                });
                tries += 1;
            } while (!findMove() && tries < 40);

            /* 只剩几张、怎么换位置都连不上时，把牌挪到新格子里 */
            if (!findMove()) {
                let round = 0;
                while (!findMove() && round < 30) {
                    const allCells = [];
                    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) allCells.push([r, c]);
                    shuffleArr(allCells);
                    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) board[r][c] = [];
                    stacks.forEach((s, i) => {
                        const [r, c] = allCells[i];
                        board[r][c] = s.st.slice();
                    });
                    round += 1;
                }
            }

            /* 最后几张挤在同一格里时，拆开摊到不同格子上 */
            if (!findMove()) {
                const flat = [];
                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        const st = board[r][c];
                        for (let i = 0; i < st.length; i++) flat.push(st[i]);
                    }
                }
                let round = 0;
                while (!findMove() && round < 30) {
                    const allCells = [];
                    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) allCells.push([r, c]);
                    shuffleArr(allCells);
                    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) board[r][c] = [];
                    const perCell = Math.max(1, Math.ceil(flat.length / allCells.length));
                    flat.forEach((icon, i) => {
                        const [r, c] = allCells[Math.floor(i / perCell)];
                        board[r][c].push(icon);
                    });
                    round += 1;
                }
            }

            sel = null;
            render();
            if (!silent) showMsg('已重新排列');
        }

        function autoShuffle() {
            if (finished || remaining === 0) return;
            doShuffle(true);
            showMsg('没有可连的图案了，已自动重排');
        }

        async function onTileClick(r, c) {
            if (finished || busy) return;
            const st = board[r][c];
            if (!st || !st.length) return;

            const tiles = elMap[r][c];
            const topEl = tiles ? tiles[tiles.length - 1] : null;

            if (sel && sel.r === r && sel.c === c) {
                if (topEl) topEl.classList.remove('sel');
                sel = null;
                return;
            }

            if (!sel) {
                sel = { r, c };
                if (topEl) topEl.classList.add('sel');
                return;
            }

            const prev = sel;
            const prevEls = elMap[prev.r] ? elMap[prev.r][prev.c] : null;
            const prevEl = prevEls ? prevEls[prevEls.length - 1] : null;

            if (topIcon(prev.r, prev.c) !== topIcon(r, c)) {
                if (prevEl) prevEl.classList.remove('sel');
                if (topEl) topEl.classList.add('sel');
                sel = { r, c };
                return;
            }

            const path = connect(prev, { r, c });
            if (!path) {
                if (prevEl) prevEl.classList.remove('sel');
                if (topEl) topEl.classList.add('sel');
                sel = { r, c };
                return;
            }

            busy = true;
            board[prev.r][prev.c].pop();
            board[r][c].pop();
            remaining -= 2;
            leftEl.textContent = String(remaining);

            if (prevEl) { prevEl.classList.remove('sel'); prevEl.classList.add('gone'); }
            if (topEl) topEl.classList.add('gone');
            drawPath(path);
            sel = null;

            await lag(160);

            if (remaining === 0) {
                render();
                win();
                busy = false;
                return;
            }

            if (level.move) {
                await applyMove();
            } else {
                render();
            }

            if (!findMove()) setTimeout(autoShuffle, 180);
            busy = false;
        }

        boardEl.addEventListener('click', (e) => {
            const tile = e.target.closest('.mgc-ltile-top');
            if (!tile) return;
            onTileClick(Number(tile.dataset.r), Number(tile.dataset.c));
        });

        /* ---------- 通关 ---------- */

        function win() {
            finished = true;
            if (unlocked < level.id + 1) {
                unlocked = Math.min(level.id + 1, LLK_LEVELS.length);
                LS.set('llkLevel', unlocked);
            }
            const next = LLK_LEVELS.find((l) => l.id === level.id + 1);
            msgEl.innerHTML = `<span>🎉 第 ${level.id} 关通过！</span>`
                + (next ? '<button type="button" class="mgc-btn mgc-primary" data-role="next">下一关 →</button>' : '')
                + '<button type="button" class="mgc-btn mgc-btn-sm" data-role="again">再玩一次</button>';
            msgEl.classList.add('mgc-ok');
            msgEl.classList.add('mgc-show');
            if (!next) {
                msgEl.innerHTML = `<span>🏆 ${LLK_LEVELS.length} 关全部通关，你太强了！</span>`
                    + '<button type="button" class="mgc-btn mgc-btn-sm" data-role="again">从第 1 关重来</button>';
            }
        }

        /* ---------- 关卡 ---------- */

        function ruleText(lv) {
            const parts = [];
            if (lv.depth > 1) parts.push(`叠 ${lv.depth} 层`);
            if (lv.move) parts.push(DIR_LABEL[lv.move]);
            if ((lv.step || 1) > 1) parts.push('一次移两格');
            return parts.length ? `本关：${parts.join(' · ')}` : '本关：基础玩法';
        }

        function startLevel(id) {
            const lv = LLK_LEVELS.find((l) => l.id === id) || LLK_LEVELS[0];
            level = lv;
            rows = lv.rows;
            cols = lv.cols;
            finished = false;
            busy = false;
            sel = null;
            hints = lv.hints || 3;
            shuffles = lv.shuffles === undefined ? (lv.hints !== undefined && lv.hints <= 1 ? 1 : 2) : lv.shuffles;

            lvEl.textContent = `${lv.id}/${LLK_LEVELS.length}`;
            hintBtn.textContent = `💡 ${hints}`;
            hintBtn.disabled = false;
            shufBtn.textContent = `重排 ${shuffles}`;
            shufBtn.disabled = false;
            ruleEl.textContent = ruleText(lv);
            clearMsg();
            renderThemeButtons();

            genBoard();
            leftEl.textContent = String(remaining);
            render();
            layout(true);
        }

        function renderThemeButtons() {
            view.querySelectorAll('.mgc-llk-theme [data-theme]').forEach((btn) => {
                btn.classList.toggle('on', btn.dataset.theme === bgMode);
            });
        }

        /* ---------- 按钮 ---------- */

        hintBtn.addEventListener('click', () => {
            if (finished || hints <= 0) return;
            const mv = findMove();
            if (!mv) {
                showMsg('当前没有可连的图案，点「重排」试试');
                return;
            }
            hints -= 1;
            hintBtn.textContent = `💡 ${hints}`;
            if (hints <= 0) hintBtn.disabled = true;
            const e1s = elMap[mv.a.r][mv.a.c];
            const e2s = elMap[mv.b.r][mv.b.c];
            const e1 = e1s ? e1s[e1s.length - 1] : null;
            const e2 = e2s ? e2s[e2s.length - 1] : null;
            [e1, e2].forEach((el) => { if (el) el.classList.add('hint'); });
            setTimeout(() => {
                [e1, e2].forEach((el) => { if (el) el.classList.remove('hint'); });
            }, 1500);
        });

        shufBtn.addEventListener('click', () => {
            if (finished || shuffles <= 0) return;
            shuffles -= 1;
            shufBtn.textContent = `重排 ${shuffles}`;
            if (shuffles <= 0) shufBtn.disabled = true;
            doShuffle(false);
        });

        view.querySelector('.mgc-llk-theme').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-theme]');
            if (!btn) return;
            bgMode = btn.dataset.theme === 'light' ? 'light' : 'dark';
            LS.set('llkBg', bgMode);
            renderThemeButtons();
            render();
        });

        view.querySelector('[data-role="new"]').addEventListener('click', () => startLevel(level.id));

        msgEl.addEventListener('click', (e) => {
            const again = e.target.closest('[data-role="again"]');
            const next = e.target.closest('[data-role="next"]');
            if (again) startLevel(level.id >= LLK_LEVELS.length ? 1 : level.id);
            if (next) startLevel(level.id + 1);
        });

        const onResize = () => layout(false);
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);

        startLevel(unlocked);

        return {
            activate() {
                requestAnimationFrame(() => layout(true));
            },
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* ---------------------------------------------------------- 记忆翻牌 */

    const MEM_ICONS = [
        '🍎', '🍋', '🍇', '🍒', '🥝', '🍑', '🍍', '🍉', '🍊',
        '🥥', '🫐', '🍓', '🥕', '🌽', '🍄', '🍅', '🥑', '🌶️',
    ];

    const MEM_LEVELS = [
        { id: 1, cols: 4, rows: 4, name: '入门' },
        { id: 2, cols: 4, rows: 5, name: '小试' },
        { id: 3, cols: 4, rows: 6, name: '进阶' },
        { id: 4, cols: 5, rows: 6, name: '困难' },
        { id: 5, cols: 6, rows: 6, name: '大师' },
    ];

    function createGameMemory(view) {
        const LOCK_MS = 650;

        view.innerHTML = `
            <div class="mgc-game mgc-memory">
                <div class="mgc-bar mgc-bar-tight">
                    <div class="mgc-chips mgc-chips-row mgc-chips-grow" data-role="levels"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">⟳ 重玩</button>
                </div>
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>步数</span><b data-role="moves">0</b></div>
                    <div class="mgc-stat"><span>配对</span><b data-role="pairs">0/8</b></div>
                    <div class="mgc-stat"><span>用时</span><b data-role="time">0s</b></div>
                    <div class="mgc-grow"></div>
                    <span class="mgc-record" data-role="best"></span>
                </div>
                <div class="mgc-mem-grid" data-role="grid"></div>
                <div class="mgc-msg" data-role="msg"></div>
            </div>`;

        const gridEl = view.querySelector('[data-role="grid"]');
        const levelsEl = view.querySelector('[data-role="levels"]');
        const movesEl = view.querySelector('[data-role="moves"]');
        const pairsEl = view.querySelector('[data-role="pairs"]');
        const timeEl = view.querySelector('[data-role="time"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const bestEl = view.querySelector('[data-role="best"]');

        let unlocked = Math.min(Math.max(LS.get('memUnlocked', 1), 1), MEM_LEVELS.length);
        let level = MEM_LEVELS[0];
        let cards = [];
        let pairsTotal = 8;
        let firstIdx = -1;
        let lock = false;
        let moves = 0;
        let matched = 0;
        let elapsed = 0;
        let timer = null;
        let started = false;
        let finished = false;

        function renderChips() {
            levelsEl.innerHTML = MEM_LEVELS.map((l) => {
                const locked = l.id > unlocked;
                const on = l.id === level.id ? ' on' : '';
                return `<button type="button" class="mgc-chip${on}${locked ? ' locked' : ''}" data-id="${l.id}">`
                    + `${locked ? '<span class="mgc-lock">🔒</span>' : ''}${l.id}<i>${l.cols}×${l.rows}</i></button>`;
            }).join('');
        }

        function buildDeck() {
            const total = level.rows * level.cols;
            pairsTotal = total / 2;
            const deck = [];
            for (let p = 0; p < pairsTotal; p++) {
                const icon = MEM_ICONS[p % MEM_ICONS.length];
                deck.push({ icon, matched: false }, { icon, matched: false });
            }
            for (let i = deck.length - 1; i > 0; i--) {
                const j = randInt(i + 1);
                [deck[i], deck[j]] = [deck[j], deck[i]];
            }
            return deck;
        }

        function renderGrid() {
            gridEl.style.setProperty('--mcols', level.cols);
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
                gridEl.appendChild(btn);
            });
        }

        function updateStats() {
            movesEl.textContent = String(moves);
            pairsEl.textContent = `${matched}/${pairsTotal}`;
            timeEl.textContent = `${Math.floor(elapsed / 1000)}s`;
        }

        function showBest() {
            const best = LS.get(`memBest:${level.id}`, null);
            bestEl.textContent = best ? `最佳 ${best.moves} 步 · ${Math.floor(best.time / 1000)}s` : '';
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

        function startLevel(id) {
            const lv = MEM_LEVELS.find((l) => l.id === id);
            if (!lv || lv.id > unlocked) return;

            stopTimer();
            level = lv;
            cards = buildDeck();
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
            renderChips();
            updateStats();
            showBest();
        }

        function winLevel() {
            finished = true;
            stopTimer();

            const best = LS.get(`memBest:${level.id}`, null);
            if (!best || moves < best.moves || (moves === best.moves && elapsed < best.time)) {
                LS.set(`memBest:${level.id}`, { moves, time: elapsed });
            }
            showBest();

            const next = MEM_LEVELS.find((l) => l.id === level.id + 1);
            if (next && unlocked < next.id) {
                unlocked = next.id;
                LS.set('memUnlocked', unlocked);
            }

            const secs = Math.floor(elapsed / 1000);
            msgEl.innerHTML = `<span>🎉 第 ${level.id} 关通关！${moves} 步 · ${secs} 秒</span>`
                + (next ? '<button type="button" class="mgc-btn mgc-primary" data-role="next">下一关 →</button>' : '<span>全部关卡通关，厉害！</span>');
            msgEl.classList.add('mgc-show');
            renderChips();
        }

        gridEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.mgc-card');
            if (!btn || lock || finished) return;
            const idx = Number(btn.dataset.i);
            const card = cards[idx];
            if (!card || card.matched || idx === firstIdx) return;

            if (!started) startTimer();
            btn.classList.add('flipped');

            if (firstIdx === -1) {
                firstIdx = idx;
                return;
            }

            const aIdx = firstIdx;
            const a = cards[aIdx];
            moves += 1;
            firstIdx = -1;

            if (a.icon === card.icon) {
                a.matched = true;
                card.matched = true;
                matched += 1;
                gridEl.children[aIdx].classList.add('matched');
                gridEl.children[idx].classList.add('matched');
                updateStats();
                if (matched === pairsTotal) winLevel();
            } else {
                lock = true;
                updateStats();
                setTimeout(() => {
                    if (!cards[aIdx].matched) gridEl.children[aIdx].classList.remove('flipped');
                    if (!card.matched) gridEl.children[idx].classList.remove('flipped');
                    lock = false;
                }, LOCK_MS);
            }
        });

        levelsEl.addEventListener('click', (e) => {
            const chip = e.target.closest('.mgc-chip');
            if (!chip) return;
            const id = Number(chip.dataset.id);
            if (id > unlocked) return;
            if (id === level.id) return;
            startLevel(id);
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-role="next"]');
            if (btn) startLevel(level.id + 1);
        });



        startLevel(Math.min(unlocked, MEM_LEVELS.length));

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

    /* -------------------------------------------------------------- 扫雷 */

    const MINE_LEVELS = [
        { key: 'easy', name: '入门', rows: 10, cols: 10, mines: 20 },
        { key: 'begin', name: '初级', rows: 12, cols: 12, mines: 33 },
        { key: 'mid', name: '中级', rows: 16, cols: 16, mines: 62 },
        { key: 'hard', name: '进阶', rows: 18, cols: 20, mines: 96 },
        { key: 'expert', name: '专家', rows: 20, cols: 24, mines: 138 },
        { key: 'hell', name: '极限', rows: 24, cols: 28, mines: 210 },
    ];

    function createGameMineSweeper(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-mines">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>剩余雷</span><b data-role="left">10</b></div>
                    <div class="mgc-stat"><span>用时</span><b data-role="time">0s</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-mode-btn" data-role="mode" title="点击切换插旗模式" aria-label="切换插旗模式"><span data-role="mode-label">⛏ 挖开</span></button>
                    <button type="button" class="mgc-icon-btn" data-role="new" aria-label="重新开始" title="重新开始">⟳</button>
                </div>
                <div class="mgc-chips mgc-chips-row" data-role="levels"></div>
                <div class="mgc-custom" data-role="custom" hidden>
                    <label>行 <input type="number" data-role="rows" min="5" max="24" inputmode="numeric"></label>
                    <label>列 <input type="number" data-role="cols" min="5" max="30" inputmode="numeric"></label>
                    <label>雷 <input type="number" data-role="mines" min="1" inputmode="numeric"></label>
                    <button type="button" class="mgc-btn mgc-btn-sm mgc-primary" data-role="custom-start">开始</button>
                </div>
                <div class="mgc-zoom-row">
                    <span class="mgc-zoom-cap">棋盘大小</span>
                    <button type="button" class="mgc-zoom-btn" data-role="zoom-out" aria-label="缩小棋盘">－</button>
                    <span class="mgc-zoom-val" data-role="zoom-label">100%</span>
                    <button type="button" class="mgc-zoom-btn" data-role="zoom-in" aria-label="放大棋盘">＋</button>
                </div>
                <div class="mgc-mines-wrap" data-role="wrap">
                    <div class="mgc-mgrid" data-role="grid"></div>
                </div>
                <div class="mgc-msg" data-role="msg"></div>
            </div>`;

        const wrapEl = view.querySelector('[data-role="wrap"]');
        const gridEl = view.querySelector('[data-role="grid"]');
        const levelsEl = view.querySelector('[data-role="levels"]');
        const leftEl = view.querySelector('[data-role="left"]');
        const timeEl = view.querySelector('[data-role="time"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const modeBtn = view.querySelector('[data-role="mode"]');
        const zoomLabel = view.querySelector('[data-role="zoom-label"]');
        const zoomInBtn = view.querySelector('[data-role="zoom-in"]');
        const zoomOutBtn = view.querySelector('[data-role="zoom-out"]');
        const customEl = view.querySelector('[data-role="custom"]');
        const rowsInput = view.querySelector('[data-role="rows"]');
        const colsInput = view.querySelector('[data-role="cols"]');
        const minesInput = view.querySelector('[data-role="mines"]');

        let level = MINE_LEVELS[1];
        let rows = 9;
        let cols = 9;
        let n = 81;
        let mine = [];
        let num = [];
        let open = [];
        let flag = [];
        let minesPlaced = false;
        let dead = false;
        let won = false;
        let opened = 0;
        let sec = 0;
        let timer = null;
        let flagMode = false;
        let zoom = Math.min(3, Math.max(0.5, Number(LS.get('mineZoom', 1)) || 1));
        let longPressed = false;
        let pressTimer = null;

        function forEachNeighbor(i, cb) {
            const r = Math.floor(i / cols);
            const c = i % cols;
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (!dr && !dc) continue;
                    const rr = r + dr;
                    const cc = c + dc;
                    if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
                    cb(rr * cols + cc);
                }
            }
        }

        function renderLevels() {
            const custom = LS.get('mineCustom', null);
            const chips = MINE_LEVELS.map((l) => {
                const on = l.key === level.key ? ' on' : '';
                return `<button type="button" class="mgc-chip${on}" data-key="${l.key}">`
                    + `${l.name}<i>${l.cols}×${l.rows}·${l.mines}</i></button>`;
            });
            const onCustom = level.key === 'custom' ? ' on' : '';
            const size = custom ? `<i>${custom.cols}×${custom.rows}·${custom.mines}</i>` : '';
            chips.push(`<button type="button" class="mgc-chip${onCustom}" data-key="custom">自定义${size}</button>`);
            levelsEl.innerHTML = chips.join('');
        }

        function buildGrid() {
            gridEl.style.setProperty('--mcols', cols);
            const frag = document.createDocumentFragment();
            for (let i = 0; i < n; i++) {
                const cell = document.createElement('div');
                cell.className = 'mgc-mcell';
                cell.dataset.i = String(i);
                frag.appendChild(cell);
            }
            gridEl.replaceChildren(frag);
        }

        function layout() {
            if (!view.classList.contains('mgc-active')) return;
            const avail = wrapEl.clientWidth - 18;
            const fit = avail > 0 ? Math.min(34, Math.floor(avail / cols)) : 28;
            const cell = Math.max(12, Math.min(84, Math.round(Math.max(12, fit) * zoom)));
            gridEl.style.setProperty('--mcell', `${cell}px`);
            gridEl.style.setProperty('--mfont', `${Math.round(cell * 0.54)}px`);
            zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
            gridEl.style.setProperty('--mgap', `${cell >= 30 ? 2 : 1}px`);
        }

        function setZoom(v) {
            zoom = Math.min(3, Math.max(0.5, Math.round(v * 100) / 100));
            LS.set('mineZoom', zoom);
            layout();
        }

        zoomInBtn.addEventListener('click', () => setZoom(zoom + 0.15));
        zoomOutBtn.addEventListener('click', () => setZoom(zoom - 0.15));

        if (typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver(() => layout());
            ro.observe(wrapEl);
        }

        function plantMines(safeIdx) {
            const forbidden = new Set();
            if (safeIdx >= 0) {
                forbidden.add(safeIdx);
                if (n - 1 > level.mines) forEachNeighbor(safeIdx, (j) => forbidden.add(j));
            }
            for (let i = 0; i < n; i++) if (flag[i]) forbidden.add(i);

            const pool = [];
            for (let i = 0; i < n; i++) if (!forbidden.has(i)) pool.push(i);
            for (let i = pool.length - 1; i > 0; i--) {
                const j = randInt(i + 1);
                [pool[i], pool[j]] = [pool[j], pool[i]];
            }
            for (let k = 0; k < level.mines && k < pool.length; k++) mine[pool[k]] = true;

            for (let i = 0; i < n; i++) {
                if (mine[i]) continue;
                let cnt = 0;
                forEachNeighbor(i, (j) => { if (mine[j]) cnt += 1; });
                num[i] = cnt;
            }
            minesPlaced = true;
        }

        function paint(i) {
            const el = gridEl.children[i];
            if (!el) return;
            el.className = 'mgc-mcell';
            el.textContent = '';
            if (open[i]) {
                el.classList.add('open');
                if (num[i] > 0) {
                    el.dataset.n = String(num[i]);
                    el.textContent = String(num[i]);
                }
            } else if (flag[i]) {
                el.classList.add('flag');
                el.textContent = '🚩';
            }
        }

        function paintAll() {
            for (let i = 0; i < n; i++) paint(i);
        }

        function updateLeft() {
            let flagged = 0;
            for (let i = 0; i < n; i++) if (flag[i]) flagged += 1;
            leftEl.textContent = String(Math.max(0, level.mines - flagged));
        }

        function startTimer() {
            if (timer) return;
            timer = setInterval(() => {
                sec += 1;
                timeEl.textContent = `${sec}s`;
            }, 1000);
        }

        function stopTimer() {
            if (timer) clearInterval(timer);
            timer = null;
        }

        function showMsg(html, green) {
            msgEl.innerHTML = html;
            msgEl.classList.toggle('mgc-ok', !!green);
            msgEl.classList.add('mgc-show');
        }

        function revealAll(boomIdx) {
            for (let i = 0; i < n; i++) {
                if (open[i]) continue;
                const el = gridEl.children[i];
                if (mine[i]) {
                    el.classList.add('open', 'mine');
                    el.textContent = flag[i] ? '🚩' : '💣';
                } else if (flag[i]) {
                    el.classList.add('wrong');
                    el.textContent = '✖';
                }
            }
            if (boomIdx != null && gridEl.children[boomIdx]) {
                gridEl.children[boomIdx].classList.add('boom');
            }
        }

        function checkWin() {
            if (opened !== n - level.mines) return;
            won = true;
            stopTimer();
            for (let i = 0; i < n; i++) {
                if (mine[i] && !flag[i]) {
                    flag[i] = true;
                    paint(i);
                }
            }
            updateLeft();
            const key = `minesBest:${level.key}`;
            const best = LS.get(key, null);
            let isNew = false;
            if (!best || sec < best) {
                LS.set(key, sec);
                isNew = true;
            }
            showMsg(`🎉 清雷完成！用时 ${sec} 秒${isNew ? ' · 新纪录' : best ? ` · 最佳 ${best}s` : ''}`, true);
        }

        function flood(start) {
            const stack = [start];
            while (stack.length) {
                const i = stack.pop();
                if (i < 0 || i >= n || open[i] || flag[i]) continue;
                open[i] = true;
                opened += 1;
                paint(i);
                if (num[i] === 0) {
                    forEachNeighbor(i, (j) => {
                        if (!open[j] && !flag[j]) stack.push(j);
                    });
                }
            }
        }

        function reveal(i) {
            if (dead || won || open[i] || flag[i]) return;
            if (!minesPlaced) {
                plantMines(i);
                startTimer();
            }
            if (mine[i]) {
                dead = true;
                stopTimer();
                open[i] = true;
                paint(i);
                revealAll(i);
                showMsg(`💥 踩雷了 · 用时 ${sec} 秒，点「重新开始」再来一局`);
                return;
            }
            flood(i);
            checkWin();
        }

        function toggleFlag(i) {
            if (dead || won || open[i]) return;
            flag[i] = !flag[i];
            paint(i);
            updateLeft();
        }

        function setFlagMode(v) {
            flagMode = v;
            modeBtn.classList.toggle('on', v);
            const labelEl = modeBtn.querySelector('[data-role="mode-label"]');
            if (labelEl) labelEl.textContent = v ? '🚩 插旗中' : '⛏ 挖开';
            modeBtn.title = v ? '插旗模式：点一下即插旗（点击切回挖掘）' : '挖掘模式：点一下翻开（点击切到插旗）';
            gridEl.classList.toggle('flag-mode', v);
            wrapEl.classList.toggle('mgc-flag-on', v);
        }

        function start(key) {
            let lv;
            if (key === 'custom') {
                const cfg = LS.get('mineCustom', null) || { rows: 12, cols: 12, mines: 40 };
                lv = { key: 'custom', name: '自定义', rows: cfg.rows, cols: cfg.cols, mines: cfg.mines };
            } else {
                lv = MINE_LEVELS.find((l) => l.key === key) || MINE_LEVELS[1];
            }
            LS.set('mineLevel', lv.key);
            level = lv;
            rows = lv.rows;
            cols = lv.cols;
            n = rows * cols;

            mine = new Array(n).fill(false);
            num = new Array(n).fill(0);
            open = new Array(n).fill(false);
            flag = new Array(n).fill(false);
            minesPlaced = false;
            dead = false;
            won = false;
            opened = 0;
            sec = 0;
            stopTimer();

            leftEl.textContent = String(lv.mines);
            timeEl.textContent = '0s';
            msgEl.classList.remove('mgc-show');
            msgEl.classList.remove('mgc-ok');
            msgEl.textContent = '';

            renderLevels();
            buildGrid();
            layout();
        }

        gridEl.addEventListener('pointerdown', (e) => {
            const el = e.target.closest('.mgc-mcell');
            if (!el || dead || won) return;
            longPressed = false;
            clearTimeout(pressTimer);
            pressTimer = setTimeout(() => {
                longPressed = true;
                toggleFlag(Number(el.dataset.i));
            }, 450);
        });

        const cancelPress = () => clearTimeout(pressTimer);
        gridEl.addEventListener('pointerup', cancelPress);
        gridEl.addEventListener('pointercancel', cancelPress);
        gridEl.addEventListener('pointerleave', cancelPress);

        gridEl.addEventListener('click', (e) => {
            if (longPressed) {
                longPressed = false;
                return;
            }
            const el = e.target.closest('.mgc-mcell');
            if (!el) return;
            const i = Number(el.dataset.i);
            if (flagMode) toggleFlag(i);
            else reveal(i);
        });

        gridEl.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const el = e.target.closest('.mgc-mcell');
            if (el) toggleFlag(Number(el.dataset.i));
        });

        function openCustom() {
            const cfg = LS.get('mineCustom', null) || { rows: 12, cols: 12, mines: 24 };
            customEl.hidden = false;
            rowsInput.value = String(cfg.rows);
            colsInput.value = String(cfg.cols);
            minesInput.value = String(cfg.mines);
            rowsInput.focus();
        }

        function hideCustom() {
            customEl.hidden = true;
        }

        function applyCustom() {
            let r = Math.round(Number(rowsInput.value));
            let c = Math.round(Number(colsInput.value));
            let m = Math.round(Number(minesInput.value));
            if (!Number.isFinite(r)) r = 12;
            if (!Number.isFinite(c)) c = 12;
            if (!Number.isFinite(m)) m = 24;
            r = Math.min(Math.max(r, 5), 24);
            c = Math.min(Math.max(c, 5), 30);
            const maxMines = Math.max(1, r * c - 9);
            m = Math.min(Math.max(m, 1), maxMines);

            rowsInput.value = String(r);
            colsInput.value = String(c);
            minesInput.value = String(m);
            LS.set('mineCustom', { rows: r, cols: c, mines: m });
            hideCustom();
            start('custom');
        }

        levelsEl.addEventListener('click', (e) => {
            const chip = e.target.closest('.mgc-chip');
            if (!chip) return;
            const key = chip.dataset.key;
            if (key === 'custom') {
                openCustom();
                return;
            }
            if (key === level.key) {
                hideCustom();
                return;
            }
            hideCustom();
            start(key);
        });

        view.querySelector('[data-role="custom-start"]').addEventListener('click', applyCustom);

        [rowsInput, colsInput, minesInput].forEach((input) => {
            input.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    applyCustom();
                }
            });
        });

        modeBtn.addEventListener('click', () => setFlagMode(!flagMode));
        view.querySelector('[data-role="new"]').addEventListener('click', () => start(level.key));

        const onResize = () => layout();
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);

        start(LS.get('mineLevel', 'begin'));
        requestAnimationFrame(layout);

        return {
            activate() { requestAnimationFrame(layout); },
            deactivate() { cancelPress(); },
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
                const prev = LS.get('guessBest', 0);
                if (!prev || count < prev) LS.set('guessBest', count);
                const bestNow = LS.get('guessBest', count);
                hintEl.textContent = `🎉 猜对了！答案就是 ${target}，共用了 ${count} 次。`
                    + (bestNow === count ? ' · 新纪录' : ` · 最少 ${bestNow} 次`);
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

    /* --------------------------------------------------------------- 三消 */
    const M3_KINDS = [
        { emoji: '🍎', cls: 'k0' },
        { emoji: '🍋', cls: 'k1' },
        { emoji: '🍇', cls: 'k2' },
        { emoji: '🥝', cls: 'k3' },
        { emoji: '🍊', cls: 'k4' },
        { emoji: '🫐', cls: 'k5' },
    ];

    /* 目标类型：score 拼分 / collect 收集某色 / ice 破冰 */
    const M3_LEVELS = [
        { id: 1, name: '认出三个', rows: 6, cols: 6, colors: 4, moves: 12, goal: { type: 'score', target: 700 } },
        { id: 2, name: '再快一点', rows: 6, cols: 6, colors: 4, moves: 12, goal: { type: 'score', target: 1000 } },
        { id: 3, name: '专门收苹果', rows: 6, cols: 7, colors: 4, moves: 14, goal: { type: 'collect', k: 0, n: 13 } },
        { id: 4, name: '五色登场', rows: 7, cols: 7, colors: 5, moves: 15, goal: { type: 'score', target: 1500 } },
        { id: 5, name: '收柠檬', rows: 7, cols: 7, colors: 5, moves: 14, goal: { type: 'collect', k: 1, n: 18 } },
        { id: 6, name: '开始结冰', rows: 7, cols: 8, colors: 5, moves: 16, goal: { type: 'ice', n: 8 }, ice: 8, iceLayer: 1 },
        { id: 7, name: '冰上行走', rows: 8, cols: 8, colors: 5, moves: 21, goal: { type: 'ice', n: 12 }, ice: 12, iceLayer: 2 },
        { id: 8, name: '六色全上', rows: 8, cols: 8, colors: 6, moves: 18, goal: { type: 'score', target: 2600 } },
        { id: 9, name: '收橙子', rows: 8, cols: 8, colors: 6, moves: 19, goal: { type: 'collect', k: 4, n: 13 } },
        { id: 10, name: '冰封角落', rows: 8, cols: 9, colors: 6, moves: 30, goal: { type: 'ice', n: 12 }, ice: 13, iceLayer: 2 },
        { id: 11, name: '少给两步', rows: 8, cols: 9, colors: 6, moves: 16, goal: { type: 'score', target: 3400 } },
        { id: 12, name: '厚冰', rows: 9, cols: 9, colors: 6, moves: 32, goal: { type: 'ice', n: 14 }, ice: 15, iceLayer: 2 },
        { id: 13, name: '收集葡萄', rows: 9, cols: 9, colors: 6, moves: 21, goal: { type: 'collect', k: 2, n: 19 } },
        { id: 14, name: '手紧一关', rows: 9, cols: 9, colors: 6, moves: 17, goal: { type: 'score', target: 4600 } },
        { id: 15, name: '终点线', rows: 10, cols: 10, colors: 6, moves: 32, goal: { type: 'ice', n: 18 }, ice: 18, iceLayer: 2 },
    ];

    function createGameMatch3(view) {
        const GAP = 3;
        view.innerHTML = `
            <div class="mgc-game mgc-m3">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1/15</b></div>
                    <div class="mgc-stat"><span>步数</span><b data-role="moves">0</b></div>
                    <div class="mgc-stat"><span data-role="goalLab">目标</span><b data-role="goal">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="hint">💡 提示</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" title="重玩本关" aria-label="重玩本关">⟳</button>
                </div>
                <div class="mgc-m3-wrap" data-role="wrap">
                    <div class="mgc-m3-board" data-role="board"></div>
                </div>
                <div class="mgc-msg" data-role="msg"></div>
                <div class="mgc-llk-foot">
                    <div class="mgc-llk-tag" data-role="rule">本关：随便消</div>
                </div>
            </div>`;

        const boardEl = view.querySelector('[data-role="board"]');
        const wrapEl = view.querySelector('[data-role="wrap"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const movesEl = view.querySelector('[data-role="moves"]');
        const goalEl = view.querySelector('[data-role="goal"]');
        const goalLabEl = view.querySelector('[data-role="goalLab"]');
        const ruleEl = view.querySelector('[data-role="rule"]');

        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

        let level = Math.min(Math.max(LS.get('m3Level', 1), 1), M3_LEVELS.length);
        let cfg = M3_LEVELS[level - 1];
        let cell = 40;
        let board = [];
        let ice = [];
        let sel = null;
        let busy = false;
        let done = false;
        let movesLeft = 0;
        let score = 0;
        let gotK = [0, 0, 0, 0, 0, 0];
        let iceDone = 0;
        let cascade = 1;
        let lastSwap = null;
        let msgTimer = 0;
        let iceSig = '';
        const TILE_ELS = new Map();   /* 牌对象 -> DOM，复用而不是整盘重建 */

        const iceLayer = document.createElement('div');
        iceLayer.className = 'mgc-m3-ice-layer';
        const tileLayer = document.createElement('div');
        tileLayer.className = 'mgc-m3-tile-layer';
        boardEl.appendChild(iceLayer);
        boardEl.appendChild(tileLayer);

        const pos = (i) => i * (cell + GAP);

        function layout(force) {
            const w = wrapEl.clientWidth || 320;
            const avail = w - 8 - GAP * (cfg.cols - 1);
            const next = Math.max(24, Math.min(88, Math.floor(avail / cfg.cols)));
            if (!force && next === cell) return;
            cell = next;
            boardEl.style.width = `${pos(cfg.cols) - GAP}px`;
            boardEl.style.height = `${pos(cfg.rows) - GAP}px`;
        }

        function updateBar() {
            lvEl.textContent = `${level}/${M3_LEVELS.length}`;
            movesEl.textContent = String(movesLeft);
            const g = cfg.goal;
            if (g.type === 'score') {
                goalLabEl.textContent = '分数';
                goalEl.textContent = `${Math.min(score, g.target)}/${g.target}`;
                ruleEl.textContent = `本关：凑到 ${g.target} 分`;
            } else if (g.type === 'collect') {
                goalLabEl.textContent = '收集';
                goalEl.textContent = `${M3_KINDS[g.k].emoji} ${Math.min(gotK[g.k], g.n)}/${g.n}`;
                ruleEl.textContent = `本关：收集 ${g.n} 个 ${M3_KINDS[g.k].emoji}`;
            } else {
                goalLabEl.textContent = '破冰';
                goalEl.textContent = `${Math.min(iceDone, g.n)}/${g.n}`;
                ruleEl.textContent = `本关：敲碎 ${g.n} 块冰`;
            }
        }

        function flash(text) {
            msgEl.textContent = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            msgTimer = setTimeout(() => {
                msgEl.classList.remove('mgc-show');
                msgEl.textContent = '';
            }, 1400);
        }

        function tileEl(r, c) {
            return boardEl.querySelector(`.mgc-m3-t[data-r="${r}"][data-c="${c}"]`);
        }

        function paintSel() {
            boardEl.querySelectorAll('.mgc-m3-t.sel').forEach((el) => el.classList.remove('sel'));
            if (!sel) return;
            const el = tileEl(sel.r, sel.c);
            if (el) el.classList.add('sel');
        }

        /* 用两步 rAF 把“从旧位置/上方”的偏移收回 0，形成滑动而非跳变 */
        function nudge(items) {
            if (!items.length) return;
            items.forEach(({ el, dx, dy }) => {
                el.style.transition = 'none';
                el.style.transform = `translate(${dx}px, ${dy}px)`;
            });
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    items.forEach(({ el }) => {
                        el.style.transition = '';
                        el.style.transform = '';
                    });
                });
            });
        }

        function render(anim) {
            /* 冰层只在真的变了才重画，避免每次都闪一下 */
            const sig = cell + ':' + ice.map((row) => row.join('')).join('|');
            if (sig !== iceSig) {
                iceSig = sig;
                iceLayer.innerHTML = '';
                for (let r = 0; r < cfg.rows; r += 1) {
                    for (let c = 0; c < cfg.cols; c += 1) {
                        const lvIce = ice[r] && ice[r][c];
                        if (!lvIce) continue;
                        const iv = document.createElement('div');
                        iv.className = `mgc-m3-ice l${Math.min(2, lvIce)}`;
                        iv.style.left = `${pos(c)}px`;
                        iv.style.top = `${pos(r)}px`;
                        iv.style.width = `${cell}px`;
                        iv.style.height = `${cell}px`;
                        iceLayer.appendChild(iv);
                    }
                }
            }

            const alive = new Set();
            const fallers = [];
            for (let r = 0; r < cfg.rows; r += 1) {
                for (let c = 0; c < cfg.cols; c += 1) {
                    const t = board[r][c];
                    if (!t) continue;
                    alive.add(t);
                    let el = TILE_ELS.get(t);
                    const isNew = !el;
                    if (isNew) {
                        el = document.createElement('div');
                        el.textContent = M3_KINDS[t.k].emoji;
                        TILE_ELS.set(t, el);
                        tileLayer.appendChild(el);
                    }
                    el.className = `mgc-m3-t ${M3_KINDS[t.k].cls}${t.s ? ` sp sp-${t.s}` : ''}`;
                    el.dataset.r = r;
                    el.dataset.c = c;
                    el.dataset.k = t.k;
                    el.style.left = `${pos(c)}px`;
                    el.style.top = `${pos(r)}px`;
                    el.style.width = `${cell}px`;
                    el.style.height = `${cell}px`;
                    el.style.fontSize = Math.round(cell * 0.6) + 'px';
                    if (anim) {
                        if (t._fx || t._fy) {
                            fallers.push({ el, dx: t._fx || 0, dy: t._fy || 0 });
                            t._fx = 0;
                            t._fy = 0;
                        } else if (isNew) {
                            const drop = Math.min(r + 1, 3) * (cell + GAP);
                            fallers.push({ el, dx: 0, dy: -drop });
                        }
                    }
                }
            }
            if (anim) nudge(fallers);
            /* 已经消掉的牌，把它的 DOM 收拾掉 */
            TILE_ELS.forEach((el, t) => {
                if (!alive.has(t)) {
                    el.remove();
                    TILE_ELS.delete(t);
                }
            });
            paintSel();
        }

        function wouldMatch(k, r, c) {
            const g = board;
            if (c >= 2 && g[r][c - 1] && g[r][c - 2] && g[r][c - 1].k === k && g[r][c - 2].k === k) return true;
            if (r >= 2 && g[r - 1][c] && g[r - 2][c] && g[r - 1][c].k === k && g[r - 2][c].k === k) return true;
            return false;
        }

        function matchAt(r, c) {
            const t = board[r][c];
            if (!t) return false;
            const k = t.k;
            let n = 1;
            for (let x = c - 1; x >= 0 && board[r][x] && board[r][x].k === k; x -= 1) n += 1;
            for (let x = c + 1; x < cfg.cols && board[r][x] && board[r][x].k === k; x += 1) n += 1;
            if (n >= 3) return true;
            n = 1;
            for (let y = r - 1; y >= 0 && board[y][c] && board[y][c].k === k; y -= 1) n += 1;
            for (let y = r + 1; y < cfg.rows && board[y][c] && board[y][c].k === k; y += 1) n += 1;
            return n >= 3;
        }

        function findRuns() {
            const runs = [];
            for (let r = 0; r < cfg.rows; r += 1) {
                let c = 0;
                while (c < cfg.cols) {
                    const t = board[r][c];
                    const k = t ? t.k : -1;
                    let e = c + 1;
                    while (e < cfg.cols && board[r][e] && board[r][e].k === k) e += 1;
                    if (k >= 0 && e - c >= 3) {
                        const cells = [];
                        for (let x = c; x < e; x += 1) cells.push([r, x]);
                        runs.push({ cells, dir: 'h' });
                    }
                    c = e;
                }
            }
            for (let c = 0; c < cfg.cols; c += 1) {
                let r = 0;
                while (r < cfg.rows) {
                    const t = board[r][c];
                    const k = t ? t.k : -1;
                    let e = r + 1;
                    while (e < cfg.rows && board[e][c] && board[e][c].k === k) e += 1;
                    if (k >= 0 && e - r >= 3) {
                        const cells = [];
                        for (let y = r; y < e; y += 1) cells.push([y, c]);
                        runs.push({ cells, dir: 'v' });
                    }
                    r = e;
                }
            }
            const set = new Set();
            runs.forEach((run) => run.cells.forEach(([r, c]) => set.add(`${r},${c}`)));
            return { runs, set };
        }

        function icedAt(r, c) {
            return !!(ice[r] && ice[r][c] > 0);
        }

        function hasMove() {
            const test = (r1, c1, r2, c2) => {
                if (icedAt(r1, c1) || icedAt(r2, c2)) return false;   /* 冻住的不算可动 */
                const a = board[r1][c1];
                const b = board[r2][c2];
                if (!a || !b) return false;
                if (a.s === 'r' || b.s === 'r') return true;
                board[r1][c1] = b;
                board[r2][c2] = a;
                const ok = matchAt(r1, c1) || matchAt(r2, c2);
                board[r1][c1] = a;
                board[r2][c2] = b;
                return ok;
            };
            for (let r = 0; r < cfg.rows; r += 1) {
                for (let c = 0; c < cfg.cols; c += 1) {
                    if (!board[r][c]) continue;
                    if (c + 1 < cfg.cols && test(r, c, r, c + 1)) return { r, c, r2: r, c2: c + 1 };
                    if (r + 1 < cfg.rows && test(r, c, r + 1, c)) return { r, c, r2: r + 1, c2: c };
                }
            }
            return null;
        }

        function genBoard() {
            let tries = 0;
            do {
                board = [];
                for (let r = 0; r < cfg.rows; r += 1) {
                    const row = [];
                    board.push(row);
                    for (let c = 0; c < cfg.cols; c += 1) {
                        let k = randInt(cfg.colors);
                        let guard = 0;
                        while (wouldMatch(k, r, c) && guard < 40) {
                            k = randInt(cfg.colors);
                            guard += 1;
                        }
                        row.push({ k, s: null });
                    }
                }
                tries += 1;
            } while (!hasMove() && tries < 80);
        }

        function genIce() {
            ice = [];
            for (let r = 0; r < cfg.rows; r += 1) {
                const row = [];
                for (let c = 0; c < cfg.cols; c += 1) row.push(0);
                ice.push(row);
            }
            if (!cfg.ice) return;
            const layer = cfg.iceLayer || 1;
            let placed = 0;
            let guard = 0;
            while (placed < cfg.ice && guard < 400) {
                guard += 1;
                const r = 1 + randInt(Math.max(1, cfg.rows - 2));
                const c = randInt(cfg.cols);
                if (ice[r][c]) continue;
                ice[r][c] = layer;
                placed += 1;
            }
        }

        function planSpecials(found) {
            const plan = new Map();
            const hits = new Map();
            found.runs.forEach((run) => {
                run.cells.forEach(([r, c]) => {
                    const key = `${r},${c}`;
                    hits.set(key, (hits.get(key) || 0) + 1);
                });
            });
            found.runs.forEach((run) => {
                const n = run.cells.length;
                if (n < 4) return;
                const type = n >= 5 ? 'r' : (run.dir === 'h' ? 'v' : 'h');
                let pick = run.cells[Math.floor(n / 2)];
                if (lastSwap) {
                    const hit = run.cells.find(([r, c]) => r === lastSwap.r && c === lastSwap.c);
                    if (hit) pick = hit;
                }
                const [pr, pc] = pick;
                plan.set(`${pr},${pc}`, { s: type, k: run.cells.length ? board[pr][pc].k : 0 });
            });
            hits.forEach((cnt, key) => {
                if (cnt < 2 || plan.has(key)) return;
                const [r, c] = key.split(',').map(Number);
                if (board[r][c]) plan.set(key, { s: 'b', k: board[r][c].k });
            });
            return plan;
        }

        function expandClear(seed, protectedKeys) {
            const set = new Set(seed);
            const queue = seed.slice();
            while (queue.length) {
                const key = queue.pop();
                if (protectedKeys.has(key)) continue;
                const [r, c] = key.split(',').map(Number);
                const t = board[r][c];
                if (!t || !t.s) continue;
                const add = (rr, cc) => {
                    if (rr < 0 || rr >= cfg.rows || cc < 0 || cc >= cfg.cols) return;
                    const k = `${rr},${cc}`;
                    if (!set.has(k)) {
                        set.add(k);
                        queue.push(k);
                    }
                };
                if (t.s === 'h') {
                    for (let x = 0; x < cfg.cols; x += 1) add(r, x);
                } else if (t.s === 'v') {
                    for (let y = 0; y < cfg.rows; y += 1) add(y, c);
                } else if (t.s === 'b') {
                    for (let y = r - 1; y <= r + 1; y += 1) for (let x = c - 1; x <= c + 1; x += 1) add(y, x);
                } else if (t.s === 'r') {
                    for (let y = 0; y < cfg.rows; y += 1) {
                        for (let x = 0; x < cfg.cols; x += 1) {
                            if (board[y][x] && board[y][x].k === t.k) add(y, x);
                        }
                    }
                }
            }
            return Array.from(set).map((k) => k.split(',').map(Number));
        }

        function dropRefill() {
            for (let c = 0; c < cfg.cols; c += 1) {
                let write = cfg.rows - 1;
                for (let r = cfg.rows - 1; r >= 0; r -= 1) {
                    if (board[r][c]) {
                        if (write !== r) {
                            const t = board[r][c];
                            t._fy = (r - write) * (cell + GAP);   /* 从原来的位置滑下来 */
                            board[write][c] = t;
                            board[r][c] = null;
                        }
                        write -= 1;
                    }
                }
                for (let r = write; r >= 0; r -= 1) {
                    board[r][c] = { k: randInt(cfg.colors), s: null, _fx: 0, _fy: (r - write) * (cell + GAP) };
                }
            }
        }

        async function shuffleBoard() {
            let guard = 0;
            do {
                const kinds = [];
                for (let r = 0; r < cfg.rows; r += 1) {
                    for (let c = 0; c < cfg.cols; c += 1) {
                        const t = board[r][c];
                        if (t && !t.s) kinds.push(t.k);
                    }
                }
                for (let i = kinds.length - 1; i > 0; i -= 1) {
                    const j = randInt(i + 1);
                    const tmp = kinds[i];
                    kinds[i] = kinds[j];
                    kinds[j] = tmp;
                }
                let i = 0;
                for (let r = 0; r < cfg.rows; r += 1) {
                    for (let c = 0; c < cfg.cols; c += 1) {
                        const t = board[r][c];
                        if (t && !t.s) {
                            t.k = kinds[i];
                            i += 1;
                        }
                    }
                }
                guard += 1;
            } while ((!hasMove() || findRuns().set.size) && guard < 80);
            render(true);
            flash('没路走了，自动打散');
            await sleep(160);
        }

        async function settle() {
            cascade = 1;
            for (let round = 0; round < 14; round += 1) {
                const found = findRuns();
                if (!found.set.size) break;
                const plan = planSpecials(found);
                const guarded = new Set(plan.keys());
                const clearSet = expandClear(Array.from(found.set), guarded);
                clearSet.forEach(([r, c]) => {
                    const el = tileEl(r, c);
                    if (el) el.classList.add('pop');
                });
                await sleep(150);
                const iceHit = new Set();
                clearSet.forEach(([r, c]) => {
                    iceHit.add(`${r},${c}`);
                    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
                        const rr = r + dr;
                        const cc = c + dc;
                        if (rr < 0 || rr >= cfg.rows || cc < 0 || cc >= cfg.cols) return;
                        iceHit.add(`${rr},${cc}`);
                    });
                });
                iceHit.forEach((key) => {
                    const [r, c] = key.split(',').map(Number);
                    if (!ice[r] || !ice[r][c]) return;
                    ice[r][c] -= 1;
                    if (ice[r][c] <= 0) {
                        ice[r][c] = 0;
                        iceDone += 1;
                    }
                });
                clearSet.forEach(([r, c]) => {
                    const t = board[r][c];
                    if (!t) return;
                    const mult = Math.min(3, 1 + 0.4 * (cascade - 1));
                    score += Math.round(60 * mult);
                    gotK[t.k] = (gotK[t.k] || 0) + 1;
                    board[r][c] = null;
                });
                plan.forEach((info, key) => {
                    const [r, c] = key.split(',').map(Number);
                    board[r][c] = { k: info.k, s: info.s };
                });
                cascade += 1;
                dropRefill();
                lastSwap = null;
                render(true);
                updateBar();
                await sleep(130);
            }
            if (!hasMove()) await shuffleBoard();
        }

        async function rainbowSwap(a, b) {
            const A = board[a.r][a.c];
            const B = board[b.r][b.c];
            const rb = A.s === 'r' ? a : b;
            const other = A.s === 'r' ? B : A;
            const seed = [`${rb.r},${rb.c}`];
            for (let r = 0; r < cfg.rows; r += 1) {
                for (let c = 0; c < cfg.cols; c += 1) {
                    if (board[r][c] && board[r][c].k === other.k) seed.push(`${r},${c}`);
                }
            }
            const clearSet = expandClear(Array.from(new Set(seed)), new Set([`${rb.r},${rb.c}`]));
            clearSet.forEach(([r, c]) => {
                const el = tileEl(r, c);
                if (el) el.classList.add('pop');
            });
            await sleep(150);
            clearSet.forEach(([r, c]) => {
                const t = board[r][c];
                if (!t) return;
                score += 80;
                gotK[t.k] = (gotK[t.k] || 0) + 1;
                board[r][c] = null;
            });
            clearSet.forEach(([r, c]) => {
                [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
                    const rr = r + dr;
                    const cc = c + dc;
                    if (!ice[rr] || !ice[rr][cc]) return;
                    ice[rr][cc] -= 1;
                    if (ice[rr][cc] <= 0) {
                        ice[rr][cc] = 0;
                        iceDone += 1;
                    }
                });
            });
            dropRefill();
            render(true);
            updateBar();
            await sleep(130);
        }

        async function trySwap(a, b) {
            if (busy || done) return;
            if (icedAt(a.r, a.c) || icedAt(b.r, b.c)) {
                sel = null;
                paintSel();
                flash('结冰的格子冻住了，先敲碎它周围的冰');
                return;
            }
            const A = board[a.r][a.c];
            const B = board[b.r][b.c];
            if (!A || !B) return;
            if (A.s === 'r' || B.s === 'r') {
                busy = true;
                sel = null;
                paintSel();
                movesLeft -= 1;
                updateBar();
                await rainbowSwap(a, b);
                await settle();
                busy = false;
                checkGoal();
                return;
            }
            busy = true;
            board[a.r][a.c] = B;
            board[b.r][b.c] = A;
            B._fx = (b.c - a.c) * (cell + GAP);
            B._fy = (b.r - a.r) * (cell + GAP);
            A._fx = (a.c - b.c) * (cell + GAP);
            A._fy = (a.r - b.r) * (cell + GAP);
            sel = null;
            render(true);
            const found = findRuns();
            if (!found.set.size) {
                await sleep(150);
                board[a.r][a.c] = A;
                board[b.r][b.c] = B;
                A._fx = (b.c - a.c) * (cell + GAP);
                A._fy = (b.r - a.r) * (cell + GAP);
                B._fx = (a.c - b.c) * (cell + GAP);
                B._fy = (a.r - b.r) * (cell + GAP);
                render(true);
                busy = false;
                flash('这两个换过来凑不成三个');
                return;
            }
            lastSwap = { r: b.r, c: b.c };
            movesLeft -= 1;
            updateBar();
            await settle();
            busy = false;
            checkGoal();
        }

        function goalDone() {
            const g = cfg.goal;
            if (g.type === 'score') return score >= g.target;
            if (g.type === 'collect') return (gotK[g.k] || 0) >= g.n;
            return iceDone >= g.n;
        }

        function checkGoal() {
            if (goalDone()) {
                done = true;
                const last = level >= M3_LEVELS.length;
                if (!last) LS.set('m3Level', level + 1);
                msgEl.innerHTML = last
                    ? '<span>🏆 15 关全通，你太强了！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">从头再来</button>'
                    : `<span>🎉 第 ${level} 关通过！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="next">下一关 →</button>`;
                msgEl.classList.add('mgc-show');
                return;
            }
            if (movesLeft <= 0) {
                done = true;
                msgEl.innerHTML = '<span>步数用完了…</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">重玩本关</button>';
                msgEl.classList.add('mgc-show');
            }
        }

        function newSelTile(r, c) {
            if (busy || done) return;
            if (!board[r][c]) return;
            if (!sel) {
                sel = { r, c };
                paintSel();
                return;
            }
            if (sel.r === r && sel.c === c) {
                sel = null;
                paintSel();
                return;
            }
            const near = Math.abs(sel.r - r) + Math.abs(sel.c - c) === 1;
            if (!near) {
                sel = { r, c };
                paintSel();
                return;
            }
            const from = sel;
            trySwap(from, { r, c });
        }

        function startLevel() {
            cfg = M3_LEVELS[level - 1];
            done = false;
            busy = false;
            sel = null;
            lastSwap = null;
            score = 0;
            gotK = [0, 0, 0, 0, 0, 0];
            iceDone = 0;
            movesLeft = cfg.moves;
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            genBoard();
            genIce();
            TILE_ELS.forEach((el) => el.remove());
            TILE_ELS.clear();
            iceSig = '';
            layout(true);
            render(false);
            updateBar();
        }

        function nextLevel() {
            if (level >= M3_LEVELS.length) level = 1;
            else level += 1;
            LS.set('m3Level', level);
            startLevel();
        }

        function hint() {
            if (busy || done) return;
            const mv = hasMove();
            if (!mv) {
                flash('这盘暂时没可连的，等一下会自动打散');
                return;
            }
            [mv, { r: mv.r2, c: mv.c2 }].forEach(({ r, c }) => {
                const el = tileEl(r, c);
                if (!el) return;
                el.classList.add('hint');
                setTimeout(() => el.classList.remove('hint'), 1200);
            });
        }

        boardEl.addEventListener('click', (e) => {
            const el = e.target.closest('.mgc-m3-t');
            if (!el) return;
            newSelTile(Number(el.dataset.r), Number(el.dataset.c));
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            msgEl.classList.remove('mgc-show');
            if (btn.dataset.act === 'next') nextLevel();
            else {
                if (btn.textContent.includes('从头')) level = 1;
                startLevel();
            }
        });

        view.querySelector('[data-role="hint"]').addEventListener('click', hint);
        view.querySelector('[data-role="new"]').addEventListener('click', () => {
            msgEl.classList.remove('mgc-show');
            startLevel();
        });

        startLevel();

        return {
            activate() {
                layout(true);
                render(false);
            },
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* ------------------------------------------------------------- 倒水 */
    const WT_PALETTE = [
        '#ff6b6b', '#ffa94d', '#ffe066', '#8ce99a', '#66d9c9',
        '#4dabf7', '#9775fa', '#f065cd', '#c08a5a', '#9aa6b2',
    ];
    const WT_CAP = 4;
    /* 70 关：颜色从 4 涨到 10，空杯从 2 个减到 1 个 */
    const WT_LEVELS = (() => {
        const list = [];
        const push = (colors, extra, thin) => {
            list.push({
                id: list.length + 1,
                name: `${colors} 色${extra === 1 ? '·紧' : ''}${thin ? '·窄' : ''}`,
                colors,
                extra,
                thin: !!thin,
            });
        };
        const ramp = (from, to, extra, count, thin) => {
            for (let i = 0; i < count; i += 1) {
                const c = Math.round(from + ((to - from) * i) / Math.max(1, count - 1));
                push(c, extra, thin);
            }
        };
        ramp(4, 8, 2, 40);
        ramp(6, 8, 2, 15, true);
        ramp(8, 8, 2, 15);
        return list;
    })();

    function waterMoves(st, cap) {
        const out = [];
        for (let i = 0; i < st.length; i += 1) {
            const a = st[i];
            if (!a.length) continue;
            if (a.length === cap && a.every((x) => x === a[0])) continue;
            const color = a[a.length - 1];
            let cnt = 1;
            while (cnt < a.length && a[a.length - 1 - cnt] === color) cnt += 1;
            for (let j = 0; j < st.length; j += 1) {
                if (i === j) continue;
                const b = st[j];
                if (b.length >= cap) continue;
                if (b.length && b[b.length - 1] !== color) continue;
                if (!b.length && cnt === a.length) continue;
                const space = cap - b.length;
                const amount = Math.min(cnt, space);
                let score = amount;
                if (b.length && b[b.length - 1] === color) score += 10;
                if (a.length === amount) score += 8;
                if (b.length + amount === cap && b.every((x) => x === color)) score += 30;
                out.push({ i, j, amount, score });
            }
        }
        return out;
    }

    function waterApply(st, i, j, cap) {
        const out = st.map((t) => t.slice());
        const a = out[i];
        const b = out[j];
        const color = a[a.length - 1];
        let cnt = 1;
        while (cnt < a.length && a[a.length - 1 - cnt] === color) cnt += 1;
        const amount = Math.min(cnt, cap - b.length);
        for (let k = 0; k < amount; k += 1) b.push(a.pop());
        return out;
    }

    function waterSolved(st, cap) {
        return st.every((t) => t.length === 0 || (t.length === cap && t.every((x) => x === t[0])));
    }

    /* 求解器：返回一条可行解的首步（也用于判断初始盘是否可解） */
    function solveWaterPath(start, cap, limit, avoid) {
        const keyOf = (st) => st.map((t) => t.join(',')).sort().join('|');
        const seen = new Set([keyOf(start)]);
        const stack = [{ st: start, parent: null, mv: null, depth: 0 }];
        let count = 0;
        while (stack.length) {
            const node = stack.pop();
            count += 1;
            if (count > limit) return null;
            if (waterSolved(node.st, cap)) {
                const path = [];
                let cur = node;
                while (cur && cur.mv) {
                    path.unshift(cur.mv);
                    cur = cur.parent;
                }
                return path;
            }
            if (node.depth >= 34) continue;
            const moves = waterMoves(node.st, cap);
            moves.sort((a, b) => a.score - b.score);
            for (let k = 0; k < moves.length; k += 1) {
                const mv = moves[k];
                if (avoid && node.depth === 0 && mv.i === avoid[1] && mv.j === avoid[0]) continue;
                const ns = waterApply(node.st, mv.i, mv.j, cap);
                const kk = keyOf(ns);
                if (seen.has(kk)) continue;
                seen.add(kk);
                stack.push({ st: ns, parent: node, mv: [mv.i, mv.j], depth: node.depth + 1 });
            }
        }
        return null;
    }

    /* 贪心快速判定：能否一路倒完（大色数下比深搜快得多） */
    function waterGreedy(st, cap) {
        let cur = st.map((t) => t.slice());
        const seen = new Set();
        for (let step = 0; step < 260; step += 1) {
            if (waterSolved(cur, cap)) return true;
            const key = cur.map((t) => t.join(',')).sort().join('|');
            if (seen.has(key)) return false;
            seen.add(key);
            const moves = waterMoves(cur, cap);
            if (!moves.length) return false;
            moves.sort((a, b) => b.score - a.score);
            const mv = moves[0];
            cur = waterApply(cur, mv.i, mv.j, cap);
        }
        return false;
    }

    function genTubes(colorsN, extra) {
        for (let tries = 0; tries < 26; tries += 1) {
            const units = [];
            for (let c = 0; c < colorsN; c += 1) for (let k = 0; k < WT_CAP; k += 1) units.push(c);
            for (let i = units.length - 1; i > 0; i -= 1) {
                const j = randInt(i + 1);
                const tmp = units[i];
                units[i] = units[j];
                units[j] = tmp;
            }
            const tubes = [];
            for (let i = 0; i < colorsN; i += 1) tubes.push(units.slice(i * WT_CAP, i * WT_CAP + WT_CAP));
            for (let i = 0; i < extra; i += 1) tubes.push([]);
            if (tubes.some((t) => t.length === WT_CAP && t.every((x) => x === t[0]))) continue;
            if (!waterGreedy(tubes.map((t) => t.slice()), WT_CAP)) continue;
            if (colorsN <= 7 && !solveWaterPath(tubes.map((t) => t.slice()), WT_CAP, 8000)) continue;
            return tubes;
        }
        const tubes = [];
        for (let c = 0; c < colorsN; c += 1) tubes.push(c === colorsN - 1 ? [c, c, c] : [c, c, c, c]);
        tubes.push([colorsN - 1]);
        for (let i = 0; i < extra - 1; i += 1) tubes.push([]);
        return tubes;
    }

    function createGameWater(view) {
        const SEG = 30;
        view.innerHTML = `
            <div class="mgc-game mgc-wt-game">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1/8</b></div>
                    <div class="mgc-stat"><span>步数</span><b data-role="moves">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="hint">💡 提示</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="undo">↶ 撤销</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" title="重玩本关" aria-label="重玩本关">⟳</button>
                </div>
                <div class="mgc-wt-area" data-role="tubes"></div>
                <div class="mgc-msg" data-role="msg"></div>
                <div class="mgc-llk-foot">
                    <div class="mgc-llk-tag" data-role="rule">倒进同色或空杯</div>
                </div>
            </div>`;

        const tubesEl = view.querySelector('[data-role="tubes"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const movesEl = view.querySelector('[data-role="moves"]');
        const ruleEl = view.querySelector('[data-role="rule"]');

        let level = Math.min(Math.max(LS.get('waterLevel', 1), 1), WT_LEVELS.length);
        let cfg = WT_LEVELS[level - 1];
        let tubes = [];
        let sel = -1;
        let moves = 0;
        let history = [];
        let lastMove = null;
        let done = false;
        let msgTimer = 0;

        function flash(text) {
            msgEl.textContent = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            msgTimer = setTimeout(() => {
                msgEl.classList.remove('mgc-show');
                msgEl.textContent = '';
            }, 1400);
        }

        function updateBar() {
            lvEl.textContent = `${level}/${WT_LEVELS.length}`;
            movesEl.textContent = String(moves);
            ruleEl.textContent = cfg.thin ? `本关：${cfg.colors} 色·细杯` : `本关：${cfg.colors} 色`;
        }

        function render(animTo) {
            tubesEl.innerHTML = '';
            tubes.forEach((tube, i) => {
                const el = document.createElement('div');
                el.className = `mgc-wt${sel === i ? ' sel' : ''}${animTo === i ? ' pour' : ''}`;
                el.dataset.t = i;
                el.style.width = `${cfg.thin ? (tubes.length > 7 ? 42 : 46) : (tubes.length > 7 ? 50 : 54)}px`;
                el.style.height = `${WT_CAP * SEG}px`;
                tube.forEach((color, k) => {
                    const seg = document.createElement('div');
                    seg.className = 'mgc-wt-seg';
                    seg.dataset.color = color;
                    seg.style.bottom = `${k * SEG}px`;
                    seg.style.height = `${SEG}px`;
                    seg.style.background = WT_PALETTE[color % WT_PALETTE.length];
                    seg.style.borderRadius = k === 0 ? '0 0 9px 9px' : '0';
                    el.appendChild(seg);
                });
                const shine = document.createElement('i');
                shine.className = 'mgc-wt-shine';
                el.appendChild(shine);
                tubesEl.appendChild(el);
            });
            updateBar();
        }

        function canPour(from, to) {
            const a = tubes[from];
            const b = tubes[to];
            if (!a.length || b.length >= WT_CAP) return false;
            return b.length === 0 || b[b.length - 1] === a[a.length - 1];
        }

        function pour(from, to) {
            if (done) return;
            const a = tubes[from];
            const b = tubes[to];
            const color = a[a.length - 1];
            let cnt = 1;
            while (cnt < a.length && a[a.length - 1 - cnt] === color) cnt += 1;
            const amount = Math.min(cnt, WT_CAP - b.length);
            history.push(tubes.map((t) => t.slice()));
            for (let k = 0; k < amount; k += 1) b.push(a.pop());
            moves += 1;
            sel = -1;
            render(to);
            if (waterSolved(tubes, WT_CAP)) {
                done = true;
                const last = level >= WT_LEVELS.length;
                if (!last) LS.set('waterLevel', level + 1);
                msgEl.innerHTML = last
                    ? '<span>🏆 8 关全通！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">从头再来</button>'
                    : `<span>🎉 第 ${level} 关完成，用了 ${moves} 步</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="next">下一关 →</button>`;
                msgEl.classList.add('mgc-show');
            }
        }

        function tapTube(i) {
            if (done) return;
            if (sel === i) {
                sel = -1;
                render();
                return;
            }
            if (sel < 0) {
                if (!tubes[i].length) {
                    flash('这个杯子是空的');
                    return;
                }
                if (tubes[i].length === WT_CAP && tubes[i].every((x) => x === tubes[i][0])) {
                    flash('这杯已经分好了');
                    return;
                }
                sel = i;
                render();
                return;
            }
            if (canPour(sel, i)) {
                pour(sel, i);
                return;
            }
            const b = tubes[i];
            if (b.length >= WT_CAP) flash('这个杯子满了');
            else flash('颜色不一样，倒不进去');
            sel = i;
            render();
        }

        function startLevel() {
            cfg = WT_LEVELS[level - 1];
            tubes = genTubes(cfg.colors, cfg.extra);
            sel = -1;
            moves = 0;
            history = [];
            lastMove = null;
            done = false;
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            render();
        }

        function nextLevel() {
            if (level >= WT_LEVELS.length) level = 1;
            else level += 1;
            LS.set('waterLevel', level);
            startLevel();
        }

        tubesEl.addEventListener('click', (e) => {
            const el = e.target.closest('.mgc-wt');
            if (!el) return;
            tapTube(Number(el.dataset.t));
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            if (btn.dataset.act === 'next') nextLevel();
            else {
                if (btn.textContent.includes('从头')) level = 1;
                startLevel();
            }
        });

        view.querySelector('[data-role="hint"]').addEventListener('click', () => {
            if (done) return;
            const moves = waterMoves(tubes.map((t) => t.slice()), WT_CAP);
            if (!moves.length) {
                flash('没有能倒的了，撤销一步试试');
                return;
            }
            moves.sort((a, b) => b.score - a.score);
            let pick = moves[0];
            if (lastMove) {
                const alt = moves.find((mv) => !(mv.i === lastMove[1] && mv.j === lastMove[0]));
                if (alt) pick = alt;
            }
            const { i, j } = pick;
            [i, j].forEach((t) => {
                const el = tubesEl.querySelector(`.mgc-wt[data-t="${t}"]`);
                if (!el) return;
                el.classList.add('hint', t === i ? 'hint-src' : 'hint-dst');
                setTimeout(() => el.classList.remove('hint', 'hint-src', 'hint-dst'), 1500);
            });
            flash(`试试把第 ${i + 1} 杯倒进第 ${j + 1} 杯`);
        });

        view.querySelector('[data-role="undo"]').addEventListener('click', () => {
            if (!history.length || done) return;
            tubes = history.pop();
            lastMove = null;
            sel = -1;
            moves = Math.max(0, moves - 1);
            render();
        });

        view.querySelector('[data-role="new"]').addEventListener('click', () => {
            msgEl.classList.remove('mgc-show');
            startLevel();
        });

        startLevel();

        return {
            activate() {},
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* --------------------------------------------------------- 堆叠三消 */
    const PILE_ICONS = [
        '🍎', '🍋', '🍇', '🥝', '🍊', '🫐', '🍓', '🍑', '🍉', '🍍', '🍒', '🥥',
        '🥕', '🌽', '🍄', '🥦', '🍅', '🌶️', '🍆', '🥑', '🌰', '🫑',
        '🐱', '🐶', '🐼', '🐸', '🐵', '🐰', '🦊', '🐻', '🐨', '🐷',
        '🍬', '🍭', '🍩', '🍪', '🍰', '🧁', '🍫', '🥤', '🍵', '🍯',
        '🌻', '🌷', '🌵', '🍁', '🌰', '🍀', '⭐', '🌙', '☂️', '🎈',
        '🚗', '🚀', '⚽', '🎲', '🎁', '🔔', '🧸', '🪁', '🎸', '🛵',
    ];
    const PILE_BG = [
        'linear-gradient(#fff,#ffe3df)', 'linear-gradient(#fff,#fff4c8)',
        'linear-gradient(#fff,#ece0ff)', 'linear-gradient(#fff,#ddf5d8)',
        'linear-gradient(#fff,#ffe9d0)', 'linear-gradient(#fff,#dbe7ff)',
        'linear-gradient(#fff,#ffe0f0)', 'linear-gradient(#fff,#d9f2f7)',
    ];
    const PILE_SLOTS = 7;

    /* tiles 一定是 3 的倍数；layers 越多越叠；undoS / shuffles 是本关道具次数 */
    const PILE_LEVELS = (() => {
        const list = [
            { tiles: 24, types: 4, layers: 1, cols: 6, rows: 6, undoS: 3, shuffles: 2 },
            { tiles: 36, types: 5, layers: 2, cols: 6, rows: 6, undoS: 3, shuffles: 2 },
            { tiles: 48, types: 6, layers: 2, cols: 7, rows: 7, undoS: 3, shuffles: 1 },
            { tiles: 60, types: 6, layers: 3, cols: 7, rows: 7, undoS: 2, shuffles: 1 },
            { tiles: 66, types: 7, layers: 3, cols: 7, rows: 7, undoS: 2, shuffles: 1 },
            { tiles: 72, types: 8, layers: 4, cols: 8, rows: 8, undoS: 2, shuffles: 1 },
            { tiles: 84, types: 8, layers: 4, cols: 8, rows: 8, undoS: 2, shuffles: 1 },
            { tiles: 96, types: 9, layers: 5, cols: 8, rows: 8, undoS: 2, shuffles: 1 },
            { tiles: 108, types: 10, layers: 5, cols: 9, rows: 9, undoS: 1, shuffles: 1 },
            { tiles: 120, types: 12, layers: 6, cols: 9, rows: 9, undoS: 1, shuffles: 1 },
        ];
        for (let i = 11; i <= 40; i += 1) {
            list.push({
                tiles: Math.min(240, 126 + (i - 10) * 6),
                types: Math.min(24, 12 + Math.floor((i - 10) / 3)),
                layers: Math.min(11, 6 + Math.floor((i - 11) / 3)),
                cols: i >= 22 ? 10 : 9,
                rows: i >= 22 ? 10 : 9,
                undoS: i <= 14 ? 1 : 0,
                shuffles: i <= 17 ? 1 : 0,
            });
        }
        list.forEach((lv, i) => { lv.id = i + 1; lv.name = `第 ${i + 1} 关`; });
        return list;
    })();

    /* 无尽模式：一关比一关厚，没有终点 */
    function pileEndlessCfg(stage) {
        return {
            id: 0,
            name: '无尽',
            tiles: Math.min(240, 96 + stage * 9),
            types: Math.min(18, 6 + Math.floor(stage / 2)),
            layers: Math.min(10, 3 + Math.floor(stage / 2)),
            cols: stage >= 4 ? 10 : 9,
            rows: stage >= 4 ? 10 : 9,
            undoS: 2,
            shuffles: stage % 4 === 0 ? 1 : 0,
        };
    }

    function createGamePile(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-pile">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1/10</b></div>
                    <div class="mgc-stat"><span>剩余</span><b data-role="left">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="endless">♾ 无尽</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="undo">↶ 撤销 3</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="shuffle">🔀 洗牌 2</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" title="重玩本关" aria-label="重玩本关">⟳</button>
                </div>
                <div class="mgc-pile-wrap" data-role="wrap">
                    <div class="mgc-pile-board" data-role="board"></div>
                </div>
                <div class="mgc-pile-slots" data-role="slots"></div>
                <div class="mgc-msg" data-role="msg"></div>
            </div>`;

        const boardEl = view.querySelector('[data-role="board"]');
        const wrapEl = view.querySelector('[data-role="wrap"]');
        const slotsEl = view.querySelector('[data-role="slots"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const leftEl = view.querySelector('[data-role="left"]');
        const undoBtn = view.querySelector('[data-role="undo"]');
        const shuffleBtn = view.querySelector('[data-role="shuffle"]');
        const endlessBtn = view.querySelector('[data-role="endless"]');

        let level = Math.min(Math.max(LS.get('pileLevel', 1), 1), PILE_LEVELS.length);
        let mode = 'levels';
        let endlessStage = Math.max(1, Number(LS.get('pileEndless', 1)) || 1);
        let cfg = PILE_LEVELS[level - 1];
        let cell = 44;
        let tiles = [];
        let slots = [];
        let history = [];
        let undoLeft = 0;
        let shuffleLeft = 0;
        let busy = false;
        let done = false;
        let msgTimer = 0;
        const PILE_ELS = new Map();   /* 牌对象 -> DOM，避免每次整盘重建 */

        function flash(text) {
            msgEl.textContent = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            msgTimer = setTimeout(() => {
                msgEl.classList.remove('mgc-show');
                msgEl.textContent = '';
            }, 1500);
        }

        function updateBar() {
            lvEl.textContent = mode === 'endless' ? `无尽 ${endlessStage}` : `${level}/${PILE_LEVELS.length}`;
            endlessBtn.textContent = mode === 'endless' ? '♾ 退出' : '♾ 无尽';
            endlessBtn.classList.toggle('on', mode === 'endless');
            leftEl.textContent = String(tiles.filter((t) => !t.gone).length);
            undoBtn.textContent = `↶ ${undoLeft}`;
            undoBtn.setAttribute('aria-label', `撤销 ${undoLeft} 次`);
            undoBtn.title = `撤销（还剩 ${undoLeft} 次）`;
            shuffleBtn.textContent = `🔀 ${shuffleLeft}`;
            shuffleBtn.setAttribute('aria-label', `洗牌 ${shuffleLeft} 次`);
            shuffleBtn.title = `洗牌（还剩 ${shuffleLeft} 次）`;
            undoBtn.disabled = undoLeft <= 0 || !history.length || busy;
            shuffleBtn.disabled = shuffleLeft <= 0 || busy;
        }

        function overlaps(a, b) {
            const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            return ox > 1 && oy > 1;
        }

        function isCovered(t) {
            return tiles.some((o) => !o.gone && o !== t && o.layer > t.layer && overlaps(o, t));
        }

        function prepare() {
            const cols = cfg.cols;
            const rows = cfg.rows;
            const w = wrapEl.clientWidth || 340;
            cell = Math.max(20, Math.min(40, Math.floor((w - 8) / (cols + 0.5))));
            const bw = cols * cell + cell * 0.5;
            const bh = rows * cell + cell * 0.45;
            boardEl.style.width = `${bw}px`;
            boardEl.style.height = `${bh}px`;

            const total = cfg.tiles;
            const triples = Math.floor(total / 3);
            const typeList = [];
            for (let i = 0; i < triples; i += 1) typeList.push(i % cfg.types);
            for (let i = typeList.length - 1; i > 0; i -= 1) {
                const j = randInt(i + 1);
                const tmp = typeList[i];
                typeList[i] = typeList[j];
                typeList[j] = tmp;
            }
            const kinds = [];
            typeList.forEach((k) => kinds.push(k, k, k));
            for (let i = kinds.length - 1; i > 0; i -= 1) {
                const j = randInt(i + 1);
                const tmp = kinds[i];
                kinds[i] = kinds[j];
                kinds[j] = tmp;
            }

            const perLayer = [];
            let rest = kinds.length;
            for (let l = 0; l < cfg.layers; l += 1) {
                const left = cfg.layers - l;
                const take = l === cfg.layers - 1 ? rest : Math.max(3, Math.round(rest / left));
                perLayer.push(take);
                rest -= take;
            }

            tiles = [];
            let idx = 0;
            for (let l = 0; l < cfg.layers; l += 1) {
                const cells = [];
                for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) cells.push([c, r]);
                for (let i = cells.length - 1; i > 0; i -= 1) {
                    const j = randInt(i + 1);
                    const tmp = cells[i];
                    cells[i] = cells[j];
                    cells[j] = tmp;
                }
                const shiftX = (l % 3) * cell * 0.26;
                const shiftY = (l % 4) * cell * 0.2;
                const count = perLayer[l];
                for (let i = 0; i < count && i < cells.length; i += 1) {
                    const [c, r] = cells[i];
                    if (idx >= kinds.length) break;
                    tiles.push({
                        id: `${l}-${i}`,
                        k: kinds[idx],
                        layer: l,
                        x: c * cell + shiftX,
                        y: r * cell + shiftY,
                        w: cell * 0.94,
                        h: cell * 0.94,
                        gone: false,
                    });
                    idx += 1;
                }
            }
        }

        function render() {
            tiles.forEach((t) => {
                if (t.gone) {
                    const old = PILE_ELS.get(t);
                    if (old) { old.remove(); PILE_ELS.delete(t); }
                    return;
                }
                let el = PILE_ELS.get(t);
                if (!el) {
                    el = document.createElement('div');
                    el.dataset.id = t.id;
                    PILE_ELS.set(t, el);
                    boardEl.appendChild(el);
                }
                const covered = isCovered(t);
                el.className = `mgc-pile-t${covered ? ' dim' : ''}`;
                el.dataset.k = t.k;
                if (el.style.left !== `${t.x}px`) el.style.left = `${t.x}px`;
                el.style.top = `${t.y}px`;
                el.style.width = `${t.w}px`;
                el.style.height = `${t.h}px`;
                el.style.zIndex = String(10 + t.layer * 8);
                el.style.fontSize = `${Math.round(t.w * 0.52)}px`;
                const icon = PILE_ICONS[t.k % PILE_ICONS.length];
                if (el.textContent !== icon) el.textContent = icon;
            });
            renderSlots();
            updateBar();
        }

        function renderSlots() {
            slotsEl.innerHTML = '';
            for (let i = 0; i < PILE_SLOTS; i += 1) {
                const cellEl = document.createElement('div');
                cellEl.className = 'mgc-pile-slot';
                const t = slots[i];
                if (t) {
                    const el = document.createElement('div');
                    el.className = 'mgc-pile-st';
                    el.dataset.k = t.k;
                    el.style.background = PILE_BG[t.k % PILE_BG.length];
                    el.textContent = PILE_ICONS[t.k % PILE_ICONS.length];
                    cellEl.appendChild(el);
                }
                slotsEl.appendChild(cellEl);
            }
            slotsEl.classList.toggle('full', slots.length >= PILE_SLOTS);
        }

        function checkTriple() {
            const counts = new Map();
            slots.forEach((t) => counts.set(t.k, (counts.get(t.k) || 0) + 1));
            let found = -1;
            counts.forEach((n, k) => {
                if (n >= 3 && found < 0) found = k;
            });
            if (found < 0) return false;
            const keep = [];
            let removed = 0;
            slots.forEach((t) => {
                if (t.k === found && removed < 3) removed += 1;
                else keep.push(t);
            });
            slots = keep;
            return true;
        }

        function finishLevel() {
            done = true;
            if (mode === 'endless') {
                endlessStage += 1;
                LS.set('pileEndless', endlessStage);
                msgEl.innerHTML = `<span>🎉 无尽第 ${endlessStage - 1} 盘清空！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="next">继续第 ${endlessStage} 盘 →</button>`;
                msgEl.classList.add('mgc-show');
                return;
            }
            const last = level >= PILE_LEVELS.length;
            if (!last) LS.set('pileLevel', level + 1);
            msgEl.innerHTML = last
                ? `<span>🏆 ${PILE_LEVELS.length} 关全通！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">从头再来</button>`
                : `<span>🎉 第 ${level} 关清空！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="next">下一关 →</button>`;
            msgEl.classList.add('mgc-show');
        }

        function loseLevel() {
            done = true;
            msgEl.innerHTML = '<span>七个槽都满了……</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="undo">撤销一步</button><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">重玩本关</button>';
            msgEl.classList.add('mgc-show');
        }

        /* 点一下立刻进槽：不再等动画结束，连点也不会被吞 */
        function play(t) {
            if (done) return;
            if (isCovered(t)) {
                flash('上面还压着牌');
                return;
            }
            if (slots.length >= PILE_SLOTS) {
                flash('卡槽满了，先撤销一步');
                return;
            }

            const el = boardEl.querySelector(`.mgc-pile-t[data-id="${t.id}"]`);
            if (el) {
                const ghost = el.cloneNode(true);
                ghost.classList.add('ghost');
                boardEl.appendChild(ghost);
                setTimeout(() => ghost.remove(), 200);
            }

            t.gone = true;
            slots.push(t);
            history.push({ tile: t });
            if (history.length > 240) history.shift();
            while (checkTriple()) { /* 连带消多组也一起消 */ }
            render();

            if (tiles.every((x) => x.gone) && !slots.length) {
                finishLevel();
                return;
            }
            if (slots.length >= PILE_SLOTS) loseLevel();
        }

        function startLevel() {
            cfg = mode === 'endless' ? pileEndlessCfg(endlessStage) : PILE_LEVELS[level - 1];
            tiles = [];
            slots = [];
            history = [];
            undoLeft = cfg.undoS;
            shuffleLeft = cfg.shuffles;
            done = false;
            busy = false;
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            PILE_ELS.forEach((el) => el.remove());
            PILE_ELS.clear();
            boardEl.innerHTML = '';
            prepare();
            render();
        }

        function nextLevel() {
            if (mode === 'endless') {
                startLevel();
                return;
            }
            if (level >= PILE_LEVELS.length) level = 1;
            else level += 1;
            LS.set('pileLevel', level);
            startLevel();
        }

        function toggleEndless() {
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            if (mode === 'endless') {
                mode = 'levels';
                level = Math.min(Math.max(LS.get('pileLevel', 1), 1), PILE_LEVELS.length);
            } else {
                mode = 'endless';
                endlessStage = Math.max(1, Number(LS.get('pileEndless', 1)) || 1);
            }
            startLevel();
        }

        function doUndo() {
            if (busy || !history.length || undoLeft <= 0) return;
            const last = history.pop();
            const t = last.tile;
            if (slots.includes(t)) slots = slots.filter((x) => x !== t);
            t.gone = false;
            undoLeft -= 1;
            done = false;
            msgEl.classList.remove('mgc-show');
            render();
        }

        function doShuffle() {
            if (busy || shuffleLeft <= 0) return;
            const alive = tiles.filter((t) => !t.gone);
            const kinds = alive.map((t) => t.k);
            for (let i = kinds.length - 1; i > 0; i -= 1) {
                const j = randInt(i + 1);
                const tmp = kinds[i];
                kinds[i] = kinds[j];
                kinds[j] = tmp;
            }
            alive.forEach((t, i) => {
                t.k = kinds[i];
            });
            /* 槽位里的牌也重排，避免死等 */
            slots.forEach((t) => {
                let k = randInt(cfg.types);
                while (k === t.k) k = randInt(cfg.types);
                t.k = k;
            });
            shuffleLeft -= 1;
            render();
            flash('牌面已打散');
        }

        boardEl.addEventListener('click', (e) => {
            const el = e.target.closest('.mgc-pile-t');
            if (!el) return;
            const t = tiles.find((x) => x.id === el.dataset.id && !x.gone);
            if (t) play(t);
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            msgEl.classList.remove('mgc-show');
            if (btn.dataset.act === 'next') nextLevel();
            else if (btn.dataset.act === 'undo') doUndo();
            else {
                if (btn.textContent.includes('从头')) level = 1;
                startLevel();
            }
        });

        undoBtn.addEventListener('click', doUndo);
        shuffleBtn.addEventListener('click', doShuffle);
        endlessBtn.addEventListener('click', toggleEndless);
        view.querySelector('[data-role="new"]').addEventListener('click', () => {
            msgEl.classList.remove('mgc-show');
            startLevel();
        });

        startLevel();

        return {
            activate() { render(); },
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* --------------------------------------------------------- 蜘蛛纸牌 */
    const SP_SUIT_CH = ['♠', '♥', '♦', '♣'];
    const SP_RANK_CH = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

    function createGameSpider(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-spider">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>收牌</span><b data-role="done">0/8</b></div>
                    <div class="mgc-stat"><span>剩余</span><b data-role="stock">50</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="undo">↶ 撤销</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="deal">发牌 5</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="suit">1 花色</button>
                    <button type="button" class="mgc-icon-btn" data-role="new" aria-label="重开">⟳</button>
                </div>
                <div class="mgc-sp-wrap" data-role="wrap">
                    <div class="mgc-sp-board" data-role="board"></div>
                </div>
                <div class="mgc-msg" data-role="msg"></div>
            </div>`;

        const boardEl = view.querySelector('[data-role="board"]');
        const wrapEl = view.querySelector('[data-role="wrap"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const doneEl = view.querySelector('[data-role="done"]');
        const stockEl = view.querySelector('[data-role="stock"]');
        const undoBtn = view.querySelector('[data-role="undo"]');
        const dealBtn = view.querySelector('[data-role="deal"]');
        const suitBtn = view.querySelector('[data-role="suit"]');

        const COLS = 10;
        let suitCount = Math.min(Math.max(LS.get('spSuit', 1), 1), 4);
        if (suitCount !== 1 && suitCount !== 2 && suitCount !== 4) suitCount = 1;
        let cols = [];
        let stock = [];
        let sel = null;          /* {c, i} */
        let history = [];
        let collected = 0;
        let busy = false;
        let msgTimer = 0;
        let cardW = 34;
        let cardH = 46;

        function flash(text) {
            msgEl.textContent = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            msgTimer = setTimeout(() => {
                msgEl.classList.remove('mgc-show');
                msgEl.textContent = '';
            }, 1600);
        }

        function shuffleArr(a) {
            for (let i = a.length - 1; i > 0; i -= 1) {
                const j = randInt(i + 1);
                const t = a[i];
                a[i] = a[j];
                a[j] = t;
            }
            return a;
        }

        function buildDeck() {
            const deck = [];
            const suitPool = [];
            if (suitCount === 1) suitPool.push(0);
            else if (suitCount === 2) suitPool.push(0, 1);
            else suitPool.push(0, 1, 2, 3);
            const copies = 8 / suitPool.length;   /* 104 张 = 8 套 K~A */
            for (let n = 0; n < copies; n += 1) {
                suitPool.forEach((s) => {
                    for (let r = 1; r <= 13; r += 1) deck.push({ r, s });
                });
            }
            return shuffleArr(deck);
        }

        function startGame() {
            const deck = buildDeck();
            cols = [];
            for (let i = 0; i < COLS; i += 1) cols.push([]);
            const first = [6, 6, 6, 6, 5, 5, 5, 5, 5, 5];
            for (let i = 0; i < COLS; i += 1) {
                for (let n = 0; n < first[i]; n += 1) {
                    const card = deck.pop();
                    card.up = false;
                    cols[i].push(card);
                }
                if (cols[i].length) cols[i][cols[i].length - 1].up = true;
            }
            stock = deck;
            sel = null;
            history = [];
            collected = 0;
            busy = false;
            msgEl.classList.remove('mgc-show');
            msgEl.textContent = '';
            layout(true);
        }

        function layout(force) {
            if (!force && !view.classList.contains('mgc-active')) return;
            const avail = wrapEl.clientWidth || 360;
            const gap = 3;
            const next = Math.max(26, Math.floor((avail - gap * (COLS - 1)) / COLS));
            if (force || next !== cardW) {
                cardW = next;
                cardH = Math.round(cardW * 1.36);
                render();
            }
        }

        function render() {
            boardEl.innerHTML = '';
            boardEl.style.gridTemplateColumns = `repeat(${COLS}, ${cardW}px)`;
            boardEl.style.columnGap = '3px';
            const step = Math.max(14, Math.round(cardH * 0.38));
            for (let c = 0; c < COLS; c += 1) {
                const colEl = document.createElement('div');
                colEl.className = 'mgc-sp-col';
                colEl.dataset.c = String(c);
                const n = cols[c].length;
                colEl.style.height = `${(Math.max(1, n) - 1) * step + cardH}px`;
                colEl.style.width = `${cardW}px`;
                cols[c].forEach((card, i) => {
                    const el = document.createElement('div');
                    const face = !!card.up; /* 经典规则：只有被翻开的牌是明的 */
                    el.className = 'mgc-sp-card' + (face ? ' face' : ' back')
                        + (sel && sel.c === c && i >= sel.i ? ' sel' : '');
                    el.dataset.i = String(i);
                    el.style.top = `${i * step}px`;
                    el.style.width = `${cardW}px`;
                    el.style.height = `${cardH}px`;
                    el.style.borderRadius = `${Math.max(4, Math.round(cardW * 0.16))}px`;
                    if (face) {
                        el.innerHTML = `<span class="r">${SP_RANK_CH[card.r - 1]}</span><span class="s ${card.s % 2 ? 'red' : ''}">${SP_SUIT_CH[card.s]}</span>`;
                    }
                    colEl.appendChild(el);
                });
                boardEl.appendChild(colEl);
            }
            doneEl.textContent = `${collected}/8`;
            stockEl.textContent = String(stock.length);
            undoBtn.disabled = !history.length || busy;
            dealBtn.disabled = stock.length === 0 || busy;
            suitBtn.textContent = `${suitCount} 花色`;
        }

        function firstUp(c) {
            const col = cols[c];
            for (let i = 0; i < col.length; i += 1) if (col[i].up) return i;
            return col.length;
        }

        function runLen(c, i) {
            const col = cols[c];
            if (i < firstUp(c)) return 0;   /* 盖着的牌不能拿 */
            let len = 1;
            for (let k = i; k < col.length - 1; k += 1) {
                const a = col[k];
                const b = col[k + 1];
                if (a.s === b.s && a.r === b.r + 1) len += 1;
                else break;
            }
            return len;
        }

        function snapshot() {
            history.push({
                cols: cols.map((x) => x.map((y) => ({ r: y.r, s: y.s, up: !!y.up }))),
                stockArr: stock.slice(),
                collected,
            });
            if (history.length > 120) history.shift();
        }

        function tryMove(toC) {
            if (!sel) return;
            const fromC = sel.c;
            const fromI = sel.i;
            const need = runLen(fromC, fromI);
            if (!need || fromI + need !== cols[fromC].length) {
                sel = null;
                render();
                flash('只能拿同花连续递减的一串');
                return;
            }
            const seg = cols[fromC].slice(fromI, fromI + need);
            if (!seg.length) { sel = null; render(); return; }
            if (toC === fromC) { sel = null; render(); return; }
            const dst = cols[toC];
            const top = dst.length ? dst[dst.length - 1] : null;
            if (top && !(top.r === seg[0].r + 1)) {
                flash('要放在大一点的牌上');
                return;
            }
            snapshot();
            cols[toC] = dst.concat(seg);
            cols[fromC] = cols[fromC].slice(0, fromI);
            if (cols[fromC].length) cols[fromC][cols[fromC].length - 1].up = true;
            sel = null;
            render();
            checkCollect();
            if (cols.every((x) => x.length === 0) && stock.length === 0) {
                /* 只可能是全部收完 */
            }
            if (collected >= 8) win();
            else if (!hasMove()) flash('没步可走了，点「⟳」重开一局');
        }

        function checkCollect() {
            let removed = 0;
            let again = true;
            while (again) {
            again = false;
            for (let c = 0; c < COLS; c += 1) {
                const col = cols[c];
                if (col.length < 13) continue;
                const suit = col[col.length - 13].s;
                let ok = true;
                for (let k = 0; k < 13; k += 1) {
                    const card = col[col.length - 13 + k];
                    if (card.r !== 13 - k || card.s !== suit) { ok = false; break; }
                }
                if (ok) {
                    cols[c] = col.slice(0, col.length - 13);
                    /* 收走一组后，露出来的那张要自动翻开 */
                    if (cols[c].length) cols[c][cols[c].length - 1].up = true;
                    removed += 1;
                    again = true;
                    break;
                }
            }
            }
            if (removed) {
                collected += removed;
                flash(removed > 1 ? `一次收走 ${removed} 组 🎉` : '收走一组 🎉');
                render();
            }
            return removed;
        }

        function doDeal() {
            if (busy || !stock.length) return;
            /* 有空列也允许发牌：先给非空列，余下的牌补到空列，避免中途死局 */

            snapshot();
            const order = cols.map((col, i) => ({ i, n: col.length }))
                .sort((a, b) => b.n - a.n)
                .map((x) => x.i);
            for (let k = 0; k < order.length && stock.length; k += 1) {
                const card = stock.pop();
                card.up = true;
                cols[order[k]].push(card);
            }
            sel = null;
            render();
            checkCollect();
            if (collected >= 8) win();
            else if (!hasMove()) flash('没步可走了，点「⟳」重开一局');
        }

        function hasMove() {
            if (stock.length) return true;
            for (let c = 0; c < COLS; c += 1) {
                const i = firstUp(c);
                if (i >= cols[c].length) continue;
                const head = cols[c][i];
                if (!head) continue;
                for (let d = 0; d < COLS; d += 1) {
                    if (d === c) continue;
                    const ds = cols[d];
                    if (!ds.length) return true;
                    if (ds[ds.length - 1].r === head.r + 1 && ds[ds.length - 1].up) return true;
                }
            }
            return false;
        }

        function doUndo() {
            if (busy || !history.length) return;
            const st = history.pop();
            cols = st.cols.map((x) => x.map((y) => ({ r: y.r, s: y.s, up: !!y.up })));
            stock = st.stockArr.slice();
            collected = st.collected;
            busy = false;
            sel = null;
            render();
        }

        function win() {
            busy = true;
            msgEl.innerHTML = '<span>🏆 8 组全收完，通关！</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="again">再来一局</button>';
            msgEl.classList.add('mgc-show');
            LS.set('spDone', LS.get('spDone', 0) + 1);
        }

        boardEl.addEventListener('click', (e) => {
            const cardEl = e.target.closest('.mgc-sp-card');
            const colEl = e.target.closest('.mgc-sp-col');
            if (!colEl) return;
            const c = Number(colEl.dataset.c);
            if (sel && sel.c !== c) { tryMove(c); return; }
            if (sel && sel.c === c) { sel = null; render(); return; }
            if (!cols[c].length) { flash('这一列是空的'); return; }
            const i = cardEl ? Number(cardEl.dataset.i) : cols[c].length - 1;
            if (!cols[c][i] || !cols[c][i].up) { flash('这张牌还盖着'); return; }
            const len = runLen(c, i);
            if (!len) { flash('这张牌还盖着'); return; }
            if (i + len !== cols[c].length) {
                flash('只能拿同花连续递减的一串（要连到这列最底下）');
                sel = null;
                render();
                return;
            }
            sel = { c, i };
            render();
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            msgEl.classList.remove('mgc-show');
            startGame();
        });

        undoBtn.addEventListener('click', doUndo);
        dealBtn.addEventListener('click', doDeal);
        suitBtn.addEventListener('click', () => {
            suitCount = suitCount === 1 ? 2 : suitCount === 2 ? 4 : 1;
            LS.set('spSuit', suitCount);
            startGame();
            flash(`换成 ${suitCount} 花色`);
        });
        view.querySelector('[data-role="new"]').addEventListener('click', () => {
            msgEl.classList.remove('mgc-show');
            startGame();
        });

        if (typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver(() => layout(false));
            ro.observe(wrapEl);
        }

        if (typeof window !== 'undefined' && window.__MGC_DEBUG) {
            window.__spider = {
                info: () => ({ collected, stock: stock.length, cols: cols.map((c) => c.length) }),
                /* 造一列 K..A 同花，验证收牌与自动翻牌 */
                makeRun: (c) => {
                    cols[c] = [{ r: 12, s: 1, up: false }];
                    for (let r = 13; r >= 1; r -= 1) cols[c].push({ r, s: 0, up: true });
                    render();
                    checkCollect();
                    return { collected, len: cols[c].length, lastUp: cols[c].length ? !!cols[c][cols[c].length - 1].up : null };
                },
            };
        }

        startGame();

        return {
            activate() { layout(true); },
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* ------------------------------------------------------- 合成大西瓜 */

    function createGameMerge(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-merge">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>最高</span><b data-role="best">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">重新开始</button>
                </div>
                <div class="mgc-canvas-wrap mgc-merge-wrap" data-role="wrap">
                    <canvas data-role="canvas"></canvas>
                    <div class="mgc-msg mgc-show" data-role="msg">按住左右移动，松手丢水果</div>
                </div>
            </div>`;

        const wrap = view.querySelector('[data-role="wrap"]');
        const canvas = view.querySelector('[data-role="canvas"]');
        const ctx = canvas.getContext('2d');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const bestEl = view.querySelector('[data-role="best"]');

        const FRUITS = [
            { n: '🍒', c: '#f87171', k: 0.9 },
            { n: '🍓', c: '#fb7185', k: 1.1 },
            { n: '🍊', c: '#fb923c', k: 1.32 },
            { n: '🍋', c: '#facc15', k: 1.56 },
            { n: '🍐', c: '#a3e635', k: 1.82 },
            { n: '🍏', c: '#4ade80', k: 2.1 },
            { n: '🍑', c: '#f9a8d4', k: 2.4 },
            { n: '🍇', c: '#a78bfa', k: 2.74 },
            { n: '🍈', c: '#86efac', k: 3.1 },
            { n: '🍉', c: '#ef4444', k: 3.5 },
        ];

        const LINE = 64;                 /* 顶线（px） */
        let W = 320;
        let H = 520;
        let unit = 12;                   /* 最小半径基准 */
        let balls = [];
        let aim = 160;
        let holder = null;
        let score = 0;
        let best = Math.max(0, Number(LS.get('mergeBest', 0)) || 0);
        let over = false;
        let raf = 0;
        let last = 0;
        let overTimer = 0;
        let touchX = null;

        bestEl.textContent = String(best);

        function resize() {
            if (!view.classList.contains('mgc-active')) return;
            W = Math.max(240, Math.min(420, wrap.clientWidth || 320));
            H = Math.max(380, Math.min(760, Math.round(window.innerHeight * 0.68)));
            unit = W / 26;
            const dpr = window.devicePixelRatio || 1;
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
            canvas.width = Math.floor(W * dpr);
            canvas.height = Math.floor(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            aim = Math.min(aim, W - unit);
        }

        function radius(lv) {
            return unit * FRUITS[lv].k;
        }

        function spawnHolder() {
            holder = { lv: Math.min(4, randInt(5)), x: Math.min(W - radius(0) * 2, Math.max(radius(0) * 2, W / 2)) };
            aim = holder.x;
        }

        function drop() {
            if (!holder || over) return;
            const r = radius(holder.lv);
            balls.push({ x: Math.min(W - r, Math.max(r, holder.x)), y: LINE + r + 2, vx: 0, vy: 20, lv: holder.lv, r, age: 0 });
            holder = null;
            setTimeout(() => { if (!over) spawnHolder(); }, 420);
        }

        function merge(a, b) {
            const lv = a.lv + 1;
            if (lv >= FRUITS.length) {
                balls = balls.filter((x) => x !== a && x !== b);
                score += 500;
                return true;
            }
            const r = radius(lv);
            const nb = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 2, vx: 0, vy: -30, lv, r, age: 0 };
            balls = balls.filter((x) => x !== a && x !== b);
            balls.push(nb);
            score += (lv + 1) * 12;
            return true;
        }

        function step(dt) {
            if (over) return;
            balls.forEach((b) => {
                b.vy += 520 * dt;
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                b.age += dt;
                if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.4; }
                if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.4; }
                if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * 0.45; b.vx *= 0.86; }
            });
            for (let i = 0; i < balls.length; i += 1) {
                for (let j = i + 1; j < balls.length; j += 1) {
                    const a = balls[i];
                    const b = balls[j];
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const dist = Math.hypot(dx, dy) || 0.01;
                    const need = a.r + b.r;
                    if (dist >= need) continue;
                    if (a.lv === b.lv) { merge(a, b); i = -1; break; }
                    const push = (need - dist) / 2;
                    const nx = dx / dist;
                    const ny = dy / dist;
                    a.x -= nx * push; a.y -= ny * push;
                    b.x += nx * push; b.y += ny * push;
                    const damp = 0.35;
                    a.vx -= nx * 40 * damp; a.vy -= ny * 40 * damp;
                    b.vx += nx * 40 * damp; b.vy += ny * 40 * damp;
                }
            }
            /* 顶线判负 */
            const high = balls.some((b) => b.age > 0.6 && b.y - b.r < LINE + 4 && Math.abs(b.vy) < 60);
            overTimer = high ? overTimer + dt : 0;
            if (overTimer > 1.2) {
                over = true;
                msgEl.innerHTML = '<span>堆过顶线了 😵</span>';
                msgEl.classList.add('mgc-show');
                if (score > best) { best = score; LS.set('mergeBest', best); bestEl.textContent = String(best); }
            }
        }

        function draw() {
            ctx.clearRect(0, 0, W, H);
            const dark = (typeof effectiveTheme === 'function' ? effectiveTheme() : 'light') === 'dark';
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, dark ? '#101722' : '#eef3fb');
            g.addColorStop(1, dark ? '#182231' : '#fdfefe');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = dark ? 'rgba(255,120,120,.55)' : 'rgba(230,90,90,.5)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, LINE);
            ctx.lineTo(W, LINE);
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            balls.forEach((b) => {
                ctx.fillStyle = FRUITS[b.lv].c;
                ctx.beginPath();
                ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
                ctx.fill();
                ctx.font = `${Math.round(b.r * 1.15)}px system-ui,-apple-system,"Apple Color Emoji","Segoe UI Emoji",sans-serif`;
                ctx.fillText(FRUITS[b.lv].n, b.x, b.y + b.r * 0.02);
            });

            if (holder) {
                const r = radius(holder.lv);
                ctx.setLineDash([5, 5]);
                ctx.strokeStyle = dark ? 'rgba(255,255,255,.4)' : 'rgba(30,40,60,.35)';
                ctx.beginPath();
                ctx.moveTo(holder.x, LINE + 6);
                ctx.lineTo(holder.x, H - 8);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = FRUITS[holder.lv].c;
                ctx.beginPath();
                ctx.arc(holder.x, LINE - r - 2 + (r * 0.0), r, 0, Math.PI * 2);
                ctx.fill();
                ctx.font = `${Math.round(r * 1.15)}px system-ui,-apple-system,"Apple Color Emoji","Segoe UI Emoji",sans-serif`;
                ctx.fillText(FRUITS[holder.lv].n, holder.x, LINE - r - 2);
            }
        }

        function loop(ts) {
            raf = requestAnimationFrame(loop);
            if (!last) last = ts;
            let dt = Math.min(0.05, (ts - last) / 1000);
            last = ts;
            step(dt);
            draw();
            scoreEl.textContent = String(score);
        }

        function pointerPos(e) {
            const rect = canvas.getBoundingClientRect();
            return (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
        }

        function moveAim(e) {
            if (!holder) return;
            aim = Math.min(W - radius(holder.lv), Math.max(radius(holder.lv), pointerPos(e)));
            holder.x = aim;
        }

        canvas.addEventListener('pointerdown', (e) => {
            canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
            touchX = true;
            moveAim(e);
        });
        canvas.addEventListener('pointermove', (e) => {
            if (touchX) moveAim(e);
        });
        canvas.addEventListener('pointerup', () => {
            if (touchX) { touchX = null; drop(); }
        });
        canvas.addEventListener('pointercancel', () => { touchX = null; });

        function start() {
            resize();
            balls = [];
            score = 0;
            over = false;
            overTimer = 0;
            spawnHolder();
            msgEl.classList.remove('mgc-show');
            last = 0;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(loop);
        }

        view.querySelector('[data-role="new"]').addEventListener('click', start);

        if (typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver(() => resize());
            ro.observe(wrap);
        }

        if (typeof window !== 'undefined' && window.__MGC_DEBUG) {
            window.__merge = {
                info: () => ({ W, H, score, over, n: balls.length, balls: balls.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), vy: Math.round(b.vy), lv: b.lv })) }),
                drop: () => drop(),
            };
        }

        start();

        return {
            activate() { resize(); },
            deactivate() { cancelAnimationFrame(raf); raf = 0; },
            onKey() { return false; },
        };
    }

    /* --------------------------------------------------------- 消灭星星 */

    const POP_LEVELS = 20;

    function createGamePop(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-pop">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1</b></div>
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>目标</span><b data-role="target">1000</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">⟳ 重玩</button>
                </div>
                <div class="mgc-pop-wrap" data-role="wrap"><div class="mgc-pop-board" data-role="board"></div></div>
                <div class="mgc-msg" data-role="msg"></div>
            </div>`;

        const COLORS = ['#e89292', '#e7c377', '#8fc7a5', '#8db6de', '#b6a2dd'];
        const boardEl = view.querySelector('[data-role="board"]');
        const wrapEl = view.querySelector('[data-role="wrap"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const targetEl = view.querySelector('[data-role="target"]');

        let level = Math.max(1, Number(LS.get('popLevel', 1)) || 1);
        let grid = [];
        /* 分数是跨关累计的，必须跟着存档走，退出再进来不能归零 */
        let score = Math.max(0, Number(LS.get('popScore', 0)) || 0);
        let target = 1000;
        let best = LS.get('popBest', 0);
        let busy = false;
        let size = 10;
        let cell = 32;
        let msgTimer = 0;

        function flash(text) {
            msgEl.textContent = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(msgTimer);
            msgTimer = setTimeout(() => { msgEl.classList.remove('mgc-show'); msgEl.textContent = ''; }, 1500);
        }

        function layout() {
            if (!view.classList.contains('mgc-active')) return;
            const w = wrapEl.clientWidth || 340;
            cell = Math.max(20, Math.floor((w - 8) / size));
            boardEl.style.setProperty('--pop-cell', cell + 'px');
        }

        function popSave() {
            LS.set('popLevel', level);
            LS.set('popScore', score);
            LS.set('popState', { level, score, grid: grid.map((row) => row.slice()) });
        }

        function popLoad() {
            const s = LS.get('popState', null);
            if (!s || !Array.isArray(s.grid) || s.grid.length !== 10) return false;
            const ok = s.grid.every((row) => Array.isArray(row) && row.length === 10
                && row.every((v) => Number.isInteger(v) && v >= -1 && v < COLORS.length));
            if (!ok) return false;
            level = Math.max(1, Number(s.level) || 1);
            score = Math.max(0, Number(s.score) || 0);
            grid = s.grid.map((row) => row.slice());
            return true;
        }

        /* 一局就消到再没有两块同色相邻为止，然后直接进下一关；分数一直累计不清零 */
        function newRound(reset) {
            size = 10;
            if (reset) { level = 1; score = 0; LS.set('popState', null); }
            target = 200 + level * 800;
            busy = false;
            grid = [];
            for (let r = 0; r < size; r += 1) {
                const row = [];
                for (let c = 0; c < size; c += 1) row.push(randInt(COLORS.length));
                grid.push(row);
            }
            lvEl.textContent = String(level);
            scoreEl.textContent = String(score);
            targetEl.textContent = String(target);
            msgEl.classList.remove('mgc-show');
            render();
            layout();
            popSave();
        }

        function render() {
            boardEl.innerHTML = '';
            boardEl.style.setProperty('--pop-size', String(size));
            for (let r = 0; r < size; r += 1) {
                for (let c = 0; c < size; c += 1) {
                    const v = grid[r][c];
                    const d = document.createElement('div');
                    d.className = 'mgc-pop-cell' + (v < 0 ? ' empty' : '');
                    d.dataset.r = String(r);
                    d.dataset.c = String(c);
                    if (v >= 0) d.style.background = COLORS[v];
                    boardEl.appendChild(d);
                }
            }
        }

        function group(r, c) {
            const color = grid[r][c];
            if (color < 0) return [];
            const seen = new Set();
            const stack = [[r, c]];
            const out = [];
            while (stack.length) {
                const [y, x] = stack.pop();
                const key = y * size + x;
                if (seen.has(key)) continue;
                if (y < 0 || x < 0 || y >= size || x >= size) continue;
                if (grid[y][x] !== color) continue;
                seen.add(key);
                out.push([y, x]);
                stack.push([y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]);
            }
            return out;
        }

        function collapse() {
            for (let c = 0; c < size; c += 1) {
                const col = [];
                for (let r = size - 1; r >= 0; r -= 1) if (grid[r][c] >= 0) col.push(grid[r][c]);
                for (let r = size - 1, k = 0; r >= 0; r -= 1, k += 1) grid[r][c] = k < col.length ? col[k] : -1;
            }
            let write = 0;
            for (let c = 0; c < size; c += 1) {
                let has = false;
                for (let r = 0; r < size; r += 1) if (grid[r][c] >= 0) { has = true; break; }
                if (!has) continue;
                if (write !== c) {
                    for (let r = 0; r < size; r += 1) grid[r][write] = grid[r][c];
                }
                write += 1;
            }
            for (let c = write; c < size; c += 1) for (let r = 0; r < size; r += 1) grid[r][c] = -1;
        }

        function hasMove() {
            for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) {
                if (grid[r][c] < 0) continue;
                if (group(r, c).length >= 2) return true;
            }
            return false;
        }

        /* 一局消到没得消为止再结算：够目标就进下一关（目标跟着涨），不够就停在这一局 */
        function finish() {
            busy = true;
            if (score > best) { best = score; LS.set('popBest', best); }
            if (score < target) { popSave(); return; }
            level += 1;
            popSave();
            setTimeout(() => { newRound(false); }, 700);
        }

        boardEl.addEventListener('click', (e) => {
            if (busy) return;
            const cellEl = e.target.closest('.mgc-pop-cell');
            if (!cellEl) return;
            const r = Number(cellEl.dataset.r);
            const c = Number(cellEl.dataset.c);
            const g = group(r, c);
            if (g.length < 2) { flash('至少要两个连在一起'); return; }
            const gain = g.length * g.length * 5;
            score += gain;
            scoreEl.textContent = String(score);
            g.forEach(([y, x]) => { grid[y][x] = -1; });
            collapse();
            render();
            popSave();
            if (!hasMove()) setTimeout(finish, 220);
        });

        msgEl.addEventListener('click', () => {});

        view.querySelector('[data-role="new"]').addEventListener('click', () => newRound(true));

        if (typeof ResizeObserver === 'function') new ResizeObserver(() => layout()).observe(wrapEl);

        /* 进来先试着接着上次的盘：有存档就原样恢复，没有才开新局 */
        if (popLoad()) {
            target = 200 + level * 800;
            lvEl.textContent = String(level);
            scoreEl.textContent = String(score);
            targetEl.textContent = String(target);
            render();
            layout();
            if (!hasMove()) {
                if (score >= target) level += 1;
                newRound(false);
            }
        } else {
            newRound();
        }

        return {
            activate() { layout(); },
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* ----------------------------------------------------------- 拧螺丝 */

    const SCREW_LEVELS = 30;
    const SCREW_COLORS = [
        { name: '红', c: '#ef3030', deep: '#ef3030' },
        { name: '青', c: '#20cce3', deep: '#20cce3' },
        { name: '绿', c: '#9df043', deep: '#9df043' },
        { name: '紫', c: '#9b45ec', deep: '#9b45ec' },
        { name: '粉', c: '#ec4eb2', deep: '#ec4eb2' },
        { name: '棕', c: '#8b5337', deep: '#8b5337' },
        { name: '灰', c: '#9b9b9b', deep: '#9b9b9b' },
        { name: '蓝', c: '#4f8df7', deep: '#4f8df7' },
    ];
    const SCREW_TINTS = [
        'rgba(153,105,241,.58)',
        'rgba(108,213,247,.48)',
        'rgba(236,77,165,.48)',
        'rgba(238,194,118,.62)',
        'rgba(195,244,83,.58)',
        'rgba(249,92,108,.50)',
        'rgba(167,197,228,.42)',
    ];
    const SCREW_TRAY = 5;

    function screwShape(shape, w, h) {
        const pts = [];
        const hw = w / 2;
        const hh = h / 2;
        if (shape === 'circle') {
            for (let i = 0; i < 26; i += 1) {
                const a = (i / 26) * Math.PI * 2;
                pts.push([Math.cos(a) * hw, Math.sin(a) * hh]);
            }
        } else if (shape === 'square') {
            pts.push([-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]);
        } else if (shape === 'tri') {
            pts.push([0, -hh], [hw, hh], [-hw, hh]);
        } else if (shape === 'diamond') {
            pts.push([0, -hh], [hw, 0], [0, hh], [-hw, 0]);
        } else if (shape === 'capsule') {
            const r = Math.min(hh, hw);
            const straight = Math.max(0, hw - r);
            for (let i = 0; i <= 10; i += 1) {
                const a = -Math.PI / 2 + (i / 10) * Math.PI;
                pts.push([Math.cos(a) * r + straight, Math.sin(a) * r]);
            }
            for (let i = 0; i <= 10; i += 1) {
                const a = Math.PI / 2 + (i / 10) * Math.PI;
                pts.push([Math.cos(a) * r - straight, Math.sin(a) * r]);
            }
        } else if (shape === 'l') {
            pts.push([-hw, -hh], [hw * 0.15, -hh], [hw * 0.15, hh * 0.15], [hw, hh * 0.15], [hw, hh], [-hw, hh]);
        } else if (shape === 'wing') {
            pts.push([-hw, -hh * 0.5], [-hw * 0.35, -hh], [hw * 0.2, -hh * 0.78], [hw, -hh * 0.28], [hw * 0.8, hh * 0.55], [hw * 0.1, hh], [-hw * 0.5, hh * 0.6]);
        } else { /* star */
            const spikes = 5;
            for (let i = 0; i < spikes * 2; i += 1) {
                const r = i % 2 ? 0.46 : 1;
                const a = -Math.PI / 2 + (i / (spikes * 2)) * Math.PI * 2;
                pts.push([Math.cos(a) * hw * r, Math.sin(a) * hh * r]);
            }
        }
        return pts;
    }

    const SCREW_ORIG_SRC = "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>\nhtml,body{margin:0;height:100%;background:#f6f1f3;font-family:-apple-system,system-ui,\"PingFang SC\",sans-serif;overflow:hidden}\n#wb-gamebox{height:100%;box-sizing:border-box;padding:2px 0 0}\n.wb-row{display:flex;align-items:center;gap:10px;width:100%}\n.wb-row-1{justify-content:space-between;margin-bottom:10px;gap:10px}\n.wb-row-2{justify-content:flex-start;gap:10px;margin-bottom:10px}\n.wb-row-3{justify-content:center;margin-top:0}\n.wb-score{flex:0 0 auto;font-size:13px;font-weight:800;color:#3a2f34;background:rgba(255,255,255,.95);border:1px solid rgba(20,24,32,.14);border-radius:11px;padding:6px 16px;letter-spacing:.5px;white-space:nowrap}\n.wb-row-label{font-size:10.5px;font-weight:700;color:#8d6a78;letter-spacing:1.5px;flex:0 0 auto}\n:root{--wb-panel:#fffefd;--wb-soft:#ffeaf1;--wb-text:#2f2430;--wb-sub:#8a6470;--wb-border:#e8b9c5;--wb-accent:#c65b7c;--wb-accent2:#3a8f91;--wb-board:#fff2e6;--wb-on-accent:#fff}\n.wb-screw-panel{display:flex;flex-direction:column;height:100%;gap:8px;padding:0;overflow:hidden;box-sizing:border-box}\n.wb-screw-top{width:100%;display:flex;flex-direction:column;gap:6px;padding:7px 8px 8px;box-sizing:border-box;background:var(--wb-soft);border:1px solid var(--wb-border);color:var(--wb-text);box-shadow:inset 0 1px 0 rgba(255,255,255,.28);flex:0 0 auto}\n.wb-screw-tools{display:none}\n.wb-row{display:flex;align-items:center;gap:4px;width:100%}\n.wb-row-1{justify-content:center;gap:4px;margin-bottom:2px}\n.wb-row-2{gap:4px;margin-bottom:2px}\n.wb-row-3{justify-content:center}\n.wb-row-label{font-size:9.5px;font-weight:900;color:var(--wb-sub);letter-spacing:1px;flex:0 0 auto}\n.wb-screw-boxes{height:46px;display:flex;gap:4px;align-items:center;justify-content:center;flex-wrap:nowrap;overflow:visible;max-width:100%;flex:1 1 auto}\n.wb-screw-box{position:relative;flex:0 0 46px;width:46px;height:38px;border:1px solid color-mix(in srgb,var(--c) 68%,var(--wb-border) 32%);border-radius:5px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 20%,var(--wb-panel) 80%),color-mix(in srgb,var(--c) 46%,var(--wb-soft) 54%));box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 2px 5px rgba(0,0,0,.10);display:grid;grid-template-columns:repeat(2,12px);grid-template-rows:repeat(2,12px);justify-content:center;align-content:center;gap:0 4px;color:var(--wb-text)}\n.wb-screw-box::before{content:'';position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:16px;height:7px;border-radius:3px 3px 0 0;background:linear-gradient(90deg,var(--wb-border) 0 24%,color-mix(in srgb,var(--c) 68%,#fff 32%) 25% 75%,var(--wb-border) 76%)}\n.wb-screw-box-hole{position:relative;z-index:1;width:12px;height:12px;border-radius:50%;background:color-mix(in srgb,var(--wb-border) 65%,#777 35%);box-shadow:inset 0 2px 1px rgba(255,255,255,.28),inset 0 -2px 2px rgba(0,0,0,.18)}\n.wb-screw-box-hole::before{content:none}\n.wb-screw-box-hole:first-child{grid-column:1 / 3;justify-self:center}\n.wb-screw-box-hole i{display:block;width:100%;height:100%;border-radius:50%;box-shadow:inset 0 2px 0 rgba(255,255,255,.36),0 1px 2px rgba(0,0,0,.24)}\n.wb-screw-box.active{outline:1px solid color-mix(in srgb,var(--c) 55%,#fff 45%);outline-offset:1px}\n.wb-screw-progress{display:none}\n.wb-screw-tray{display:grid;grid-template-columns:repeat(5,17px);gap:5px;justify-self:center;margin-left:auto}\n.wb-screw-slot{width:17px;height:17px;border:1px solid var(--wb-border);border-radius:50%;background:var(--wb-panel);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 1px 3px rgba(0,0,0,.08);display:grid;place-items:center}\n.wb-screw-slot span{width:12px;height:12px;border-radius:50%;box-shadow:inset 0 2px 0 rgba(255,255,255,.35),0 1px 3px rgba(0,0,0,.18)}\n.wb-screw-addbox{justify-self:center;margin-left:2px;margin-bottom:0;padding:2px 6px;min-height:21px;font-size:9px;min-width:0}\n.wb-score{flex:0 0 auto;font-size:11px;font-weight:900;color:var(--wb-text);background:var(--wb-panel);border:1px solid var(--wb-border);border-radius:999px;padding:3px 12px;letter-spacing:.5px;white-space:nowrap}\n.wb-btn{min-height:22px;padding:2px 6px;border-radius:6px;border:1px dashed rgba(20,24,32,.35);background:#fff;color:#2b2428;font-weight:700;font-size:9.5px;font-family:inherit;cursor:pointer;flex:0 0 auto;white-space:nowrap;letter-spacing:0}\n.wb-btn.disabled,.wb-btn:disabled{opacity:.5}\n.wb-screw-addbox{white-space:nowrap;margin-left:auto;padding:5px 10px;font-size:10.5px;min-height:26px}\n.wb-reset{background:#fff;color:#2b2428}\n.wb-screw-addbox b{font-weight:800}\n.wb-canvas{display:block;background:#c9ebff;border-radius:10px;flex:1 1 auto;min-height:0;width:100%;height:0;margin:0;object-fit:contain}\n.wb-over{position:fixed;inset:0;background:rgba(20,16,18,.45);display:flex;align-items:center;justify-content:center;z-index:9}\n.wb-over-card{background:#fff;border-radius:14px;padding:18px 20px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:78%}\n.wb-over-card h3{margin:0 0 8px;font-size:16px}\n.wb-over-card p{margin:0 0 12px;font-size:13px;color:#555}\n.wb-over-card button{min-height:32px;padding:6px 16px;border-radius:8px;border:0;background:#e79ab4;color:#fff;font-weight:700;font-size:13px}\n</style></head>\n<body><div id=\"wb-gamebox\"></div>\n<script>\nwindow.qs = (sel, root) => (root || document).querySelector(sel);\nwindow.qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));\nwindow.patchElementHTML = (el, html) => { if (el && el.innerHTML !== html) el.innerHTML = html; };\nwindow.speak = function(){};\nwindow.toast = function(){};\nwindow.setScore = function(){};\nwindow.currentGameDurationMs = function(){ return (Date.now() - (window.__t0 || Date.now())); };\nwindow.currentTheme = function(){ return 'default'; };\nwindow.isMobileHost = function(){ return true; };\nwindow.getHostWindow = function(){ return window; };\nwindow.getHostDocument = function(){ return document; };\nwindow.choiceForState = function(){ return { id: 'endless', title: '无尽' }; };\nwindow.choiceSavePatch = function(){ return {}; };\nwindow.saveProgress = function(k, data){\n  try { localStorage.setItem('wb_screw_state', JSON.stringify(data)); } catch(e){}\n  try {\n    var d = data || {};\n    var dd = d.details || d;\n    var score = 0;\n    if (window.__screwEndless) {\n      /* 原版无尽规则：matches × 120 × 盒数倍率（3→2.2 / 4→1.75 / 5→1.35 / 6→1.05） */\n      var uses = Number(d.addBoxUses || 0);\n      var cnt = 3 + Math.max(0, Math.min(3, uses));\n      var mult = { 3:2.2, 4:1.75, 5:1.35, 6:1.05 }[cnt] || 1.05;\n      score = Math.round((dd.matches || 0) * 120 * mult);\n    } else {\n      /* 原版普通规则：5200 - 用时×7 - 最大托盘×90 - 增加盒子×650，下限 800 */\n      var sec = Math.round((Date.now() - (window.__t0 || Date.now())) / 1000);\n      score = Math.max(800, 5200 - sec * 7 - (dd.maxTray || 0) * 90 - (Number(d.addBoxUses) || 0) * 650);\n    }\n    window.__screwScore = score;\n    var el = document.getElementById('wb-score');\n    if (el) {\n      el.textContent = window.__screwEndless\n        ? ('分数 ' + score + ' · 装箱 ' + (dd.matches || 0))\n        : ('分数 ' + score);\n    }\n  } catch(e) {}\n};\nwindow.registerLegacyGameSave = function(k, fn){ fn.isActive = () => true; fn.setLifecycle = () => {}; return fn; };\nwindow.showGameOver = function(game, title, msg){\n  const m = document.createElement('div'); m.className = 'wb-over';\n  m.innerHTML = '<div class=\"wb-over-card\"><h3>' + title + '</h3><p>' + msg + '</p><button type=\"button\" onclick=\"location.reload()\">再来一局</button></div>';\n  document.body.appendChild(m);\n};\nvar screwTimer = null;\nvar gamePaused = false;\nvar over = false;\nwindow.__t0 = Date.now();\n\n(function(){\n  function startScrew(state) {\n    const box = qs('#wb-gamebox');\n    box.innerHTML = '<div class=\"wb-screw-panel\"><div class=\"wb-screw-top\"><div class=\"wb-screw-boxes\" id=\"wb-screw-boxes\"></div><div class=\"wb-screw-tools\"><div class=\"wb-screw-progress\"><div id=\"wb-screw-progress-fill\"></div><span id=\"wb-screw-progress-text\">0%</span></div><div class=\"wb-screw-tray\" id=\"wb-screw-tray\"></div><button type=\"button\" class=\"wb-btn wb-screw-addbox\" id=\"wb-screw-addbox\">增加盒子 <span id=\"wb-screw-addbox-left\">3</span></button></div></div><canvas class=\"wb-canvas wb-screw-canvas\" id=\"wb-screw-canvas\" width=\"420\" height=\"560\"></canvas></div>';\n    const choice = choiceForState('screw', state);\n    const endless = choice.id === 'endless';\n    window.__screwEndless = endless;\n    const c = qs('#wb-screw-canvas'), W=420, H=560;\n    const MGC_DPR = Math.min(3, Math.max(1, window.devicePixelRatio || 1));\n    c.width = Math.round(W * MGC_DPR); c.height = Math.round(H * MGC_DPR);\n    const ctx = c.getContext('2d', { alpha:false, desynchronized:true }) || c.getContext('2d');\n    if (ctx.setTransform) ctx.setTransform(MGC_DPR, 0, 0, MGC_DPR, 0, 0);\n    const colors = [\n      { id:'red', hex:'#ef3030' }, { id:'cyan', hex:'#20cce3' }, { id:'green', hex:'#9df043' },\n      { id:'purple', hex:'#9b45ec' }, { id:'pink', hex:'#ec4eb2' }, { id:'brown', hex:'#8b5337' }, { id:'gray', hex:'#9b9b9b' },\n      { id:'blue', hex:'#4f8df7' }\n    ];\n    const panelTints = ['rgba(153,105,241,.58)','rgba(108,213,247,.48)','rgba(236,77,165,.48)','rgba(238,194,118,.62)','rgba(195,244,83,.58)','rgba(249,92,108,.50)','rgba(167,197,228,.42)'];\n    const shapes = ['capsule','capsule','l','tri','circle','crescent','heart','flower','square','wing','diamond'];\n    const colorById = id => colors.find(col => col.id === id) || colors[0];\n    const colorIndex = id => Math.max(0, colors.findIndex(col => col.id === id));\n    const rngFromSeed = seed => {\n      let t = seed >>> 0;\n      return () => {\n        t += 0x6D2B79F5;\n        let r = Math.imul(t ^ (t >>> 15), 1 | t);\n        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);\n        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;\n      };\n    };\n    const rnd = (rand, min, max) => min + rand() * (max - min);\n    const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];\n    const shuffle = (rand, arr) => {\n      const out = arr.slice();\n      for(let i=out.length-1;i>0;i--){ const j=Math.floor(rand()*(i+1)); const tmp=out[i]; out[i]=out[j]; out[j]=tmp; }\n      return out;\n    };\n    function makeLocalHoles(rand, shape, w, h){\n      if(shape === 'capsule') return [[-w*.32,-h*.2],[w*.32,-h*.18],[rnd(rand,-w*.08,w*.08),h*.2]];\n      if(shape === 'square') return [[-w*.26,-h*.25],[w*.28,-h*.25],[rnd(rand,-w*.14,w*.14),h*.26]];\n      if(shape === 'wing') return [[-w*.28,-h*.2],[w*.28,-h*.12],[rnd(rand,-w*.08,w*.1),h*.2]];\n      if(shape === 'diamond') return [[0,-h*.28],[-w*.26,h*.08],[w*.25,h*.1]];\n      if(shape === 'crescent') return [[-w*.24,-h*.18],[w*.18,-h*.03],[-w*.12,h*.24]];\n      if(shape === 'ring') return [[-w*.28,-h*.16],[w*.3,-h*.18],[w*.02,h*.34]];\n      if(shape === 'tri') return [[0,-h*.24],[-w*.24,h*.18],[w*.25,h*.2]];\n      if(shape === 'l') return [[-w*.28,-h*.2],[-w*.27,h*.28],[w*.2,h*.25]];\n      if(shape === 'heart') return [[-w*.22,-h*.12],[w*.22,-h*.12],[0,h*.24]];\n      if(shape === 'flower') return [[0,-h*.28],[-w*.25,h*.16],[w*.25,h*.16]];\n      if(shape === 'circle') return [[-w*.22,-h*.2],[w*.22,-h*.16],[0,h*.26]];\n      return [[-w*.32,-h*.18],[w*.3,-h*.16],[rnd(rand,-w*.14,w*.16),h*.2]];\n    }\n    function localHoleInside(shape, lx, ly, w, h){\n      if(shape === 'circle') return lx*lx + ly*ly <= (w*.42)*(w*.42);\n      if(shape === 'capsule') return Math.abs(lx) <= w/2 - h/2 && Math.abs(ly) <= h*.38 || Math.hypot(Math.abs(lx) - (w/2 - h/2), ly) <= h*.38;\n      if(shape === 'square') return Math.abs(lx) <= w*.42 && Math.abs(ly) <= h*.42;\n      if(shape === 'diamond') return Math.abs(lx) / (w*.43) + Math.abs(ly) / (h*.43) <= 1;\n      if(shape === 'wing') return Math.abs(lx) <= w*.42 && Math.abs(ly) <= h*.28 && ly > -h*.36 + Math.abs(lx) * .18;\n      if(shape === 'crescent'){ const d=Math.hypot(lx, ly); return d <= w*.42 && d >= w*.27 && !(lx > w*.08 && ly < h*.18 && ly > -h*.24); }\n      if(shape === 'ring'){ const d=lx*lx + ly*ly; return d <= (w*.42)*(w*.42) && d >= (w*.29)*(w*.29); }\n      if(shape === 'tri'){\n        const x1=0, y1=-h*.42, x2=w*.42, y2=h*.42, x3=-w*.42, y3=h*.42;\n        const d = (y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);\n        const a = ((y2-y3)*(lx-x3)+(x3-x2)*(ly-y3))/d;\n        const b = ((y3-y1)*(lx-x3)+(x1-x3)*(ly-y3))/d;\n        const g = 1 - a - b;\n        return a >= .05 && b >= .05 && g >= .05;\n      }\n      if(shape === 'l') return (lx >= -w*.42 && lx <= -w*.12 && ly >= -h*.42 && ly <= h*.42) || (lx >= -w*.42 && lx <= w*.42 && ly >= h*.12 && ly <= h*.42);\n      if(shape === 'heart'){\n        const nx = lx / (w*.42), ny = (ly + h*.05) / (h*.43);\n        return Math.pow(nx*nx + ny*ny - 1, 3) - nx*nx * Math.pow(ny, 3) <= .16 && ly <= h*.32;\n      }\n      if(shape === 'flower'){\n        if(lx*lx + ly*ly <= (w*.17)*(w*.17)) return true;\n        for(let i=0;i<6;i++){\n          const r=rotatePoint(lx, ly, -i * Math.PI / 3), dx=r.x, dy=r.y + h*.22;\n          if((dx*dx)/(w*.13*w*.13) + (dy*dy)/(h*.23*h*.23) <= 1) return true;\n        }\n        return false;\n      }\n      return Math.abs(lx) <= w*.42 && Math.abs(ly) <= h*.42;\n    }\n    function fitHoleCount(rand, shape, holes, count, w, h){\n      const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);\n      const minTarget = Math.max(42, Math.min(w, h) * .34);\n      const candidates = holes.filter(pt => localHoleInside(shape, pt[0], pt[1], w, h));\n      for(let i=0;i<36;i++){\n        const a = i / 36 * Math.PI * 2 + rnd(rand, -.18, .18);\n        const pt = [Math.cos(a) * w * rnd(rand, .18, .36), Math.sin(a) * h * rnd(rand, .18, .36)];\n        if(localHoleInside(shape, pt[0], pt[1], w, h)) candidates.push(pt);\n      }\n      for(let i=0;i<80 && candidates.length < count;i++){\n        const pt = [rnd(rand, -w*.4, w*.4), rnd(rand, -h*.4, h*.4)];\n        if(localHoleInside(shape, pt[0], pt[1], w, h)) candidates.push(pt);\n      }\n      if(!candidates.length) candidates.push([0, 0]);\n      let best = candidates[0] || [0, 0];\n      candidates.forEach(pt => { if(Math.hypot(pt[0], pt[1]) > Math.hypot(best[0], best[1])) best = pt; });\n      const out = [best];\n      while(out.length < count && candidates.length){\n        let chosen = null, chosenScore = -1;\n        candidates.forEach(pt => {\n          if(out.some(existing => existing === pt)) return;\n          const nearest = Math.min(...out.map(existing => dist(existing, pt)));\n          const edgeBonus = Math.hypot(pt[0] / Math.max(1, w), pt[1] / Math.max(1, h)) * 18;\n          const score = nearest + edgeBonus;\n          if(nearest >= minTarget * .82 && score > chosenScore){ chosen = pt; chosenScore = score; }\n        });\n        if(!chosen){\n          candidates.forEach(pt => {\n            if(out.some(existing => existing === pt)) return;\n            const nearest = Math.min(...out.map(existing => dist(existing, pt)));\n            if(nearest > chosenScore){ chosen = pt; chosenScore = nearest; }\n          });\n        }\n        if(!chosen) break;\n        out.push(chosen);\n      }\n      return out.slice(0, count);\n    }\n    const makeLevel = () => {\n      const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;\n      const rand = rngFromSeed(seed);\n      const panelCount = (endless ? 28 : 42) + Math.floor(rand() * (endless ? 5 : 6));\n      const panels = [];\n      const layout = Math.floor(rand() * 4);\n      function template(i){\n        const col = i % 5, row = Math.floor(i / 5) % 7;\n        const ring = i / panelCount * Math.PI * 2;\n        if(layout === 0) return { x:38 + col * 86 + rnd(rand,-18,18), y:46 + row * 118 + rnd(rand,-20,20), a:(i % 2 ? .58 : -.58) + rnd(rand,-.28,.28), shape:i % 6 === 0 ? 'l' : (i % 4 === 0 ? 'circle' : pick(rand, shapes)) };\n        if(layout === 1) return { x:36 + (i % 6) * 70 + rnd(rand,-18,18), y:52 + Math.floor(i / 6) * 124 + (i % 2 ? 24 : -8) + rnd(rand,-16,16), a:(i % 2 ? 1 : -1) * rnd(rand,.16,.62), shape:i % 4 === 0 ? 'wing' : (i % 5 === 0 ? 'capsule' : pick(rand, shapes)) };\n        if(layout === 2){\n          const slots = [[52,58],[210,54],[366,62],[56,190],[188,174],[342,188],[68,324],[214,316],[360,328],[52,462],[204,456],[366,464]];\n          const s = slots[i % slots.length];\n          return { x:s[0] + rnd(rand,-24,24), y:s[1] + rnd(rand,-20,20) + Math.floor(i / slots.length) * 20, a:(i % 2 ? .82 : -.82) + rnd(rand,-.22,.22), shape:i % 6 === 0 ? 'l' : (i % 3 === 0 ? 'square' : pick(rand, shapes)) };\n        }\n        return { x:210 + Math.cos(ring) * (116 + (i % 4) * 28) + rnd(rand,-14,14), y:268 + Math.sin(ring) * (176 + (i % 3) * 28) + rnd(rand,-14,14), a:ring + rnd(rand,-.42,.42), shape:i % 7 === 0 ? 'heart' : pick(rand, shapes) };\n      }\n      const templates = Array.from({ length:panelCount }, (_, i) => template(i));\n      const fixedTwoScrewShapes = ['flower','star','heart'];\n      const screwCounts = templates.map(t => fixedTwoScrewShapes.includes(t.shape) ? 2 : 2 + Math.floor(rand() * 3));\n      let screwTotal = screwCounts.reduce((sum, n) => sum + n, 0);\n      while(screwTotal % 3){\n        if(screwTotal % 3 === 1){\n          const idx = screwCounts.findIndex((n, i) => n > 2 && !fixedTwoScrewShapes.includes(templates[i].shape));\n          if(idx >= 0){ screwCounts[idx]--; screwTotal--; }\n          else { const addIdx = screwCounts.findIndex((n, i) => n < 4 && !fixedTwoScrewShapes.includes(templates[i].shape)); if(addIdx >= 0){ screwCounts[addIdx]++; screwTotal++; } else break; }\n        } else {\n          const idx = screwCounts.findIndex((n, i) => n < 4 && !fixedTwoScrewShapes.includes(templates[i].shape));\n          if(idx >= 0){ screwCounts[idx]++; screwTotal++; }\n          else { const dropIdx = screwCounts.findIndex((n, i) => n > 2 && !fixedTwoScrewShapes.includes(templates[i].shape)); if(dropIdx >= 0){ screwCounts[dropIdx]--; screwTotal--; } else break; }\n        }\n      }\n      const boxCount = Math.max(3, screwTotal / 3);\n      const topColors = [];\n      for(let i=0;i<boxCount;i+=3){\n        const batch = shuffle(rand, colors).slice(0, Math.min(3, boxCount - i)).map(col => col.id);\n        topColors.push(...batch);\n      }\n      const boxQueue = topColors.slice();\n      const screwColors = shuffle(rand, topColors.flatMap(color => [color, color, color]));\n      let colorOffset = 0;\n      for(let i=0;i<panelCount;i++){\n        const count = screwCounts[i], slice = screwColors.slice(colorOffset, colorOffset + count);\n        if(count >= 3 && slice.every(color => color === slice[0])){\n          const swapAt = screwColors.findIndex((color, idx) => idx >= colorOffset + count && color !== slice[0]);\n          if(swapAt >= 0){ const tmp = screwColors[colorOffset + count - 1]; screwColors[colorOffset + count - 1] = screwColors[swapAt]; screwColors[swapAt] = tmp; }\n        }\n        colorOffset += count;\n      }\n      for(let i=0;i<panelCount;i++){\n        const t = templates[i], shape = t.shape;\n        const w = shape === 'capsule' ? rnd(rand, 150, 222) : shape === 'l' ? rnd(rand, 132, 174) : shape === 'square' ? rnd(rand, 108, 148) : shape === 'wing' ? rnd(rand, 150, 210) : rnd(rand, 104, 158);\n        const h = shape === 'capsule' ? rnd(rand, 48, 66) : shape === 'l' ? rnd(rand, 118, 160) : (shape === 'circle' || shape === 'flower' || shape === 'crescent' ? w : shape === 'wing' ? rnd(rand, 76, 112) : rnd(rand, 86, 132));\n        const a = t.a;\n        const ca = Math.abs(Math.cos(a || 0)), sa = Math.abs(Math.sin(a || 0));\n        const marginX = Math.min(W / 2 - 14, ca * w / 2 + sa * h / 2 + 14);\n        const marginY = Math.min(H / 2 - 14, sa * w / 2 + ca * h / 2 + 14);\n        const x = Math.max(marginX, Math.min(W - marginX, t.x));\n        const y = Math.max(marginY, Math.min(H - marginY, t.y));\n        const count = screwCounts[i];\n        const holes = fitHoleCount(rand, shape, makeLocalHoles(rand, shape, w, h), count, w, h);\n        const offset = screwCounts.slice(0, i).reduce((sum, n) => sum + n, 0);\n        panels.push({\n          id:'p'+i, z:i, shape, x, y, w, h, a, color:panelTints[i % panelTints.length],\n          screws:holes.map((pt, j) => ({ id:'p'+i+'s'+j, lx:pt[0], ly:pt[1], color:screwColors[offset + j] || topColors[(i + j) % topColors.length], gone:false })),\n          vx:0, vy:0, va:0, gone:false, falling:false, hanging:false\n        });\n      }\n      return { seed, panels, boxQueue, boxes:boxQueue.slice(0, 3).map(color => ({ color, fill:0 })), boxIndex:Math.min(3, boxQueue.length) };\n    };\n    const generatedFresh = !(state?.panels && state?.boxQueue);\n    let made = generatedFresh ? makeLevel() : state;\n    let panels = made.panels.map(p => Object.assign({ vx:0, vy:0, va:0, gone:false, falling:false, hanging:false }, p, { screws:(p.screws || []).map(s => Object.assign({}, s)) }));\n    let boxQueue = Array.isArray(made.boxQueue) ? made.boxQueue.slice() : [];\n    let boxes = Array.isArray(made.boxes) ? made.boxes.map(b => Object.assign({}, b)) : boxQueue.slice(0, 3).map(color => ({ color, fill:0 }));\n    let boxIndex = Number.isInteger(made.boxIndex) ? made.boxIndex : boxes.length;\n    let maxBoxes = Math.min(6, Math.max(3, Number(state?.maxBoxes || made.maxBoxes || 3)));\n    let addBoxUses = Math.min(3, Math.max(0, Number(state?.addBoxUses || made.addBoxUses || Math.max(0, maxBoxes - 3))));\n    let tray = Array.isArray(state?.tray) ? state.tray.slice(0, 5) : [];\n    let over=false, seen = state?.seen || {};\n    let details = Object.assign({ removed:0, packed:0, matches:0, fallen:0, maxTray:0, trayFourCount:0, trayFullCount:0, addBoxUses:0, blocked:0, progress:0, completed:false, endlessLayers:1 }, state?.details || {});\n    if(generatedFresh){\n      for(let attempt=0; attempt<6 && currentScrews().filter(h => h.reachable).length < 10; attempt++){\n        made = makeLevel();\n        panels = made.panels.map(p => Object.assign({ vx:0, vy:0, va:0, gone:false, falling:false, hanging:false }, p, { screws:(p.screws || []).map(s => Object.assign({}, s)) }));\n        boxQueue = Array.isArray(made.boxQueue) ? made.boxQueue.slice() : [];\n        boxes = Array.isArray(made.boxes) ? made.boxes.map(b => Object.assign({}, b)) : boxQueue.slice(0, 3).map(color => ({ color, fill:0 }));\n        boxIndex = Number.isInteger(made.boxIndex) ? made.boxIndex : boxes.length;\n      }\n    }\n    drawUI(); draw(); save();\n    function save(){ if(!over) saveProgress('screw', Object.assign({ panels, boxQueue, boxes, boxIndex, maxBoxes, addBoxUses, tray, seen, details }, choiceSavePatch('screw', choice))); }\n    save = registerLegacyGameSave('screw', save);\n    function rotatePoint(x,y,a){ const ca=Math.cos(a||0), sa=Math.sin(a||0); return { x:x*ca-y*sa, y:x*sa+y*ca }; }\n    function localToWorld(p, lx, ly){ const r=rotatePoint(lx, ly, p.a || 0); return { x:p.x + r.x, y:p.y + r.y }; }\n    function worldToLocal(p, x, y){ return rotatePoint(x - p.x, y - p.y, -(p.a || 0)); }\n    function normAngle(a){ while(a > Math.PI) a -= Math.PI * 2; while(a < -Math.PI) a += Math.PI * 2; return a; }\n    function panelVisualExtents(p){\n      const ca = Math.abs(Math.cos(p.a || 0)), sa = Math.abs(Math.sin(p.a || 0));\n      return {\n        x: Math.min(W / 2 - 14, ca * (p.w || 0) / 2 + sa * (p.h || 0) / 2 + 14),\n        y: Math.min(H / 2 - 14, sa * (p.w || 0) / 2 + ca * (p.h || 0) / 2 + 14)\n      };\n    }\n    function clampPanelInsideCanvas(p, allowBottomExit){\n      const e = panelVisualExtents(p);\n      p.x = Math.max(e.x, Math.min(W - e.x, p.x));\n      p.y = allowBottomExit ? Math.max(e.y, p.y) : Math.max(e.y, Math.min(H - e.y, p.y));\n    }\n    function panelContains(p, x, y){\n      const q = worldToLocal(p, x, y), lx=q.x, ly=q.y, w=p.w, h=p.h;\n      if(p.shape === 'circle') return lx*lx + ly*ly <= (w*.5)*(w*.5);\n      if(p.shape === 'capsule') return Math.abs(lx) <= w/2 - h/2 && Math.abs(ly) <= h/2 || Math.hypot(Math.abs(lx) - (w/2 - h/2), ly) <= h/2;\n      if(p.shape === 'square') return Math.abs(lx) <= w/2 && Math.abs(ly) <= h/2;\n      if(p.shape === 'diamond') return Math.abs(lx) / (w/2) + Math.abs(ly) / (h/2) <= 1;\n      if(p.shape === 'wing') return Math.abs(lx) <= w/2 && Math.abs(ly) <= h*.34 && ly > -h*.44 + Math.abs(lx) * .18;\n      if(p.shape === 'crescent'){ const d=Math.hypot(lx, ly); return d <= w*.5 && d >= w*.22 && !(lx > w*.1 && ly < h*.22 && ly > -h*.28); }\n      if(p.shape === 'ring'){ const d=lx*lx + ly*ly; return d <= (w*.5)*(w*.5) && d >= (w*.23)*(w*.23); }\n      if(p.shape === 'tri'){\n        const x1=0, y1=-h/2, x2=w/2, y2=h/2, x3=-w/2, y3=h/2;\n        const d = (y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);\n        const a = ((y2-y3)*(lx-x3)+(x3-x2)*(ly-y3))/d;\n        const b = ((y3-y1)*(lx-x3)+(x1-x3)*(ly-y3))/d;\n        const g = 1 - a - b;\n        return a >= 0 && b >= 0 && g >= 0;\n      }\n      if(p.shape === 'l') return (lx >= -w/2 && lx <= -w*.08 && ly >= -h/2 && ly <= h/2) || (lx >= -w/2 && lx <= w/2 && ly >= h*.08 && ly <= h/2);\n      if(p.shape === 'heart'){\n        const nx = lx / (w*.46), ny = (ly + h*.05) / (h*.48);\n        return Math.pow(nx*nx + ny*ny - 1, 3) - nx*nx * Math.pow(ny, 3) <= .35 && ly <= h*.38;\n      }\n      if(p.shape === 'flower'){\n        if(lx*lx + ly*ly <= (w*.2)*(w*.2)) return true;\n        for(let i=0;i<6;i++){\n          const r=rotatePoint(lx, ly, -i * Math.PI / 3), dx=r.x, dy=r.y + h*.22;\n          if((dx*dx)/(w*.17*w*.17) + (dy*dy)/(h*.28*h*.28) <= 1) return true;\n        }\n        return false;\n      }\n      return Math.abs(lx) <= w/2 && Math.abs(ly) <= h/2;\n    }\n    function liveAnchors(p){ return (p.screws || []).filter(s => !s.gone); }\n    function screwWorld(p, s){ return s.anchor ? { x:s.anchor.x, y:s.anchor.y } : localToWorld(p, s.lx, s.ly); }\n    function panelCoversScrew(panel, pt){\n      const r = 10;\n      return [[0,0],[-r,0],[r,0],[0,-r],[0,r],[-r*.65,-r*.65],[r*.65,-r*.65],[-r*.65,r*.65],[r*.65,r*.65]]\n        .some(d => panelContains(panel, pt.x + d[0], pt.y + d[1]));\n    }\n    function isScrewReachable(p, s){\n      if(p.gone || p.falling || s.gone) return false;\n      const pt = screwWorld(p, s);\n      return !panels.some(o => o !== p && !o.gone && o.z > p.z && panelCoversScrew(o, pt));\n    }\n    function currentScrews(){\n      const hits = [];\n      panels.forEach(p => (p.screws || []).forEach(s => { if(!s.gone) hits.push({ p, s, pt:screwWorld(p, s), reachable:isScrewReachable(p, s) }); }));\n      return hits.sort((a,b) => a.p.z - b.p.z);\n    }\n    function blockingFrontScrewForPanel(p, oldX, oldY){\n      for(const o of panels){\n        if(o === p || o.gone || o.z <= p.z) continue;\n        for(const s of (o.screws || [])){\n          if(s.gone) continue;\n          const pt = screwWorld(o, s);\n          if(!panelContains(p, pt.x, pt.y)) continue;\n          if(Number.isFinite(oldX) && Number.isFinite(oldY)){\n            const px = p.x, py = p.y;\n            p.x = oldX; p.y = oldY;\n            const alreadyCovered = panelContains(p, pt.x, pt.y);\n            p.x = px; p.y = py;\n            if(alreadyCovered) continue;\n          }\n          return { p:o, s, pt };\n        }\n      }\n      return null;\n    }\n    function refillBoxes(){\n      while(boxes.length < maxBoxes && boxIndex < boxQueue.length) boxes.push({ color:boxQueue[boxIndex++], fill:0 });\n      let moved = false;\n      for(let i=0;i<tray.length;i++) if(boxes.some(b => b.color === tray[i] && b.fill < 3)){ moved = true; break; }\n      return moved;\n    }\n    function acceptBox(color){\n      return boxes.find(b => b.color === color && b.fill < 3);\n    }\n    function addToBox(color){\n      const b = acceptBox(color);\n      if(!b) return false;\n      b.fill++;\n      if(b.fill >= 3){\n        const idx = boxes.indexOf(b);\n        if(idx >= 0) boxes.splice(idx, 1);\n        details.packed += 3;\n        details.matches = (details.matches || 0) + 1;\n        if(Math.random() < .3) speak('screw','match');\n        if(refillBoxes()) setTimeout(() => { if(!over){ drainTray(); drawUI(); save(); } }, 0);\n      }\n      return true;\n    }\n    function drainTray(){\n      let moved = true;\n      while(moved){\n        moved = false;\n        for(let i=0;i<tray.length;i++){\n          if(acceptBox(tray[i])){\n            const color = tray.splice(i, 1)[0];\n            addToBox(color);\n            moved = true;\n            break;\n          }\n        }\n      }\n    }\n    function updatePanelState(p){\n      if(p.gone || p.falling) return;\n      if(p.stuck){\n        if(blockingFrontScrewForPanel(p)){ p.vx = 0; p.vy = 0; p.va = 0; p.hanging = false; return; }\n        p.stuck = false;\n      }\n      const anchors = liveAnchors(p);\n      if(!anchors.length){\n        p.falling = true; p.stuck = false; p.hanging = false; p.vy = Math.max(1.8, p.vy || 0); p.vx = 0; p.va = 0;\n      } else if(anchors.length === 1){\n        const a = anchors[0], pt = a.anchor || screwWorld(p, a);\n        a.anchor = { x:pt.x, y:pt.y };\n        if(p.pivot !== a.id){ p.hangTicks = 0; p.hangSettled = false; }\n        p.hanging = true; p.pivot = a.id; p.va = p.va || ((p.x < pt.x) ? -.015 : .015);\n      } else {\n        p.hanging = false;\n      }\n    }\n    function removeScrew(hit){\n      const color = hit.s.color;\n      const wasFull = tray.length >= 5;\n      hit.s.gone = true;\n      details.removed++;\n      details.maxTray = Math.max(details.maxTray || 0, tray.length);\n      if(acceptBox(color)) addToBox(color);\n      else {\n        if(wasFull){ fail(); return; }\n        tray.push(color);\n      }\n      panels.forEach(updatePanelState);\n      drainTray();\n      details.maxTray = Math.max(details.maxTray || 0, tray.length);\n      if(tray.length >= 5 && !wasFull){\n        details.trayFullCount = (details.trayFullCount || 0) + 1;\n        details.trayFourCount = details.trayFullCount;\n        speak('screw','tray_4');\n      }\n      if(!seen.first){ seen.first=1; }\n      drawUI(); draw(); save(); scheduleScrewStep();\n    }\n    function clickAt(x,y){\n      if(gamePaused||over) return;\n      const mobileTouch = isMobileHost() || (getHostWindow().innerWidth || 800) <= 768;\n      const hitRadius = mobileTouch ? 28 : 15;\n      const blockedRadius = mobileTouch ? 30 : 15;\n      const hit = currentScrews().reverse().find(h => h.reachable && Math.hypot(h.pt.x-x,h.pt.y-y) <= hitRadius);\n      if(hit) removeScrew(hit);\n      else {\n        if(currentScrews().some(h => !h.reachable && Math.hypot(h.pt.x-x,h.pt.y-y) <= blockedRadius)) details.blocked++;\n        draw();\n      }\n    }\n    function handleCanvasClientPoint(clientX, clientY){\n      const r=c.getBoundingClientRect();\n      clickAt((clientX-r.left) * W / r.width, (clientY-r.top) * H / r.height);\n    }\n    c.onpointerdown = e => {\n      e.preventDefault();\n      handleCanvasClientPoint(e.clientX, e.clientY);\n    };\n    c.onclick = e => {\n      if(getHostWindow().PointerEvent) return;\n      handleCanvasClientPoint(e.clientX, e.clientY);\n    };\n\t    function fail(){\n\t      over=true;\n\t      details.completed = false; details.progress = progressPct(); details.addBoxUses = addBoxUses;\n\t      speak('screw','gameover');\n\t      if(endless){\n\t        const boxCount = 3 + Math.max(0, Math.min(3, addBoxUses || 0));\n\t        const multipliers = { 3:2.2, 4:1.75, 5:1.35, 6:1.05 };\n\t        const multiplier = multipliers[boxCount] || 1.05;\n\t        const baseScore = Math.max(0, (details.matches || 0) * 120);\n\t        const score = Math.round(baseScore * multiplier);\n\t        details.endlessBoxCount = boxCount;\n\t        details.endlessBaseScore = baseScore;\n\t        details.endlessScoreMultiplier = multiplier;\n\t        setScore('screw', score);\n\t        showGameOver('screw','游戏结束','本局分数：'+score+'分，基础分'+baseScore+'，盒子'+boxCount+'个，倍率×'+multiplier+'，托盘已满', null, { completed:false, endless:true, progress:details.progress, addBoxUses, details:Object.assign({}, details, { completed:false, endless:true, endlessBoxCount:boxCount, endlessBaseScore:baseScore, endlessScoreMultiplier:multiplier }) });\n\t      } else {\n\t        showGameOver('screw','游戏结束','本局分数：0分，托盘已满', null, { completed:false, progress:details.progress, addBoxUses, details });\n\t      }\n\t    }\n    function finish(){\n      over=true;\n      details.completed = true; details.progress = 100; details.addBoxUses = addBoxUses;\n      const score = Math.max(800, 5200 - Math.round(currentGameDurationMs()/1000)*7 - details.maxTray*90 - addBoxUses * 650);\n      setScore('screw', score);\n      showGameOver('screw','拧螺丝完成','本局分数：'+score+'分，打包'+details.packed+'颗螺丝' + (addBoxUses ? '，增加盒子扣分' : ''), null, { completed:true, score, progress:100, addBoxUses, details:Object.assign({}, details, { addBoxUses }) });\n    }\n    function livePanelCount(){\n      return panels.filter(p => !p.gone).length;\n    }\n    function liveScrewCount(){\n      return currentScrews().length;\n    }\n    function extendEndless(){\n      const next = makeLevel();\n      const active = panels.filter(p => !p.gone);\n      const zLift = next.panels.length + 1;\n      const layer = details.endlessLayers || 1;\n      const nextPanels = next.panels.map((p, i) => Object.assign(\n        { vx:0, vy:0, va:0, gone:false, falling:false, hanging:false },\n        p,\n        {\n          id:'e' + layer + '_' + (p.id || i),\n          z:i,\n          screws:(p.screws || []).map((s, j) => Object.assign({}, s, { id:'e' + layer + '_' + (s.id || (i + 's' + j)) }))\n        }\n      ));\n      panels = nextPanels.concat(active.map(p => Object.assign({}, p, { z:(Number(p.z) || 0) + zLift })));\n      boxQueue = boxQueue.concat(next.boxQueue || []);\n      seen.progress50 = 0;\n      seen.progress80 = 0;\n      details.endlessLayers = (details.endlessLayers || 1) + 1;\n      refillBoxes();\n      drainTray();\n      drawUI();\n      draw();\n      save();\n    }\n    function maybeExtendEndless(){\n      if(!endless || over) return;\n      if(liveScrewCount() <= 24 || livePanelCount() <= 8) extendEndless();\n    }\n    function step(){\n      if(over || gamePaused) return;\n      const activeBefore = panels.some(p => !p.gone && (p.falling || (!p.stuck && liveAnchors(p).length === 1 && !p.hangSettled)));\n      if(!activeBefore) return;\n      panels.forEach(p => {\n        if(p.gone) return;\n        const anchors = liveAnchors(p);\n        if(p.stuck){\n          if(blockingFrontScrewForPanel(p)){ p.vx = 0; p.vy = 0; p.va = 0; return; }\n          p.stuck = false;\n          if(!anchors.length){ p.falling = true; p.hanging = false; p.vy = Math.max(1.8, p.vy || 0); p.vx = 0; p.va = 0; }\n        }\n        if(p.falling){\n          const oldX = p.x, oldY = p.y;\n          const noScrewDrop = anchors.length === 0;\n          p.vy = Math.min(noScrewDrop ? 15 : 11.5, (p.vy || 0) + (noScrewDrop ? .72 : .48));\n          p.vx = noScrewDrop ? 0 : (p.vx || 0) * .992;\n          p.y += p.vy; p.x += p.vx || 0;\n          clampPanelInsideCanvas(p, true);\n          const blocker = blockingFrontScrewForPanel(p, oldX, oldY);\n          if(blocker){\n            p.x = oldX; p.y = oldY; p.vx = 0; p.vy = 0; p.va = 0; p.falling = false; p.hanging = false; p.stuck = true; return;\n          }\n          if(!noScrewDrop) panels.forEach(o => {\n            if(o === p || o.gone || o.falling) return;\n            const hitW = (p.w + o.w) * .32, hitH = (p.h + o.h) * .32;\n            const dx = p.x - o.x, dy = p.y - o.y;\n            const overlapX = hitW - Math.abs(dx), overlapY = hitH - Math.abs(dy);\n            if(overlapX > 0 && overlapY > 0){\n              const side = dx < 0 ? -1 : 1;\n              if(overlapX < overlapY){\n                p.x += side * (overlapX + .8);\n                clampPanelInsideCanvas(p, true);\n                p.vx = side * Math.max(1.18, Math.abs(p.vx || 0) * .82);\n              } else {\n                p.y += (dy < 0 ? -1 : 1) * (overlapY + .8);\n                clampPanelInsideCanvas(p, true);\n                p.vy = dy < 0 ? Math.max(.85, p.vy * .26) : Math.max(1.7, p.vy * .62);\n                p.vx += side * .52;\n              }\n            }\n          });\n          const ext = panelVisualExtents(p);\n          if((noScrewDrop && p.y - ext.y > H + 20) || p.y > H + 120){ p.gone=true; details.fallen++; }\n        } else if(!p.stuck && anchors.length === 1){\n          const s = anchors[0], pivot = s.anchor || screwWorld(p, s);\n          const target = Math.PI / 2 - Math.atan2(-s.ly, -s.lx);\n          const delta = normAngle((p.a || 0) - target);\n          p.hangTicks = (p.hangTicks || 0) + 1;\n          if(p.hangSettled || (p.hangTicks > 18 && Math.abs(delta) < .018 && Math.abs(p.va || 0) < .012) || (p.hangTicks > 105 && Math.abs(p.va || 0) < .04)){\n            p.a = target; p.va = 0; p.hangSettled = true;\n          } else {\n            p.va = ((p.va || 0) - delta * .018) * .88;\n            p.a += p.va;\n          }\n          const local = rotatePoint(s.lx, s.ly, p.a || 0);\n          p.x = pivot.x - local.x; p.y = pivot.y - local.y;\n        }\n      });\n      if(panels.every(p => p.gone)) { if(endless) extendEndless(); else finish(); return; }\n      maybeExtendEndless();\n      drawUI(); draw();\n      const activeAfter = panels.some(p => !p.gone && (p.falling || (!p.stuck && liveAnchors(p).length === 1 && !p.hangSettled)));\n      if(!activeAfter) save();\n    }\n    function screwPhysicsActive(){\n      return panels.some(p => !p.gone && (p.falling || (!p.stuck && liveAnchors(p).length === 1 && !p.hangSettled)));\n    }\n    function scheduleScrewStep(){\n      if(screwTimer || over || gamePaused || !save.isActive() || !screwPhysicsActive()) return;\n      screwTimer = setTimeout(() => {\n        screwTimer = null;\n        step();\n        scheduleScrewStep();\n      }, 33);\n    }\n    save.setLifecycle?.({\n      pause(){ if(screwTimer){ clearTimeout(screwTimer); screwTimer=null; } },\n      resume(){ scheduleScrewStep(); }\n    });\n    scheduleScrewStep();\n    function progressPct(){ return Math.round(panels.filter(p=>p.gone).length / panels.length * 100); }\n    function drawUI(){\n      const pct = progressPct();\n      details.progress = pct;\n      if(!endless && pct >= 50 && !seen.progress50){ seen.progress50 = 1; speak('screw','progress_50'); }\n      if(!endless && pct >= 80 && !seen.progress80){ seen.progress80 = 1; speak('screw','progress_80'); }\n      const progressWrap = qs('.wb-screw-progress', box);\n      if(progressWrap) progressWrap.classList.toggle('wb-endless-counter', endless);\n      const fillEl = qs('#wb-screw-progress-fill', box);\n      if (fillEl) fillEl.style.width = endless ? '0%' : (pct + '%');\n      const textEl = qs('#wb-screw-progress-text', box);\n      if (textEl) textEl.textContent = endless ? ('收纳盒子 ' + (details.matches || 0) + ' 个') : ('进度 ' + pct + '%');\n      patchElementHTML(qs('#wb-screw-boxes', box), boxes.map((b,i) => {\n        const col = colorById(b.color);\n        return '<div class=\"wb-screw-box'+(i===0?' active':'')+'\" style=\"--c:'+col.hex+'\">' + [0,1,2].map(n => '<span class=\"wb-screw-box-hole\">' + (n < b.fill ? '<i style=\"background:'+col.hex+'\"></i>' : '') + '</span>').join('') + '</div>';\n      }).join(''));\n      patchElementHTML(qs('#wb-screw-tray', box), Array.from({length:5},(_,i)=>'<div class=\"wb-screw-slot\">' + (tray[i] ? '<span style=\"background:'+colorById(tray[i]).hex+'\"></span>' : '') + '</div>').join(''));\n      const addBtn = qs('#wb-screw-addbox', box), left = Math.max(0, 3 - addBoxUses);\n      if(addBtn){\n        addBtn.disabled = left <= 0 || boxes.length >= 6 || boxIndex >= boxQueue.length;\n        addBtn.classList.toggle('disabled', addBtn.disabled);\n      }\n      const leftEl = qs('#wb-screw-addbox-left', box);\n      if(leftEl) leftEl.textContent = left;\n    }\n    const addBoxBtn = qs('#wb-screw-addbox', box);\n    if(addBoxBtn) addBoxBtn.onclick = () => {\n      if(gamePaused || over || addBoxUses >= 3 || maxBoxes >= 6) return;\n      maxBoxes++;\n      addBoxUses++;\n      details.addBoxUses = addBoxUses;\n      speak('screw','add_box');\n      refillBoxes();\n      drainTray();\n      drawUI(); save();\n    };\n    function drawPanel(p){\n      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.a || 0); ctx.fillStyle=p.color; ctx.strokeStyle='rgba(255,255,255,.96)'; ctx.lineWidth=7; ctx.lineJoin='round'; ctx.lineCap='round';\n      if(p.shape==='tri'){ ctx.beginPath(); ctx.moveTo(0,-p.h/2); ctx.lineTo(p.w/2,p.h/2); ctx.lineTo(-p.w/2,p.h/2); ctx.closePath(); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='l'){ ctx.beginPath(); ctx.moveTo(-p.w/2,-p.h/2); ctx.lineTo(-p.w*.08,-p.h/2); ctx.lineTo(-p.w*.08,p.h*.08); ctx.lineTo(p.w/2,p.h*.08); ctx.lineTo(p.w/2,p.h/2); ctx.lineTo(-p.w/2,p.h/2); ctx.closePath(); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='capsule'){ ctx.beginPath(); ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,p.h/2); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='square'){ ctx.beginPath(); ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,10); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='diamond'){ ctx.beginPath(); ctx.moveTo(0,-p.h/2); ctx.lineTo(p.w/2,0); ctx.lineTo(0,p.h/2); ctx.lineTo(-p.w/2,0); ctx.closePath(); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='wing'){ ctx.beginPath(); ctx.moveTo(-p.w/2,p.h*.2); ctx.bezierCurveTo(-p.w*.42,-p.h*.5,-p.w*.1,-p.h*.18,0,-p.h*.1); ctx.bezierCurveTo(p.w*.18,-p.h*.48,p.w*.5,-p.h*.28,p.w/2,p.h*.14); ctx.bezierCurveTo(p.w*.18,p.h*.34,-p.w*.18,p.h*.36,-p.w/2,p.h*.2); ctx.closePath(); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='crescent'){ ctx.beginPath(); ctx.arc(0,0,p.w/2,.18*Math.PI,1.82*Math.PI); ctx.bezierCurveTo(p.w*.04,p.h*.12,p.w*.05,-p.h*.18,p.w*.38,-p.h*.31); ctx.bezierCurveTo(p.w*.08,-p.h*.02,p.w*.08,p.h*.14,p.w*.36,p.h*.32); ctx.closePath(); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='ring'){ ctx.beginPath(); ctx.arc(0,0,p.w/2,0,Math.PI*2); ctx.arc(0,0,p.w/4,0,Math.PI*2,true); ctx.fill('evenodd'); ctx.beginPath(); ctx.arc(0,0,p.w/2,0,Math.PI*2); ctx.stroke(); }\n      else if(p.shape==='heart'){ ctx.beginPath(); ctx.moveTo(0,p.h*.35); ctx.bezierCurveTo(-p.w*.52,0,-p.w*.36,-p.h*.46,0,-p.h*.18); ctx.bezierCurveTo(p.w*.36,-p.h*.46,p.w*.52,0,0,p.h*.35); ctx.fill(); ctx.stroke(); }\n      else if(p.shape==='flower'){\n        for(let i=0;i<6;i++){ ctx.save(); ctx.rotate(i * Math.PI / 3); ctx.beginPath(); ctx.ellipse(0,-p.h*.22,p.w*.16,p.h*.28,0,0,Math.PI*2); ctx.stroke(); ctx.restore(); }\n        for(let i=0;i<6;i++){ ctx.save(); ctx.rotate(i * Math.PI / 3); ctx.beginPath(); ctx.ellipse(0,-p.h*.22,p.w*.16,p.h*.28,0,0,Math.PI*2); ctx.fill(); ctx.restore(); }\n        ctx.beginPath(); ctx.arc(0,0,p.w*.18,0,Math.PI*2); ctx.fill();\n      }\n      else { ctx.beginPath(); ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,12); ctx.fill(); ctx.stroke(); }\n      ctx.restore();\n    }\n    function drawScrew(pt, colorId, reachable){\n      const col=colorById(colorId).hex;\n      ctx.save();\n      ctx.globalAlpha = reachable ? 1 : .52;\n      ctx.fillStyle=col; ctx.strokeStyle=reachable ? 'rgba(20,20,20,.55)' : 'rgba(20,20,20,.34)'; ctx.lineWidth=2;\n      ctx.beginPath(); ctx.arc(pt.x,pt.y,reachable ? 13 : 11,0,Math.PI*2); ctx.fill(); ctx.stroke();\n      const g=ctx.createRadialGradient(pt.x-4,pt.y-5,2,pt.x,pt.y,14);\n      g.addColorStop(0,'rgba(255,255,255,.75)'); g.addColorStop(1,'rgba(0,0,0,.12)');\n      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(pt.x,pt.y,reachable ? 12 : 10,0,Math.PI*2); ctx.fill();\n      ctx.strokeStyle='rgba(255,255,255,.82)'; ctx.lineWidth=2;\n      ctx.beginPath();\n      if(colorIndex(colorId) % 2){ ctx.moveTo(pt.x-6,pt.y); ctx.lineTo(pt.x+6,pt.y); }\n      else { ctx.moveTo(pt.x-5,pt.y); ctx.lineTo(pt.x+5,pt.y); ctx.moveTo(pt.x,pt.y-5); ctx.lineTo(pt.x,pt.y+5); }\n      ctx.stroke();\n      if(reachable){ ctx.strokeStyle='rgba(255,255,255,.45)'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(pt.x,pt.y,15,0,Math.PI*2); ctx.stroke(); }\n      ctx.restore();\n    }\n    function draw(){\n      const bg=ctx.createLinearGradient(0,0,0,H); bg.addColorStop(0,'#c9ebff'); bg.addColorStop(.55,'#a9d7f5'); bg.addColorStop(1,'#bfe4ff'); ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);\n      ctx.save();\n      ctx.globalAlpha=.18; ctx.fillStyle='#ffffff';\n      ctx.beginPath(); ctx.moveTo(220,20); ctx.lineTo(380,90); ctx.lineTo(292,150); ctx.closePath(); ctx.fill();\n      ctx.beginPath(); ctx.moveTo(110,270); ctx.lineTo(230,330); ctx.lineTo(120,380); ctx.closePath(); ctx.fill();\n      ctx.restore();\n      const activePanels = panels.filter(p=>!p.gone).sort((a,b)=>a.z-b.z);\n      activePanels.forEach(p => {\n        drawPanel(p);\n        (p.screws || []).filter(s=>!s.gone).forEach(s => drawScrew(screwWorld(p, s), s.color, isScrewReachable(p, s)));\n      });\n      activePanels.forEach(p => {\n        (p.screws || []).filter(s=>!s.gone && isScrewReachable(p, s)).forEach(s => drawScrew(screwWorld(p, s), s.color, true));\n      });\n    }\n  }\nwindow.__origScrew = startScrew;\n})();\n(function(){\n  var st = null; try { st = JSON.parse(localStorage.getItem('wb_screw_state') || 'null'); } catch(e) { st = null; }\n  window.__origScrew(st && st.panels && st.boxQueue ? st : undefined);\n\n  /* 把原版挤在一行里的“收纳盒子 / 等待区 / 增加盒子”拆成上下两行 */\n  (function(){\n    var top = document.querySelector('.wb-screw-top');\n    var boxes = document.querySelector('#wb-screw-boxes');\n    var prog = document.querySelector('.wb-screw-progress');\n    var tray = document.querySelector('#wb-screw-tray');\n    var add = document.querySelector('#wb-screw-addbox');\n    if (!top || !boxes || !prog || !tray || !add) return;\n    var row1 = document.createElement('div'); row1.className = 'wb-row wb-row-1';\n    var row2 = document.createElement('div'); row2.className = 'wb-row wb-row-2';\n    var label = document.createElement('div'); label.className = 'wb-row-label'; label.textContent = '等待区';\n    top.innerHTML = '';\n    var scoreEl = document.createElement('div');\n    scoreEl.id = 'wb-score';\n    scoreEl.className = 'wb-score';\n    scoreEl.textContent = '分数 0';\n    var row3 = document.createElement('div'); row3.className = 'wb-row wb-row-3';\n    row1.appendChild(boxes);\n    row2.appendChild(label);\n    row2.appendChild(tray);\n    row2.appendChild(add);\n    row3.appendChild(scoreEl);\n    top.appendChild(row1);\n    top.appendChild(row2);\n    top.appendChild(row3);\n  })();\n\n})();\n</script></body></html>";

    /* 拧螺丝：画布、出题、判定、配色全部直接跑原版仓库（gloria-yin/USER_HOUSE）
       的 startScrew，用一次性 iframe 隔离，样式不会被本站污染，也不会污染别人 */
    function createGameScrew(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-screw">
                <div class="mgc-screw-frame" data-role="frame"></div>
            </div>`;

        const frame = view.querySelector('[data-role="frame"]');
        let iframe = null;

        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'mgc-screw-reset';
        reset.innerHTML = '⟳';
        reset.title = '重玩';
        reset.addEventListener('click', () => {
            try { localStorage.removeItem('wb_screw_state'); } catch (e) { /* ignore */ }
            mount();
        });
        frame.appendChild(reset);

        function layout() {
            /* 原版画布是 420×560，顶部自己的工具栏约 56，这里让 iframe 正好是
               这个比例，画布就不会上下留蓝边 */
            const w = frame.clientWidth || 340;
            const cap = Math.max(320, Math.min(880, (window.innerHeight || 800) * 0.88));
            let topH = 104;
            try {
                const d = iframe && iframe.contentDocument;
                const t = d && d.querySelector('.wb-screw-top');
                if (t) topH = t.getBoundingClientRect().height + 6;
            } catch (e) { /* 跨域或未就绪 */ }
            const h = Math.round(w * (560 / 420) + topH);
            frame.style.height = Math.round(Math.min(h, cap)) + 'px';
        }

        function mount() {
            layout();
            window.requestAnimationFrame ? requestAnimationFrame(layout) : setTimeout(layout, 0);
            frame.querySelectorAll('iframe').forEach((n) => n.remove());
            iframe = document.createElement('iframe');
            iframe.className = 'mgc-screw-iframe';
            iframe.setAttribute('scrolling', 'no');
            iframe.setAttribute('frameborder', '0');
            iframe.setAttribute('title', '拧螺丝');
            iframe.srcdoc = SCREW_ORIG_SRC;
            iframe.addEventListener('load', () => { layout(); setTimeout(layout, 60); });
            frame.appendChild(iframe);
        }

        mount();

        if (window.__MGC_DEBUG) {
            window.__screw = {
                info: () => ({
                    ready: !!iframe,
                    doc: iframe && iframe.contentDocument ? 'ok' : 'no',
                }),
                reload: mount,
            };
        }

        return {
            activate() { layout(); },
            deactivate() { },
            onKey() { return false; },
        };
    }


    /* ----------------------------------------------------------- 泡泡龙 */

    function createGameBubble(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-bubble">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>最高</span><b data-role="best">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">重新开始</button>
                </div>
                <div class="mgc-canvas-wrap mgc-bubble-wrap" data-role="wrap">
                    <canvas data-role="canvas"></canvas>
                    <div class="mgc-msg mgc-show" data-role="msg">按住瞄准，松手发射</div>
                </div>
            </div>`;

        const COLORS = ['#ef6461', '#f0a83c', '#4ba3e3', '#66c08a', '#a884d8'];
        const COLS = 10;
        const ROWS = 12;

        const wrap = view.querySelector('[data-role="wrap"]');
        const canvas = view.querySelector('[data-role="canvas"]');
        const ctx = canvas.getContext('2d');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const bestEl = view.querySelector('[data-role="best"]');

        let W = 340;
        let H = 520;
        let r = 17;
        let rows = [];
        let shot = null;
        let curColor = 0;
        let nextColor = 0;
        let aim = -Math.PI / 2;
        let aiming = false;
        let score = 0;
        let best = Math.max(0, Number(LS.get('bubbleBest', 0)) || 0);
        let raf = 0;
        let last = 0;
        let over = false;
        let shots = 0;
        let falling = [];
        let aimPts = [];
        let aimDirty = true;

        bestEl.textContent = String(best);

        function resize() {
            if (!view.classList.contains('mgc-active')) return;
            W = Math.max(240, Math.min(420, wrap.clientWidth || 320));
            r = Math.floor(W / (COLS * 2));
            H = Math.max(380, Math.min(760, Math.round(window.innerHeight * 0.7)));
            const dpr = window.devicePixelRatio || 1;
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
            canvas.width = Math.floor(W * dpr);
            canvas.height = Math.floor(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function rowLen(row) { return row % 2 === 0 ? COLS : COLS - 1; }
        function cx(row, col) { return r + col * 2 * r + (row % 2 ? r : 0); }
        function cy(row) { return r + row * r * 1.74; }

        function neighbors(row, col) {
            const out = row % 2 === 0
                ? [[row, col - 1], [row, col + 1], [row - 1, col - 1], [row - 1, col], [row + 1, col - 1], [row + 1, col]]
                : [[row, col - 1], [row, col + 1], [row - 1, col], [row - 1, col + 1], [row + 1, col], [row + 1, col + 1]];
            return out.filter(([y, x]) => y >= 0 && y < ROWS && x >= 0 && x < rowLen(y));
        }

        function newRow(fill) {
            const line = [];
            for (let col = 0; col < COLS; col += 1) line.push(fill ? randInt(COLORS.length) : -1);
            return line;
        }

        function build() {
            rows = [];
            for (let row = 0; row < ROWS; row += 1) {
                const line = [];
                for (let col = 0; col < rowLen(row); col += 1) line.push(row < 5 ? randInt(COLORS.length) : -1);
                rows.push(line);
            }
            shot = null;
            aiming = false;
            falling = [];
            aimDirty = true;
            over = false;
            score = 0;
            shots = 0;
            curColor = randInt(COLORS.length);
            nextColor = randInt(COLORS.length);
            scoreEl.textContent = '0';
            msgEl.classList.remove('mgc-show');
        }

        function flood(row, col, color) {
            const seen = new Set();
            const stack = [[row, col]];
            const out = [];
            while (stack.length) {
                const [y, x] = stack.pop();
                if (y < 0 || y >= ROWS || x < 0 || x >= rowLen(y)) continue;
                if (rows[y][x] !== color) continue;
                const key = y * 20 + x;
                if (seen.has(key)) continue;
                seen.add(key);
                out.push([y, x]);
                neighbors(y, x).forEach((nb) => stack.push(nb));
            }
            return out;
        }

        if (typeof window !== 'undefined' && window.__MGC_DEBUG) {
            window.__bubble = {
                get rows() { return rows; },
                set rows(v) { rows = v; },
                neighbors: (y, x) => neighbors(y, x),
                dropFloating,
                rowLen,
                ROWS,
                COLS,
                flood: (y, x, c) => flood(y, x, c),
            };
        }

        function dropFloating() {
            const keep = new Set();
            const stack = [];
            for (let col = 0; col < rowLen(0); col += 1) if (rows[0][col] >= 0) stack.push([0, col]);
            while (stack.length) {
                const [y, x] = stack.pop();
                const key = y * 20 + x;
                if (keep.has(key)) continue;
                if (y < 0 || y >= ROWS || x < 0 || x >= rowLen(y) || rows[y][x] < 0) continue;
                keep.add(key);
                neighbors(y, x).forEach((nb) => stack.push(nb));
            }
            let dropped = 0;
            for (let y = 0; y < ROWS; y += 1) {
                for (let x = 0; x < rowLen(y); x += 1) {
                    if (rows[y][x] < 0) continue;
                    if (!keep.has(y * 20 + x)) {
                        const c = rows[y][x];
                        rows[y][x] = -1;
                        dropped += 1;
                        falling.push({ x: cx(y, x), y: cy(y), vx: (Math.random() * 2 - 1) * 70, vy: -30 - Math.random() * 60, color: c });
                    }
                }
            }
            if (dropped) score += dropped * 10;
            return dropped;
        }

        function attachCell(maxDist) {
            let bestCell = null;
            let bestDist = typeof maxDist === 'number' ? maxDist : 1e9;
            for (let y = 0; y < ROWS; y += 1) {
                for (let x = 0; x < rowLen(y); x += 1) {
                    if (rows[y][x] >= 0) continue;
                    const attach = y === 0 || neighbors(y, x).some(([ny, nx]) => rows[ny][nx] >= 0);
                    if (!attach) continue;
                    const d = Math.hypot(cx(y, x) - shot.x, cy(y) - shot.y);
                    if (d < bestDist) { bestDist = d; bestCell = [y, x]; }
                }
            }
            return bestCell;
        }

        function snap() {
            if (!shot) return;
            const color = shot.color;
            let cell = attachCell(r * 2.6) || attachCell();
            if (!cell) {
                /* 兜底：贴到顶行最近的空位，绝不凭空消失 */
                let fx = -1;
                let fd = 1e9;
                for (let x = 0; x < rowLen(0); x += 1) {
                    if (rows[0][x] < 0) { const d = Math.abs(cx(0, x) - shot.x); if (d < fd) { fd = d; fx = x; } }
                }
                if (fx < 0) { curColor = color; shot = null; return; }
                cell = [0, fx];
            }
            const [y, x] = cell;
            rows[y][x] = color;
            shot = null;
            const group = flood(y, x, color);
            if (group.length >= 3) {
                score += group.length * 12;
                group.forEach(([gy, gx]) => { rows[gy][gx] = -1; });
                dropFloating();
                scoreEl.textContent = String(score);
            }
            dropFloating();
            if (score > best) { best = score; LS.set('bubbleBest', best); bestEl.textContent = String(best); }
            scoreEl.textContent = String(score);
            shots += 1;
            if (shots % 8 === 0) {
                const lastRow = rows[ROWS - 1];
                if (lastRow.some((v) => v >= 0)) { gameOver(); return; }
                rows.pop();
                rows.unshift(newRow(true));
            }
            if (rows.every((line) => line.every((v) => v < 0))) {
                over = true;
                msgEl.innerHTML = '<span>🎉 清空了！</span>';
                msgEl.classList.add('mgc-show');
                if (score > best) { best = score; LS.set('bubbleBest', best); bestEl.textContent = String(best); }
                return;
            }
            const danger = rows.some((line, y) => line.some((v) => v >= 0) && cy(y) + r > H - r * 3.4);
            if (danger) gameOver();
        }

        function gameOver() {
            over = true;
            shot = null;
            msgEl.innerHTML = '<span>泡泡压到底线了 😵</span>';
            msgEl.classList.add('mgc-show');
            if (score > best) { best = score; LS.set('bubbleBest', best); bestEl.textContent = String(best); }
        }

        function launch() {
            if (over || shot) return;
            shot = {
                x: W / 2,
                y: H - r * 2.2,
                vx: Math.cos(aim) * 760,
                vy: Math.sin(aim) * 760,
                color: curColor,
            };
            curColor = nextColor;
            nextColor = randInt(COLORS.length);
        }

        function step(dt) {
            if (shot && !over) {
                const sub = 4;
                for (let i = 0; i < sub && shot; i += 1) {
                    shot.x += shot.vx * dt / sub;
                    shot.y += shot.vy * dt / sub;
                    if (shot.x < r) { shot.x = r; shot.vx = -shot.vx; }
                    if (shot.x > W - r) { shot.x = W - r; shot.vx = -shot.vx; }
                    if (shot.y < r) { snap(); break; }
                    let hit = false;
                    for (let y = 0; y < ROWS && !hit; y += 1) {
                        for (let x = 0; x < rowLen(y); x += 1) {
                            if (rows[y][x] < 0) continue;
                            if (Math.hypot(cx(y, x) - shot.x, cy(y) - shot.y) < r * 1.97) { hit = true; break; }
                        }
                    }
                    if (hit) { snap(); break; }
                    if (shot && shot.y > H) shot = null;
                }
            }
            for (let i = falling.length - 1; i >= 0; i -= 1) {
                const f = falling[i];
                f.vy += 1000 * dt;
                f.x += f.vx * dt;
                f.y += f.vy * dt;
                if (f.y > H + r * 3) falling.splice(i, 1);
            }
        }

        function aimPath() {
            const sx = W / 2;
            const sy = H - r * 2.2;
            let x = sx;
            let y = sy;
            let vx = Math.cos(aim);
            let vy = Math.sin(aim);
            const pts = [[x, y]];
            let bounces = 0;
            const stepLen = r * 0.32;
            for (let i = 0; i < 260; i += 1) {
                x += vx * stepLen;
                y += vy * stepLen;
                if (x < r) { x = r; vx = -vx; bounces += 1; }
                if (x > W - r) { x = W - r; vx = -vx; bounces += 1; }
                if (y < r) { pts.push([x, y]); break; }
                let hit = false;
                for (let ry = 0; ry < ROWS && !hit; ry += 1) {
                    for (let c = 0; c < rowLen(ry); c += 1) {
                        if (rows[ry][c] < 0) continue;
                        if (Math.hypot(cx(ry, c) - x, cy(ry) - y) < r * 1.8) { hit = true; break; }
                    }
                }
                pts.push([x, y]);
                if (hit || bounces > 4) break;
            }
            return pts;
        }

        function drawBubble(x, y, color, alpha) {
            ctx.globalAlpha = alpha === undefined ? 1 : alpha;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.55)';
            ctx.beginPath();
            ctx.arc(x - r * 0.3, y - r * 0.34, r * 0.24, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }

        function draw() {
            const dark = (typeof effectiveTheme === 'function' ? effectiveTheme() : 'light') === 'dark';
            ctx.clearRect(0, 0, W, H);
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, dark ? '#111a26' : '#f3f7fd');
            g.addColorStop(1, dark ? '#1a2534' : '#ffffff');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);

            for (let y = 0; y < ROWS; y += 1) {
                for (let x = 0; x < rowLen(y); x += 1) {
                    if (rows[y][x] >= 0) drawBubble(cx(y, x), cy(y), COLORS[rows[y][x]]);
                }
            }

            /* 底线 */
            ctx.strokeStyle = 'rgba(230,90,90,.6)';
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(0, H - r * 3.2);
            ctx.lineTo(W, H - r * 3.2);
            ctx.stroke();
            ctx.setLineDash([]);

            if (!over) {
                const sx = W / 2;
                const sy = H - r * 2.2;
                if (aimDirty) { aimPts = aimPath(); aimDirty = false; }
                ctx.strokeStyle = dark ? 'rgba(255,255,255,.42)' : 'rgba(30,40,60,.42)';
                ctx.setLineDash([7, 7]);
                ctx.beginPath();
                aimPts.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
                ctx.stroke();
                ctx.setLineDash([]);
                drawBubble(sx, sy, COLORS[curColor]);
                drawBubble(sx + r * 2.2, sy, COLORS[nextColor], 0.72);
            }
            falling.forEach((f) => drawBubble(f.x, f.y, COLORS[f.color]));
            if (shot) drawBubble(shot.x, shot.y, COLORS[shot.color]);
        }

        function loop(ts) {
            raf = requestAnimationFrame(loop);
            if (!last) last = ts;
            let dt = Math.min(0.04, (ts - last) / 1000);
            last = ts;
            step(dt);
            draw();
        }

        function pointerAngle(e) {
            const rect = canvas.getBoundingClientRect();
            const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
            const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
            let a = Math.atan2(y - (H - r * 2.2), x - W / 2);
            if (a > -0.12) a = -0.12;
            if (a < -Math.PI + 0.12) a = -Math.PI + 0.12;
            aim = a;
            aimDirty = true;
        }

        canvas.addEventListener('pointerdown', (e) => { aiming = true; pointerAngle(e); });
        canvas.addEventListener('pointermove', (e) => { if (aiming) pointerAngle(e); });
        canvas.addEventListener('pointerup', (e) => { if (!aiming) return; pointerAngle(e); aiming = false; launch(); });
        canvas.addEventListener('pointercancel', () => { aiming = false; });

        function start() {
            resize();
            build();
            last = 0;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(loop);
        }

        view.querySelector('[data-role="new"]').addEventListener('click', start);
        if (typeof ResizeObserver === 'function') new ResizeObserver(() => resize()).observe(wrap);
        start();

        return {
            activate() { resize(); },
            deactivate() { cancelAnimationFrame(raf); raf = 0; },
            onKey() { return false; },
        };
    }

    /* ------------------------------------------------------------- 祖玛 */

    function createGameZuma(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-zuma">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>剩余</span><b data-role="left">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">重新开始</button>
                </div>
                <div class="mgc-canvas-wrap mgc-zuma-wrap" data-role="wrap">
                    <canvas data-role="canvas"></canvas>
                    <div class="mgc-msg mgc-show" data-role="msg">转动青蛙，点一下发射</div>
                </div>
            </div>`;

        const COLORS = ['#ef6461', '#f0a83c', '#4ba3e3', '#66c08a'];
        const TOTAL = 34;

        const wrap = view.querySelector('[data-role="wrap"]');
        const canvas = view.querySelector('[data-role="canvas"]');
        const ctx = canvas.getContext('2d');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const leftEl = view.querySelector('[data-role="left"]');

        let W = 340;
        let H = 460;
        let r = 13;
        let chain = [];
        let headD = 0;
        let pathLen = 1;
        let pathCache = [];
        let frog = { x: 0, y: 0 };
        let aim = 0;
        let shot = null;
        let curColor = 0;
        let nextColor = 0;
        let score = 0;
        let raf = 0;
        let last = 0;
        let over = false;
        let speed = 15;

        function resize() {
            if (!view.classList.contains('mgc-active')) return;
            W = Math.max(240, Math.min(420, wrap.clientWidth || 320));
            H = Math.max(360, Math.min(720, Math.round(window.innerHeight * 0.68)));
            r = Math.max(10, Math.floor(W / 26));
            const dpr = window.devicePixelRatio || 1;
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
            canvas.width = Math.floor(W * dpr);
            canvas.height = Math.floor(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            frog.x = W / 2;
            frog.y = H * 0.56;
            buildPath();
        }

        function buildPath() {
            pathCache = [];
            let total = 0;
            const steps = 720;
            const rx = W * 0.44;
            const ry = H * 0.36;
            let prev = null;
            for (let i = 0; i <= steps; i += 1) {
                const a = (i / steps) * Math.PI * 2 - Math.PI / 2;
                const p = { x: W / 2 + Math.cos(a) * rx, y: H * 0.52 + Math.sin(a) * ry };
                if (prev) total += Math.hypot(p.x - prev.x, p.y - prev.y);
                pathCache.push({ ...p, d: total });
                prev = p;
            }
            pathLen = total;
        }

        function pointAt(d) {
            const q = Math.min(pathLen, Math.max(0, d));
            let lo = 0;
            let hi = pathCache.length - 1;
            while (lo < hi - 1) {
                const mid = (lo + hi) >> 1;
                if (pathCache[mid].d < q) lo = mid; else hi = mid;
            }
            return pathCache[lo];
        }

        function ballAt(i) {
            const p = pointAt(headD - i * r * 1.92);
            return { x: p.x, y: p.y };
        }

        function start() {
            resize();
            chain = [];
            for (let i = 0; i < TOTAL; i += 1) chain.push(randInt(COLORS.length));
            headD = Math.min(pathLen * 0.55, TOTAL * r * 2);
            speed = 12 + Math.min(8, (TOTAL - chain.length) * 0.2);
            shot = null;
            over = false;
            score = 0;
            curColor = randInt(COLORS.length);
            nextColor = randInt(COLORS.length);
            scoreEl.textContent = '0';
            leftEl.textContent = String(chain.length);
            msgEl.classList.remove('mgc-show');
            last = 0;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(loop);
        }

        function trim() {
            let i = 0;
            while (i < chain.length) {
                let j = i;
                while (j < chain.length && chain[j] === chain[i]) j += 1;
                if (j - i >= 3) {
                    chain.splice(i, j - i);
                    score += (j - i) * 20;
                    scoreEl.textContent = String(score);
                    leftEl.textContent = String(chain.length);
                    continue;
                }
                i = j;
            }
            if (!chain.length) {
                over = true;
                msgEl.innerHTML = '<span>🎉 全部清空！</span>';
                msgEl.classList.add('mgc-show');
            }
        }

        function shoot() {
            if (over || shot) return;
            shot = { x: frog.x, y: frog.y, vx: Math.cos(aim) * 700, vy: Math.sin(aim) * 700, color: curColor };
            curColor = nextColor;
            nextColor = randInt(COLORS.length);
        }

        function step(dt) {
            if (over) return;
            headD += speed * dt;
            if (headD - (chain.length - 1) * r * 1.92 > pathLen) { finish(false); return; }
            if (!chain.length) { finish(true); return; }
            if (!shot) return;
            const sub = 3;
            for (let s = 0; s < sub && shot; s += 1) {
                shot.x += shot.vx * dt / sub;
                shot.y += shot.vy * dt / sub;
                let hit = -1;
                for (let i = 0; i < chain.length; i += 1) {
                    const p = ballAt(i);
                    if (Math.hypot(p.x - shot.x, p.y - shot.y) < r * 1.85) { hit = i; break; }
                }
                if (hit >= 0) {
                    chain.splice(hit, 0, shot.color);
                    shot = null;
                    trim();
                    leftEl.textContent = String(chain.length);
                    break;
                }
                if (shot.x < -40 || shot.x > W + 40 || shot.y < -40 || shot.y > H + 40) shot = null;
            }
        }

        function finish(win) {
            over = true;
            if (win) {
                msgEl.innerHTML = '<span>🎉 全部清空！</span>';
            } else {
                msgEl.innerHTML = '<span>珠子滚进洞了 😵</span>';
            }
            msgEl.classList.add('mgc-show');
        }

        function draw() {
            const dark = (typeof effectiveTheme === 'function' ? effectiveTheme() : 'light') === 'dark';
            ctx.clearRect(0, 0, W, H);
            const g = ctx.createRadialGradient(W / 2, H * 0.52, 10, W / 2, H * 0.52, W * 0.6);
            g.addColorStop(0, dark ? '#1b2534' : '#ffffff');
            g.addColorStop(1, dark ? '#0e141c' : '#e8eef7');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);

            /* 轨道 */
            ctx.strokeStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(30,40,60,.12)';
            ctx.lineWidth = r * 2;
            ctx.beginPath();
            pathCache.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
            ctx.stroke();

            /* 洞穴 */
            const hole = pointAt(pathLen);
            ctx.fillStyle = dark ? '#33405a' : '#c9d4e4';
            ctx.beginPath();
            ctx.arc(hole.x, hole.y, r * 1.5, 0, Math.PI * 2);
            ctx.fill();

            chain.forEach((color, i) => {
                const p = ballAt(i);
                const grad = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.2, p.x, p.y, r);
                grad.addColorStop(0, '#ffffff');
                grad.addColorStop(0.35, COLORS[color]);
                grad.addColorStop(1, COLORS[color]);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(p.x, p.y, r * 0.94, 0, Math.PI * 2);
                ctx.fill();
            });

            /* 青蛙 */
            ctx.fillStyle = dark ? '#3b4658' : '#dfe7f2';
            ctx.beginPath();
            ctx.arc(frog.x, frog.y, r * 1.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = COLORS[curColor];
            ctx.beginPath();
            ctx.arc(frog.x, frog.y, r * 1.15, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = dark ? 'rgba(255,255,255,.45)' : 'rgba(30,40,60,.4)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(frog.x + Math.cos(aim) * r * 1.4, frog.y + Math.sin(aim) * r * 1.4);
            ctx.lineTo(frog.x + Math.cos(aim) * r * 3.6, frog.y + Math.sin(aim) * r * 3.6);
            ctx.stroke();
            ctx.fillStyle = dark ? '#2b3547' : '#c3cede';
            ctx.beginPath();
            ctx.arc(frog.x + r * 0.9, frog.y + r * 1.6, r * 0.55, 0, Math.PI * 2);
            ctx.fill();

            if (shot) {
                ctx.fillStyle = COLORS[shot.color];
                ctx.beginPath();
                ctx.arc(shot.x, shot.y, r * 0.94, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        function loop(ts) {
            raf = requestAnimationFrame(loop);
            if (!last) last = ts;
            let dt = Math.min(0.04, (ts - last) / 1000);
            last = ts;
            step(dt);
            draw();
        }

        function pointAim(e) {
            const rect = canvas.getBoundingClientRect();
            const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
            const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
            aim = Math.atan2(y - frog.y, x - frog.x);
        }

        canvas.addEventListener('pointermove', (e) => { if (!over) pointAim(e); });
        canvas.addEventListener('pointerdown', (e) => { if (!over) { pointAim(e); shoot(); } });

        view.querySelector('[data-role="new"]').addEventListener('click', start);
        if (typeof ResizeObserver === 'function') new ResizeObserver(() => resize()).observe(wrap);
        start();

        return {
            activate() { resize(); },
            deactivate() { cancelAnimationFrame(raf); raf = 0; },
            onKey() { return false; },
        };
    }

    /* ------------------------------------------------------------- 撕胶带 */

    const TAPE_LEVELS = 12;
    /* -------------------------------------------------------------- U了个U */
    function createGameUYangLe(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-uy">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>剩余</span><b data-role="left">144</b></div>
                    <div class="mgc-stat"><span>已消</span><b data-role="matches">0</b></div>
                    <div class="mgc-stat"><span>槽位</span><b data-role="slots">0/7</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm mgc-uy-mode" data-role="endless">♾</button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">⟳</button>
                </div>
                <div class="mgc-uy-progress"><div class="mgc-uy-track"><i data-role="prog"></i></div><span data-role="progtext">进度 0%</span></div>
                <div class="mgc-uy-board" data-role="board"></div>
                <div class="mgc-uy-holdlabel">暂存 · 最多 3 张</div>
                <div class="mgc-uy-hold" data-role="hold"></div>
                <div class="mgc-uy-tray" data-role="tray"></div>
                <div class="mgc-uy-actions">
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="moveout">移出 <b data-role="movebadge">3</b></button>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="shuffle">打乱 <b data-role="shufbadge">3</b></button>
                </div>
                <div class="mgc-msg" data-role="msg"></div>
            </div>`;

        const ICONS = ['🍎', '🍋', '🍇', '🍉', '🍑', '🥝', '🍊', '🍓', '🥥', '🌰', '🍄', '🫐'];
        /* 牌面图案：直接照搬参考仓库的原版图标（内联成 data URI，不额外带图片文件） */
        const UY_ART = [
            'data:image/webp;base64,UklGRqAFAABXRUJQVlA4IJQFAAAQGQCdASpIAEgAPmEij0UkIaEXDo4AQAYEtgBi/kwy7ypsH/PZ+u6W3ij9J79APUh+yv6zdiD0AP8d/lesz9ADyx/2v+Cj9u/2y9oesTcyPt+SAS1v07xH+d/5je2sucSmkjmZeQD6j9g1i+HG385ktneZTygTeBFs3mLwDCAAI3Ov316/A/RvYtq7HV73N06sGMM731w7JVCz2dpIbVUgtM+gzAg7yu9+uruiIOah2bg1/4YAgHCC6A7HZEjHcmy2ZfEpst0LvpRdFCtM0arQAAD+x1Nu5sPDDOb//WLn/1i5/9Yuf9UhCPPVxIRgRY+dlFKE2d0gzxVtpMdk/Lw5b+p4+1DESddof33c53Vn+mwvKG3PGyUPczWYvuhAUYbjtsiPX0tDOKYUyQNAVwrCS7fZ8/1kNzzqplpua8TaZ/3c5mZBl5hBwRwW/I72AQlrV/vPvVGeQKcJpIah8KrzyqAHpMfzWt7xesqXAqKEm1gBrZS4BMZcQ1u71dIcLcwVGs5wIsZakpPOcxtsc3e5kHz1abjKwmKo17SnpLvX9LTyq1qOw5GIaMY9G0urD2Y44tFr71tJ8Eo/6V52NpzE7bKbRiDVtUijFksWKfEKlpsH7Z4+8Fq6NUcQ18nyyyNTHzB/FZIdBLwnH5fmJhfCkWoChS+p3jPJ2G+cicnIA8gxoBLgDn6BhuFp95acW/3BmiR9eDsJsAy7gG0ZDZK+zBoTG37caO0CrZZWeMwKmqd4EH/8wmH1RA1jG2I5et4ha4h3G+YvYX7X3z6sz4ejAp9w5rqjyVSDvBIwXyPYdd5d9/JnJDhobUc/AAbv5MJLC7QLfOATh4UdLqawX4FUfhfWnCVASDqOVVCQj8XNQWUGQGFs1ej6/6hq8vkdUoB+Ee3Xjm6p++8Sa7ciQK/gI/aBDZ20ssG1tR/xGV+q0ydVey1VWvcIzasF0D5PwvN3UrfJ3zYZxLp411phExUQ4obXbf8LOGPVCrf6MpRXKeFrDGYURXBA9ISIC/wnAaR8b6//+arpTpAqvc6c88vUX/l9/5t8DfkaYsPv+1TPItl0sPqYNd1RnYi+q/+R8zOit2/dkxBC7wB5KeJx+XxW9Jepd/szmb6SG3sR7Ifr8qZJYBlYa47W1vZhqjk3+wXHg+Dpt7+J5V+6qTQvi9oSI177/gzI279v9K7z5ejDAChqUt4/4juzb3/ewJx/Y8AbRYKlj5NaZV/v+XV/Tn5/a7fvcwm+OjtvN+jAMf1HR66r+FRrnrTstZetsmaGEjaghKA4COJ3t05/UrcSOS4/Beu7rqTcqPUebH4UUt9enUqLuT5IblRlIjwX3hU1g9QP6u57ZQczmD80571wnS1NopkLwok3Np6yac1AWORCoUVfSurZU4aZ2bGFTtzhqpj7V+Ir3Angz2vz0gf/6jWPEPbbggMBV3vHiPWIXdJtKpEVmsJXCqz5zdTrg/cW6b41cqnE3HcAByZ+h//NRHpiKlJkYk7LKjrbjzGxNCXjNyRdLksneZTmsHmXe/0TFUqM+x6mf4UDW26WJD257Ae6ZFDM/s4bf7dVKzPQ/tGtVlnJrjL4cEkGvDZ83ouVkRPa8bWvRmaFbJXbNWANBE2r0RB1jW0FKTHUZqwe3szk8RygSnu5oc4v/BmH42RP77Nlg07bmpOrUQR3uy1BN37YMQnOH8C5X4MHfbqywPF362hX5T5g/LE3bCTY/FPEFDsgX0ZgSl5JEyAbTA4b3mwfztQlbU9xrhD8OLOO/uSFYHAm4b5Sl8UsIrCXbbLvA1XhzrJGypijkCkOoi4OXKnT1U230FDou/n3PovDX9946y1CjhW2Ajm23cEy8YcxQzk+nz+h/5nY0HzFNB4gwLfkjTJBvbnj/FOOntQHHdaqYAG0AAA=',
            'data:image/webp;base64,UklGRuIEAABXRUJQVlA4INYEAACwGACdASpIAEgAPmEokEUkIqGVyq68QAYEtgBgbIAdWFgXoH5Afjl8uVafvfEeoB7PcYn6Me5b8zf7nfAeYD9Y/Vo9A/oAf0n/VdYj6AHly+yN+5/7ae+ZdmHhOGf2JRiKprue1BkLUpzcM0lTVWMeCz/PkD5JAEkmYt714pyvNqmGAbX78X/Fzon5bLiA91UgQTs8K4GgWP/KWeoB8Foplj8dCPb4MbAPhIApDL8FLer/rnOTu1Sl2MzivPkoVV7f/P0ZYfA/8GiLPvhgAAD+8BTA/TCOqk+7X/racStV0g9Rd2V3+IIEvKyCdIr0TCkHY66WbMs4gPiIPIEmx5mRLzDoeXgGC8T9kHBCpC6To0ncY6F8UTu5je0BVJIV5MUeLzpg7fOmUWFdMdJ3Ovkx8M6uOwHO8l/fBkUPiS9yIa1wost7HI6HMJSoUyj1iDihY/ot3B10fIUfdIFbIZ2+sKKNBV3lUbFhbzKZUDM9HotzsgrAIqn8zKYVMudOTRUwDmXiu/gOE6oadt99meBtHYTpBY6wn7Z7ctkaCyH3FexyOWzzCsU3dT7APkMTjdnOtOpZvcfKrtxGsbdM0FhGau1OStm8Tt+QnF6Aa221ZKeJ8qLrG/e+/3cjb4pJlh0v4ynQ5cIjUmiRkjU5RyuhNceZXr7BHP2YDKueohR1X8wxmEZrZ8ra+Y7wFub+hNGtpC7MB2pbnU3Nl4jA8UwAn5k2TLo0gfq+ASE5ka5hYH5C1nR6N2rI8VCvfc8BZqGauCHuoqObuabR7gj3ZeWkG6B5MStaOgMRF7MQheYnxvamRumYyfw/4WMK70nfkuFm6C9aUGbh8wpkHg+1BpbOzjp35UqBcYt+nCPpvakHtn1U3H5J7MD9U5d1/USpP/7/8Ff8HgPokYpY/F8Vd/wmCKkJu/Av3XtwkBNF+Ij9Za6C8uj/pjeOjye6tYQdRHbs2DKVvdUNhRyrA1but1igSjsPGoRYV+0Hf+x1QBD9tJmkGQVJxP7r/6j7kd+m0eXTlg8+FajR3zv3ma7Fj/2d6D5rdspcfgTV0D15ejd+3yYj38P+uF8Zb6xf8W1s3Xs6KXBVzxWqOAVwejNc0VVAOAhEy1vI2hAdOXo0c0Vqwo0t2UqrM9QYobAw4H/4ag8uZBCtun5a+kYKGvqqdUX8AlQ+JOO2pPOhh1+LUuSCOMuY5nHu/VtglndLiQcviATZKZVwtil2tPZbsHRumC27nb5+w0nTik0uwGSEua2ZuUjtD4pdwu3iF6+43Q2KKGD/GHTfBb6YlF53kkGPOgfIaIKMg+Ph7FP1UPslAehjegDt9PhaBNzC7IRUEuWEDBGTtUy3P3VqFrHaN8lljpDsaMY0k5XHuQqr11aN3l5cJs6yXgcmw6Wb3Urnv8MaHNt49LyJpq++EcRpNfcBEYLFiu87yVn2jibpO5epE9hfIG5Sg/Q+rXTz+bkL9TlFdnPH8cB1GQrSMF9YQwRrozPNUs5csR+jp+uH6PGCTyatg5iShQ0N7xiI7N2neQJv0ffjXZQIoBbIQiUhkcVmWX7zD38rWES7haxHbM4GUBtR+yaaTLKb1FEK6gaUA209xNKXsTqQME0cVZN8qu59OYQxmWBUSzltPecFIZ7nnLsU0mlpykAAAA==',
            'data:image/webp;base64,UklGRk4DAABXRUJQVlA4IEIDAADwEACdASpIAEgAPmEskkakIqGhJ7VbWIAMCWQAyA0/OsYsXVV9RviV9LPzAdCv0AP7n/o+sP9ADy2fZA/bOY15Yf7xxIrhekvmaeNz6Z9Ewpz+BHqtjgVdPXvTo65f+O+DCcR/owRT2QMFNAsHkg5rgpW3eYWjfuiQWeg2tdjNmq4KNRVz+QWdnalZD41FgAAA/v7/RiXS9zkP4nxfqVe3f4dwp+VYqYUkx5PIdzn/mT/WIy9XqsqofPeZsz/KlVQdY7yevcUZ+bx2DCZvbO0Ppvu74AGTqJK9ptCnzS2EAv46XxKCJH32tx5XYzGHZ/1H/W2LPRn8DDKsY1zZaE+DILFmLEB7DjsszSVgGKOdbBr93+B1hbnf6HyQRQveVtG77xntjFaiYJCJufLWhNjr8FAq7g4PNyx0DNngkzwQacsu/BWrQHgqQOwsjHDOQ0AABmGNcEq+AfiHm4g88H9+1eAcnR8merT3kZQutAOiPFW5MOYBenZ0Ly6O7scVMfpyoIX54H6A69gMx64QGrjmq/z/wUDhiwF/wl2n+P+TKd1p/HbjbCmDxPbrXVM5P79fld7MbsUh0NDeiTVOLRmDqaB9wDFLSHe0TNaOkdJ8MAIUWttrmgIEwJ/za8uMdNmZ/y3PHOROl/VPwZi6VULp3bnL+7i2D4mSrBA666y+geE7kwJxoQE84vA1yO8vxhb5INzD9Sy+d9n+2mCds/yk4H0mPVQXV8u2IEngH1+zZKucpJMw6DAddrmKR3ibgy2X6xK+Vyrka2unPVFvhX4kJcZB6ykDjsQPx0PsSP4smV02bE/geMX7eO/uiF0kMjue6yxhq3wk7jUb5e3mLIpr3LheuOjFhtktfqSMQh7SR+MyxCyNbhVXF6v1ye5FTreYj43wmubTXO3WX9kylcwcTfiVdLzCOHKTj0G2oQxS/m5YBNhQnLYZ4AsRDwrWsyi3oAHKGw2j8bmmFQw7RnoKI3wmAPGVdK1vB/c/wQwTo6s/QG7Qvr9YB7CT8BtMkqAKftskH5N3anWfumfz3R+v0D/sRZQtvVaaxdSHtiRsPokkX28QhrsbFCt67nv69bxZqZnZpKOlzWHn+G7fbZ/wQAA=',
            'data:image/webp;base64,UklGRuwDAABXRUJQVlA4IOADAAAwFACdASpIAEgAPlkkjkUjoiGcKo1UOAWEtQBdmZVjlkn2T/Efh7oY4k9Avqg26vmi/Yz9mfeS9CO8cegB5b3sruBRdIFbMzzy4bukJv+0CaoXY8W4w31b+ejfp8qgLD4x46W7pYFCkjURjRF/4cIBVK6TASnMfBbtSbjg9rfx9Xw/gfuyC8u12/9RE5mPqigtxHo0o2ZdQNGmvlqzbfSYjAUSjywOAVqMAAD+/SA7z2vvsACpXDC7iBoTlnnAwXSlvOqgzcl4ieUX4R21jr6jfZTbaAuuKa0Eh1u3g6+JI+sgDv7bdXkW194Ku/W47aXkBpd9jl++p9crkzwW6BXrpZu4A+Tgi5yzfISw+NUDUW6l3BFiZun7MDTE5F2tG/0YJDorzgmE0DQHZPZZp68vVrMvOj7eMP7DlYpdWcDvabVi9gia2TC0CNvc9eRVgFwSarbf6HmI2bqcLlSxL7ZLOE54jljes3gZmaC9I4M+gai8TPF2ACLOVdW4T5nNLbMpYNP6ile9l8jmLzOnXTMUBjeWFKx0iVMURL6Qlafip2pmXpMRlybAIr5+8wLhbf7SAOECrlNHYiOCeQBkO5gtDJ02ZfiognECABWZV+oYrbCbmwESr42DYYMMr/+K1NsQKhHhvQtTa4t6XoY7b7LsMzmXM2+C9ITtRVeRpr7DeP9hMpUDEVIlL8GkO0oQ5u+Nk5e/p3u++zkbwl049L5pYE51sOIptFLkL0NH98f/drg/aBH/8lX/HmnVjS/rvfnk1vrNPVqB+XHUzd1ySs0omLmX+0AS6JMWDaNjoibtUHIVwXbaI+MWA/sH/zed/aJP7g/IWy58AKNb/hvaP6Jy7bevvT/btQcfph+h3VU29tkT/CJ6kKsdjWgjBKGKfskboIxh3WIyD8XXdh1IEnTZcci9BekB3ivkmGM3HugwVXJoMRGlWufLZ5Hrm8Uhd4wji439l5BUSXyzTXZATazJOhzo3F8k6cSC+799LVd0z5tquzZm5XeyKUenXlzwNWgNT7W37RV9aGIk0/H5PfSOaFM3IalgeRlBfuGtDY+XZFT9zl7KcmFu1BG3j3FzR5t4AtQcfjLSoQrebbkC++A2/rFPITNdR3wvOahh/YPd7qWi0bXretVVw0mmoSbnRvViZY0uLa2difLAgEN2Iz7m2t+tEW5gy2RTKJnNa5tLOILxW63Jp2vh0sgACkvFMvkOBGXLUnF7TNAUHFSGu4gDeceJPF0QjubdVtrd/iM+JpsGa5FzxsQAwflMSpcNqfOf00bGGnb2N51iA5GXIsrRkEJs7dd8Rh2N8CQ7QAAAAA==',
            'data:image/webp;base64,UklGRjgDAABXRUJQVlA4ICwDAACQEACdASpIAEgAPmEukkckIqGhJTQLaIAMCWkA0jtuDktj6T8hwg6/G8EZP4itI7jP89POu9If+L/CfAH+tH+47Cv7M+yAYMSf6qk44X3H/OjxlBSSy+dBfLVa+QF4jwQXS0N7qaCT/blkivKRs3epL/YgfK99SNRjnPR/jo7n+XgjwQjY5dqTVpdxSYAA/vpXdnY9wcm5MTc1gnUVK/ib4oPHhgvATR34fAsVrID+JSxFhmrGbmPNuvykPe7qTXEgZ2G8sFvmOcD0BrmDrLZ+V8ghQ1zS02RsL0PbtFPgJagt97GAe3BwCX9gM/iLlHQGsa4Hf5EG8iGfVXDkVZlajQIrF7SfMgphamZwMB0nGQ0nvE6OQFfEyKhuUM7wP0Svu+VaiXeaIUbwjqjz+cuuS8D/fDQo36DRbUsnGyM9AYJIYCdLNVokrRDXPxB/zb6ZzLDfAUPvlAqlwqD26etLtULhO6v/Uf6Fth5Ec4LAvQOJS79LFhesOwAGwTJVeIQhRJpOMUxaDEu+XYjZtrrv82ON0Xqc7ocgjbqoDRBO43DcP+/0qYXvQxVjKXZPWDGPwoZ7k8pE8w/aKsZPtBUGFaoR1Fgd/ULvlgrsL1bjmOLTmZF946TmG/2N/L/T8ABv9nomScOQnXzn6v829dbou0KbtgXlu+9vlEulvv4wudRe32/sQXtOgeXO3n2CFt730VMueD/QrJSaYpT+R9Xi7iK32EmTdBvZ2FzATSJeuMMrS7Q+vD8/lfEyXD758QxAa2l4LZ/wkBaF5iQw0dmSxW0e3PaE9rmf9xuj2N9cpqFysDxQ/prELwsb1U3pZOtiv2kOlvJ16H215xRYx6qNxksKTye0fNx69FttB/p3JtYh/btt3/0yFT8Tvnnb+TrM2wONyvPC0CUHE0nfHt7rf6faKM30TjMxTJ4hIoDxAUuozB74pB38yl9+P0llrVjriIf9tWJbf0Cmf0ZYRBpWTsV5FEUIUQNnB2l237x68T3YCHLZ434qFRYG9F9XGrjIaGsYd5f760UMDMQeIeNbm9jTOzcUVh0NpizxY2TMEl1e1Reqos8Wlu8gAA==',
            'data:image/webp;base64,UklGRlQFAABXRUJQVlA4IEgFAAAwGQCdASpIAEgAPmEoj0UkIqEWbmYgQAYEtgBkKkBiY+n5BjmGJu+A5u5y22h8wHmyejX0AP6H/lutI9ADy2P2q+Dj9o/2v9o3MAO17oKPQR8r+q4g9rf+4b9ZyTuNNTJVKNO8d31v7BR1IGgEUk83dPsblaUbk5d9IZTXes2vhs/hY5c+XzJpGQFeTB6Vm5p/Aq4WRAfQaNWATT2hrLhGAS5m8wSoPA1n65Bysf/H2S1sh2vCcVexz8zKbwKtrtldaQaftRRc3zzGKA9KFrGxjkAA+YrRXbU0wfDtcEiUP/19emTeh//v7P/37P/37P+ihNE42SF6MQFScwX0cFYvIFGs8Jt7EjFkjdzzXjShtl/OtyOc+SdEvWDcRuJVQIC2Tz8/+2Zf3MD/eCEsgT0TPhvgUdQ63L8VnT0incPcqxF22n+ykHtpQrWkOGiWjnmWwDsXOHY2tsf59OB4Yxb4XyKii9fSwx9Fw1BhNNGnvA74zu0KkVHXMrfpukTrIPG8FsM0SeJ12WktRS4CrIqvFnWTaHVPGFK9sopjU0cKMXksBWiSHSAW8vpvZoZkI4HMgN276K8GmKIrlo59agY5B5CVLXsMJEIf30bz19Ld/nQvr8N7IjEM7/4XfTkEGz8gQCdFu+PyeM5OW9Ora1cwVEwesAiYT8bOmYKfbSQEdezjNfqnfudAXvreIq2D4+apbWhdQ0Q8MTXknqwGsgCy48LLaQ5v2mO3rh4DTWk9vNE54RMobfqfq1vhJAiIEwe+KRGS7EknDNdfj6sCL5iPamEtKhIr09vqK7fRVrR8JG4FUNw2/+sjXQrFljOeeaFifXoMs7MlRhYT7i9ok8yjFbr+hawgZRGxwpkX3oMbQN8q89m2S032HRvQ4San1PROiZPKCyxhCKwFa3uEg/2f2Q6lTp5iRr8T5vfC1FwpECZRD7W3zeb1rpeWNiQ+E/SnUbS8oiaLXqFInuppxhr24Szix4aAbIv5cY2nB5HI7tLW10fXSN1WidbdblvUjD3jG3QGnIxgC5wrQqfcmG9LrGJC+4ckYglzr34xUiRJ8T7lAeFLwLy5sdixcNKI7mEflk3tyaLZ082EI/vKhzbsvJzs6BtuXbyp7GKufzlH1Bgx4Br/OxnYMUHtffRKr/bBimUaT8SLyR1x52PTb+DJJK8W3OCqX/99XHzTpsMnVgD52BwlqIKAawmkeX4nYbbVhLBwnlnh35XGl2vOUHrbWnjZZvtCFyYIDTn0eUcwtf3qdKlv6iS60ZIV+BXjsdYKH0h5bOdZl5zSooUNyvulAAE16zt/e8udqgV/54c+hwe7P1MwVvwkaIMT8TZn2w5ta/VbhA/rzviwLZzZTd9zgRO+1JcBsgHLS9RS64HNxhc7bsxk4vmaWnf5j272UIeB2D0Zeuva7+HPI5CGZnJ6avwsNTSwYFvltrm+Fo3KRyX328NZesprMI2thuUveneMiRoZeJBX6Y12uoFiOq25mI9JeqY5SLzXClwoPAr+7bSU6f0uHLkwxwsejtv1sLf3ZPmic72Jd2PqvPpc3hNNqCR1GWROcPwyoorOUiNyhQ0vFSybsXXWzmujmOTi4CCLdRnakVMBbd6n1h9qNSfWrpYtfcEh1sGezBesvMxxARXcphthO1JmObj/PFkODeD7IWANqdQeQQ0HgAwpBdXBchprovz+All6IXt1AEyUsiMB3M2rIiKJ4YnNhAVdkQmdhvctg1eK2MCkIYEoJns5O7YcVHeRUZIXatZ/LTvxtWvCl7f5nOvw0hv8SEiXSkHJ5agGZAAAAA==',
            'data:image/webp;base64,UklGRqAEAABXRUJQVlA4IJQEAACwFgCdASpIAEgAPmEoj0UkIqEXrAU4QAYEtgBnyc6+P81So/4L716qvzdub/yR1APMA/WH9QOsR5gP2g/Y7sIegB+13WAegB+pvpvfth8IP7hfsl7UF3reFj6ThjlA8GdKnMe8cv077Bh7BjD912orsEP83wyIywyEXaMnIWiWVlCfGHxceAvu7PPm3TWQWIMDL5pto0NFR9ciEZG3l81uzGa0tb+tPcm/S/Wk7L6BkcXzxMSyjkj8KV5o11uAAP79VJsXIRk8cbNZgO7JTUN4sww7vacNZJXH2ABQn/Tyk9M6WXj9Xv/6DjXefEAckEyu7z4N0YaCAs3rhXbUYLEqRHdn+CFc1ofmXFOpxq2+NlJGR+aDVpOoYw1jO8Z7Bmd0j84m6DqndIytKgYmKP5JwPSPdf/mTF5pFOkzkNv3s7nmhX7lPISLUuGHMu0jDaX7+5itxkg4LtBUsXxTPw/tE2rSPpVhXCJWnn85/AefDPo336MHTMmn/C2gzD7bbd6tF+eSNqoIBly7tPxNs2BtEnoCBrWZfBp15a02IttpNtmTR0I3WchucuRjJe/318zun72YgWkf780cTi0Go1njy3RnK8avEYqha/TmOgOSCNuIeA2E5um9r/SUXRIDihSFHLFFpG81Mkci5EGAwsGl25gmChpebHvW4vrbI+rT/98bSntzrG6yNW3xILWJJJOKU3jZv+nKmMifoG2UUKaTGi/KV8/dsRttInUBWo2XER5lfTEJbeNpm9l55psW8+QiasT4674GTjf6r39WE/Uog95NlS6JXlBQEbKIuj3XELtgFlYqp/lJ37oy4STN8ekM4wNVxpUpYdOnMU/HWOs25aKp8l2hzqeylYdymX+82q3zPfrxjI9t7z2II0+dB9mtU3WTIf4MeqOGH8c14T3/lIQMva91K3iyNG8eaPYX7orV/qM7hh87zsQGAJXQ/CGar03U2BQuI5G6ZNI3V/3VRvo4ZzOw7AFNVWhj4opLuhQ1QFM6OR0DvKhb5SyNaQvAeaVplkXNQZbaO1O44xxln5MdELo82ePJKQu66SNk3hc1FmTrPRQ/Q84DKW2oKp+XKjZeCRucjGlWCQwsLFVOG5X+gRss7zwPGSlWq2fbOrE+jsOS0ZbMH2LWLxC0I/UK1U/P9NvJxllmECAzavUu8U6BmVzZxDA9Nl85k1stmj0TW3tfdA/z+mIAwKPxXbs9I1oJwVkxhzNnCjYHdnWlsaf4xSdo/qUzR9Hrftm4PcwyE5M7yxy2WZfmf4pmu57cCi/2f9HaB4JEa2+AjeJmH3NMAOOadTx2fxKgH+KM0+2VjbHttHFZnG8LWpeIPpXMTjzsM0BJ8vjYw08Xv3PA99HvZuAbtxsMf98I9qn8r+2rMEYPcGCJFivSxxpw/3wyaOuxnE62jWdzd96I+pp2C527eY7a04d4JETZF7n5ufTwe0miYVuxJw+5rv2Aih+unYFemoyFR1lbjTxp8vanj43Rauvr67Lvjvkl/Eq/rsrBPfVPu/qK7PNqReekvZkSRl5s2NRq7ZlgVMGXNCZPeAAAAA==',
            'data:image/webp;base64,UklGRkoDAABXRUJQVlA4ID4DAAAwEgCdASpIAEgAPmEokEWkIqGYWd1UQAYEswBiiQavfze+9cbfxL4J5uWwHibdKnzAed10gH9m6iv0APLQ9kj9zPSWeRWNEtGbAxlHPnIq4SkRS5HJD1p+jOZO26YcPofwQznqcklknHiGF2QAyVin3423dCvoBjTeLyCRuqsCC7h1V+th+YbCd4IVoeeEQNTDPfKV8nIemidAAP7sn+fo9DGx6/7vN/283/bzb2ojMzNQbdIVEvdoqFkMt6Ocsa/TMs+rh/bHu14zvuy37MJyqx+FR7HaNHh3827iL7TnlD/f4Wr0FoQvbwLdeMDPxRN8MM7zphumEOlTP1CAEKfKe9YNQYINxP5IvDrvmkBZFgUcQ4vlFqhQ3vjGXviO55mD3Fzyd16zhrKM9loER+lIxjuoJ51CYmJeZhj1l/rqUrr0/HtQt6HSfKd2WJ0x8EWQ6ZqOvxDj7Te/GGoBRKdxBodqhp4ud8oKWZvUKj7W7/7bnmntaJHMdN2TOf8/ZYEQXcQQzq6a2sZNuDVmu3x2hRuAIlBIf9AWdwBF2q7e4CeFxD4pGmFIePfC7lG0SLTqmoZL0R1kqwtkCZ2nmcITz0VMlV/2U6dd4r/PA4kmbv/ERVsMKya4izLOPF73RzMCAxbhP8yXrjTf3m9353VD4LyGIchuQt4D3Ct6FYNDSa1xWukAfC6VPbRlopLGvPlpfBzyfWQ9793dPcVu/fx94vKQy3dcR6yA7T5jvId/OpxA2ZNK1IpZ8ULq2P3xls+j4stWy2CZHxo+GmrYF8Dg2LRaMDQ5wuWw0CDKwuU4LsJp7/5IX78x+zPRB/2mS93SN6hIZ1D9Uu5lzPIZHPyr4d1/+JC10/phQ/9saH36IsvQEQgw3O/PC48JhUQrqFq+zJcaekUl3s4l+vgufbtdzdQ8+lDoxYgmBhyJSeVtsYSLfpwYJn6HOYRieAJLPOqN1ET/5PHBj6PiU5FJtoxDNrdhHVPVqJ9AIM2vhnEinbPtYDcdTV8UfMfNMc0VB7QGlWdAis1AtdD5miVjxQWNW0fjr1YKIIc5I1CIAw6awfuPUvIX9dgmz4leSTPMaWkQbgJcVVzpvm0ggIAAAA==',
            'data:image/webp;base64,UklGRqoDAABXRUJQVlA4IJ4DAABQEwCdASpIAEgAPmEokEWkIqGXqq2IQAYEswBmDPe/Vevgwv3T8luZHE/j7nAbYDzAedB6IPQA/tfUN8+97JflAXgBXfGo6G/Ejpbpnfj9+pfRdQWB96vzxhqXQy4lA1Y/NYPllrx4kS7y7aeRL1+AR3iOIB+4VSmyUMWhCW1LiWhE7RbcqhzH0At/1PjfabKgAfpSulOFTeTE4y6Q1eZV6oBoAP7fOvQ+yselY9Kx81PxZa8HOphLqDEQcuDpU8ZsjVUd8S/D32WUYQVsCzppf7dsAPl5Ojx1QozTNsO2ErWgbz9MEBSRz1n9oPTCyy5TVTTqogRySqkzhXH55Oh8kOKDZ18lXTyfdI7HIrGd/AkMCd4f2jaTakLf6kx17qxmnWDDzvyP/zlOukM5Cg7dHRNngvn9cy7jDzV3TzsMHH+EMvfP2hI5g78cOMIidXui4dPJ7/64JJ9G+VxsN0C3XXQ9HK7b7xCNk72dR+MPq7/jPvn6GgCCOzoediORSRJ/x6z8CjEcYDp7q1No4PHW1mOCvjsBdPffAeeVE8/fO3po3yxDZzSM3PRUzZPGf3MedztfO2TKInp757w6Pp1sfdUB9WxfI8HwMqGSfKxtSQfNq23lPqcRlKm84ej57M0u5nC8EgcEcdAvJHzHz7DMumNds6hj5EsFTIi4lNgBXc/lssRUlHWe7o1kH/GMOgdJQD1eu5LFNYdNnczoulIGy+v/Lf7l3aeKNiVh3HNNdLfcU6FVddiCLDCncXjY91TJSTOdMXv5y6/jjneIRKo229qJ4c9iT/AfDfWA2cIpNUFvu+u/jc844P/neLz8Xtff9Iv8rV/+JNz/lzYV9Gbv/X/07G2v5CPDgruPCB7ggY1KTlwVKr9S2cveWgzzDshaWc0eNIYXjsPpT+HHH/De8haVxya+B7ghfKqs/wOIWSG/7ClR2eg08+s9TZU6rL9o4EHW/KA103RtXFNcPp7aIL/j/HzlfebL27ycqiyd25wAuCzAoLnSD+B9ZAjwI/TAnRusQCPndKKC/HNMq3nYqvVfQ1tONYQz4BaCiPn8FAUC3Nmrj9zPAxihyeTn1/X+4Mw7qly19tUJratqZFwGHnTqrcpaSIek6nRxT/UEkIFFYQ1bzuHuC1D/qw1U+KRkgOJ7o6AIfn4Ye7azs2iJuOawB/pzSCdpPJFKnKi2eIbDNOLuiJ1TfYZhI2QIKWIAAJ5XSYXv2F9Tw8IAAA==',
            'data:image/webp;base64,UklGRjoFAABXRUJQVlA4IC4FAAAQGACdASpIAEgAPmEqkEWkIqGUe27gQAYEswBgxB6+2kTucjtwPMB+s36q+0B+wHuA9AD+7f27rEPQA/YD0q/3A+Cn9xvSD//7zhfqfKjv391qhW4CV7zJ/2H9Df1D7A/62/7tDZVRW0t5uCulA1O9oU8MubdWye/0ONCOxcCXcord15bfM3wxs7begQhnfurvUekeJ1Ql4lIX2l+cu7dvSXQqhp0exnao4xq91ac+MUC76+rXWK/uRx8Yv+F5wUt+3pLhJgVlBAAA/uwc6qNOuz/64D//OA//0rHq420DnDLAXCfECKjPlnw/VHboDZXj74zdou9XarF79HyNtcFOVyTS0RSguVudUttVeID2hcjo6bNOL0kewK6ECQBvH323LSUclp8oDtd6W/TsYj4SrfmwR5H8CYi6RMvX1zdF5I6ew2tGZC77gGsX9kYNl3ru7Fuvmv3IKc+FrdxqXIQzsNxk3yr/VmLt2YxfkQlx9C+rCNv3L+/wA5e+bIspbf8JF7Kz/OLcGLVc8Bj9PfAI7vcj+gtlJ4JCpjJc0kfoZWQ1WPLBkp0LnFS5EP8sr/75NqgrfE082ERHn93HnYoUFjfHe5S3YWs+mSMn3G7SMRZVRXfJMTW/x56NKJpfN05/JvDIm1Cq3vHRflpV09A+ScB7JXo/gm/74LgVmt6hZ5BnBkMB9zeDYKRbCT84vyHKfIXfc+Kb7Igcm81+aQZH1DyIkJZxGSSvAS+bAVMF8i2Ul6MmEoD75GaMB9GZ67L/0An905j7u3CLrnu3VzKaYXugP1VpdfrU5KUrXMivX9i0rXUvAKsE91mf7Loy/g2y8/zbW6+KoVvOKklIt7Of5XsuDDbrggvKUQ26YnDmPGgfKOgpuh10Cx54T5WKKc08Q7cBkAj+DvjP4EfP+H3xYWP4JleA+7HvFAQSYLZP76d5Axmff3um59KseBo8nuzvzt/Pv5ywmDXEKWqcDjl0MkItCXx6mKcnW9tbST+0bsdCme6FATIPsGvcjf6Tyn3nA35f/6t41ZlS7rkoRZpThctuxpk8EvqbZPe+kY8R1QB3Hpofe6vRXiEnZBtS9PXZXZZ6w+soCn38OwtqUR1Te5ufRu9M+sP6LT47lSf9u4EVNEGXpJbQAMwVZjhOzjoNbrc19gqlC5Pd33hX/8XSVNwlLBWRvZACgAep8drMBokIbzngRyl3jnxWGMpwI7zBAa90nXjpW/dIU2sGJTgMmBIburUG9YB5xDMFCmCv/MKO9gAbV9IMjOZGlhZMyo+8PMKDrC2D4BLwBWPfm7YBbT0epospiZ16v2vlb7Vod8miwi5kwylGJgQKet9fXSsfGt5UH7bd6qHrVy1a6dCJdKRMRaubARjQoZ962eHku3yLXq0umKsMha70+tfUXZnTCXueAPq5XEY96WOWgdxHPpS0TG2ff7pfqjjqhR+37ff55M477W3ltXZ/w7aTfps2cHfL+MjtIF40H6o+QvWBb58oJP4E1o3WbYIeYouy8mA+/b5ZaXtfvSh/n43iFEzVtz/9e9cFP/ZxrL07L1f73Gds+8bSDTiLQFZ5yKf7TPUVuCjayfC3z+s7c1YKkv9M5o5o/PIKaPglHIk/ML958+v5C79TT/G3K/+FjTpIzbgLaVIGP66Royn49A2IRHQKmcjzX3QPvNCl6y3yaQzN7nyMBFO+0ybMzRkzX8QSmqPLYmWfC6L1MBvU3YtxucSwG/EnHhvqGsemcHUt0dy0vlHn3iP84WQqAwQAAAA=',
            'data:image/webp;base64,UklGRtgDAABXRUJQVlA4IMwDAADQEgCdASpIAEgAPmEqkEYkIqGhLhLq2IAMCWoAyjAIrH+zcUSdHrax1+oDzAOcp5gOg3/ofUA/uH+O6wD0APLm9kX+3uIwGB2XBi6oIaB5A32CC50TsdCSSrAw50kzCU6SzhRC3vNmNkKqPcBM7J9I3vUut9IdXMdCIY3KhBN6O/MyPXYj0gwBMiRT+IoPI+Q2wp63Yn94YNYpnNkIVAAA/vyTJ9iN6J7DxVzQ9zUzVnT0AhF/JB/dqomtWCGOVmbr0HnmMmlScBZM3+PE8m3t/Qs+nhjwSRbYRsCgXlCcti99AtsKiPtxMgKtkhGY5qKWeBkgGg0zEJqvT/9VdxmjRr3Uqj29XRWP0z/0jDLGPzG7temd7vYsLfSYzRYMhafKcaoysz+cxgBsYj7TdWLKfHHB9i3VqRk9VoC7E+Otv4aq9tqKuQ8c3FLNVerBF319tjoceY+lXQ/BiD0k/D4GbKcX/l1v2m5NA7VSjxYvClK9etzD6Q1c7f+mM82/aW9HdHn23jm0b7DvmY+JLUTNYTh2qI5JI2quqhy9nqk9dKaF1QkcFBEQPZlCfSal+aRgKZnbaA/gfsR+TFgtG+VguWBCLYI7Lzcv2DHZMSvxVnhsker8XqQnKSp4fvH87xODAhXdfqNEap95cuZYvlsqbCkfNDL2zPbko1BfULpB32JVH4KRLj0T3uKMP8Dyz/ZSwYmtkMUDxbU4Al1IHhSh1/Epp7zJdxtnXqzWYX+prDU61vBnFA/2bL3XgQ+Da9h3WDqAJg/+vKBUuBi/HvB/4aq3a2reKpgYc3EvNoA03GLVRIAefjLZJ8gL9tNixfRWsmPWLpdjHatkECfEEVRZ2UBfugKyB2HSZMecfCtubis9UNsfm6MvN3TPVlsc0QE7afavrG6czSLGlqjMHOyg5mjH78FfOVAp24QlZBTBuJCtcqXjrQgQD8lqP4Dc5LsyiE5cmtkC1gcgpoztJlh4P/g3h1zk2DHlM/+JtOgWpaKMNV+Lk3iT+1nesgEHLnNos95/37a8RpMC5uENNybjyq0buOMMzEG464ZhXXngtwVSZCdq8NWQe7kFFFcJywAqOjZ88nipv5BNMwsP5Ql2NJYI98ZRFjyJ1Tef5pVxC+E56LPJQlXmXRBDwUTL8W1kZncgaIFVj1z2lEdDTTpLiBgEWAfBk//k4v6M5dU+yHTb/udJTpmsOdSz4TrDPQn1G7qoBEbhZvwvGxz4rTlAd/QZUMKT43qZPqPCS3MCq+Z9Zk+HgfAYS65bfvEYllDtAR81QxaJRALgAAA=',
            'data:image/webp;base64,UklGRlgEAABXRUJQVlA4IEwEAACQFACdASpIAEgAPmEokEUkIqGWbAaoQAYEtgBkJ+t+L/Iz2WbP2ro99iD1L8aB7pfMB+xvrCegj0AP7T/gOsU9BPyzv3M+Ev+4/8X00miXu3l31TmZoT2L8hX/wOqGWmmukBasNaF7lOmABqeDyHnbVMJ/Bv7VaalBxW8Ye0M+EvbxXEBwHk+/E+h4Z38Mp09TXNToBGI2NvqFVrpuJliDLqpvVOZE04hCufDVcAD+9f0f/7pD+0h/aQ/30v/5vve2+nfdDajyZ7QZC2DfTE5HyVlW7e9ggJ42nLhrDVOuWkY45AqVN6sjBA9uo6wZfOavO7qLxZc7tJ9y+uq0RD25w12VNwaog/mShHE3SesTWHFIF23v2FIw+Kv2FLSvQuMvfVUvTBkPLv+8Nzynt8wFzOJ+JLAPrqQX30XIZD+KPNo4+cA+4R1MPBaSb0ioZU0kqRWUZ00FlDiu2HJqtwsCON8hEfxDW+pTLLJ6EOYUGz9Ycoz0beO4IH5uyNUJlmxOzcMnelrOB80vFQEBKsiFbVenPYumJStJmjgAP5rSylJi3XHz9hju8vW6jB/618xlcqmlDuFMcjDN34gxOFnS5e/rJjxc2tHPwftU2XJoHywVVY4feF2/QSReVK7E16xVPnUuS6Yf7thPjsxoOCQFTOE5YlbLmCHKUXxQtoHLgc3dsaBfEiAVqsbuDTEyZHIwbfmDy/YIo/dnlOzuIrQHR3sTPrPQRU9QbeVNM5Oe4BVGqvK8DFYkl07P9ynHalCfiQblw85lDZ1mhLpAclKC1rLVMIez833uvQrDb//pUNnFzyXGPBXyetf/qMIrMvsytHyKmec157od/ncvNtNfj7xknyhFI90XLCXt7uh1QQ0fRVb7KEtFYD/AD5n/NXHMvGD77Y9pJ37gYZM0AzQbznbsdvOA/2QGxXDJraMRR+lkmYL35skoSicWbeRGaCrm69CyV0wyNB708fC6LIoUAIjaPXTKT9zFIlvUpHrjrrjtoGy14FXf28V/kcj3rKdR1bf2Zr7be3ZU30b0Lw+lDjdyn7qfaB/c4vyd7nhx+38/GFBe+oq4kZmrRJUnmg7R3iZkNQKtvxfouKg7TpVYKEOIGtFS5dPTZv/aNtqT3tbfHMccDafhn/+oazdNwsqo0rWDxdMVMnevoLrW8+NZatNHsvEyXgMqyG0O/HW7R52tho9pEzmkNKfQpxH3gBT0//ln8IxCJuc9+a3Wrvan/KjkT7iahaSGQgY1T23v/6EMywZoVd6ei1ecbR48dlGpgY2qlz5vUXVSwSbPUlDbUXaBzv0x5PoNARzYdkzFpE+mEHPUU6fOrm/MD3RCtUuFE7mo36y6Wx6IBXAlytGZxFnqX02+LfCeFfWdi+LRvwTPn6aAfBJ87R7rIwCbKn8nr3iCQzOJ65OUGUxUjz1Z/OjRUZjSKNDjr0UFgnyJJMWZ5gt6BUlswjDgAA==',
        ];

        const SHUFFLE_MAX = 3;
        const MOVEOUT_MAX = 3;
        const TRAY_SIZE = 7;
        const HOLD_SIZE = 3;
        const UY_TILE_PCT = 7.4;
        const PERCENT_EDGE_X = 5.5;
        const PERCENT_EDGE_Y = 3.5;

        const boardEl = view.querySelector('[data-role="board"]');
        const trayEl = view.querySelector('[data-role="tray"]');
        const holdEl = view.querySelector('[data-role="hold"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const leftEl = view.querySelector('[data-role="left"]');
        const matchesEl = view.querySelector('[data-role="matches"]');
        const slotsEl = view.querySelector('[data-role="slots"]');
        const progFillEl = view.querySelector('[data-role="prog"]');
        const progTextEl = view.querySelector('[data-role="progtext"]');
        const moveBadgeEl = view.querySelector('[data-role="movebadge"]');
        const shufBadgeEl = view.querySelector('[data-role="shufbadge"]');
        const moveBtn = view.querySelector('[data-role="moveout"]');
        const shufBtn = view.querySelector('[data-role="shuffle"]');

        let tiles = [];
        let tray = [];
        let hold = [];
        let shuffles = 0;
        let moveouts = 0;
        let matches = 0;
        let moves = 0;
        let moveMode = false;
        let over = false;
        let endless = false;
        let layerMin = 0;
        let blockedSet = new Set();
        let metricCache = null;
        let layerBase = 0;
        let nodeMap = new Map();

        const uid = () => 'uy' + Math.random().toString(36).slice(2, 8);

        function shuffleArr(arr) {
            const a = arr.slice();
            for (let i = a.length - 1; i > 0; i -= 1) {
                const j = randInt(i + 1);
                const t = a[i]; a[i] = a[j]; a[j] = t;
            }
            return a;
        }

        function makeTiles(totalCards) {
            totalCards = totalCards || 144;
            const layerTotal = 10;
            const gridMaxX = 10;
            const gridMaxY = 8;
            const centerX = Math.floor(gridMaxX / 2);
            const centerY = 4;
            const pileShapes = ['middle', 'middle', 'castle', 'taper', 'middle'];
            const pileShape = pileShapes[randInt(pileShapes.length)];
            const stackPairs = [];
            const stackPlans = stackPairs.reduce((acc, pair) => {
                const height = 3 + randInt(6);
                const baseLayer = Math.max(0, randInt(Math.max(1, layerTotal - height)));
                return acc.concat(pair.map((anchor) => ({ x: anchor.x, y: anchor.y, height, baseLayer })));
            }, []);
            const stackCards = stackPlans.reduce((sum, plan) => sum + plan.height, 0);
            const mainCards = totalCards - stackCards;

            const iconPool = shuffleArr(Array.from({ length: Math.ceil(totalCards / 3) }, (_, i) => [i % ICONS.length, i % ICONS.length, i % ICONS.length]).flat());
            const icons = iconPool.slice(0, totalCards);

            const layerWeights = Array.from({ length: layerTotal }, (_, i) => Math.pow(layerTotal - i, 1.22));
            const weightSum = layerWeights.reduce((a, b) => a + b, 0);
            let counts = layerWeights.map((w) => Math.max(2, Math.floor((mainCards * w) / weightSum)));
            let sum = () => counts.reduce((a, b) => a + b, 0);
            while (sum() < mainCards) {
                const i = counts.reduce((best, val, idx) => (idx && val < counts[idx - 1] + (idx < 4 ? 3 : 1) ? idx : best), 0);
                counts[i] += 1;
            }
            while (sum() > mainCards) {
                for (let i = counts.length - 1; i >= 0 && sum() > mainCards; i -= 1) if (counts[i] > 2) counts[i] -= 1;
            }
            for (let i = 1; i < counts.length; i += 1) if (counts[i] > counts[i - 1]) counts[i] = Math.max(2, counts[i - 1] - 1);
            while (sum() < mainCards) {
                let changed = false;
                for (let i = 0; i < counts.length && sum() < mainCards; i += 1) {
                    if (i === 0 || counts[i] + 1 <= counts[i - 1]) {
                        counts[i] += 1;
                        changed = true;
                    }
                }
                if (!changed) break;
            }

            const allowed = (shape, x, y, rx, ry, layer) => {
                const t = layer / Math.max(1, layerTotal - 1);
                const ax = Math.abs(x - centerX);
                const ay = Math.abs(y - centerY);
                if (shape === 'cross') return ax <= Math.max(1, rx * 0.22) || ay <= Math.max(1, ry * 0.28);
                if (shape === 'butterfly') return (ax >= 1 && ax <= rx && ay <= ry - ax * 0.22) || (ax <= 1 && ay <= Math.max(1, ry * 0.42));
                if (shape === 'castle') return ay <= ry && ax <= rx && (y >= 2 || ax <= rx * 0.45 || Math.round(ax) % 2 === 0);
                if (shape === 't') return (y <= 3 && ax <= rx) || (ax <= Math.max(1, rx * 0.28) && ay <= ry);
                if (shape === 'wings') return (ax >= Math.max(1, rx * 0.34) && ax <= rx && ay <= ry) || (ax <= Math.max(1, rx * 0.25) && ay <= ry * 0.55);
                if (shape === 'taper') return ax <= Math.max(1, rx - Math.max(0, y - 2) * (0.55 + t * 0.18)) && ay <= ry;
                return ay <= ry && ax <= Math.max(1, rx - Math.max(0, ay - 1) * 0.45);
            };

            const pointScore = (x, y, layer) => {
                const ax = Math.abs(x - centerX);
                const ay = Math.abs(y - centerY);
                const moduleBonus = (y === 1 && ax <= 3 ? -0.45 : 0)
                    + (x >= 3 && x <= 7 && y >= 3 && y <= 5 ? -0.35 : 0)
                    + ((x === 2 || x === 8) && y >= 2 && y <= 6 ? -0.32 : 0)
                    + ((x === 3 || x === 7) && y >= 6 ? -0.25 : 0);
                const gap = ((x * 5 + y * 7 + layer * 3) % (layer < 4 ? 19 : 9)) === 0 ? 0.9 : 0;
                return Math.hypot(ax / 1.25, ay) + moduleBonus + gap;
            };

            const selectSymmetric = (count, layer) => {
                const t = layer / Math.max(1, layerTotal - 1);
                const rx = Math.max(1, Math.round(5 - t * 3.1));
                const ry = Math.max(1, Math.round(4 - t * 2.4));
                const raw = [];
                for (let y = 0; y <= gridMaxY; y += 1) {
                    for (let x = 0; x <= gridMaxX; x += 1) {
                        if (allowed(pileShape, x, y, rx, ry, layer)) raw.push({ x, y, d: pointScore(x, y, layer) });
                    }
                }
                const center = raw.filter((p) => p.x === centerX).sort((a, b) => a.d - b.d);
                const pairs = [];
                raw.filter((p) => p.x < centerX).forEach((left) => {
                    const right = raw.find((p) => p.x === gridMaxX - left.x && p.y === left.y);
                    if (right) pairs.push({ left, right, d: (left.d + right.d) / 2 });
                });
                pairs.sort((a, b) => a.d - b.d);
                const selected = [];
                if (count % 2 && center.length) selected.push(center[0]);
                pairs.forEach((pair) => {
                    if (selected.length + 2 <= count) selected.push(pair.left, pair.right);
                });
                center.slice(count % 2 ? 1 : 0).forEach((p) => {
                    if (selected.length < count) selected.push(p);
                });
                return selected.slice(0, count).map((p) => ({ x: p.x, y: p.y }));
            };

            let iconIndex = 0;
            let id = 0;
            const out = [];
            counts.forEach((count, layer) => {
                selectSymmetric(count, layer).forEach((p) => {
                    out.push({ id: id, icon: icons[iconIndex], x: p.x, y: p.y, layer, gone: false });
                    iconIndex += 1;
                    id += 1;
                });
            });
            /* 一摞叠着的牌：叠在已有主层牌位上，看起来是“同一位置好几层”，
               而不是棋盘边上单独杵一张 */
            shuffleArr(out.slice()).slice(0, 2 + randInt(2)).forEach((spot) => {
                const extra = 1 + randInt(2);
                for (let i = 1; i <= extra; i += 1) {
                    out.push({
                        id: id, icon: icons[iconIndex % icons.length], x: spot.x, y: spot.y,
                        layer: Math.min(layerTotal - 1, (Number(spot.layer) || 0) + i), gone: false,
                    });
                    iconIndex += 1;
                    id += 1;
                }
            });
            return out;
        }

        function layerOffset(layer) {
            /* 原版那种层层错开：每上一层整体偏 0.38 格，看着是乱堆而不是排队 */
            const offsets = [
                { x: 0, y: 0 },
                { x: 0.38, y: 0.26 },
                { x: -0.38, y: 0.26 },
                { x: 0.38, y: -0.26 },
                { x: -0.38, y: -0.26 },
            ];
            return offsets[((layer % offsets.length) + offsets.length) % offsets.length];
        }

        /* 每张牌自己的固定小抖动（按 id 算，永远同一个值，不会漂）：把网格的整齐感打散 */
        function jitter(id, salt) {
            const v = Math.sin((Number(id) || 0) * 12.9898 + (salt || 0) * 78.233) * 43758.5453;
            return (v - Math.floor(v) - 0.5) * 0.12;
        }

        function tilePos(tile) {
            const off = layerOffset(tile.layer);
            return {
                x: tile.x + off.x + jitter(tile.id, 1),
                y: tile.y + off.y + jitter(tile.id, 2),
            };
        }

        function renderMetrics() {
            if (metricCache) return metricCache;
            const allPos = tiles.length ? tiles.map(tilePos) : [{ x: 0, y: 0 }];
            const minX = Math.min(...allPos.map((p) => p.x));
            const maxX = Math.max(...allPos.map((p) => p.x));
            const minY = Math.min(...allPos.map((p) => p.y));
            const maxY = Math.max(...allPos.map((p) => p.y));
            metricCache = { minX, minY, spanX: Math.max(1, maxX - minX), spanY: Math.max(1, maxY - minY), edge: PERCENT_EDGE_X };
            return metricCache;
        }

        let boardBox = null;

        /* 牌域在开局时算一次并固定下来：牌铺满整块棋盘，之后不管消掉多少都不再缩放 */
        function computeBox(list) {
            const pts = list.map(tilePos);
            const xs = pts.map((p) => p.x);
            const ys = pts.map((p) => p.y);
            const spanX = Math.max(1, Math.max(...xs) - Math.min(...xs));
            const spanY = Math.max(1, Math.max(...ys) - Math.min(...ys));
            return {
                minX: Math.min(...xs) - 0.5,
                minY: Math.min(...ys) - 0.5,
                spanX: spanX + 1,
                spanY: spanY + 1,
            };
        }

        function renderPoint(tile) {
            const pos = tilePos(tile);
            const b = boardBox || { minX: -0.5, minY: -0.5, spanX: 11, spanY: 9 };
            const exX = PERCENT_EDGE_X;
            const exY = PERCENT_EDGE_Y;
            return {
                left: exX + ((pos.x - b.minX) / b.spanX) * (100 - exX * 2),
                top: exY + ((pos.y - b.minY) / b.spanY) * (100 - exY * 2),
            };
        }

        function activeTiles() {
            return tiles.filter((t) => !t.gone);
        }

        function computeBlocked() {
            const alive = activeTiles();
            const blocked = new Set();
            const bb = boardBox || { minX: -0.5, minY: -0.5, spanX: 11, spanY: 9 };
            /* 牌是按格子摆在固定的百分比位置上的，宽高只由棋盘和格子决定，
               所以遮挡直接用格子坐标算，不去读 DOM 矩形——
               读矩形会被过渡动画、滚动条、临时的 hover/active 缩放带偏，
               算出来的“被压”状态一跳一跳，看起来就像牌自己在乱动 */
            const twx = (UY_TILE_PCT * bb.spanX) / (100 - PERCENT_EDGE_X * 2);
            const twy = (UY_TILE_PCT * bb.spanX) / (100 - PERCENT_EDGE_Y * 2);
            /* 严格按“画在上面的先判”来算：最后画的在最上面，它不可能是被压的那个，
               依次往下，只要跟上面任何一张重叠超过两成就压住。
               这样“看得见的上下”和“点得到点不到”用的是同一个顺序，不会再出现
               看着暗的（不可点）反而压在看着亮的（可点）上面 */
            const order = alive.slice().sort((a, b) => a.layer - b.layer || a.id - b.id).reverse();
            const placed = [];
            order.forEach((tile) => {
                /* 注意用 tilePos：牌实际画在哪儿是带层偏移和每张牌固定抖动的，
                   判定如果只看裸网格坐标，就会跟眼睛差半格，出现“看着被压住却点得到” */
                const pos = tilePos(tile);
                const hit = placed.some((q) => {
                    /* 判定顺序就是 z-index 顺序（layer 再 id），所以同一层之间
                       也有一条确定的上下：后画的那张确实压在先画的那张身上 */
                    const dx = Math.abs(pos.x - q.p.x);
                    const dy = Math.abs(pos.y - q.p.y);
                    /* 只要两牌矩形有任何一处相交（哪怕一两个像素的边角），
                       画面上它就是被盖住的，判定就必须算被压，
                       不再留“重叠不到 X% 不算”的余量 */
                    return dx < twx && dy < twy;
                });
                if (hit) blocked.add(tile.id);
                placed.push({ p: pos, tile: tile });
            });
            return blocked;
        }

        function syncBoard(alive) {
            const live = new Set(alive.map((t) => t.id));
            nodeMap.forEach((node, id) => {
                if (!live.has(id)) { node.remove(); nodeMap.delete(id); }
            });
            /* 层序就是可见的叠放顺序：先画的在下、后画的在上。
               z-index 直接用这个排序的下标，保证“看得见的上下”和“点得到点不到”是同一套顺序 */
            alive.slice().sort((a, b) => a.layer - b.layer || a.id - b.id).forEach((tile, order) => {
                let node = nodeMap.get(tile.id);
                if (!node) {
                    node = document.createElement('button');
                    node.type = 'button';
                    node.className = 'mgc-uy-tile';
                    node.dataset.id = String(tile.id);
                    const artI = (Number(tile.icon) || 0) % UY_ART.length;
                    node.textContent = '';
                    node.style.backgroundImage = 'url(' + UY_ART[artI] + ')';
                    boardEl.appendChild(node);
                    nodeMap.set(tile.id, node);
                }
                const p = renderPoint(tile);
                const blocked = blockedSet.has(tile.id);
                const lx = p.left.toFixed(2) + '%';
                const ly = p.top.toFixed(2) + '%';
                if (node.style.left !== lx) node.style.left = lx;
                if (node.style.top !== ly) node.style.top = ly;
                const z = String(20 + order);
                if (node.style.zIndex !== z) node.style.zIndex = z;
                node.classList.toggle('blocked', blocked);
            });
        }

        function slotHTML(card, pickable, index) {
            if (!card) return '<div class="mgc-uy-slot"></div>';
            const cls = 'mgc-uy-chip' + (pickable ? ' pickable' : '');
            const attr = pickable ? ' data-i="' + index + '"' : '';
            const artI = (Number(card.icon) || 0) % UY_ART.length;
            return '<div class="mgc-uy-slot"><button type="button" class="' + cls + '"' + attr
                + ' style="background-image:url(' + UY_ART[artI] + ')"></button></div>';
        }

        function syncSlots() {
            const holdHtml = Array.from({ length: HOLD_SIZE }, (_, i) => slotHTML(hold[i], false, i)).join('');
            const trayHtml = Array.from({ length: TRAY_SIZE }, (_, i) => slotHTML(tray[i], moveMode, i)).join('');
            holdEl.innerHTML = holdHtml;
            trayEl.innerHTML = trayHtml;
        }

        function save() {
            if (over) return;
            LS.set('uyState', {
                tiles, tray, hold, shuffles, moveouts, matches, moves, boardBox, endless,
            });
        }

        function validState(s) {
            if (!s || !Array.isArray(s.tiles) || !s.tiles.length) return null;
            if (!s.tiles.every((t) => t && Number.isFinite(t.x) && Number.isFinite(t.y) && Number.isFinite(t.layer))) return null;
            if (!Array.isArray(s.tray) || !Array.isArray(s.hold)) return null;
            return {
                tiles: s.tiles.map((t) => ({ id: Number(t.id) || 0, icon: Number(t.icon) || 0, x: t.x, y: t.y, layer: t.layer, gone: !!t.gone })),
                tray: s.tray.slice(0, TRAY_SIZE).map((c) => ({ icon: Number(c.icon) || 0 })),
                hold: s.hold.slice(0, HOLD_SIZE).map((c) => ({ icon: Number(c.icon) || 0 })),
                boardBox: s.boardBox && Number.isFinite(s.boardBox.spanX) && s.boardBox.spanX > 0
                    ? { minX: s.boardBox.minX, minY: s.boardBox.minY, spanX: s.boardBox.spanX, spanY: s.boardBox.spanY }
                    : null,
                shuffles: Number(s.shuffles) || 0,
                moveouts: Number(s.moveouts) || 0,
                matches: Number(s.matches) || 0,
                moves: Number(s.moves) || 0,
                endless: !!s.endless,
            };
        }

        function flash(html, sticky) {
            msgEl.innerHTML = html;
            msgEl.className = 'mgc-msg mgc-show ' + (sticky ? 'mgc-over' : 'mgc-toast');
            clearTimeout(flash._t);
            if (!sticky) flash._t = setTimeout(() => { msgEl.className = 'mgc-msg'; }, 1400);
        }

        function draw() {
            const alive = activeTiles();
            const rect0 = boardEl.getBoundingClientRect();
            const bb = boardBox || { spanX: 11, spanY: 9 };
            /* 比例和字号只在真的变了才写，避免每一帧都回写样式把自己顶得来回抖 */
            const ar = String((bb.spanX / bb.spanY).toFixed(3));
            if (boardEl.dataset.ar !== ar) { boardEl.dataset.ar = ar; boardEl.style.aspectRatio = ar; }
            if (boardEl.dataset.tileSet !== '1') { boardEl.dataset.tileSet = '1'; boardEl.style.setProperty('--uy-tile', UY_TILE_PCT + '%'); }
            const fsW = Math.round(rect0.width);
            if (fsW && Math.abs(fsW - (Number(boardEl.dataset.fsW) || 0)) >= 8) {
                boardEl.dataset.fsW = String(fsW);
                const cellPct = (100 - PERCENT_EDGE_X * 2) / bb.spanX;
                boardEl.style.setProperty('--uy-fs', Math.round(Math.max(10, fsW * (cellPct / 100) * 0.55)) + 'px');
            }
            layerMin = tiles.length ? Math.min(...tiles.map((t) => Number(t.layer) || 0)) : 0;
            /* 先把牌子摆好再算遮挡：判定按屏幕上的真实矩形来，和眼睛看到的完全一致，
               不会再出现“明明被压着，却点得到，一点它就跑了” */
            syncBoard(alive);
            blockedSet = computeBlocked();
            alive.forEach((t) => {
                const node = nodeMap.get(t.id);
                if (node) node.classList.toggle('blocked', blockedSet.has(t.id));
            });
            syncSlots();
            const cleared = Math.max(0, tiles.length - alive.length);
            const progress = tiles.length ? Math.round((cleared / tiles.length) * 100) : 0;
            leftEl.textContent = String(alive.length);
            matchesEl.textContent = String(matches);
            slotsEl.textContent = Math.min(tray.length, TRAY_SIZE) + '/' + TRAY_SIZE;
            progFillEl.style.width = endless ? '0%' : progress + '%';
            progTextEl.textContent = endless ? ('已消 ' + matches + ' 组') : ('进度 ' + progress + '%');
            moveBadgeEl.textContent = String(Math.max(0, MOVEOUT_MAX - moveouts));
            shufBadgeEl.textContent = String(Math.max(0, SHUFFLE_MAX - shuffles));
            moveBtn.disabled = moveouts >= MOVEOUT_MAX || !tray.length || over;
            shufBtn.disabled = shuffles >= SHUFFLE_MAX || !alive.length || over;
            moveBtn.classList.toggle('active', moveMode);
        }

        function extendEndless() {
            const next = makeTiles(144);
            const alive = activeTiles();
            const offset = Math.max(-1, ...tiles.map((t) => Number(t.id) || 0)) + 1;
            const minL = Math.min(0, ...alive.map((t) => Number(t.layer) || 0));
            const nextMax = next.reduce((mm, t) => Math.max(mm, Number(t.layer) || 0), 0);
            const drop = minL - nextMax - 1;
            tiles = alive.concat(next.map((t) => Object.assign({}, t, {
                id: t.id + offset,
                layer: (Number(t.layer) || 0) + drop,
            })));
            layerMin = Math.min(...tiles.map((t) => Number(t.layer) || 0));
            flash('新的一层从底下垫上来了');
            draw();
            save();
        }

        function maybeExtendEndless() {
            if (!endless || over) return;
            const threshold = Math.max(50, Math.floor(144 * 0.24));
            if (activeTiles().length <= threshold) extendEndless();
        }

        function finish() {
            if (endless) { extendEndless(); return; }
            over = true;
            const score = Math.max(0, 5000 - Math.round((moves || 0) * 30) - shuffles * 300);
            const best = Math.max(Number(LS.get('uyBest', 0)) || 0, score);
            LS.set('uyBest', best);
            LS.set('uyState', null);
            flash('<span>全部消除 · ' + score + ' 分</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">再来一局</button>', true);
        }

        function fail() {
            over = true;
            LS.set('uyState', null);
            flash('<span>槽位满了 · 已消 ' + matches + ' 组</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">再来一局</button>', true);
        }

        function resolveTriples() {
            const counts = {};
            tray.concat(hold).forEach((c) => { counts[c.icon] = (counts[c.icon] || 0) + 1; });
            let got = 0;
            Object.keys(counts).forEach((key) => {
                const icon = Number(key);
                while (counts[key] >= 3) {
                    let need = 3;
                    const take = (arr) => {
                        for (let i = arr.length - 1; i >= 0 && need > 0; i -= 1) {
                            if (arr[i].icon === icon) { arr.splice(i, 1); need -= 1; }
                        }
                    };
                    take(tray);
                    take(hold);
                    if (need !== 0) break;
                    matches += 1;
                    got += 1;
                    counts[key] -= 3;
                }
            });
            return got;
        }

        function pick(id) {
            if (over || moveMode) return;
            const tile = tiles.find((t) => t.id === id && !t.gone);
            if (!tile || blockedSet.has(tile.id)) return;
            tile.gone = true;
            tray.push({ icon: tile.icon });
            moves += 1;
            const got = resolveTriples();
            if (got) {
                const el = boardEl.querySelector('.mgc-uy-tile[data-id="' + id + '"]');
                if (el) el.classList.add('gone');
            }
            if (tray.length > TRAY_SIZE) { draw(); fail(); return; }
            if (!activeTiles().length && !tray.length && !hold.length) { draw(); finish(); return; }
            if (endless) maybeExtendEndless();
            if (tray.length >= TRAY_SIZE - 1) flash('槽位快满了');
            draw();
            save();
        }

        function shuffleBoard() {
            if (over || shuffles >= SHUFFLE_MAX) return;
            const alive = activeTiles();
            if (!alive.length) return;
            const icons = shuffleArr(alive.map((t) => t.icon));
            alive.forEach((t, i) => { t.icon = icons[i]; });
            nodeMap.forEach((node, id) => {
                const t = tiles.find((x) => x.id === id);
                if (t) node.style.backgroundImage = 'url(' + UY_ART[(Number(t.icon) || 0) % UY_ART.length] + ')';
            });
            shuffles += 1;
            draw();
            save();
        }

        function toggleMoveOut() {
            if (over || moveouts >= MOVEOUT_MAX || !tray.length) return;
            moveMode = !moveMode;
            draw();
        }

        function moveOut(i) {
            if (!moveMode || over || moveouts >= MOVEOUT_MAX || !tray[i]) return;
            if (hold.length >= HOLD_SIZE) { flash('暂存三格已经满了'); moveMode = false; draw(); return; }
            hold.push(tray.splice(i, 1)[0]);
            moveouts += 1;
            moveMode = false;
            resolveTriples();
            draw();
            save();
        }

        function start(fresh) {
            const s = fresh ? null : validState(LS.get('uyState', null));
            over = false;
            moveMode = false;
            blockedSet = new Set();
            metricCache = null;
            nodeMap.forEach((n) => n.remove());
            nodeMap = new Map();
            boardEl.innerHTML = '';
            if (s) {
                tiles = s.tiles;
                endless = !!s.endless;
                boardBox = s.boardBox || computeBox(s.tiles);
                tray = s.tray;
                hold = s.hold;
                shuffles = s.shuffles;
                moveouts = s.moveouts;
                matches = s.matches;
                moves = s.moves;
            } else {
                tiles = makeTiles(144);
                boardBox = computeBox(tiles);
                tray = [];
                hold = [];
                shuffles = 0;
                moveouts = 0;
                matches = 0;
                moves = 0;
            }
            requestAnimationFrame(() => { draw(); save(); });
            draw();
            save();
        }

        boardEl.addEventListener('click', (e) => {
            const el = e.target.closest('.mgc-uy-tile');
            if (!el || !boardEl.contains(el)) return;
            const id = Number(el.dataset.id);
            if (over) return;
            if (blockedSet.has(id)) { flash('这张被上面的牌压住了'); return; }
            pick(id);
        });

        trayEl.addEventListener('click', (e) => {
            const el = e.target.closest('.mgc-uy-chip.pickable');
            if (!el) return;
            moveOut(Number(el.dataset.i));
        });

        view.querySelector('[data-role="shuffle"]').addEventListener('click', shuffleBoard);
        view.querySelector('[data-role="moveout"]').addEventListener('click', toggleMoveOut);
        view.querySelector('[data-role="new"]').addEventListener('click', () => start(true));
        const endlessBtn = view.querySelector('[data-role="endless"]');
        function syncEndlessBtn() {
            endlessBtn.textContent = '♾';
            endlessBtn.title = endless ? '无尽模式（点一下切回普通）' : '切到无尽模式';
            endlessBtn.classList.toggle('on', endless);
        }
        endlessBtn.addEventListener('click', () => {
            endless = !endless;
            syncEndlessBtn();
            start(true);
        });
        msgEl.addEventListener('click', (e) => {
            if (!e.target.closest('button[data-act]')) return;
            msgEl.className = 'mgc-msg';
            start(true);
        });

        if (window.__MGC_DEBUG) {
            window.__uy = {
                get tiles() { return tiles; },
                get tray() { return tray; },
                get hold() { return hold; },
                get blocked() { return blockedSet; },
                get matches() { return matches; },
                draw, start, pick,
            };
        }

        syncEndlessBtn();
        start(false);

        return {
            activate() { requestAnimationFrame(() => { draw(); }); },
            deactivate() {},
            onKey() { return false; },
        };
    }

    /* -------------------------------------------------------------- 土耳其方块 */
    function createGameTurkey(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-turkey">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>分数</span><b data-role="score">0</b></div>
                    <div class="mgc-stat"><span>消除</span><b data-role="lines">0</b></div>
                    <div class="mgc-stat"><span>连击</span><b data-role="combo">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">⟳ 重玩</button>
                </div>
                <div class="mgc-turkey-danger"><i data-role="danger"></i><b data-role="dangertext">安全</b></div>
                <div class="mgc-turkey-wrap" data-role="wrap">
                    <div class="mgc-turkey-board" data-role="board"></div>
                    <div class="mgc-msg" data-role="msg"></div>
                </div>
                <div class="mgc-turkey-tools">
                    <button type="button" class="mgc-turkey-tool" data-tool="thunder">☁ 云雷<b data-role="tThunder">3</b></button>
                    <button type="button" class="mgc-turkey-tool" data-tool="stardust">✦ 星尘<b data-role="tStardust">3</b></button>
                    <button type="button" class="mgc-turkey-tool" data-tool="hammer">🔨 粉碎<b data-role="tHammer">3</b></button>
                </div>
            </div>`;

        const W = 8;
        const H = 10;
        const COLORS = ['#df8d8d', '#e3c178', '#7fc0b6', '#89aede', '#b9a3dd'];
        const boardEl = view.querySelector('[data-role="board"]');
        const wrapEl = view.querySelector('[data-role="wrap"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const scoreEl = view.querySelector('[data-role="score"]');
        const linesEl = view.querySelector('[data-role="lines"]');
        const comboEl = view.querySelector('[data-role="combo"]');
        const dangerEl = view.querySelector('[data-role="danger"]');
        const dangerTextEl = view.querySelector('[data-role="dangertext"]');

        const delay = (ms) => new Promise((r) => setTimeout(r, ms));
        let st = null;
        let cell = 40;
        let busy = false;
        let over = false;
        let selectedTool = '';
        let drag = null;
        let runId = 0;

        const rid = () => 'tk' + Math.random().toString(36).slice(2, 8);

        function rowBlocks(row, needOne) {
            const top = st && st.blocks ? Math.min(...st.blocks.map((b) => b.row)) : H;
            const maxOcc = top <= 2 ? 5 : 7;
            const wantOne = needOne || top <= 1 || ((st && st.noOneRows) || 0) >= 4;
            for (let tries = 0; tries < 80; tries += 1) {
                const occ = Math.max(4, Math.min(maxOcc, 4 + Math.floor(Math.random() * 4)));
                let lengths = [];
                let left = occ;
                if (wantOne) { lengths.push(1); left -= 1; }
                while (left > 0 && lengths.length < 4) {
                    const maxLen = (st && st.fourRows >= 2) ? Math.min(3, left) : Math.min(4, left);
                    const l = Math.min(left, 1 + Math.floor(Math.random() * maxLen));
                    lengths.push(l);
                    left -= l;
                }
                if (left > 0) continue;
                if (lengths.length < 2 || lengths.length > 4) continue;
                lengths = lengths.slice().sort(() => Math.random() - 0.5);
                const cells = Array(W).fill(0);
                const blocks = [];
                for (let i = 0; i < lengths.length; i += 1) {
                    const len = lengths[i];
                    const starts = [];
                    for (let c = 0; c <= W - len; c += 1) {
                        let ok = true;
                        for (let k = 0; k < len; k += 1) if (cells[c + k]) ok = false;
                        if (ok) starts.push(c);
                    }
                    if (!starts.length) break;
                    const col = starts[randInt(starts.length)];
                    for (let k = 0; k < len; k += 1) cells[col + k] = 1;
                    blocks.push({ id: rid(), row, col, len, color: COLORS[randInt(COLORS.length)] });
                }
                const used = cells.filter(Boolean).length;
                if (blocks.length === lengths.length && used >= 1 && used <= 7 && (!wantOne || blocks.some((b) => b.len === 1))) return blocks;
            }
            return [
                { id: rid(), row, col: randInt(W), len: 1, color: COLORS[randInt(COLORS.length)] },
                { id: rid(), row, col: randInt(W - 1), len: 2, color: COLORS[randInt(COLORS.length)] },
            ];
        }

        function newState() {
            const blocks = [];
            let ones = 0;
            for (let r = 6; r < H; r += 1) {
                rowBlocks(r, ones < 2).forEach((b) => {
                    if (b.len === 1) ones += 1;
                    blocks.push(b);
                });
            }
            return {
                blocks, score: 0, lines: 0, combo: 0, moves: 0,
                tools: { thunder: 3, stardust: 3, hammer: 3 },
                noOneRows: 0, fourRows: 0, cellsH: {},
            };
        }

        function grid(ignore) {
            const g = Array.from({ length: H }, () => Array(W).fill(null));
            st.blocks.forEach((b) => {
                if (b.id === ignore) return;
                for (let c = b.col; c < b.col + b.len; c += 1) if (b.row >= 0 && b.row < H && c >= 0 && c < W) g[b.row][c] = b;
            });
            return g;
        }

        function highestRow() {
            return st && st.blocks.length ? Math.min(...st.blocks.map((b) => b.row)) : H;
        }

        function canAt(b, col) {
            if (col < 0 || col + b.len > W) return false;
            const g = grid(b.id);
            for (let c = col; c < col + b.len; c += 1) if (g[b.row] && g[b.row][c]) return false;
            return true;
        }

        function gravity() {
            let any = true;
            while (any) {
                any = false;
                const bs = st.blocks.slice().sort((a, b) => b.row - a.row);
                bs.forEach((b) => {
                    if (b.row >= H - 1) return;
                    const g = grid(b.id);
                    let ok = true;
                    for (let c = b.col; c < b.col + b.len; c += 1) if (g[b.row + 1] && g[b.row + 1][c]) ok = false;
                    if (ok) { b.row += 1; any = true; }
                });
            }
        }

        function fullRows() {
            const g = grid();
            const rows = [];
            for (let r = 0; r < H; r += 1) if (g[r].every(Boolean)) rows.push(r);
            return rows;
        }

        function occupiedRows() {
            return new Set(st.blocks.map((b) => b.row).filter((r) => r >= 0 && r < H)).size;
        }

        function save() {
            LS.set('turkeyState', {
                blocks: st.blocks, score: st.score, lines: st.lines, combo: st.combo,
                moves: st.moves, tools: st.tools, noOneRows: st.noOneRows, fourRows: st.fourRows,
            });
        }

        function loadState() {
            const s = LS.get('turkeyState', null);
            if (!s || !Array.isArray(s.blocks) || !s.blocks.length) return null;
            if (!s.blocks.every((b) => b && Number.isFinite(b.row) && Number.isFinite(b.col) && Number.isFinite(b.len))) return null;
            return {
                blocks: s.blocks.map((b) => ({ id: String(b.id || rid()), row: b.row, col: b.col, len: b.len, color: b.color })),
                score: Number(s.score) || 0, lines: Number(s.lines) || 0, combo: Number(s.combo) || 0,
                moves: Number(s.moves) || 0,
                tools: Object.assign({ thunder: 3, stardust: 3, hammer: 3 }, s.tools || {}),
                noOneRows: Number(s.noOneRows) || 0, fourRows: Number(s.fourRows) || 0, cellsH: {},
            };
        }

        function layout() {
            const w = Math.max(240, wrapEl.clientWidth || view.clientWidth || 320);
            cell = Math.max(26, Math.floor((w - 12) / W));
            boardEl.style.setProperty('--tk-cell', cell + 'px');
            boardEl.style.height = (cell * H) + 'px';
        }

        function render() {
            if (!st) return;
            const live = new Set(st.blocks.map((b) => b.id));
            const existing = new Map();
            Array.from(boardEl.children).forEach((el) => { if (el.dataset.id) existing.set(el.dataset.id, el); });
            existing.forEach((el, id) => { if (!live.has(id)) el.remove(); });
            st.blocks.forEach((b) => {
                let el = existing.get(b.id);
                if (!el) {
                    el = document.createElement('div');
                    el.className = 'mgc-turkey-block';
                    el.dataset.id = b.id;
                    boardEl.appendChild(el);
                }
                el.style.setProperty('--c', b.color);
                el.style.left = (b.col * cell + 2) + 'px';
                el.style.top = (b.row * cell + 2) + 'px';
                el.style.width = (b.len * cell - 4) + 'px';
                el.classList.toggle('sel', !!drag && drag.id === b.id);
            });
            scoreEl.textContent = String(st.score);
            linesEl.textContent = String(st.lines);
            comboEl.textContent = String(st.combo || 0);
            view.querySelector('[data-role="tThunder"]').textContent = String(st.tools.thunder);
            view.querySelector('[data-role="tStardust"]').textContent = String(st.tools.stardust);
            view.querySelector('[data-role="tHammer"]').textContent = String(st.tools.hammer);
            const high = highestRow();
            const filled = high >= H ? 0 : H - high;
            const lvl = high <= 0 ? 'critical' : high <= 1 ? 'danger' : high <= 3 ? 'warn' : 'safe';
            dangerEl.className = 'mgc-turkey-danger-bar ' + lvl;
            dangerEl.innerHTML = Array.from({ length: 10 }, (_, i) => '<span class="' + (i < filled ? 'on' : '') + '"></span>').join('');
            dangerTextEl.textContent = lvl === 'safe' ? '安全' : lvl === 'warn' ? '注意' : '危险';
            view.querySelectorAll('.mgc-turkey-tool').forEach((b) => {
                b.classList.toggle('active', selectedTool === b.dataset.tool);
                b.disabled = (st.tools[b.dataset.tool] || 0) <= 0 || over;
            });
        }

        function flash(text, hold) {
            msgEl.innerHTML = text;
            msgEl.classList.add('mgc-show');
            clearTimeout(flash._t);
            if (!hold) flash._t = setTimeout(() => msgEl.classList.remove('mgc-show'), 1500);
        }

        function showCombo(text) {
            const el = document.createElement('div');
            el.className = 'mgc-turkey-combo';
            el.textContent = text;
            boardEl.appendChild(el);
            setTimeout(() => el.remove(), 900);
        }

        function particles(row, color) {
            for (let i = 0; i < 10; i += 1) {
                const el = document.createElement('i');
                el.className = 'mgc-turkey-particle';
                el.style.left = (Math.random() * W * cell) + 'px';
                el.style.top = (row * cell + Math.random() * cell) + 'px';
                el.style.setProperty('--c', color || COLORS[randInt(COLORS.length)]);
                el.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px');
                el.style.setProperty('--dy', (Math.random() * 50 - 25) + 'px');
                boardEl.appendChild(el);
                setTimeout(() => el.remove(), 460);
            }
        }

        async function settle(countCombo) {
            const my = runId;
            let chain = 0;
            let total = 0;
            gravity();
            render();
            await delay(110);
            if (my !== runId) return total;
            let rows = fullRows();
            while (rows.length) {
                chain += 1;
                rows.forEach((r) => {
                    const el = document.createElement('div');
                    el.className = 'mgc-turkey-rowflash';
                    el.style.top = (r * cell) + 'px';
                    boardEl.appendChild(el);
                    setTimeout(() => el.remove(), 240);
                });
                await delay(170);
                if (my !== runId) return total;
                rows.forEach((r) => particles(r));
                st.blocks = st.blocks.filter((b) => !rows.includes(b.row));
                const base = 100 * rows.length * rows.length;
                const mult = 1 + (chain - 1) * 0.5;
                st.score += Math.round(base * mult);
                st.lines += rows.length;
                total += rows.length;
                render();
                await delay(210);
                if (my !== runId) return total;
                gravity();
                render();
                await delay(110);
                if (my !== runId) return total;
                rows = fullRows();
            }
            if (countCombo) {
                if (total) {
                    st.combo += 1;
                    if (st.combo >= 2) {
                        st.score += 50 * (st.combo - 1);
                        showCombo('COMBO ×' + st.combo);
                    }
                } else {
                    st.combo = 0;
                }
            }
            return total;
        }

        function addGeneratedRow(row) {
            const bs = rowBlocks(row);
            const hasOne = bs.some((b) => b.len === 1);
            const occ = bs.reduce((a, b) => a + b.len, 0);
            st.noOneRows = hasOne ? 0 : (st.noOneRows || 0) + 1;
            st.fourRows = bs.some((b) => b.len === 4) ? (st.fourRows || 0) + 1 : 0;
            st.blocks = st.blocks.concat(bs);
        }

        function addRow() {
            st.blocks.forEach((b) => { b.row -= 1; });
            addGeneratedRow(H - 1);
            if (st.blocks.some((b) => b.row < 0)) { gameOver(); return true; }
            return false;
        }

        function refillToThreeRows() {
            gravity();
            const rows = Array.from(new Set(st.blocks.map((b) => b.row))).sort((a, b) => a - b);
            const keep = rows.slice(-1);
            if (keep.length) {
                st.blocks = st.blocks.filter((b) => b.row === keep[0]).map((b) => Object.assign(b, { row: 7 }));
                for (let r = 8; r < H; r += 1) addGeneratedRow(r);
            } else {
                st.blocks = [];
                for (let r = 7; r < H; r += 1) addGeneratedRow(r);
            }
            gravity();
        }

        async function refillIfAlmostClear() {
            const my = runId;
            if (over) return false;
            gravity();
            if (occupiedRows() > 1) return false;
            st.score += 300;
            showCombo('竟然全部消除 +300');
            for (let attempt = 0; attempt < 3 && !over && occupiedRows() <= 1; attempt += 1) {
                refillToThreeRows();
                render();
                await delay(340);
                if (my !== runId) return true;
                await settle(false);
                if (my !== runId) return true;
                gravity();
            }
            if (!over && occupiedRows() <= 1) { refillToThreeRows(); render(); }
            return true;
        }

        async function afterMove(wasTop) {
            const my = runId;
            const cleared = await settle(true);
            if (my !== runId) return;
            const refilled = cleared ? await refillIfAlmostClear() : false;
            if (my !== runId) return;
            if (!refilled) {
                const dead = addRow();
                if (dead) return;
                render();
                await delay(200);
                if (my !== runId) return;
                await settle(false);
                if (my !== runId) return;
                await refillIfAlmostClear();
                if (my !== runId) return;
            }
            render();
            save();
        }

        function gameOver() {
            over = true;
            LS.set('turkeyState', null);
            const b = Math.max(Number(LS.get('turkeyBest', 0)) || 0, st.score);
            LS.set('turkeyBest', b);
            flash('<span>本局 ' + st.score + ' 分 · 消除 ' + st.lines + ' 行</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="retry">再来一局</button>', true);
        }

        function chooseTool(t) {
            if (busy || over) return;
            if ((st.tools[t] || 0) <= 0) return;
            selectedTool = selectedTool === t ? '' : t;
            render();
        }

        function toolHint() {
            if (selectedTool === 'thunder') return '点一个方块放云雷';
            if (selectedTool === 'stardust') return '点一色，全场同色消失';
            if (selectedTool === 'hammer') return '点长条，敲成单格';
            return '';
        }

        async function useTool(block) {
            if (!selectedTool || busy || over) return;
            if (selectedTool === 'hammer' && block.len <= 1) return;
            const my = runId;
            busy = true;
            const t = selectedTool;
            selectedTool = '';
            st.tools[t] -= 1;
            if (t === 'thunder') {
                const cx0 = block.col;
                const cx1 = block.col + block.len - 1;
                const cy = block.row;
                const doomed = st.blocks.filter((b) => {
                    for (let c = b.col; c < b.col + b.len; c += 1) {
                        if (c >= cx0 - 1 && c <= cx1 + 1 && Math.abs(b.row - cy) <= 1) return true;
                    }
                    return false;
                });
                doomed.forEach((b) => {
                    const el = boardEl.querySelector('.mgc-turkey-block[data-id="' + b.id + '"]');
                    if (el) el.classList.add('clear');
                });
                await delay(220);
                if (my !== runId) return;
                st.blocks = st.blocks.filter((b) => !doomed.some((x) => x.id === b.id));
            } else if (t === 'stardust') {
                st.blocks = st.blocks.filter((b) => b.color !== block.color);
            } else if (t === 'hammer') {
                st.blocks = st.blocks.filter((b) => b.id !== block.id);
                for (let c = 0; c < block.len; c += 1) {
                    st.blocks.push({ id: rid(), row: block.row, col: block.col + c, len: 1, color: block.color });
                }
            }
            render();
            await settle(false);
            if (my !== runId) return;
            await refillIfAlmostClear();
            if (my !== runId) return;
            render();
            save();
            busy = false;
        }

        function preview(b, col, bad) {
            Array.from(boardEl.querySelectorAll('.mgc-turkey-preview')).forEach((x) => x.remove());
            const el = document.createElement('div');
            el.className = 'mgc-turkey-preview' + (bad ? ' bad' : '');
            el.style.left = (col * cell + 2) + 'px';
            el.style.top = (b.row * cell + 2) + 'px';
            el.style.width = (b.len * cell - 4) + 'px';
            boardEl.appendChild(el);
        }

        function startDrag(e, id) {
            if (busy || over || selectedTool) return;
            const b = st.blocks.find((x) => x.id === id);
            if (!b) return;
            e.preventDefault();
            drag = { id: b.id, startX: e.clientX, startCol: b.col, col: b.col, cell };
            render();
            document.addEventListener('pointermove', moveDrag, { passive: false });
            document.addEventListener('pointerup', endDrag, { once: true });
        }

        function moveDrag(e) {
            if (!drag) return;
            e.preventDefault();
            const b = st.blocks.find((x) => x.id === drag.id);
            if (!b) return;
            let col = drag.startCol + Math.round((e.clientX - drag.startX) / drag.cell);
            while (col < drag.col && !canAt(b, col)) col += 1;
            while (col > drag.col && !canAt(b, col)) col -= 1;
            col = Math.max(0, Math.min(W - b.len, col));
            drag.col = canAt(b, col) ? col : drag.col;
            preview(b, drag.col, !canAt(b, drag.col));
        }

        async function endDrag() {
            document.removeEventListener('pointermove', moveDrag);
            const d = drag;
            drag = null;
            Array.from(boardEl.querySelectorAll('.mgc-turkey-preview')).forEach((x) => x.remove());
            const b = st.blocks.find((x) => x.id === (d && d.id));
            if (!b) { render(); return; }
            if (!d || d.col === b.col || !canAt(b, d.col)) { render(); return; }
            const my = runId;
            busy = true;
            const wasTop = highestRow() === 0;
            b.col = d.col;
            st.moves += 1;
            render();
            await delay(120);
            if (my === runId) await afterMove(wasTop);
            busy = false;
        }

        boardEl.addEventListener('pointerdown', (e) => {
            const el = e.target.closest('.mgc-turkey-block');
            if (!el || !boardEl.contains(el)) return;
            const b = st.blocks.find((x) => x.id === el.dataset.id);
            if (!b) return;
            if (selectedTool) { useTool(b); return; }
            startDrag(e, el.dataset.id);
        });

        function buildLevel() {
            runId += 1;
            busy = false;
            over = false;
            selectedTool = '';
            drag = null;
            st = loadState() || newState();
            gravity();
            layout();
            render();
            save();
        }

        function startFresh() {
            LS.set('turkeyState', null);
            runId += 1;
            busy = false;
            over = false;
            selectedTool = '';
            drag = null;
            st = newState();
            gravity();
            layout();
            render();
            save();
        }

        msgEl.addEventListener('click', (e) => {
            if (!e.target.closest('button[data-act]')) return;
            msgEl.classList.remove('mgc-show');
            startFresh();
        });
        view.querySelector('[data-role="new"]').addEventListener('click', startFresh);
        view.querySelectorAll('.mgc-turkey-tool').forEach((b) => {
            b.addEventListener('click', () => chooseTool(b.dataset.tool));
        });

        const onResize = () => {
            if (!view.classList.contains('mgc-active')) return;
            layout();
            render();
        };
        window.addEventListener('resize', onResize);

        if (window.__MGC_DEBUG) {
            window.__tk = {
                get st() { return st; },
                fullRows, settle, addRow, gravity, render, afterMove, layout,
                get cell() { return cell; },
            };
        }

        buildLevel();

        return {
            activate() { requestAnimationFrame(() => { layout(); render(); }); },
            deactivate() {},
            onKey() { return false; },
        };
    }

    const TAPE_COLORS = ['#dd7190', '#5f9ac6', '#79b585', '#a487cf', '#d9b263', '#d98d68'];
    const TAPE_TRAY = 5;

    function createGameTape(view) {
        view.innerHTML = `
            <div class="mgc-game mgc-tape">
                <div class="mgc-bar">
                    <div class="mgc-stat"><span>关卡</span><b data-role="lv">1/12</b></div>
                    <div class="mgc-stat"><span>剩余</span><b data-role="left">0</b></div>
                    <div class="mgc-grow"></div>
                    <button type="button" class="mgc-btn mgc-btn-sm" data-role="new">⟳ 重玩</button>
                </div>
                <div class="mgc-tape-boxes" data-role="boxes"></div>
                <div class="mgc-tape-wrap" data-role="wrap">
                    <canvas data-role="canvas"></canvas>
                    <div class="mgc-msg" data-role="msg"></div>
                </div>
                <div class="mgc-tape-tray" data-role="tray"></div>
            </div>`;

        const canvas = view.querySelector('[data-role="canvas"]');
        const ctx = canvas.getContext('2d');
        const wrapEl = view.querySelector('[data-role="wrap"]');
        const boxesEl = view.querySelector('[data-role="boxes"]');
        const trayEl = view.querySelector('[data-role="tray"]');
        const msgEl = view.querySelector('[data-role="msg"]');
        const lvEl = view.querySelector('[data-role="lv"]');
        const leftEl = view.querySelector('[data-role="left"]');

        const LOGW = 420;
        const LOGH = 480;

        // 低饱和胶带色板
        const PAL = ['#d98fa4', '#7ea8cd', '#8dbfa0', '#a99bd0', '#ddc07c', '#dc9f86'];

        let level = Math.min(Math.max(LS.get('tapeLevel', 1), 1), TAPE_LEVELS);
        let model = null;
        let strips = [];
        let boxes = [];
        let tray = [];
        let left = 0;
        let finished = false;
        let scale = 1;
        let rafId = 0;
        let lastT = 0;

        // ===== 相机 =====
        let yaw = 0.39;
        let yawTarget = 0.39;
        const PITCH = 0.64;
        const CAM_D = 560;
        const FOC = 880;
        const VIEW_Y = 232;

        let dragging = false;
        let dragMoved = 0;
        let dragFromX = 0;
        let dragFromYaw = 0;
        let pendingIdx = -1;
        let flash = 0;

        // ===== 向量小工具 =====
        function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
        function vadd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
        function vmul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
        function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
        function vcross(a, b) {
            return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        }
        function vlen(a) { return Math.hypot(a[0], a[1], a[2]); }
        function vnorm(a) {
            const l = vlen(a) || 1;
            return [a[0] / l, a[1] / l, a[2] / l];
        }
        function clampV(v, a, b) { return Math.max(a, Math.min(b, v)); }
        function rand(a, b) { return a + Math.random() * (b - a); }

        // ===== 模型建造 =====
        function newModel() { return { v: [], map: {}, f: [] }; }
        function vid(m, x, y, z) {
            const k = x.toFixed(2) + ',' + y.toFixed(2) + ',' + z.toFixed(2);
            let i = m.map[k];
            if (i === undefined) { i = m.v.length; m.v.push([x, y, z]); m.map[k] = i; }
            return i;
        }
        function addFace(m, idx) {
            if (idx.length < 3) return;
            m.f.push({ i: idx.slice() });
        }
        function addBox(m, cx, cy, cz, w, h, d) {
            const x0 = cx - w / 2, x1 = cx + w / 2;
            const y0 = cy - h / 2, y1 = cy + h / 2;
            const z0 = cz - d / 2, z1 = cz + d / 2;
            const a = vid(m, x0, y0, z1), b = vid(m, x1, y0, z1), c = vid(m, x1, y1, z1), e = vid(m, x0, y1, z1);
            const f = vid(m, x1, y0, z0), g = vid(m, x0, y0, z0), h2 = vid(m, x0, y1, z0), i2 = vid(m, x1, y1, z0);
            addFace(m, [a, b, c, e]);
            addFace(m, [f, g, h2, i2]);
            addFace(m, [b, f, i2, c]);
            addFace(m, [g, a, e, h2]);
            addFace(m, [e, c, i2, h2]);
            addFace(m, [g, f, b, a]);
        }
        // 棱台：r0 底半径 y0，r1 顶半径 y1
        function addPrism(m, n, r0, r1, y0, y1, rot) {
            const r0a = rot || 0;
            const bot = [], top = [];
            for (let i = 0; i < n; i += 1) {
                const a = r0a + (i / n) * Math.PI * 2;
                bot.push(vid(m, Math.cos(a) * r0, y0, Math.sin(a) * r0));
                top.push(vid(m, Math.cos(a) * r1, y1, Math.sin(a) * r1));
            }
            for (let i = 0; i < n; i += 1) {
                const j = (i + 1) % n;
                addFace(m, [bot[i], top[i], top[j], bot[j]]);
            }
            if (r1 > 0.5) addFace(m, top.slice().reverse());
            if (r0 > 0.5) addFace(m, bot);
        }
        // 锥：底圈 r 在 y0，尖顶在 y0+h
        function addCone(m, n, r, y0, h, rot) {
            const r0a = rot || 0;
            const bot = [];
            for (let i = 0; i < n; i += 1) {
                const a = r0a + (i / n) * Math.PI * 2;
                bot.push(vid(m, Math.cos(a) * r, y0, Math.sin(a) * r));
            }
            const apex = vid(m, 0, y0 + h, 0);
            for (let i = 0; i < n; i += 1) {
                const j = (i + 1) % n;
                addFace(m, [bot[i], apex, bot[j]]);
            }
        }
        function addConeDown(m, n, r, y0, h, rot) {
            const r0a = rot || 0;
            const top = [];
            for (let i = 0; i < n; i += 1) {
                const a = r0a + (i / n) * Math.PI * 2;
                top.push(vid(m, Math.cos(a) * r, y0, Math.sin(a) * r));
            }
            const apex = vid(m, 0, y0 - h, 0);
            for (let i = 0; i < n; i += 1) {
                const j = (i + 1) % n;
                addFace(m, [top[i], top[j], apex]);
            }
        }

        // ===== 造型 =====
        function buildModel(kind) {
            const m = newModel();
            if (kind === 0) {
                // 纸板蛋糕：三层八棱柱 + 顶上一颗樱桃
                addPrism(m, 10, 80, 78, -104, -46, 0.3);
                addPrism(m, 10, 58, 56, -46, 6, 0.3);
                addPrism(m, 10, 38, 36, 6, 44, 0.3);
                addPrism(m, 6, 10, 9, 44, 54, 0.5);
                addCone(m, 6, 9, 54, 10, 0.5);
            } else if (kind === 1) {
                addPrism(m, 10, 32, 28, -100, 2, 0.3);
                addPrism(m, 10, 28, 80, 2, 30, 0.3);
                addPrism(m, 10, 80, 76, 30, 52, 0.3);
                addPrism(m, 10, 76, 44, 52, 74, 0.3);
                addCone(m, 10, 44, 74, 24, 0.3);
            } else if (kind === 2) {
                addBox(m, 0, -28, 0, 122, 136, 104);
                addCone(m, 4, 100, 40, 88, 0.785);
                addBox(m, 40, 84, 30, 26, 50, 26);
                addBox(m, 0, -66, 58, 44, 74, 8);
                addBox(m, 34, 4, 58, 24, 24, 6);
                addBox(m, -34, 4, 58, 24, 24, 6);
            } else if (kind === 3) {
                addCone(m, 8, 62, 0, 66, 0.2);
                addConeDown(m, 8, 62, 0, 74, 0.2);
            } else if (kind === 4) {
                addBox(m, 0, -16, 0, 136, 132, 136);
                addBox(m, 0, 52, 0, 148, 18, 148);
                addBox(m, 0, 64, 0, 36, 26, 36);
            } else {
                addPrism(m, 8, 46, 42, -104, 22, 0.39);
                addPrism(m, 8, 54, 52, 22, 32, 0.39);
                addCone(m, 8, 52, 32, 74, 0.39);
                addPrism(m, 6, 20, 18, -96, 10, 0.5);
                addPrism(m, 6, 24, 24, 10, 18, 0.5);
                addCone(m, 6, 24, 18, 30, 0.5);
                addBox(m, 0, -56, 54, 34, 62, 6);
            }

            // 归一化
            let minX = 9e9, maxX = -9e9, minY = 9e9, maxY = -9e9, minZ = 9e9, maxZ = -9e9;
            m.v.forEach((p) => {
                minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
                minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
                minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
            });
            const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
            const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ) || 1;
            const s = 152 / span;
            m.v = m.v.map((p) => [(p[0] - cx) * s, (p[1] - cy) * s, (p[2] - cz) * s]);

            // 面几何
            const faces = m.f.map((fo) => {
                const vv = fo.i.map((k) => m.v[k]);
                const n0 = vv.length;
                let nx = 0, ny = 0, nz = 0;
                let cc = [0, 0, 0];
                for (let i = 0; i < n0; i += 1) {
                    const a = vv[i], b = vv[(i + 1) % n0];
                    nx += (a[1] - b[1]) * (a[2] + b[2]);
                    ny += (a[2] - b[2]) * (a[0] + b[0]);
                    nz += (a[0] - b[0]) * (a[1] + b[1]);
                    cc = vadd(cc, a);
                }
                const cen = vmul(cc, 1 / n0);
                const nr = vnorm([nx, ny, nz]);
                let e1 = vnorm(vsub(vv[1], vv[0]));
                let e2 = vnorm(vcross(nr, e1));
                let area = 0;
                for (let i = 0; i < n0; i += 1) {
                    const a = vsub(vv[i], cen), b = vsub(vv[(i + 1) % n0], cen);
                    area += vlen(vcross(a, b)) / 2;
                }
                return { i: fo.i, vv, c: cen, n: nr, e1, e2, o: vv[0], area };
            });

            // 邻接表
            const emap = {};
            faces.forEach((f, fi) => {
                const n0 = f.i.length;
                for (let i = 0; i < n0; i += 1) {
                    const a = f.i[i], b = f.i[(i + 1) % n0];
                    const k = Math.min(a, b) + '_' + Math.max(a, b);
                    if (!emap[k]) emap[k] = [];
                    if (emap[k].indexOf(fi) < 0) emap[k].push(fi);
                }
            });
            faces.forEach((f, fi) => {
                const n0 = f.i.length;
                f.edges = [];
                for (let i = 0; i < n0; i += 1) {
                    const a = f.i[i], b = f.i[(i + 1) % n0];
                    const k = Math.min(a, b) + '_' + Math.max(a, b);
                    const list = emap[k] || [];
                    let nb = -1;
                    for (let j = 0; j < list.length; j += 1) if (list[j] !== fi) nb = list[j];
                    f.edges.push({ a: f.vv[i], b: f.vv[(i + 1) % n0], key: k, nb });
                }
            });

            return { v: m.v, faces };
        }

        // ===== 贴胶带 =====
        function inFace2(f, p) {
            // p 为面参数 (a,b)。凸多边形内测试
            const k = f.vv.length;
            let sign = 0;
            const cx = (function () {
                let s = 0;
                f.vv.forEach((v) => { s += vdot(vsub(v, f.o), f.e1); });
                return s / k;
            }());
            const cy = (function () {
                let s = 0;
                f.vv.forEach((v) => { s += vdot(vsub(v, f.o), f.e2); });
                return s / k;
            }());
            for (let i = 0; i < k; i += 1) {
                const A = f.vv[i], B = f.vv[(i + 1) % k];
                const ax = vdot(vsub(A, f.o), f.e1), ay = vdot(vsub(A, f.o), f.e2);
                const bx = vdot(vsub(B, f.o), f.e1), by = vdot(vsub(B, f.o), f.e2);
                const cr = (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
                if (sign === 0) sign = cr >= 0 ? 1 : -1;
                if (cr * sign < -0.001) return false;
            }
            return true;
        }

        // 把四边形裁到凸多边形内（都用手头的 2D 面坐标）
        function clipToFace(sub, face) {
            let poly = sub;
            const n = face.vv.length;
            for (let i = 0; i < n && poly.length; i += 1) {
                const A = face.vv[i], B = face.vv[(i + 1) % n];
                const ax = vdot(vsub(A, face.o), face.e1), ay = vdot(vsub(A, face.o), face.e2);
                const bx = vdot(vsub(B, face.o), face.e1), by = vdot(vsub(B, face.o), face.e2);
                let sign = 0;
                const cx = (function () { let t = 0; face.vv.forEach((v) => { t += vdot(vsub(v, face.o), face.e1); }); return t / n; }());
                const cy = (function () { let t = 0; face.vv.forEach((v) => { t += vdot(vsub(v, face.o), face.e2); }); return t / n; }());
                const side = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
                sign = side >= 0 ? 1 : -1;
                const inside = (p) => sign * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) >= -0.001;
                const out = [];
                for (let j = 0; j < poly.length; j += 1) {
                    const P = poly[j], Q = poly[(j + 1) % poly.length];
                    const pin = inside(P), qin = inside(Q);
                    if (pin) out.push(P);
                    if (pin !== qin) {
                        const d1 = sign * ((bx - ax) * (P[1] - ay) - (by - ay) * (P[0] - ax));
                        const d2 = sign * ((bx - ax) * (Q[1] - ay) - (by - ay) * (Q[0] - ax));
                        const t = d1 / (d1 - d2 || 1e-9);
                        out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]);
                    }
                }
                poly = out;
            }
            return poly;
        }

        // 点是否在面内、且离每条边至少 m
        function insideMarg(f, p, m) {
            const n = f.vv.length;
            let cax = 0, cay = 0;
            f.vv.forEach((v) => {
                cax += vdot(vsub(v, f.o), f.e1) / n;
                cay += vdot(vsub(v, f.o), f.e2) / n;
            });
            for (let i = 0; i < n; i += 1) {
                const A = f.vv[i], B = f.vv[(i + 1) % n];
                const ax = vdot(vsub(A, f.o), f.e1), ay = vdot(vsub(A, f.o), f.e2);
                const bx = vdot(vsub(B, f.o), f.e1), by = vdot(vsub(B, f.o), f.e2);
                const ex = bx - ax, ey = by - ay;
                const el = Math.hypot(ex, ey) || 1;
                const sd = (ex * (cay - ay) - ey * (cax - ax)) >= 0 ? 1 : -1;
                const d = (sd * (ex * (p[1] - ay) - ey * (p[0] - ax))) / el;
                if (d < m) return false;
            }
            return true;
        }

        function faceUV(f, p3) {
            const d = vsub(p3, f.o);
            return [vdot(d, f.e1), vdot(d, f.e2)];
        }

        function edgeHit(f, p3, dir) {
            const n0 = f.vv.length;
            let best = null;
            for (let i = 0; i < n0; i += 1) {
                const A = f.vv[i], B = f.vv[(i + 1) % n0];
                const e = vsub(B, A);
                const den = vdot(vcross(dir, e), f.n);
                if (Math.abs(den) < 1e-6) continue;
                const ap = vsub(A, p3);
                const t = vdot(vcross(ap, e), f.n) / den;
                const u = vdot(vcross(ap, dir), f.n) / den;
                if (t > 0.4 && u >= -0.001 && u <= 1.001) {
                    if (!best || t < best.t) {
                        best = { t, key: f.edges[i].key, nb: f.edges[i].nb, point: vadd(p3, vmul(dir, t)) };
                    }
                }
            }
            return best;
        }

        function makeStrips(mdl) {
            const out = [];
            const total = 104 + Math.min(16, Math.floor((level - 1) / 2));
            const camP = makeCam();
            const projArea = (f) => {
                const pv = f.vv.map(camP);
                let a = 0;
                for (let i = 0; i < pv.length; i += 1) {
                    const p = pv[i], q = pv[(i + 1) % pv.length];
                    a += p[0] * q[1] - q[0] * p[1];
                }
                return Math.abs(a) / 2;
            };
            const cand = [];
            let sumA = 0;
            const weights = {};
            mdl.faces.forEach((f, i) => {
                const pa = projArea(f);
                if (f.n[1] > -0.9 && pa > 420) {
                    cand.push(i);
                    weights[i] = pa;
                    sumA += pa;
                }
            });
            if (!cand.length) { cand.push(0); weights[0] = 1; sumA = 1; }
            // 每面按屏幕上占的大小分条数，正面必然铺得最密
            const quotas = [];
            cand.forEach((i) => {
                quotas.push({ i, n: Math.max(1, Math.round((total * weights[i]) / sumA)) });
            });
            const pickFace = () => {
                const pool = quotas.filter((q) => q.n > 0);
                if (!pool.length) return cand[Math.floor(Math.random() * cand.length)];
                const q = pool[Math.floor(Math.random() * pool.length)];
                q.n -= 1;
                return q.i;
            };
            let guard = 0;
            while (out.length < total && guard < total * 26) {
                guard += 1;
                const fi = pickFace();
                const f = mdl.faces[fi];
                // 面内随机点
                let ax = 0, ay = 0;
                let okPt = false;
                for (let t = 0; t < 16 && !okPt; t += 1) {
                    let mnx = 9e9, mxx = -9e9, mny = 9e9, mxy = -9e9;
                    f.vv.forEach((v) => {
                        const px = vdot(vsub(v, f.o), f.e1);
                        const py = vdot(vsub(v, f.o), f.e2);
                        mnx = Math.min(mnx, px); mxx = Math.max(mxx, px);
                        mny = Math.min(mny, py); mxy = Math.max(mxy, py);
                    });
                    ax = rand(mnx, mxx); ay = rand(mny, mxy);
                    const marg = Math.min(13, Math.max(3, Math.min(mxx - mnx, mxy - mny) * 0.22));
                    okPt = insideMarg(f, [ax, ay], marg);
                }
                if (!okPt) continue;
                const P = vadd(f.o, vadd(vmul(f.e1, ax), vmul(f.e2, ay)));
                const ang = rand(0, Math.PI * 2);
                const dir = vnorm(vadd(vmul(f.e1, Math.cos(ang)), vmul(f.e2, Math.sin(ang))));
                const len = rand(24, 50);
                const w = 11.5;
                const segs = [];
                let cur = f, cp = P, cd = dir, rest = len, g2 = 0;
                while (rest > 3 && g2 < 6) {
                    g2 += 1;
                    const hit = edgeHit(cur, cp, cd);
                    let segLen = hit && hit.t < rest ? hit.t - 1.1 : rest;
                    if (segLen < 4) break;
                    const perp = vnorm(vcross(cur.n, cd));
                    const mid = vadd(cp, vmul(cd, segLen / 2));
                    const hw = w / 2;
                    const q = [
                        vadd(vadd(mid, vmul(cd, -segLen / 2)), vmul(perp, -hw)),
                        vadd(vadd(mid, vmul(cd, segLen / 2)), vmul(perp, -hw)),
                        vadd(vadd(mid, vmul(cd, segLen / 2)), vmul(perp, hw)),
                        vadd(vadd(mid, vmul(cd, -segLen / 2)), vmul(perp, hw)),
                    ].map((p) => vadd(p, vmul(cur.n, 0.8)));
                    const q2 = q.map((pt) => faceUV(cur, pt));
                    segs.push({ face: cur, quad: q, q2, mid });
                    rest -= segLen;
                    if (!hit || hit.t >= segLen + rest + 0.001 || hit.t >= segLen - 0.001) {
                        if (!hit) break;
                    }
                    if (!hit || hit.t > rest + segLen - 0.5) break;
                    if (hit.nb < 0) break;
                    const nf = mdl.faces[hit.nb];
                    let nd = vsub(cd, vmul(nf.n, vdot(cd, nf.n)));
                    if (vlen(nd) < 0.15) break;
                    nd = vnorm(nd);
                    const inward = vsub(nf.c, hit.point);
                    if (vdot(nd, inward) < 0) nd = vmul(nd, -1);
                    cd = nd;
                    cp = vadd(hit.point, vmul(nd, 0.5));
                    cur = nf;
                }
                if (!segs.length) continue;
                const idx = out.length;
                const color = idx % PAL.length;
                out.push({
                    color,
                    segs,
                    gone: false,
                    peeling: false,
                    peel: 0,
                    order: idx,
                    clear: 0,
                });
            }
            // 洗色，让同色分散
            out.forEach((s, i) => { s.color = i % PAL.length; });
            return out;
        }

        function buildBoxes(n) {
            const list = [];
            for (let i = 0; i < 3; i += 1) {
                list.push({ color: (i * 2) % PAL.length, filled: 0 });
            }
            return list;
        }

        // ===== 投影 =====
        let projFn = null;
        function makeCam() {
            const cy = Math.cos(yaw), sy = Math.sin(yaw);
            const cp = Math.cos(PITCH), sp = Math.sin(PITCH);
            return function proj(p) {
                const x0 = p[0] * cy + p[2] * sy;
                const z0 = -p[0] * sy + p[2] * cy;
                const y1 = p[1] * cp - z0 * sp;
                const z1 = p[1] * sp + z0 * cp;
                const zz = z1 + CAM_D;
                const k = FOC / Math.max(40, zz);
                return [LOGW / 2 + x0 * k, VIEW_Y - y1 * k, zz];
            };
        }

        function shadeOf(n) {
            const l = vnorm([0.34, 0.82, 0.46]);
            const d = Math.max(0, vdot(n, l));
            return 0.62 + 0.56 * d;
        }
        function paperColor(n) {
            const s = shadeOf(n);
            const base = [228, 200, 158];
            const r = Math.min(255, Math.round(base[0] * s));
            const g = Math.min(255, Math.round(base[1] * s));
            const b = Math.min(255, Math.round(base[2] * s));
            return 'rgb(' + r + ',' + g + ',' + b + ')';
        }
        function darkOf(n, k) {
            const s = shadeOf(n) * k;
            const base = [228, 200, 158];
            return 'rgb(' + Math.round(base[0] * s) + ',' + Math.round(base[1] * s) + ',' + Math.round(base[2] * s) + ')';
        }

        // ===== 绘制 =====
        let faceDraw = [];
        function draw() {
            if (!model) return;
            ctx.clearRect(0, 0, LOGW, LOGH);

            const bg = ctx.createLinearGradient(0, 0, 0, LOGH);
            bg.addColorStop(0, '#f0f4fc');
            bg.addColorStop(0.55, '#e6ecf8');
            bg.addColorStop(1, '#dfe7f6');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, LOGW, LOGH);

            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.beginPath();
            ctx.ellipse(70, 90, 110, 70, -0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(360, 400, 120, 80, 0.3, 0, Math.PI * 2);
            ctx.fill();

            const proj = makeCam();
            projFn = proj;

            // 影子
            ctx.save();
            ctx.globalAlpha = 0.10;
            ctx.fillStyle = '#5b5570';
            ctx.beginPath();
            ctx.ellipse(LOGW / 2, VIEW_Y + 104, 104, 20, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 背面剔除：转向相机才是正面（否则下侧的盘面会盖住侧面）
            const cyw = Math.cos(yaw), syw = Math.sin(yaw);
            const cpw = Math.cos(PITCH), spw = Math.sin(PITCH);
            const facing = (n) => {
                const zc = n[1] * spw + (-n[0] * syw + n[2] * cyw) * cpw;
                return zc > 0.015;
            };
            const list = model.faces.filter((f) => facing(f.n)).map((f) => {
                const pv = f.vv.map(proj);
                let z = 0;
                pv.forEach((p) => { z += p[2]; });
                return { f, fi: model.faces.indexOf(f), pv, z: z / pv.length };
            }).sort((a, b) => b.z - a.z);

            faceDraw = list;
            const byFace = {};
            strips.forEach((s, si) => {
                if (s.gone) return;
                s.segs.forEach((sg) => {
                    const key = model.faces.indexOf(sg.face);
                    if (!byFace[key]) byFace[key] = [];
                    byFace[key].push({ s, sg, si });
                });
            });

            list.forEach((item) => {
                const f = item.f;
                const pv = item.pv;
                ctx.beginPath();
                ctx.moveTo(pv[0][0], pv[0][1]);
                for (let i = 1; i < pv.length; i += 1) ctx.lineTo(pv[i][0], pv[i][1]);
                ctx.closePath();
                ctx.fillStyle = paperColor(f.n);
                ctx.fill();
                // 体积渐变：越靠下越暗，压出厚度
                const yy0 = Math.min.apply(null, pv.map((p) => p[1]));
                const yy1 = Math.max.apply(null, pv.map((p) => p[1]));
                if (yy1 - yy0 > 2) {
                    const gd = ctx.createLinearGradient(0, yy0, 0, yy1);
                    gd.addColorStop(0, 'rgba(255,246,228,0.16)');
                    gd.addColorStop(0.55, 'rgba(255,255,255,0)');
                    gd.addColorStop(1, 'rgba(92,64,34,0.20)');
                    ctx.fillStyle = gd;
                    ctx.fill();
                }
                if (Math.abs(f.n[1]) > 0.6) {
                    const cxp = pv.reduce((a, p) => a + p[0], 0) / pv.length;
                    const cyp = pv.reduce((a, p) => a + p[1], 0) / pv.length;
                    let rr = 0;
                    pv.forEach((p) => { rr = Math.max(rr, Math.hypot(p[0] - cxp, p[1] - cyp)); });
                    const rg = ctx.createRadialGradient(cxp, cyp, rr * 0.45, cxp, cyp, rr * 1.02);
                    rg.addColorStop(0, 'rgba(92,64,34,0)');
                    rg.addColorStop(1, 'rgba(92,64,34,0.26)');
                    ctx.fillStyle = rg;
                    ctx.fill();
                }
                ctx.lineJoin = 'round';
                ctx.strokeStyle = darkOf(f.n, 0.68);
                ctx.lineWidth = 1.5;
                ctx.stroke();

                // 纸板拼缝虚线
                const cx0 = pv.reduce((a, p) => a + p[0], 0) / pv.length;
                const cy0 = pv.reduce((a, p) => a + p[1], 0) / pv.length;
                ctx.save();
                ctx.beginPath();
                pv.forEach((p, i) => {
                    const x = cx0 + (p[0] - cx0) * 0.9;
                    const y = cy0 + (p[1] - cy0) * 0.9;
                    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                });
                ctx.closePath();
                ctx.setLineDash([3, 3]);
                ctx.strokeStyle = 'rgba(120, 88, 56, 0.22)';
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.restore();

                const arr = byFace[item.fi];
                if (!arr) return;
                arr.sort((a, b) => a.s.order - b.s.order);
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(pv[0][0], pv[0][1]);
                for (let i = 1; i < pv.length; i += 1) ctx.lineTo(pv[i][0], pv[i][1]);
                ctx.closePath();
                ctx.clip();
                arr.forEach((it) => { if (!it.s.peeling) paintStrip(it.s, it.sg, proj); });
                ctx.restore();
            });

            // 正在撕下来的，飘在模型外面
            strips.forEach((st) => {
                if (!st.peeling || st.gone) return;
                st.segs.forEach((sg) => paintStrip(st, sg, proj));
            });

            if (flash > 0) {
                ctx.save();
                ctx.globalAlpha = flash * 0.35;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, LOGW, LOGH);
                ctx.restore();
            }
        }

        function stripPath(q, peel) {
            let pts = q;
            if (peel > 0) {
                const cx0 = q.reduce((a, p) => a + p[0], 0) / q.length;
                const cy0 = q.reduce((a, p) => a + p[1], 0) / q.length;
                const k = 1 - peel * 0.6;
                pts = q.map((p) => [
                    cx0 + (p[0] - cx0) * k,
                    cy0 + (p[1] - cy0) * k - peel * 60,
                ]);
            }
            return pts;
        }

        function stripTone(hex, k) {
            const n = parseInt(hex.slice(1), 16);
            const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
            const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
            const b = Math.min(255, Math.round((n & 255) * k));
            return 'rgb(' + r + ',' + g + ',' + b + ')';
        }

        function paintStrip(s, sg, proj, alphaMul) {
            const q = sg.quad.map(proj);
            const peel = s.peeling ? s.peel : 0;
            const pts = stripPath(q, peel);
            ctx.save();
            ctx.globalAlpha = (alphaMul === undefined ? 1 : alphaMul) * (peel > 0 ? Math.max(0, 1 - peel * 1.1) : 1);
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
            ctx.closePath();
            // 贴片自身的薄投影，让胶带“浮”在纸面上
            ctx.save();
            ctx.globalAlpha *= 0.16;
            ctx.fillStyle = '#5b4126';
            ctx.beginPath();
            ctx.moveTo(pts[0][0] + 1.4, pts[0][1] + 1.8);
            for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0] + 1.4, pts[i][1] + 1.8);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = stripTone(PAL[s.color % PAL.length], 0.92 + 0.18 * shadeOf(sg.face.n));
            ctx.fill();
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
        }

        // ===== 命中 =====
        function pointInPoly(px, py, poly) {
            let inside = false;
            for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
                const xi = poly[i][0], yi = poly[i][1];
                const xj = poly[j][0], yj = poly[j][1];
                if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi) {
                    inside = !inside;
                }
            }
            return inside;
        }

        function screenToFace(f, x, y) {
            const proj = projFn;
            if (!proj) return null;
            const c = proj(f.c);
            const pa = proj(vadd(f.c, f.e1));
            const pb = proj(vadd(f.c, f.e2));
            const ax = pa[0] - c[0], ay = pa[1] - c[1];
            const bx = pb[0] - c[0], by = pb[1] - c[1];
            const det = ax * by - bx * ay;
            if (Math.abs(det) < 1e-6) return null;
            const dx = x - c[0], dy = y - c[1];
            const u = (dx * by - bx * dy) / det;
            const v = (ax * dy - dx * ay) / det;
            const ca = vdot(vsub(f.c, f.o), f.e1);
            const cb = vdot(vsub(f.c, f.o), f.e2);
            return [ca + u, cb + v];
        }

        function segContains(sg, p) {
            const f = sg.face;
            const poly = sg.quad.map((q) => [vdot(vsub(q, f.o), f.e1), vdot(vsub(q, f.o), f.e2)]);
            return pointInPoly(p[0], p[1], poly);
        }

        function hitAt(x, y) {
            if (!projFn || !model) return -1;
            // 由近到远找面
            const sorted = faceDraw.slice().sort((a, b) => a.z - b.z);
            for (let i = 0; i < sorted.length; i += 1) {
                const item = sorted[i];
                if (!pointInPoly(x, y, item.pv)) continue;
                const p = screenToFace(item.f, x, y);
                if (!p) continue;
                let best = -1, bestOrder = -1;
                strips.forEach((s, si) => {
                    if (s.gone || s.peeling) return;
                    s.segs.forEach((sg) => {
                        if (sg.face !== item.f) return;
                        if (s.order > bestOrder && segContains(sg, p)) {
                            best = si;
                            bestOrder = s.order;
                        }
                    });
                });
                if (best >= 0) return best;
            }
            return -1;
        }

        // ===== HUD =====
        function refreshBoxes() {
            boxesEl.innerHTML = '';
            boxes.forEach((b) => {
                const box = document.createElement('div');
                box.className = 'mgc-tape-box';
                const strip = document.createElement('i');
                strip.style.background = PAL[b.color % PAL.length];
                box.appendChild(strip);
                const dots = document.createElement('div');
                dots.className = 'mgc-tape-box-dots';
                for (let i = 0; i < 3; i += 1) {
                    const dot = document.createElement('b');
                    if (i < b.filled) dot.className = 'on';
                    dot.style.setProperty('--c', PAL[b.color % PAL.length]);
                    dots.appendChild(dot);
                }
                box.style.borderColor = PAL[b.color % PAL.length];
                box.appendChild(dots);
                boxesEl.appendChild(box);
            });
        }

        function renderHud() {
            leftEl.textContent = String(left);
            trayEl.innerHTML = '';
            for (let i = 0; i < TAPE_TRAY; i += 1) {
                const slot = document.createElement('div');
                slot.className = 'mgc-tape-slot' + (tray[i] !== undefined ? ' on' : '');
                if (tray[i] !== undefined) {
                    const dot = document.createElement('i');
                    dot.style.background = PAL[tray[i] % PAL.length];
                    slot.appendChild(dot);
                }
                trayEl.appendChild(slot);
            }
        }

        function pullFromTray(color) {
            const i = tray.indexOf(color);
            if (i < 0) return false;
            tray.splice(i, 1);
            return true;
        }

        function canReachBox() {
            return strips.some((t) => !t.gone && !t.peeling && boxes.some((b) => b.color === t.color && b.filled < 3));
        }

        function pickColor() {
            const counts = {};
            strips.forEach((s) => {
                if (s.gone || s.peeling) return;
                counts[s.color] = (counts[s.color] || 0) + 1;
            });
            let best = 0, bestN = -1;
            Object.keys(counts).forEach((k) => {
                if (counts[k] > bestN) { bestN = counts[k]; best = Number(k); }
            });
            return best;
        }

        function start() {
            model = buildModel((level - 1) % 6);
            projFn = makeCam();
            strips = makeStrips(model);
            boxes = buildBoxes(PAL.length);
            tray = [];
            left = strips.length;
            finished = false;
            flash = 0;
            yaw = 0.39;
            yawTarget = 0.39;
            lvEl.textContent = level + '/' + TAPE_LEVELS;
            msgEl.classList.remove('mgc-show');
            refreshBoxes();
            renderHud();
            draw();
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            lastT = 0;
            requestFrame();
        }

        function take(idx) {
            const t = strips[idx];
            if (!t || t.gone || t.peeling || finished) return;
            t.peeling = true;
            t.peel = 0.001;
            left = strips.filter((x) => !x.gone && !x.peeling).length;
            const boxIdx = boxes.findIndex((b) => b.color === t.color && b.filled < 3);
            if (boxIdx >= 0) {
                boxes[boxIdx].filled += 1;
                if (boxes[boxIdx].filled >= 3) {
                    boxes[boxIdx].filled = 0;
                    boxes[boxIdx].color = pickColor();
                    let guard = 0;
                    while (boxes[boxIdx].filled < 3 && pullFromTray(boxes[boxIdx].color) && guard < 5) {
                        boxes[boxIdx].filled += 1;
                        guard += 1;
                    }
                }
            } else if (tray.length < TAPE_TRAY) {
                tray.push(t.color);
            }
            renderHud();
            refreshBoxes();
            requestFrame();

            if (tray.length >= TAPE_TRAY && !canReachBox()) {
                finished = true;
                setTimeout(() => {
                    msgEl.innerHTML = '<span>暂存塞满了 🩹</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="again">再来一次</button>';
                    msgEl.classList.add('mgc-show');
                }, 520);
            }
        }

        function finishLevel() {
            if (finished) return;
            finished = true;
            setTimeout(() => {
                if (level >= TAPE_LEVELS) {
                    msgEl.innerHTML = '<span>🏆 全部撕干净了</span>';
                } else {
                    msgEl.innerHTML = '<span>✨ 全撕干净了</span><button type="button" class="mgc-btn mgc-btn-sm" data-act="next">下一关</button>';
                }
                msgEl.classList.add('mgc-show');
            }, 380);
        }

        function tick(dt) {
            strips.forEach((t) => {
                if (!t.peeling || t.gone) return;
                t.peel = Math.min(1, t.peel + dt / 420);
                if (t.peel >= 1) t.gone = true;
            });
            if (flash > 0) flash = Math.max(0, flash - dt / 900);
            if (!finished && !strips.some((t) => !t.gone)) {
                left = 0;
                renderHud();
                finishLevel();
            }
        }

        function requestFrame() {
            if (rafId) return;
            const loop = (ts) => {
                rafId = 0;
                const dt = lastT ? Math.min(40, ts - lastT) : 16;
                lastT = ts;
                if (Math.abs(yawTarget - yaw) > 0.0008) {
                    yaw += (yawTarget - yaw) * Math.min(1, dt / 100);
                } else {
                    yaw = yawTarget;
                }
                tick(dt);
                draw();
                const busy = strips.some((t) => t.peeling && !t.gone)
                    || Math.abs(yawTarget - yaw) > 0.0008
                    || flash > 0;
                if (busy) rafId = requestAnimationFrame(loop);
            };
            rafId = requestAnimationFrame(loop);
        }

        function resize() {
            const r = wrapEl.getBoundingClientRect();
            const cssW = Math.max(240, Math.floor(r.width || LOGW));
            const cssH = Math.round((cssW * LOGH) / LOGW);
            const dpr = Math.min(2.5, window.devicePixelRatio || 1);
            canvas.width = Math.round(cssW * dpr);
            canvas.height = Math.round(cssH * dpr);
            canvas.style.width = cssW + 'px';
            canvas.style.height = cssH + 'px';
            scale = canvas.width / LOGW;
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            draw();
        }

        function toLocal(e) {
            const rect = canvas.getBoundingClientRect();
            return [
                ((e.clientX - rect.left) / rect.width) * LOGW,
                ((e.clientY - rect.top) / rect.height) * LOGH,
            ];
        }

        canvas.addEventListener('pointerdown', (e) => {
            if (finished) return;
            const p = toLocal(e);
            pendingIdx = hitAt(p[0], p[1]);
            dragging = true;
            dragMoved = 0;
            dragFromX = e.clientX;
            dragFromYaw = yawTarget;
            if (canvas.setPointerCapture) {
                try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
            }
        });

        canvas.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - dragFromX;
            dragMoved = Math.max(dragMoved, Math.abs(dx));
            if (dragMoved > 8) {
                yawTarget = dragFromYaw + dx * 0.0062;
                requestFrame();
            }
        });

        canvas.addEventListener('pointerup', () => {
            if (!dragging) return;
            dragging = false;
            if (pendingIdx >= 0 && dragMoved <= 8) take(pendingIdx);
            pendingIdx = -1;
        });

        canvas.addEventListener('pointercancel', () => {
            dragging = false;
            pendingIdx = -1;
        });

        canvas.addEventListener('dblclick', () => {
            yawTarget = 0.39;
            requestFrame();
        });

        msgEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            msgEl.classList.remove('mgc-show');
            if (btn.dataset.act === 'next') {
                level = Math.min(TAPE_LEVELS, level + 1);
                LS.set('tapeLevel', level);
            }
            start();
        });

        view.querySelector('[data-role="new"]').addEventListener('click', start);
        if (typeof ResizeObserver === 'function') new ResizeObserver(() => resize()).observe(wrapEl);
        start();
        setTimeout(resize, 60);

        if (window.__MGC_DEBUG) {
            window.__tape = {
                get strips() { return strips; },
                get boxes() { return boxes; },
                get tray() { return tray; },
                get left() { return left; },
                take,
                hitAt,
                LOGW,
                LOGH,
                get tilt() { return yaw; },
                setTilt(v) { yawTarget = v; yaw = v; draw(); },
                get model() { return model; },
            };
        }

        return {
            activate() { resize(); },
            deactivate() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } },
            onKey() { return false; },
        };
    }

    /* --------------------------------------------------------- 游戏注册 */

    const GAMES = [
        {
            key: 'g2048', label: '2048', icon: '🔢', desc: '滑动合并，凑出 2048',
            best: () => {
                const v = LS.get('2048best', 0);
                return v ? `最高 ${v} 分` : '还没开始';
            },
            factory: createGame2048,
        },
        {
            key: 'snake', label: '贪吃蛇', icon: '🐍', desc: '别咬到自己，越吃越长',
            best: () => {
                const v = LS.get('snakeBest', 0);
                return v ? `最长 ${v}` : '还没开始';
            },
            factory: createGameSnake,
        },
        {
            key: 'flappy', label: '像素小鸟', icon: '🐤', desc: '点一下往上飞，穿水管别撞',
            best: () => {
                const b = Math.max(0, Number(LS.get('flappyBest', 0)) || 0);
                const l = Math.min(Math.max(LS.get('flappyLevel', 1), 1), FL_MAX);
                return b ? `最高 ${b} 根 · 第 ${l} 关` : `进度 第 ${l} 关`;
            },
            factory: createGameFlappy,
        },
        {
            key: 'klotski', label: '数字华容道', icon: '🔢', desc: '滑动数字，1 到 N 归位',
            best: () => {
                const b4 = Number(LS.get('klotskiBest:4', 0)) || 0;
                return b4 ? `4×4 最佳 ${b4} 步` : '还没通关';
            },
            factory: createGameKlotski,
        },
        {
            key: 't1010', label: '1010!', icon: '🧱', desc: '摆方块凑满行和列',
            best: () => {
                const b = Math.max(0, Number(LS.get('t1010Best', 0)) || 0);
                return b ? `最高 ${b} 分` : '还没开始';
            },
            factory: createGameT1010,
        },
        {
            key: 'merge', label: '合成大西瓜', icon: '🍉', desc: '同类相撞合成，堆到西瓜',
            best: () => {
                const v = Math.max(0, Number(LS.get('mergeBest', 0)) || 0);
                return v ? `最高 ${v} 分` : '还没开始';
            },
            factory: createGameMerge,
        },
        {
            key: 'pop', label: '消灭星星', icon: '⭐', desc: '消到没有两块同色相邻，分数累计',
            best: () => {
                const lv = Math.max(1, LS.get('popLevel', 1));
                const b = LS.get('popBest', 0);
                return '第 ' + lv + ' 盘' + (b ? ' · 最高 ' + b : '');
            },
            factory: createGamePop,
        },
        {
            key: 'screw', label: '拧螺丝', icon: '🔩', desc: '无尽 · 同色进盒，三颗封箱',
            best: () => {
                const n = LS.get('screwBestAcc', 0);
                return n ? `最好 ${n} 颗` : '还没开始';
            },
            factory: createGameScrew,
        },
        {
            key: 'uyangle', label: 'U了个U', icon: '🐑', desc: '三张一消，七格槽别塞满',
            best: () => {
                const b = LS.get('uyBest', 0);
                return b ? `最高 ${b} 分` : '还没开始';
            },
            factory: createGameUYangLe,
        },
        {
            key: 'turkey', label: '土耳其方块', icon: '🍗', desc: '横条左右挪，补满整行就消',
            best: () => {
                const b = LS.get('turkeyBest', 0);
                return b ? `最高 ${b} 分` : '还没开始';
            },
            factory: createGameTurkey,
        },
        {
            key: 'bubble', label: '泡泡龙', icon: '🫧', desc: '三颗同色连一起就爆',
            best: () => {
                const v = Math.max(0, Number(LS.get('bubbleBest', 0)) || 0);
                return v ? `最高 ${v} 分` : '还没开始';
            },
            factory: createGameBubble,
        },
        {
            key: 'mines', label: '扫雷', icon: '🚩', desc: '长按插旗，避开所有雷',
            best: () => {
                const lv = LS.get('mineLevel', 'begin');
                const t = LS.get(`minesBest:${lv}`, 0);
                return t ? `最快 ${t} 秒` : '还没通关';
            },
            factory: createGameMineSweeper,
        },
        {
            key: 'llk', label: '连连看', icon: '🧩', desc: '60 关，叠层关和移动关分开',
            best: () => {
                const v = Math.min(Math.max(LS.get('llkLevel', 1), 1), LLK_LEVELS.length);
                return `进度 第 ${v} 关 / ${LLK_LEVELS.length}`;
            },
            factory: createGameLink,
        },
        {
            key: 'm3', label: '三消', icon: '🍬', desc: '15 关，凑三消与破冰',
            best: () => {
                const v = Math.min(Math.max(LS.get('m3Level', 1), 1), M3_LEVELS.length);
                return `进度 第 ${v} 关 / ${M3_LEVELS.length}`;
            },
            factory: createGameMatch3,
        },
        {
            key: 'water', label: '倒水', icon: '🧪', desc: '70 关，颜色分层倒成一色一杯',
            best: () => {
                const v = Math.min(Math.max(LS.get('waterLevel', 1), 1), WT_LEVELS.length);
                return v >= WT_LEVELS.length ? `第 ${v} 关 / ${WT_LEVELS.length}` : `进度 第 ${v} 关 / ${WT_LEVELS.length}`;
            },
            factory: createGameWater,
        },
        {
            key: 'pile', label: '堆叠三消', icon: '🧺', desc: '30 关 + 无尽，最多 10 层叠三张同消',
            best: () => {
                const v = Math.min(Math.max(LS.get('pileLevel', 1), 1), PILE_LEVELS.length);
                return `进度 第 ${v} 关 / ${PILE_LEVELS.length}`;
            },
            factory: createGamePile,
        },
        {
            key: 'spider', label: '蜘蛛纸牌', icon: '🕷️', desc: '同花递减，凑齐 K 到 A',
            best: () => {
                const d = LS.get('spDone', 0);
                return d ? `通关 ${d} 次` : '还没通关';
            },
            factory: createGameSpider,
        },
        {
            key: 'memory', label: '记忆翻牌', icon: '🃏', desc: '翻出成对的水果，5 关递进',
            best: () => {
                const v = Math.min(Math.max(LS.get('memUnlocked', 1), 1), 5);
                return v >= 5 ? '全部通关' : `解锁到第 ${v} 关`;
            },
            factory: createGameMemory,
        },
        {
            key: 'guess', label: '猜数字', icon: '❓', desc: '1~100，看谁的次数少',
            best: () => {
                const v = LS.get('guessBest', 0);
                return v ? `最少 ${v} 次` : '还没开始';
            },
            factory: createGameGuess,
        },
    ];

    const KEY_ALIAS = {
        '2048': 'g2048',
        'g2048': 'g2048',
        'snake': 'snake',
        'flappy': 'flappy',
        'klotski': 'klotski',
        'huarong': 'klotski',
        '数字华容道': 'klotski',
        '华容道': 'klotski',
        '1010': 't1010',
        'merge': 'merge',
        '合成': 'merge',
        '合成大西瓜': 'merge',
        '大西瓜': 'merge',
        'pop': 'pop',
        '消灭星星': 'pop',
        '星星': 'pop',
        'screw': 'screw',
        '拧螺丝': 'screw',
        '螺丝': 'screw',
        'uyangle': 'uyangle',
        'u了个u': 'uyangle',
        'U了个U': 'uyangle',
        '了个u': 'uyangle',
        'turkey': 'turkey',
        '土耳其方块': 'turkey',
        '土耳其': 'turkey',
        'bubble': 'bubble',
        '泡泡龙': 'bubble',
        't1010': 't1010',
        '1010!': 't1010',
        'flap': 'flappy',
        'bird': 'flappy',
        '小鸟': 'flappy',
        '像素小鸟': 'flappy',
        '小鸟跳水': 'flappy',
        '跳水': 'flappy',
        '蛇': 'snake',
        '贪吃蛇': 'snake',
        'mines': 'mines',
        'mine': 'mines',
        '扫雷': 'mines',
        '雷': 'mines',
        'llk': 'llk',
        'link': 'llk',
        '连连看': 'llk',
        'm3': 'm3',
        'match3': 'm3',
        '三消': 'm3',
        '消消乐': 'm3',
        'water': 'water',
        'watersort': 'water',
        '倒水': 'water',
        'pile': 'pile',
        'stack': 'pile',
        '堆叠': 'pile',
        '堆叠三消': 'pile',
        '羊了个羊': 'pile',
        'spider': 'spider',
        '蜘蛛': 'spider',
        '蜘蛛纸牌': 'spider',
        'memory': 'memory',
        '翻牌': 'memory',
        '记忆翻牌': 'memory',
        'guess': 'guess',
        '猜数字': 'guess',
        'home': 'home',
        'menu': 'home',
        '菜单': 'home',
        '总菜单': 'home',
    };

    /* ------------------------------------------------------------- 面板 */

    let panel = null;
    let activeKey = null;
    let activeInstance = null;
    const instances = {};

    const MG_VER = '1.17.11';

    /* ---------------- 全局底色（总菜单里选，所有游戏共用） ---------------- */
    function detectStTheme() {
        try {
            const col = getComputedStyle(document.body).color || '';
            const m = col.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (m) {
                const lum = (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) / 255;
                return lum > 0.6 ? 'dark' : 'light';
            }
        } catch (err) { /* 忽略 */ }
        return 'dark';
    }

    const SKINS = {
        auto: { label: '跟随酒馆', mode: '' },
        light: { label: '浅色', mode: 'light' },
        dark: { label: '深色', mode: 'dark' },
        mono: { label: '黑白像素', mode: 'light' },
        spring: { label: '春野物语', mode: 'light' },
        night: { label: '霓虹游戏舱', mode: 'dark' },
        card: { label: '红黑牌剧场', mode: 'dark' },
    };

    const SKIN_PALETTES = {
        mono: {
            '--mgc-surface': '#f4f4f4',
            '--mgc-surface-2': '#ffffff',
            '--mgc-surface-3': 'rgba(0,0,0,.10)',
            '--mgc-text': '#101010',
            '--mgc-border': 'rgba(0,0,0,.42)',
            '--mgc-dim': 'rgba(16,16,16,.56)',
            '--mgc-accent': '#101010',
        },
        spring: {
            '--mgc-surface': '#e7f2df',
            '--mgc-surface-2': '#fdfcf5',
            '--mgc-surface-3': 'rgba(63,138,91,.14)',
            '--mgc-text': '#1f3326',
            '--mgc-border': 'rgba(63,138,91,.34)',
            '--mgc-dim': 'rgba(31,51,38,.62)',
            '--mgc-accent': '#3f8a5b',
        },
        night: {
            '--mgc-surface': '#111827',
            '--mgc-surface-2': '#1a2438',
            '--mgc-surface-3': 'rgba(120,190,255,.14)',
            '--mgc-text': '#e2eafc',
            '--mgc-border': 'rgba(110,190,255,.34)',
            '--mgc-dim': 'rgba(226,234,252,.62)',
            '--mgc-accent': '#48c6ff',
        },
        card: {
            '--mgc-surface': '#1a1211',
            '--mgc-surface-2': '#251917',
            '--mgc-surface-3': 'rgba(240,210,190,.12)',
            '--mgc-text': '#f4e7da',
            '--mgc-border': 'rgba(235,195,170,.30)',
            '--mgc-dim': 'rgba(244,231,218,.6)',
            '--mgc-accent': '#d3493f',
        },
    };

    function themeSetting() {
        const v = LS.get('uiTheme', 'light');
        return Object.prototype.hasOwnProperty.call(SKINS, v) ? v : 'light';
    }

    function effectiveTheme() {
        const t = themeSetting();
        if (t === 'auto') return detectStTheme();
        return SKINS[t] && SKINS[t].mode === 'dark' ? 'dark' : 'light';
    }

    const THEME_PALETTE = {
        dark: {
            '--mgc-surface': '#1b1d24',
            '--mgc-surface-2': 'rgba(255,255,255,.07)',
            '--mgc-surface-3': 'rgba(255,255,255,.12)',
            '--mgc-text': '#e8eaee',
            '--mgc-border': 'rgba(255,255,255,.16)',
            '--mgc-dim': 'rgba(232,234,238,.62)',
            '--mgc-accent': '#5b9bff',
        },
        light: {
            '--mgc-surface': '#f7f8fa',
            '--mgc-surface-2': '#ffffff',
            '--mgc-surface-3': 'rgba(20,24,32,.06)',
            '--mgc-text': '#1f2430',
            '--mgc-border': 'rgba(20,24,32,.16)',
            '--mgc-dim': 'rgba(31,36,48,.62)',
            '--mgc-accent': '#5b9bff',
        },
    };

    function paintTheme(target, pal) {
        if (!target) return;
        Object.keys(pal).forEach((k) => target.style.setProperty(k, pal[k]));
    }

    function clearTheme(target) {
        if (!target) return;
        Object.keys(THEME_PALETTE.dark).forEach((k) => target.style.removeProperty(k));
    }

    function applyTheme() {
        if (!panel) return;
        const t = themeSetting();
        const eff = effectiveTheme();
        panel.classList.toggle('mgc-t-dark', eff === 'dark');
        panel.classList.toggle('mgc-t-light', eff === 'light');
        Object.keys(SKINS).forEach((k) => panel.classList.toggle('mgc-skin-' + k, k === t));
        panel.setAttribute('data-eff', eff);
        panel.querySelectorAll('[data-role="theme"] .mgc-skin-chip').forEach((b) => {
            b.classList.toggle('on', b.dataset.t === t);
        });

        const inner = panel.querySelector('.mgc-panel');
        if (t === 'auto') {
            /* 跟随酒馆：把酒馆主题变量搬到遮罩和面板上（遮罩挂在 html 上，继承不到 body 的变量） */
            clearTheme(panel);
            clearTheme(inner);
            if (inner) {
                inner.style.backgroundColor = '';
                inner.style.color = '';
            }
            try {
                const bs = getComputedStyle(document.body);
                const src = {
                    '--mgc-surface': '--SmartThemeBlurTintColor',
                    '--mgc-text': '--SmartThemeBodyColor',
                    '--mgc-border': '--SmartThemeBorderColor',
                };
                Object.keys(src).forEach((dst) => {
                    const v = bs.getPropertyValue(src[dst]).trim();
                    if (!v) return;
                    panel.style.setProperty(dst, v);
                    if (inner) inner.style.setProperty(dst, v);
                });
            } catch (err) { /* 忽略 */ }
        } else {
            const pal = Object.assign({}, THEME_PALETTE[eff], SKIN_PALETTES[t] || {});
            paintTheme(panel, pal);
            paintTheme(inner, pal);
            if (inner) {
                inner.style.backgroundColor = pal['--mgc-surface'];
                inner.style.color = pal['--mgc-text'];
            }
        }

        /* 连连看棋盘跟着走 */
        panel.querySelectorAll('.mgc-llk-board').forEach((b) => {
            b.classList.toggle('theme-light', eff === 'light');
            b.classList.toggle('theme-dark', eff === 'dark');
        });
    }
    let diagShown = false;
    let lastOpenAt = 0;

    /* 自检提示条：红=出错，绿=正常（手机没控制台也能截图反馈） */
    function mgcDiag(msg, ok) {
        const text = '[mgc ' + MG_VER + '] ' + msg;
        (ok ? console.log : console.error)(text);
        try {
            const bar = document.createElement('div');
            bar.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:'
                + (ok ? '#1f6f43' : '#c0392b')
                + ';color:#fff;font:12px/1.5 -apple-system,system-ui,sans-serif;padding:8px 10px;border-radius:10px;white-space:pre-wrap;word-break:break-all;box-shadow:0 4px 16px rgba(0,0,0,.35)';
            bar.textContent = text + '\n（点这条可关掉）';
            bar.addEventListener('click', () => bar.remove());
            document.body.appendChild(bar);
            setTimeout(() => { try { bar.remove(); } catch (err) { /* 忽略 */ } }, ok ? 6000 : 15000);
        } catch (err) { /* 忽略 */ }
    }

    /* 样式没生效时（例如 style.css 没更新）强制把面板显示出来 */
    function ensureVisible(root) {
        let cssOk = true;
        try { cssOk = getComputedStyle(root).display !== 'none'; } catch (err) { cssOk = true; }
        const p = root.querySelector('.mgc-panel');

        /* 无论样式是否加载，都强制这套“一定能显示”的内联定位（只补必要项，不覆盖主题配色） */
        root.style.position = 'fixed';
        root.style.left = '0';
        root.style.top = '0';
        const vw = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 0);
        const vh = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 0);
        root.style.width = vw + 'px';
        root.style.height = vh + 'px';
        root.style.display = 'flex';
        root.style.alignItems = 'center';
        root.style.justifyContent = 'center';
        root.style.boxSizing = 'border-box';
        root.style.zIndex = '2147483000';
        root.style.opacity = '1';
        root.style.visibility = 'visible';
        root.style.transform = 'none';
        root.style.backdropFilter = 'none';
        root.style.webkitBackdropFilter = 'none';

        if (p) {
            p.style.boxSizing = 'border-box';
            p.style.maxWidth = Math.max(240, vw - 16) + 'px';
            p.style.maxHeight = Math.max(240, vh - 16) + 'px';
            p.style.animation = 'none';       /* iOS 上新建元素的入场动画偶发不跑完，干脆去掉 */
            p.style.opacity = '1';
            p.style.transform = 'none';
            p.style.backdropFilter = 'none';
            p.style.webkitBackdropFilter = 'none';
        }

        if (!cssOk) {
            root.style.background = 'rgba(0,0,0,.6)';
            if (p) {
                p.style.display = 'flex';
                p.style.flexDirection = 'column';
                p.style.width = 'min(880px, 100%)';
                p.style.maxHeight = 'calc(100vh - 20px)';
                p.style.overflow = 'auto';
                p.style.background = '#1c1c22';
                p.style.color = '#eaeaea';
                p.style.borderRadius = '16px';
                p.style.padding = '6px';
            }
        }

        const reflow = () => { try { if (panel && panel.classList.contains('mgc-open')) ensureVisible(panel); } catch (err) { /* 忽略 */ } };
        window.removeEventListener('resize', ensureVisible.onResize || reflow);
        ensureVisible.onResize = reflow;
        window.addEventListener('resize', reflow);
        window.addEventListener('orientationchange', reflow);

        setTimeout(() => {
            try {
                const r = root.getBoundingClientRect();
                const pr = p ? p.getBoundingClientRect() : { width: 0, height: 0 };
                let top = '?';
                try {
                    const cx = Math.min(window.innerWidth - 2, Math.max(2, Math.round(window.innerWidth / 2)));
                    const cy = Math.min(window.innerHeight - 2, Math.max(2, Math.round(window.innerHeight / 2)));
                    const hit = document.elementFromPoint(cx, cy);
                    if (hit) {
                        const inside = root.contains(hit);
                        top = (inside ? '面板内:' : '被遮挡:') + (hit.id ? '#' + hit.id : '') + (hit.className && typeof hit.className === 'string' ? '.' + hit.className.split(' ').slice(0, 2).join('.') : '');
                    }
                } catch (err) { top = '取不到'; }
                console.log('[mgc] 已打开 · 屏幕 ' + vw + '×' + vh + ' · 面板 '
                    + Math.round(pr.width) + '×' + Math.round(pr.height) + ' · ' + top
                    + (cssOk ? '' : ' · 样式未加载,已兜底'));
            } catch (err) { /* 忽略 */ }
        }, 600);
    }

    const HOME = 'home';

    /* 一律不出文字提示：提示框整体隐藏。过关那种“下一关 →”的按钮还在 DOM 里，
       这里自动替玩家点掉（延时 900ms），关卡照常往下走，也不会有弹窗挡着 */
    function installAutoAdvance(root) {
        const armed = new WeakMap();
        const tick = () => {
            root.querySelectorAll('.mgc-msg').forEach((el) => {
                const btn = el.querySelector('button[data-act="next"], button[data-role="next"]');
                if (!btn) { armed.delete(el); return; }
                if (armed.get(el) === btn && el.__autoDone === btn) return;
                armed.set(el, btn);
                clearTimeout(el.__autoT);
                el.__autoT = setTimeout(() => {
                    el.__autoDone = btn;
                    if (btn.isConnected) btn.click();
                }, 900);
            });
        };
        try {
            new MutationObserver(tick).observe(root, { childList: true, subtree: true, characterData: true });
        } catch (err) { /* 忽略 */ }
        tick();
    }

    function buildPanel() {
        const root = document.createElement('div');
        root.id = PANEL_ID;
        root.className = 'mgc-overlay';
        root.innerHTML = `
            <div class="mgc-panel" role="dialog" aria-modal="true" aria-label="小游戏合集">
                <div class="mgc-header">
                    <button type="button" class="mgc-back" data-role="back" aria-label="返回总菜单">‹</button>
                    <div class="mgc-title"><span class="mgc-logo">🎮</span><span data-role="title">小游戏合集</span></div>
                    <button type="button" class="mgc-close" data-role="close" aria-label="关闭">✕</button>
                </div>
                <div class="mgc-body">
                    <div class="mgc-view mgc-view-home mgc-active" data-view="${HOME}">
                        <div class="mgc-theme-row" data-role="theme">
                            <span class="lbl">皮肤</span>
                            <div class="mgc-skin-row" data-role="theme">
                                <button type="button" class="mgc-skin-chip" data-t="auto"><i class="mgc-skin-dot"></i>跟随酒馆</button>
                                <button type="button" class="mgc-skin-chip" data-t="light"><i class="mgc-skin-dot"></i>浅色</button>
                                <button type="button" class="mgc-skin-chip" data-t="dark"><i class="mgc-skin-dot"></i>深色</button>
                                <button type="button" class="mgc-skin-chip" data-t="mono"><i class="mgc-skin-dot"></i>黑白像素</button>
                                <button type="button" class="mgc-skin-chip" data-t="spring"><i class="mgc-skin-dot"></i>春野</button>
                                <button type="button" class="mgc-skin-chip" data-t="night"><i class="mgc-skin-dot"></i>霓虹</button>
                                <button type="button" class="mgc-skin-chip" data-t="card"><i class="mgc-skin-dot"></i>红黑牌</button>
                            </div>
                        </div>
                        <div class="mgc-home" data-role="home"></div>
                    </div>
                    ${GAMES.map((g) => `<div class="mgc-view" data-view="${g.key}"></div>`).join('')}
                </div>
            </div>`;

        root.querySelector('[data-role="close"]').addEventListener('click', closePanel);
        root.querySelector('[data-role="back"]').addEventListener('click', () => showHome());
        root.addEventListener('click', (e) => {
            if (e.target !== root) return;
            if (Date.now() - lastOpenAt < 800) return; /* 手指抬起时产生的 click 会落在遮罩上，别把它当成“点空白关闭” */
            closePanel();
        });

        root.querySelector('[data-role="theme"]').addEventListener('click', (e) => {
            const btn = e.target.closest('.mgc-skin-chip');
            if (!btn) return;
            LS.set('uiTheme', btn.dataset.t);
            applyTheme();
        });

        root.querySelector('[data-role="home"]').addEventListener('click', (e) => {
            const card = e.target.closest('[data-key]');
            if (!card) return;
            switchGame(card.dataset.key);
        });

        (document.documentElement || document.body).appendChild(root);
        return root;
    }

    function renderHome() {
        const host = panel.querySelector('[data-role="home"]');
        host.innerHTML = GAMES.map((g) => {
            let best = '';
            try { best = g.best(); } catch (err) { best = '—'; }
            return `
            <button type="button" class="mgc-home-card" data-key="${g.key}">
                <span class="mgc-home-icon">${g.icon}</span>
                <span class="mgc-home-main">
                    <span class="mgc-home-name">${g.label}</span>
                    <span class="mgc-home-desc">${g.desc}</span>
                    <span class="mgc-home-meta">${best}</span>
                </span>
            </button>`;
        }).join('');
    }

    function showHome() {
        if (!panel) return;
        try { applyTheme(); } catch (err) { /* 忽略 */ }
        if (activeInstance && activeInstance.deactivate) activeInstance.deactivate();
        activeInstance = null;
        activeKey = null;
        panel.querySelectorAll('.mgc-view').forEach((v) => {
            v.classList.toggle('mgc-active', v.dataset.view === HOME);
        });
        panel.querySelector('[data-role="back"]').classList.remove('mgc-show');
        panel.querySelector('[data-role="title"]').textContent = '小游戏合集';
        renderHome();
    }

    function switchGame(key) {
        if (!panel) return;
        try { applyTheme(); } catch (err) { /* 忽略 */ }
        const entry = GAMES.find((g) => g.key === key);
        if (!entry) { showHome(); return; }

        if (activeInstance && activeInstance.deactivate) activeInstance.deactivate();

        activeKey = entry.key;

        panel.querySelectorAll('.mgc-view').forEach((v) => {
            v.classList.toggle('mgc-active', v.dataset.view === entry.key);
        });
        panel.querySelector('[data-role="back"]').classList.add('mgc-show');
        panel.querySelector('[data-role="title"]').textContent = entry.label;

        const view = panel.querySelector(`.mgc-view[data-view="${entry.key}"]`);

        if (!instances[entry.key]) {
            instances[entry.key] = entry.factory(view);
        }

        activeInstance = instances[entry.key];
        if (activeInstance.activate) activeInstance.activate();
    }

    function openPanel(key) {
        try {
            if (!panel) {
                panel = buildPanel();
                installAutoAdvance(panel);
            }
            lastOpenAt = Date.now();
            panel.classList.add('mgc-open');
            applyTheme();
            ensureVisible(panel);

            const normalized = key ? (KEY_ALIAS[String(key).toLowerCase()] || KEY_ALIAS[key]) : null;
            if (!normalized || normalized === HOME) {
                showHome();
                return;
            }
            switchGame(normalized);
        } catch (e) {
            mgcDiag('打开面板出错：' + (e && e.stack ? e.stack : e));
            throw e;
        }
    }

    function closePanel() {
        if (!panel) return;
        if (activeInstance && activeInstance.deactivate) activeInstance.deactivate();
        panel.classList.remove('mgc-open');
        /* 打开时为了防遮挡写入了内联 display:flex，关闭时必须显式还原，否则关不掉 */
        panel.style.display = 'none';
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
            if (activeKey) { showHome(); e.stopPropagation(); return; }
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
            item.innerHTML = '<span class="mgc-menu-icon">🎮</span><span data-role="menu-label">小游戏合集 v' + MG_VER + '</span>';
            const label = item.querySelector('[data-role="menu-label"]');
            let lastTap = 0;
            const tap = () => {
                const now = Date.now();
                if (now - lastTap < 400) return;
                lastTap = now;
                try {
                    label.textContent = '正在打开…';
                    openPanel();
                    setTimeout(() => { label.textContent = '小游戏合集 v' + MG_VER; }, 400);
                } catch (e) {
                    label.textContent = '打开失败：' + (e && e.message ? e.message : String(e));
                    mgcDiag('菜单点击后出错：' + (e && e.stack ? e.stack : e));
                }
            };
            /* 有些酒馆版本会在捕获阶段拦掉 click，这里再加 pointerdown / touchend 兜一层 */
            item.addEventListener('pointerdown', tap, { passive: true });
            item.addEventListener('touchend', tap, { passive: true });
            item.addEventListener('click', tap);
            item.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    tap();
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

    /* 悬浮入口：魔杖菜单点不动时的备用入口（右下角小圆钮） */
    function addFab() {
        if (document.getElementById('mgc_fab')) return;
        const btn = document.createElement('div');
        btn.id = 'mgc_fab';
        btn.title = '小游戏合集 v' + MG_VER;
        btn.textContent = '🎮';
        btn.style.cssText = 'position:fixed;left:0;top:0;z-index:2147482000;width:36px;height:36px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:17px;line-height:1;background:rgba(128,128,128,.16);border:1px solid rgba(128,128,128,.28);box-shadow:none;opacity:.9;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;';
        const FAB = 36;
        let lastTap = 0;
        const tapFab = () => {
            const now = Date.now();
            if (now - lastTap < 400) return;
            lastTap = now;
            try {
                if (panel && panel.classList.contains('mgc-open')) closePanel();
                else openPanel();
            } catch (e) {
                mgcDiag('悬浮钮操作失败：' + (e && e.message ? e.message : e));
            }
        };

        /* 酒馆页面的外层可能有 transform，position:fixed 的包含块会被带偏（面板就是这么栽的）。
           所以挂到 html 上，并且用像素坐标自己算位置。 */
        document.documentElement.appendChild(btn);

        const clampX = (v) => Math.max(2, Math.min(v, (window.innerWidth || 390) - FAB - 2));
        const clampY = (v) => Math.max(2, Math.min(v, (window.innerHeight || 844) - FAB - 2));

        const savedPos = () => {
            const p = LS.get('fabPos', null);
            if (p && typeof p.rx === 'number' && typeof p.ry === 'number') return p;
            return null;
        };

        const placeFab = () => {
            const w = window.innerWidth || 390;
            const h = window.innerHeight || 844;
            const sp = savedPos();
            if (sp) {
                btn.style.left = `${clampX(sp.rx * w)}px`;
                btn.style.top = `${clampY(sp.ry * h)}px`;
            } else {
                btn.style.left = `${clampX(w - FAB - 10)}px`;
                btn.style.top = `${clampY(h - FAB - 96)}px`;
            }
        };
        placeFab();

        /* 拖动：按住挪动 >6px 算拖动，否则算点击 */
        let dragging = false;
        let moved = false;
        let startX = 0;
        let startY = 0;
        let baseL = 0;
        let baseT = 0;
        let pid = null;

        const onDown = (e) => {
            if (e.button && e.button !== 0) return;
            dragging = true;
            moved = false;
            pid = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            baseL = parseFloat(btn.style.left) || 0;
            baseT = parseFloat(btn.style.top) || 0;
            if (btn.setPointerCapture) { try { btn.setPointerCapture(pid); } catch (err) { /* 忽略 */ } }
            btn.style.opacity = '0.85';
            if (e.cancelable) e.preventDefault();
        };

        const onMove = (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            moved = true;
            btn.style.left = `${clampX(baseL + dx)}px`;
            btn.style.top = `${clampY(baseT + dy)}px`;
            if (e.cancelable) e.preventDefault();
        };

        const onUp = (e) => {
            if (!dragging) return;
            dragging = false;
            btn.style.opacity = '1';
            if (moved) {
                const w = window.innerWidth || 390;
                const h = window.innerHeight || 844;
                LS.set('fabPos', {
                    rx: clampX(parseFloat(btn.style.left)) / w,
                    ry: clampY(parseFloat(btn.style.top)) / h,
                    px: parseFloat(btn.style.left),
                    py: parseFloat(btn.style.top),
                });
                return;
            }
            tapFab();
        };

        btn.addEventListener('pointerdown', onDown);
        btn.addEventListener('pointermove', onMove);
        btn.addEventListener('pointerup', onUp);
        btn.addEventListener('pointercancel', onUp);
        /* 老浏览器没有指针事件时退回点击 */
        if (!window.PointerEvent) btn.addEventListener('click', tapFab);

        window.addEventListener('resize', placeFab);
        window.addEventListener('orientationchange', () => setTimeout(placeFab, 250));
        if (window.visualViewport) window.visualViewport.addEventListener('resize', placeFab);
    }

    function init() {
        document.addEventListener('keydown', onDocumentKey, true);
        window.addEventListener('error', (e) => {
            const file = String((e && e.filename) || '');
            if (!/index\.js/.test(file)) return;
            if (diagShown) return;
            diagShown = true;
            mgcDiag('脚本出错：' + ((e && e.message) || '') + ' @行 ' + ((e && e.lineno) || '?'));
        });
        registerMenuButton();
        addFab();
        registerSlashCommand();
        window.mgcOpenMiniGames = openPanel;
        console.log('[mgc] 小游戏合集已加载 v' + MG_VER);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
