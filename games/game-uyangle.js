export function init(container) {
    container.empty();

    const styleId = 'game-uyangle-canvas-pro';
    if (!$('#' + styleId).length) {
        const css = `
        .uy-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 400px; font-family: sans-serif; user-select: none; }
        .uy-canvas-container { 
            position: relative; width: 100%; height: 500px; 
            background: radial-gradient(circle at top, #e0f2fe 0%, #bae6fd 100%); 
            border-radius: 16px; overflow: hidden; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.1), 0 10px 30px rgba(0,0,0,0.15);
            touch-action: none; border: 2px solid #fff;
        }
        canvas.uy-canvas { display: block; width: 100%; height: 100%; cursor: pointer; }
        
        .uy-tray-wrap { 
            display: flex; gap: 6px; background: #334155; padding: 10px; 
            border-radius: 12px; box-shadow: inset 0 4px 10px rgba(0,0,0,0.5), 0 4px 10px rgba(0,0,0,0.2); 
            margin-top: 15px; position: relative; z-index: 10;
        }
        .uy-slot { 
            width: 42px; height: 54px; background: #1e293b; border-radius: 8px; 
            display: flex; justify-content: center; align-items: center;
            font-size: 28px; transition: 0.2s; box-shadow: inset 0 2px 6px rgba(0,0,0,0.6);
        }
        
        .uy-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.75); backdrop-filter: blur(4px); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; }
        .uy-overlay h2 { color: #fff; margin-bottom: 20px; font-size: 24px; }
        .uy-btn { padding: 12px 24px; border-radius: 20px; border: none; background: #3b82f6; color: #fff; font-weight: bold; cursor: pointer; font-size: 16px; box-shadow: 0 4px 10px rgba(59,130,246,0.4); }
        .uy-btn:active { transform: scale(0.95); }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="uy-wrapper">
        <div class="uy-canvas-container">
            <canvas class="uy-canvas" id="uy-canvas"></canvas>
            <div class="uy-overlay" id="uy-overlay">
                <h2 id="uy-overlay-text">游戏结束</h2>
                <button class="uy-btn" id="uy-restart">再来一局</button>
            </div>
        </div>
        <div class="uy-tray-wrap" id="uy-tray"></div>
    </div>
    `;
    container.html(html);

    const canvas = document.getElementById('uy-canvas');
    const ctx = canvas.getContext('2d');
    
    // 适配高清屏
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = 400, H = 500;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const $tray = $('#uy-tray'), $overlay = $('#uy-overlay'), $overlayText = $('#uy-overlay-text');

    const iconTypes = ['🍎', '🍇', '🍉', '🍓', '🍒', '🍋', '🥥', '🥝', '🥑', '🌽', '🍄', '🥕'];
    
    const CARD_W = 42, CARD_H = 54, TRAY_SIZE = 7;
    
    let cards = [], tray = [];
    let isGameOver = false, isAnimating = false;
    let flyingCards = []; // 飞行中的卡牌
    let animFrameId = null;

    // --- 托盘渲染 ---
    function renderTray() {
        let html = '';
        for (let i = 0; i < TRAY_SIZE; i++) {
            html += `<div class="uy-slot" id="uy-slot-${i}">${tray[i] ? tray[i].icon : ''}</div>`;
        }
        $tray.html(html);
    }

    // --- 生成关卡 ---
    function generateLevel() {
        cards = []; tray = []; flyingCards = [];
        isGameOver = false; isAnimating = false;
        $overlay.hide();
        renderTray();

        // 随机选 6 种图案
        const selectedTypes = [...iconTypes].sort(() => 0.5 - Math.random()).slice(0, 6);
        let pool = [];
        // 每种生成 12 张 (共 72 张)
        selectedTypes.forEach(t => {
            for (let i = 0; i < 12; i++) pool.push(t); 
        });
        pool.sort(() => 0.5 - Math.random());

        // 生成堆叠层级
        const layers = 4;
        let cardId = 0;

        for (let layer = 0; layer < layers; layer++) {
            const cardsInLayer = layer === 0 ? 24 : (layer === 1 ? 20 : 14);
            for (let i = 0; i < cardsInLayer; i++) {
                if (pool.length === 0) break;
                const type = pool.pop();
                // 越往上牌越集中
                const spread = layer === 0 ? 120 : (layer === 1 ? 80 : 40);
                const x = W/2 - CARD_W/2 + (Math.random() - 0.5) * spread * 2;
                const y = H/2 - CARD_H/2 + (Math.random() - 0.5) * spread * 1.5 - 40;
                
                cards.push({
                    id: `c-${cardId++}`,
                    type: type,
                    x: x, y: y,
                    z: layer,
                    isRemoved: false,
                    isBlocked: false
                });
            }
        }
        updateBlockedStatus();
        draw();
    }

    // --- 遮挡判定 (精准矩形相交) ---
    function updateBlockedStatus() {
        const padding = 2;
        cards.forEach(cA => {
            if (cA.isRemoved) { cA.isBlocked = false; return; }
            cA.isBlocked = cards.some(cB => {
                if (cB.z <= cA.z || cB.isRemoved) return false;
                return !(
                    cA.x + CARD_W - padding <= cB.x + padding ||
                    cA.x + padding >= cB.x + CARD_W - padding ||
                    cA.y + CARD_H - padding <= cB.y + padding ||
                    cA.y + padding >= cB.y + CARD_H - padding
                );
            });
        });
    }

    // --- 点击事件 ---
    canvas.onpointerdown = e => {
        e.preventDefault();
        if (isGameOver || isAnimating) return;
        
        const bounds = canvas.getBoundingClientRect();
        const cx = (e.clientX - bounds.left) * (W / bounds.width);
        const cy = (e.clientY - bounds.top) * (H / bounds.height);

        // 从顶层往下找
        const sorted = [...cards].filter(c => !c.isRemoved).sort((a, b) => b.z - a.z);
        for (let c of sorted) {
            if (cx >= c.x && cx <= c.x + CARD_W && cy >= c.y && cy <= c.y + CARD_H) {
                if (c.isBlocked) return; // 点到了被压住的牌
                collectCard(c);
                return;
            }
        }
    };

    // --- 收集与飞行动画 ---
    function collectCard(card) {
        isAnimating = true;
        card.isRemoved = true;

        // 目标槽位坐标
        const targetIndex = tray.length;
        const $targetSlot = $(`#uy-slot-${targetIndex}`);
        const slotRect = $targetSlot[0].getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();

        const targetX = (slotRect.left - canvasRect.left) * (W / canvasRect.width) + (42 - CARD_W)/2;
        const targetY = (slotRect.top - canvasRect.top) * (H / canvasRect.height); 

        // 抛物线飞行动画
        flyingCards.push({
            type: card.type,
            startX: card.x, startY: card.y,
            endX: targetX, endY: targetY,
            progress: 0
        });

        // 飞行时间 350ms
        setTimeout(() => {
            tray.push({ icon: card.type });
            renderTray();
            flyingCards = []; // 清空飞行动画
            checkMatch();
            updateBlockedStatus();
            isAnimating = false;
        }, 350);
    }

    // --- 消除逻辑 ---
    function checkMatch() {
        const counts = {};
        tray.forEach(c => counts[c.icon] = (counts[c.icon] || 0) + 1);
        
        let matchType = null;
        for (let e in counts) {
            if (counts[e] >= 3) { matchType = e; break; }
        }

        if (matchType) {
            isAnimating = true;
            setTimeout(() => {
                let removed = 0;
                tray = tray.filter(c => {
                    if (c.icon === matchType && removed < 3) { removed++; return false; }
                    return true;
                });
                renderTray();
                checkMatch(); // 连消检查
                if (cards.every(c => c.isRemoved) && tray.length === 0) {
                    winGame();
                }
            }, 250);
        } else {
            isAnimating = false;
            if (tray.length >= TRAY_SIZE) failGame();
        }
    }

    function winGame() {
        isGameOver = true;
        $overlayText.text('🎉 恭喜通关！');
        $overlay.css('display', 'flex');
    }

    function failGame() {
        isGameOver = true;
        $overlayText.text('💥 槽位已满，游戏结束');
        $overlay.css('display', 'flex');
    }

    // --- Canvas 渲染 (高质感 3D 牌) ---
    function drawCard(x, y, type, isBlocked, isFlying = false) {
        ctx.save();
        
        // 阴影
        ctx.shadowColor = isFlying ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.2)';
        ctx.shadowBlur = isFlying ? 15 : 5;
        ctx.shadowOffsetY = isFlying ? 12 : 3;

        // 牌面底色
        ctx.fillStyle = isFlying ? '#ffffff' : '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(x, y, CARD_W, CARD_H, 8);
        ctx.fill();

        // 取消阴影，画边框和细节
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 顶部高光立体感
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, CARD_W - 4, CARD_H / 3, [6, 6, 0, 0]);
        ctx.fill();

        // Emoji 文本
        ctx.font = '28px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(type, x + CARD_W/2, y + CARD_H/2 + 2);

        // 变暗遮罩
        if (isBlocked) {
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath();
            ctx.roundRect(x, y, CARD_W, CARD_H, 8);
            ctx.fill();
        }

        ctx.restore();
    }

    function draw() {
        if (!document.getElementById('uy-canvas')) return;
        ctx.clearRect(0, 0, W, H);

        // 渲染静止的牌 (按层级)
        const activeCards = cards.filter(c => !c.isRemoved).sort((a, b) => a.z - b.z);
        activeCards.forEach(c => drawCard(c.x, c.y, c.type, c.isBlocked));

        // 渲染飞行的牌 (抛物线物理引擎)
        flyingCards.forEach(f => {
            if (f.progress < 1) {
                f.progress += 0.08; // 速度
                const t = Math.min(1, f.progress);
                const easeT = t * (2 - t); // easeOutQuad (先快后慢)
                
                // 计算当前坐标
                const cx = f.startX + (f.endX - f.startX) * easeT;
                // Y 轴加上抛物线的弧度
                const cy = f.startY + (f.endY - f.startY) * easeT - Math.sin(t * Math.PI) * 60;
                
                // 缩放和旋转效果
                ctx.save();
                ctx.translate(cx + CARD_W/2, cy + CARD_H/2);
                ctx.rotate(t * Math.PI * 0.2); // 稍微倾斜
                const scale = 1 + Math.sin(t * Math.PI) * 0.15; // 稍微放大
                ctx.scale(scale, scale);
                ctx.translate(-CARD_W/2, -CARD_H/2);
                
                drawCard(0, 0, f.type, false, true);
                ctx.restore();
            }
        });

        animFrameId = requestAnimationFrame(draw);
    }

    $('#uy-restart').on('click', generateLevel);

    // 启动
    generateLevel();
    draw();
}
