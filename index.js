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
                <p class="mgc-tip">点一下屏幕（或空格）让小鸟往上飞，穿过水管之间的缝隙。撞到水管或掉到地面就失败，过够本关要求的水管数就通关。</p>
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
                <p class="mgc-tip">点空格旁边的数字让它滑进去；也可以用方向键，或直接在棋盘上朝想让它滑的方向划一下。把 1、2、3… 按顺序排好、空格回到右下角就完成。</p>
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
                : Math.min(460, Math.max(300, window.innerHeight * 0.52));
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
                <p class="mgc-tip">先点下面三个方块里的一个选中它，再点棋盘上要放的格子（方块以点到的那格为左上角）。整行或整列填满就会消除。</p>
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
            [[0, 0], [0, 1], [1, 0]],
            [[0, 1], [1, 0], [1, 1]],
            [[0, 0], [1, 0], [1, 1]],
            [[0, 0], [0, 1], [1, 1]],
            [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
            [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2]],
            [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]],
            [[0, 0], [0, 1], [1, 1], [1, 2]],
            [[0, 1], [0, 2], [1, 0], [1, 1]],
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
                    mini.style.gridTemplateColumns = `repeat(${b.cols}, 1fr)`;
                    mini.style.gridTemplateRows = `repeat(${b.rows}, 1fr)`;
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
            if (!alive.some((p) => fitsAnywhere(p))) endGame();
        }

        function startGame() {
            over = false;
            busy = false;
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
            layout();
            renderBoard();
            refillTray();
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
            const x = clientX - b.left - 3;
            const y = clientY - b.top - 3;
            if (x < 0 || y < 0) return null;
            const cc = Math.floor(x / step);
            const rr = Math.floor(y / step);
            if (cc < 0 || cc >= SIZE || rr < 0 || rr >= SIZE) return null;
            return { r: rr, c: cc };
        }

        function anchorFor(p, at) {
            const b = shapeBounds(p.shape);
            return {
                r0: at.r - Math.floor((b.rows - 1) / 2),
                c0: at.c - Math.floor((b.cols - 1) / 2),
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
            place(sel, r, col);
        });

        msgEl.addEventListener('click', (e) => {
            if (!e.target.closest('button[data-act]')) return;
            msgEl.classList.remove('mgc-show');
            startGame();
        });

        view.querySelector('[data-role="new"]').addEventListener('click', () => startGame());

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

        startGame();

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
                <p class="mgc-tip">点两张相同图案，能连上（最多转两次弯、可绕棋盘外圈）就一起消除。每关通过自动进下一关。</p>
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
                <p class="mgc-tip">翻开两张相同的水果即可消除，通关后自动解锁下一关。</p>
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
                <p class="mgc-tip">点击翻开，长按或右键插旗；点右上角按钮可切到「🚩 插旗中」，这时点一下格子就插旗、再点一下取消。</p>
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
                <p class="mgc-tip">点一个图案，再点它旁边那个——凑成三个以上就消掉。四个出直线特效，L / T 出炸弹，五个出彩虹。</p>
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
                    el.className = `mgc-m3-t ${M3_KINDS[t.k].cls}${t.s ? ` sp sp-${t.s}` : ''}${isNew && anim ? ' in' : ''}`;
                    el.dataset.r = r;
                    el.dataset.c = c;
                    el.dataset.k = t.k;
                    el.style.left = `${pos(c)}px`;
                    el.style.top = `${pos(r)}px`;
                    el.style.width = `${cell}px`;
                    el.style.height = `${cell}px`;
                    el.style.fontSize = Math.round(cell * 0.6) + 'px';
                }
            }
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
                            board[write][c] = board[r][c];
                            board[r][c] = null;
                        }
                        write -= 1;
                    }
                }
                for (let r = write; r >= 0; r -= 1) board[r][c] = { k: randInt(cfg.colors), s: null };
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
                layout(true);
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
            sel = null;
            render(true);
            const found = findRuns();
            if (!found.set.size) {
                await sleep(110);
                board[a.r][a.c] = A;
                board[b.r][b.c] = B;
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
                <p class="mgc-tip">点一个杯子拿起最上面那层，再点另一个杯子倒进去。颜色一样、或者目标杯子是空的才能倒，倒得下多少就倒多少。</p>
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
        for (let i = 11; i <= 30; i += 1) {
            list.push({
                tiles: Math.min(216, 126 + (i - 10) * 6),
                types: Math.min(18, 12 + Math.floor((i - 10) / 3)),
                layers: Math.min(10, 6 + Math.floor((i - 11) / 3)),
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
                <p class="mgc-tip">点最上面没被压住的牌，它会飞进下面的卡槽。卡槽里凑够三张相同的就消掉；七个槽全满还没消，这局就输了。</p>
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
            boardEl.innerHTML = '';
            const sorted = tiles.slice().sort((a, b) => a.layer - b.layer);
            sorted.forEach((t) => {
                if (t.gone) return;
                const el = document.createElement('div');
                const covered = isCovered(t);
                el.className = `mgc-pile-t${covered ? ' dim' : ''}${t.sel ? ' sel' : ''}`;
                el.dataset.id = t.id;
                el.dataset.k = t.k;
                el.style.left = `${t.x}px`;
                el.style.top = `${t.y}px`;
                el.style.width = `${t.w}px`;
                el.style.height = `${t.h}px`;
                el.style.zIndex = String(10 + t.layer * 8);
                el.style.fontSize = `${Math.round(t.w * 0.52)}px`;
                el.textContent = PILE_ICONS[t.k % PILE_ICONS.length];
                boardEl.appendChild(el);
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
            if (slots.length >= PILE_SLOTS) return;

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
                <p class="mgc-tip">每列只有最下面一张是明的；移走一张，下面一张才翻开。点「同一花色、往下递减」的那一段选中，再点目标列放下（目标顶牌要大一点）。凑齐 K 到 A 同花色 13 张自动收走，收满 8 组即通关。</p>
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
        }

        function checkCollect() {
            let removed = 0;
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
            if (cols.some((c) => c.length === 0)) {
                flash('有空列时不能发牌');
                return;
            }
            snapshot();
            for (let c = 0; c < COLS && stock.length; c += 1) {
                const card = stock.pop();
                card.up = true;
                cols[c].push(card);
            }
            sel = null;
            render();
            checkCollect();
            if (collected >= 8) win();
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

        startGame();

        return {
            activate() { layout(true); },
            deactivate() {},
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

    const MG_VER = '1.11.1';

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
            '--mgc-surface': '#f2f7ec',
            '--mgc-surface-2': '#fffdf6',
            '--mgc-surface-3': 'rgba(74,120,78,.12)',
            '--mgc-text': '#24382a',
            '--mgc-border': 'rgba(74,120,78,.30)',
            '--mgc-dim': 'rgba(36,56,42,.6)',
            '--mgc-accent': '#4f9a68',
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
            if (!panel) panel = buildPanel();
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
