export function init(container) {
    container.empty();

    const styleId = 'game-paopao-style';
    if (!$('#' + styleId).length) {
        const css = `
        .pp-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 420px; font-family: sans-serif; user-select: none; }
        .pp-shell { 
            position: relative; width: 100%; aspect-ratio: 3/4; 
            display: flex; justify-content: center; align-items: center; 
            background: #1e1e2e; border-radius: 12px; overflow: hidden; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5); 
            touch-action: none; 
        }
        canvas.wb-paopao-canvas { display: block; border-radius: 12px; touch-action: none; }
        
        .pp-btn-bomb { 
            position: absolute; left: 12px; bottom: 12px; z-index: 5; 
            padding: 8px 12px; border-radius: 20px; border: 2px solid #fff; 
            background: #45475a; color: #fff; font-weight: bold; font-size: 16px; 
            cursor: pointer; box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; gap: 5px;
        }
        .pp-btn-bomb.active { background: #f38ba8; color: #111; border-color: #111; }
        .pp-btn-bomb:disabled { opacity: 0.5; cursor: not-allowed; }
        
        .pp-btn-swap { 
            position: absolute; right: 12px; bottom: 12px; z-index: 5; 
            width: 40px; height: 40px; border-radius: 50%; border: 2px solid #fff; 
            background: rgba(255,255,255,0.2); color: #fff; font-size: 20px; 
            cursor: pointer; box-shadow: 0 4px 10px rgba(0,0,0,0.3); 
            display: flex; justify-content: center; align-items: center; backdrop-filter: blur(4px);
        }
        .pp-btn-swap:active { transform: scale(0.95); }
        
        .pp-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; backdrop-filter: blur(4px); }
        .pp-overlay h2 { color: #fff; margin-bottom: 10px; }
        .pp-overlay p { color: #cdd6f4; margin-bottom: 20px; }
        .pp-btn-restart { padding: 10px 24px; border-radius: 20px; border: none; background: #4f8df7; color: #fff; font-weight: bold; font-size: 16px; cursor: pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="pp-wrapper">
        <div class="pp-shell" id="pp-shell">
            <canvas class="wb-paopao-canvas" id="pp-canvas"></canvas>
            <button class="pp-btn-bomb" id="pp-bomb">💣 <span id="pp-bombs">5</span></button>
            <button class="pp-btn-swap" id="pp-swap">⇄</button>
            <div class="pp-overlay" id="pp-overlay">
                <h2 id="pp-overlay-title">游戏结束</h2>
                <p id="pp-overlay-text"></p>
                <button class="pp-btn-restart" id="pp-restart">再来一局</button>
            </div>
        </div>
    </div>
    `;
    container.html(html);

    const $shell = $('#pp-shell'), $canvas = $('#pp-canvas')[0], $overlay = $('#pp-overlay'), $overlayTitle = $('#pp-overlay-title'), $overlayText = $('#pp-overlay-text');
    const $bombBtn = $('#pp-bomb'), $bombsText = $('#pp-bombs'), $swapBtn = $('#pp-swap');
    const ctx = $canvas.getContext('2d');

    const colors = ['red','yellow','blue','green','purple','orange'];
    const palette = { red:'#f28b94', yellow:'#f3d878', blue:'#8fc7ee', green:'#96d7a7', purple:'#b9a4e8', orange:'#efb37e', bomb:'#6f7f91' };
    const N = 12, ROWS_INIT = 7, VISIBLE_ROWS = 16;

    let W = 360, H = 560, D = 32, R = 16, rowH = 27.7, lineY = 470, boardPad = 9, launch = { x:180, y:520 };
    
    let bubbles = [], falling = [], popping = [];
    let score = 0, shots = 0, pushes = 0, shotsSincePush = 0, bombs = 5;
    let current = '', next = '', armedBomb = false;
    let flying = null, aiming = false, resolving = false, aimAngle = 0, over = false;
    let raf = 0, aimRaf = 0, lastT = 0, finishTurnTimer = null, pendingTurnFinish = null;

    const cap = row => N;
    const key = (r,col) => r + ':' + col;
    const valid = (r,col) => r >= 0 && col >= 0 && col < cap(r);
    const rowParity = r => Math.abs(r - pushes) % 2;
    const baseCenter = (r,col) => ({ x: boardPad + (rowParity(r) ? D / 2 : 0) + col * D + R, y: boardPad + r * rowH + R });
    const center = (r,col) => baseCenter(r,col);
    const hitDistance = () => D * .86;
    const rand = arr => arr[Math.floor(Math.random() * arr.length)];

    function byKey() { const m = new Map(); bubbles.forEach(b => { if (!b.dead) m.set(key(b.r,b.c), b); }); return m; }

    function seed() {
        bubbles = [];
        for (let r = 0; r < ROWS_INIT; r++) {
            for (let col = 0; col < cap(r); col++) bubbles.push({ r, c: col, color: rand(colors) });
        }
        current = rand(colors); next = rand(colors);
        score = 0; shots = 0; pushes = 0; shotsSincePush = 0; bombs = 5; armedBomb = false;
        falling = []; popping = []; flying = null; over = false;
    }

    function resize() {
        const rect = $shell[0].getBoundingClientRect();
        const rawW = Math.max(300, Math.floor(rect.width || 360));
        const rawH = Math.max(400, Math.floor(rect.height || 500));
        boardPad = Math.max(8, Math.min(12, rawW * .025));
        
        // 自动计算格子直径，确保刚好填满宽度
        const maxW = Math.min(rawW - 4, 460);
        D = Math.floor(Math.min(32, (maxW - boardPad * 2) / (N + 0.5)));
        D = Math.max(20, D); 
        R = D / 2; 
        rowH = D * 0.8660254;
        
        W = Math.floor(D * (N + .5) + boardPad * 2);
        lineY = Math.floor(boardPad + R + rowH * VISIBLE_ROWS + D * .1);
        launch = { x: W / 2, y: Math.floor(lineY + D * 1.82) };
        H = Math.floor(launch.y + D * 1.22);

        const dpr = window.devicePixelRatio || 1;
        $canvas.width = Math.floor(W * dpr);
        $canvas.height = Math.floor(H * dpr);
        $canvas.style.width = W + 'px';
        $canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function neighbors(r, col) {
        const out = [[r, col-1], [r, col+1]];
        if (rowParity(r) === 0) out.push([r-1, col-1], [r-1, col], [r+1, col-1], [r+1, col]);
        else out.push([r-1, col], [r-1, col+1], [r+1, col], [r+1, col+1]);
        return out.filter(x => valid(x[0], x[1]));
    }

    function nearestSlot(x, y, hit) {
        const occ = byKey(); let best = null, bd = Infinity;
        const candidates = [];
        if (hit) neighbors(hit.r, hit.c).forEach(n => candidates.push({ r: n[0], c: n[1] }));
        if (!hit || !candidates.length) {
            const maxRow = Math.max(8, ...bubbles.map(b => b.r + 2));
            for (let r=0; r<=maxRow; r++) for (let col=0; col<cap(r); col++) candidates.push({ r, c:col });
        }
        candidates.forEach(slot => {
            if (!valid(slot.r, slot.c) || occ.has(key(slot.r, slot.c))) return;
            const p = baseCenter(slot.r, slot.c), d = (p.x-x)**2 + (p.y-y)**2;
            if (d < bd) { bd = d; best = { r: slot.r, c: slot.c }; }
        });
        return best || { r: 0, c: 0 };
    }

    function cluster(start) {
        const occ = byKey(), s = occ.get(key(start.r, start.c)); if (!s) return [];
        const q = [s], seenK = new Set([key(s.r, s.c)]), out = [];
        while (q.length) {
            const b = q.shift(); out.push(b);
            neighbors(b.r, b.c).forEach(n => {
                const k = key(n[0], n[1]), nb = occ.get(k);
                if (!nb || seenK.has(k) || nb.color !== s.color) return;
                seenK.add(k); q.push(nb);
            });
        }
        return out;
    }

    function supportedSet() {
        const occ = byKey(), q = [], seenK = new Set();
        bubbles.forEach(b => { if (b.r === 0 && !b.dead) { const k = key(b.r, b.c); seenK.add(k); q.push(b); } });
        while (q.length) {
            const b = q.shift();
            neighbors(b.r, b.c).forEach(n => {
                const k = key(n[0], n[1]), nb = occ.get(k);
                if (nb && !seenK.has(k)) { seenK.add(k); q.push(nb); }
            });
        }
        return seenK;
    }

    function popBubbles(list, fall) {
        list.forEach((b, i) => {
            b.dead = true;
            const p = center(b.r, b.c);
            if (fall) falling.push({ x: p.x, y: p.y, color: b.color, vy: 2 + i * .18 });
            else popping.push({ x: p.x, y: p.y, color: b.color, life: 0, seed: (i % 5) * .7 });
        });
        bubbles = bubbles.filter(b => !b.dead);
    }

    function resolveAt(slot, color, isBomb) {
        if (over || resolving) return;
        resolving = true; flying = null;
        const b = { r: slot.r, c: slot.c, color: isBomb ? 'bomb' : color };
        bubbles.push(b);
        
        let gained = 0, clearCount = 0, dropCount = 0;
        
        if (isBomb) {
            const occ = byKey(), q = [{ r: b.r, c: b.c, d: 0 }], seenB = new Set([key(b.r, b.c)]), hit = [];
            while (q.length) {
                const it = q.shift(), nb = occ.get(key(it.r, it.c));
                if (nb) hit.push(nb);
                if (it.d >= 2) continue;
                neighbors(it.r, it.c).forEach(n => {
                    const k = key(n[0], n[1]);
                    if (!seenB.has(k)) { seenB.add(k); q.push({ r: n[0], c: n[1], d: it.d + 1 }); }
                });
            }
            popBubbles(hit, false); clearCount = hit.length; gained += clearCount * 10;
        } else {
            const same = cluster(b);
            if (same.length >= 3) { popBubbles(same, false); clearCount = same.length; gained += clearCount * 10; }
        }

        const anchored = supportedSet();
        const hanging = bubbles.filter(x => !anchored.has(key(x.r, x.c)));
        if (hanging.length) {
            dropCount += hanging.length;
            popBubbles(hanging, true);
            gained += hanging.length * 30;
        }

        score += gained;
        shots++; shotsSincePush++;

        const shouldPush = shotsSincePush >= Math.max(5, 10 - Math.floor(pushes / 2));
        
        const finishTurn = () => {
            if (over) return;
            finishTurnTimer = null; pendingTurnFinish = null;
            if (shouldPush) {
                pushes++;
                shotsSincePush = 0;
                bubbles.forEach(b => { b.r++; });
                for (let col=0; col<cap(0); col++) bubbles.push({ r: 0, c: col, color: rand(colors) });
            }
            if (bubbles.length <= 5) { // 场上少于5个自动压下
                pushes++; shotsSincePush = 0;
                bubbles.forEach(b => { b.r++; });
                for (let col=0; col<cap(0); col++) bubbles.push({ r: 0, c: col, color: rand(colors) });
            }
            resolving = false;
            
            // 失败判定
            if (bubbles.some(b => center(b.r, b.c).y + R >= lineY)) {
                over = true;
                $overlayTitle.text('💥 游戏结束');
                $overlayText.text(`最终得分：${score} 分`);
                $overlay.css('display', 'flex');
            }
            updateUI(); draw();
        };
        
        pendingTurnFinish = finishTurn;
        if (shouldPush && (clearCount || dropCount || popping.length)) {
            finishTurnTimer = setTimeout(finishTurn, 360);
        } else finishTurn();
    }

    function updateUI() {
        $bombsText.text(bombs);
        $bombBtn.prop('disabled', over || flying || resolving || bombs <= 0);
        $bombBtn.toggleClass('active', armedBomb);
        $swapBtn.prop('disabled', over || flying || resolving || aiming || armedBomb);
    }

    // --- 渲染引擎 ---
    function shade(hex, amt) {
        const n = parseInt(hex.slice(1), 16);
        const r = Math.round(Math.max(0, Math.min(255, (n>>16) + 255*amt)));
        const g = Math.round(Math.max(0, Math.min(255, ((n>>8)&255) + 255*amt)));
        const b = Math.round(Math.max(0, Math.min(255, (n&255) + 255*amt)));
        return `rgb(${r},${g},${b})`;
    }

    function drawBubble(x, y, color, scale) {
        scale = scale || 1; const rr = R * scale;
        const base = color === 'bomb' ? palette.bomb : palette[color];
        const grad = ctx.createRadialGradient(x-rr*.28, y-rr*.32, rr*.18, x, y, rr*.98);
        grad.addColorStop(0, shade(base, .18)); grad.addColorStop(.62, base); grad.addColorStop(1, shade(base, -.16));
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x, y, rr*.9, 0, Math.PI*2); ctx.fill();
        
        ctx.fillStyle = 'rgba(255,255,255,.24)'; 
        ctx.beginPath(); ctx.ellipse(x-rr*.22, y-rr*.26, rr*.22, rr*.12, -.45, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.46)'; ctx.lineWidth = Math.max(1, rr*.055); ctx.stroke();
        
        if (color === 'bomb') { 
            ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(rr*.82)}px sans-serif`; 
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✦', x, y+1); 
        }
    }

    function draw() {
        ctx.clearRect(0, 0, W, H);
        const bg = ctx.createLinearGradient(0,0,0,H); 
        bg.addColorStop(0,'#f2fbf8'); bg.addColorStop(.58,'#eef8ff'); bg.addColorStop(1,'#fff6ee'); 
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        
        // 边界红线
        const dangerGrad = ctx.createLinearGradient(0, lineY, W, lineY); 
        dangerGrad.addColorStop(0,'rgba(255,180,171,.18)'); dangerGrad.addColorStop(.5,'rgba(245,135,130,.72)'); dangerGrad.addColorStop(1,'rgba(255,180,171,.18)');
        ctx.strokeStyle = dangerGrad; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); 
        ctx.beginPath(); ctx.moveTo(boardPad, lineY); ctx.lineTo(W-boardPad, lineY); ctx.stroke(); 
        ctx.setLineDash([]);

        bubbles.forEach(b => drawBubble(center(b.r, b.c).x, center(b.r, b.c).y, b.color, 1));
        falling.forEach(f => drawBubble(f.x, f.y, f.color, .9));

        // 瞄准线
        if (aiming && !flying && !over) {
            ctx.fillStyle = 'rgba(40,55,85,.45)';
            let px = launch.x, py = launch.y, vx = Math.sin(aimAngle), vy = -Math.cos(aimAngle);
            for (let i = 0; i < 520; i++) {
                px += vx * 4; py += vy * 4;
                if (px <= boardPad + R) { px = boardPad + R; vx *= -1; }
                if (px >= W - boardPad - R) { px = W - boardPad - R; vx *= -1; }
                if (i % 6 === 0) { ctx.beginPath(); ctx.arc(px, py, i%3===0?3.2:2.4, 0, Math.PI*2); ctx.fill(); }
                if (py <= boardPad + R) break;
                if (bubbles.some(b => Math.hypot(center(b.r, b.c).x - px, center(b.r, b.c).y - py) <= hitDistance())) break;
            }
        }

        const arcR = R * 2.45;
        ctx.strokeStyle='rgba(111,141,154,.34)'; ctx.lineWidth=Math.max(3, R*.22); ctx.lineCap='round';
        ctx.beginPath(); ctx.arc(launch.x, launch.y, arcR, Math.PI * .25, Math.PI * .75, true); ctx.stroke(); ctx.lineCap='butt';
        
        drawBubble(launch.x, launch.y, armedBomb ? 'bomb' : current, .88);
        drawBubble(launch.x + arcR * .88, launch.y - arcR * .32, next, .52);

        if (flying) drawBubble(flying.x, flying.y, flying.bomb ? 'bomb' : flying.color, 1);
    }

    function update(dt) {
        raf = 0;
        if (over) return;
        if (flying) {
            const sp = Math.max(560, D * 20), step = sp * dt / 1000;
            const maxSubStep = Math.max(2, D * .16);
            for (let left = step; flying && left > 0; left -= maxSubStep) {
                const part = Math.min(maxSubStep, left);
                flying.x += flying.vx * part; flying.y += flying.vy * part;
                if (flying.x <= boardPad + R) { flying.x = boardPad + R; flying.vx *= -1; }
                if (flying.x >= W - boardPad - R) { flying.x = W - boardPad - R; flying.vx *= -1; }
                
                const hitTop = flying.y <= boardPad + R;
                const hitBubble = bubbles.find(b => Math.hypot(center(b.r, b.c).x - flying.x, center(b.r, b.c).y - flying.y) <= hitDistance());
                
                if (hitTop || hitBubble) resolveAt(nearestSlot(flying.x, flying.y, hitBubble), flying.color, flying.bomb);
            }
        }
        falling.forEach(f => { f.vy += .22; f.y += f.vy; });
        falling = falling.filter(f => f.y < H + D);
        
        if (flying || falling.length) draw();
        ensureAnimationFrame();
    }

    function ensureAnimationFrame() {
        if (raf || over || (!flying && !falling.length)) return;
        raf = requestAnimationFrame(t => { 
            const d = lastT ? Math.min(50, t - lastT) : 16; 
            lastT = t; update(d); 
        });
    }

    // --- 事件绑定 ---
    function getPointer(e) {
        const r = $canvas.getBoundingClientRect();
        const t = e.touches && e.touches[0] || e.changedTouches && e.changedTouches[0] || e;
        return { x: t.clientX - r.left, y: t.clientY - r.top };
    }

    function setAim(e) {
        const p = getPointer(e), dx = p.x - launch.x, dy = launch.y - p.y;
        aimAngle = Math.max(-1.22, Math.min(1.22, Math.atan2(dx, Math.max(20, dy))));
    }

    $canvas.addEventListener('pointerdown', e => {
        if (over || flying || resolving) return;
        aiming = true; setAim(e); e.preventDefault(); draw();
    });
    $canvas.addEventListener('pointermove', e => {
        if (!aiming) return;
        setAim(e); e.preventDefault(); draw();
    });
    $canvas.addEventListener('pointerup', e => {
        if (!aiming || over || flying || resolving) return;
        setAim(e); aiming = false;
        flying = { x: launch.x, y: launch.y, vx: Math.sin(aimAngle), vy: -Math.cos(aimAngle), color: current, bomb: armedBomb };
        current = next; next = rand(colors); armedBomb = false;
        e.preventDefault(); updateUI(); draw(); ensureAnimationFrame();
    });
    $canvas.addEventListener('pointercancel', () => { aiming = false; draw(); });

    $bombBtn.on('click', () => {
        if (over || flying || resolving || bombs <= 0) return;
        armedBomb = !armedBomb; 
        if (armedBomb) bombs--; else bombs++;
        updateUI(); draw();
    });

    $swapBtn.on('click', () => {
        if (over || flying || resolving || aiming || armedBomb) return;
        const old = current; current = next; next = old || rand(colors);
        updateUI(); draw();
    });

    $('#pp-restart').on('click', () => {
        $overlay.hide(); seed(); resize(); updateUI(); draw();
    });

    $(window).off('resize.paopao').on('resize.paopao', () => {
        if ($('#minigames-app').css('display') !== 'none' && $('#pp-canvas').length) {
            resize(); draw();
        }
    });

    // 启动
    seed();
    resize();
    updateUI();
    draw();
}
