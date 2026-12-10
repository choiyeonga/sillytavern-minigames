export function init(container) {
    container.empty();

    const styleId = 'game-uyangle-original';
    if (!$('#' + styleId).length) {
        const css = `
        .uy-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; height: 100%; font-family: sans-serif; user-select: none; }
        
        /* 顶部信息与进度条 */
        .uy-top { display: flex; justify-content: space-between; width: 100%; padding: 0 10px; margin-bottom: 5px; font-weight: bold; color: var(--text-sub, #a6adc8); }
        .uy-progress { width: 100%; height: 20px; background: var(--bg-card, #313244); border-radius: 10px; position: relative; overflow: hidden; margin-bottom: 10px; display: flex; justify-content: center; align-items: center; font-size: 12px; color: var(--text-main, #cdd6f4); }
        .uy-progress-fill { position: absolute; left: 0; top: 0; height: 100%; background: var(--accent, #a6e3a1); transition: width 0.3s; }
        .uy-progress-text { position: relative; z-index: 1; }

        /* 核心：原版 3D 棋盘 */
        .uy-board { 
            position: relative; width: 100%; flex: 1; min-height: 300px;
            background: var(--bg-play, #1e1e2e); border-radius: 12px; 
            margin-bottom: 10px; overflow: hidden;
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5);
            touch-action: none;
        }
        
        /* 原版卡牌样式：绝对定位 + 百分比控制 */
        .uy-tile { 
            position: absolute; transform: translate(-50%, -50%); 
            width: 10%; aspect-ratio: 3/4; 
            background: #f8fafc; border-radius: 6px; border: none; padding: 0;
            display: flex; justify-content: center; align-items: center;
            font-size: 22px; box-shadow: 0 3px 5px rgba(0,0,0,0.3), inset 0 -2px 0 rgba(0,0,0,0.1);
            cursor: pointer; transition: transform 0.1s, filter 0.1s;
        }
        .uy-tile:active { transform: translate(-50%, -50%) scale(0.95); }
        .uy-tile.blocked { filter: brightness(0.4); cursor: not-allowed; }
        
        /* 暂存区与槽位 */
        .uy-hold-area { display: flex; gap: 5px; justify-content: center; height: 40px; margin-bottom: 5px; }
        .uy-tray-wrap { display: flex; gap: 5px; background: var(--bg-header, #313244); padding: 8px; border-radius: 12px; margin-bottom: 10px; }
        .uy-slot { 
            width: 36px; height: 48px; background: var(--bg-play, #1e1e2e); border-radius: 6px; 
            display: flex; justify-content: center; align-items: center; font-size: 20px;
            box-shadow: inset 0 2px 5px rgba(0,0,0,0.5); border: 1px solid var(--border, #45475a);
        }
        .uy-slot.pickable { cursor: pointer; border-color: var(--accent, #89b4fa); box-shadow: 0 0 8px var(--accent, #89b4fa); }
        
        /* 道具栏 */
        .uy-actions { display: flex; gap: 10px; width: 100%; padding: 0 10px; box-sizing: border-box; }
        .uy-btn { flex: 1; padding: 10px; border-radius: 8px; border: none; background: var(--bg-card, #45475a); color: var(--text-main, #cdd6f4); font-weight: bold; cursor: pointer; transition: 0.2s; display: flex; justify-content: center; gap: 5px; align-items: center;}
        .uy-btn.primary { background: var(--accent, #89b4fa); color: #11111b; }
        .uy-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        
        /* 结束遮罩 */
        .uy-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; border-radius: 12px; }
        .uy-overlay h2 { color: #fff; margin-bottom: 15px; }
        .uy-btn-restart { padding: 10px 20px; border-radius: 20px; border: none; background: var(--accent, #4f8df7); color: #fff; font-weight: bold; cursor: pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="uy-wrapper">
        <div class="uy-top">
            <span id="uy-left-count">剩余：144</span>
            <span id="uy-status">槽位：0/7</span>
        </div>
        <div class="uy-progress">
            <div class="uy-progress-fill" id="uy-progress-fill"></div>
            <span class="uy-progress-text" id="uy-progress-text">进度 0%</span>
        </div>
        <div class="uy-board" id="uy-board">
            <div class="uy-overlay" id="uy-overlay">
                <h2 id="uy-overlay-text">游戏结束</h2>
                <button class="uy-btn-restart" id="uy-restart">再来一局</button>
            </div>
        </div>
        <div class="uy-hold-area" id="uy-hold"></div>
        <div class="uy-tray-wrap" id="uy-tray"></div>
        <div class="uy-actions">
            <button class="uy-btn" id="uy-moveout">移出 <span id="uy-move-badge">3</span></button>
            <button class="uy-btn primary" id="uy-shuffle">打乱 <span id="uy-shuffle-badge">3</span></button>
        </div>
    </div>
    `;
    container.html(html);

    const $board = $('#uy-board'), $tray = $('#uy-tray'), $hold = $('#uy-hold'), $overlay = $('#uy-overlay'), $overlayText = $('#uy-overlay-text');
    const $leftCount = $('#uy-left-count'), $status = $('#uy-status'), $progFill = $('#uy-progress-fill'), $progText = $('#uy-progress-text');
    const $moveBtn = $('#uy-moveout'), $moveBadge = $('#uy-move-badge'), $shuffleBtn = $('#uy-shuffle'), $shuffleBadge = $('#uy-shuffle-badge');

    // 原版12种图标替换为Emoji
    const iconTypes = ['🍎', '🍇', '🍉', '🍓', '🍒', '🍋', '🥥', '🥝', '🥑', '🌽', '🍄', '🥕'];
    
    let tiles = [], tray = [], hold = [];
    let isGameOver = false, isMoveMode = false;
    let shufflesUsed = 0, moveoutsUsed = 0;
    const SHUFFLE_MAX = 3, MOVEOUT_MAX = 3, TRAY_MAX = 7;
    
    let lastBlockedIds = new Set();

    function shuffleArray(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    // === 100% 原版生成算法 ===
    function makeTiles() {
        const totalCards = 144, layerTotal = 10; 
        const gridMaxX = 10, gridMaxY = 8, centerX = Math.floor(gridMaxX / 2), centerY = 4;
        const pileShapes = ['middle', 'cross', 'butterfly', 'castle', 't', 'wings', 'taper'];
        const pileShape = pileShapes[Math.floor(Math.random() * pileShapes.length)];
        
        // 垂直堆叠生成
        const stackPairs = shuffleArray([
            [{ x:1, y:1 }, { x:gridMaxX - 1, y:1 }],
            [{ x:1, y:7 }, { x:gridMaxX - 1, y:7 }],
            [{ x:0, y:4 }, { x:gridMaxX, y:4 }],
            [{ x:Math.max(1, centerX - 2), y:8 }, { x:Math.min(gridMaxX - 1, centerX + 2), y:8 }]
        ]).slice(0, 1 + Math.floor(Math.random() * 2));
        
        const stackPlans = stackPairs.flatMap(pair => {
            const height = 3 + Math.floor(Math.random() * 6);
            const baseLayer = Math.max(0, Math.floor(Math.random() * Math.max(1, layerTotal - height)));
            return pair.map(anchor => ({ x:anchor.x, y:anchor.y, height, baseLayer }));
        });
        
        const stackCards = stackPlans.reduce((sum, plan) => sum + plan.height, 0);
        const mainCards = totalCards - stackCards;
        const icons = shuffleArray(Array.from({ length:Math.ceil(totalCards / 3) }, (_, i) => Array(3).fill((i % 12))).flat()).slice(0, totalCards);
        
        const layerWeights = Array.from({ length:layerTotal }, (_, i) => Math.pow(layerTotal - i, 1.22));
        let counts = layerWeights.map(w => Math.max(2, Math.floor(mainCards * w / layerWeights.reduce((a,b)=>a+b, 0))));
        
        while(counts.reduce((a,b)=>a+b, 0) < mainCards){
            const i = counts.reduce((best, val, idx) => idx && val < counts[idx - 1] + (idx < 4 ? 3 : 1) ? idx : best, 0);
            counts[i]++;
        }
        while(counts.reduce((a,b)=>a+b, 0) > mainCards){
            for(let i=counts.length-1;i>=0 && counts.reduce((a,b)=>a+b, 0) > mainCards;i--) if(counts[i] > 2) counts[i]--;
        }
        for(let i=1;i<counts.length;i++) if(counts[i] > counts[i - 1]) counts[i] = Math.max(2, counts[i - 1] - 1);

        const allowed = (shape, x, y, rx, ry, layer) => {
            const t = layer / Math.max(1, layerTotal - 1);
            const ax = Math.abs(x - centerX), ay = Math.abs(y - centerY);
            if(shape === 'cross') return ax <= Math.max(1, rx * .22) || ay <= Math.max(1, ry * .28);
            if(shape === 'butterfly') return (ax >= 1 && ax <= rx && ay <= ry - ax * .22) || (ax <= 1 && ay <= Math.max(1, ry * .42));
            if(shape === 'castle') return ay <= ry && ax <= rx && (y >= 2 || ax <= rx * .45 || Math.round(ax) % 2 === 0);
            if(shape === 't') return (y <= 3 && ax <= rx) || (ax <= Math.max(1, rx * .28) && ay <= ry);
            if(shape === 'wings') return (ax >= Math.max(1, rx * .34) && ax <= rx && ay <= ry) || (ax <= Math.max(1, rx * .25) && ay <= ry * .55);
            if(shape === 'taper') return ax <= Math.max(1, rx - Math.max(0, y - 2) * (.55 + t * .18)) && ay <= ry;
            return ay <= ry && ax <= Math.max(1, rx - Math.max(0, ay - 1) * .45);
        };
        
        const pointScore = (x, y, layer) => {
            const ax = Math.abs(x - centerX), ay = Math.abs(y - centerY);
            const moduleBonus = (y === 1 && ax <= 3 ? -.45 : 0) + (x >= 3 && x <= 7 && y >= 3 && y <= 5 ? -.35 : 0) + ((x === 2 || x === 8) && y >= 2 && y <= 6 ? -.32 : 0) + ((x === 3 || x === 7) && y >= 6 ? -.25 : 0);
            const gap = ((x * 5 + y * 7 + layer * 3) % (layer < 4 ? 19 : 9)) === 0 ? .9 : 0;
            return Math.hypot(ax / 1.25, ay) + moduleBonus + gap;
        };

        const selectSymmetric = (count, layer) => {
            const t = layer / Math.max(1, layerTotal - 1);
            const rx = Math.max(1, Math.round(5 - t * 3.1));
            const ry = Math.max(1, Math.round(4 - t * 2.4));
            const raw = [];
            for(let y=0;y<=gridMaxY;y++) for(let x=0;x<=gridMaxX;x++){
                if(allowed(pileShape, x, y, rx, ry, layer)) raw.push({ x, y, d:pointScore(x, y, layer) });
            }
            const center = raw.filter(p => p.x === centerX).sort((a,b) => a.d - b.d);
            const pairs = [];
            raw.filter(p => p.x < centerX).forEach(left => {
                const right = raw.find(p => p.x === gridMaxX - left.x && p.y === left.y);
                if(right) pairs.push({ left, right, d:(left.d + right.d) / 2 });
            });
            pairs.sort((a,b) => a.d - b.d);
            const selected = [];
            if(count % 2 && center.length) selected.push(center[0]);
            pairs.forEach(pair => { if(selected.length + 2 <= count) selected.push(pair.left, pair.right); });
            center.slice(count % 2 ? 1 : 0).forEach(p => { if(selected.length < count) selected.push(p); });
            return selected.slice(0, count).map(p => ({ x:p.x, y:p.y }));
        };

        let iconIndex = 0, id = 0;
        let generatedTiles = [];
        counts.forEach((count, layer) => {
            selectSymmetric(count, layer).forEach(p => {
                generatedTiles.push({ id:id++, icon:icons[iconIndex++], x:p.x, y:p.y, layer, gone:false });
            });
        });
        stackPlans.forEach(plan => {
            for(let i=0;i<plan.height;i++){
                generatedTiles.push({ id:id++, icon:icons[iconIndex++], x:plan.x, y:plan.y, layer:Math.min(layerTotal - 1, plan.baseLayer + i), gone:false });
            }
        });
        return generatedTiles;
    }

    // === 原版视觉偏移 ===
    function layerOffset(layer) {
        const offsets = [{x:0,y:0},{x:.38,y:.26},{x:-.38,y:.26},{x:.38,y:-.26},{x:-.38,y:-.26}];
        return offsets[((layer % offsets.length) + offsets.length) % offsets.length];
    }
    
    function tilePos(tile) {
        const off = layerOffset(tile.layer);
        return { x: tile.x + off.x, y: tile.y + off.y };
    }

    function renderMetrics() {
        const allPos = tiles.length ? tiles.map(tilePos) : [{ x:0, y:0 }];
        const minX = Math.min(...allPos.map(p => p.x)), maxX = Math.max(...allPos.map(p => p.x));
        const minY = Math.min(...allPos.map(p => p.y)), maxY = Math.max(...allPos.map(p => p.y));
        const edge = 6;
        return { minX, minY, spanX:Math.max(1, maxX - minX), spanY:Math.max(1, maxY - minY), edge };
    }

    function renderPoint(tile, metrics) {
        const pos = tilePos(tile);
        return {
            left: metrics.edge + (pos.x - metrics.minX) / metrics.spanX * (100 - metrics.edge * 2),
            top: metrics.edge + (pos.y - metrics.minY) / metrics.spanY * (100 - metrics.edge * 2)
        };
    }

    // === 原版网格加速遮挡判定 ===
    function blockedLayout(active, metrics, boardMetrics) {
        const positions = new Map(), rects = new Map(), buckets = new Map(), blocked = new Set();
        const cellW = Math.max(1, boardMetrics.tileW + 2), cellH = Math.max(1, boardMetrics.tileH + 2);
        
        active.forEach(tile => {
            positions.set(tile.id, renderPoint(tile, metrics));
            const pos = positions.get(tile.id);
            const cx = pos.left / 100 * boardMetrics.boardW;
            const cy = pos.top / 100 * boardMetrics.boardH;
            rects.set(tile.id, {
                left: cx - boardMetrics.tileW / 2, right: cx + boardMetrics.tileW / 2,
                top: cy - boardMetrics.tileH / 2, bottom: cy + boardMetrics.tileH / 2
            });
        });
        
        active.slice().sort((a,b) => b.layer - a.layer).forEach(tile => {
            const rect = rects.get(tile.id), candidates = new Set();
            const x0=Math.floor(rect.left/cellW), x1=Math.floor(rect.right/cellW), y0=Math.floor(rect.top/cellH), y1=Math.floor(rect.bottom/cellH);
            for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) (buckets.get(x+','+y)||[]).forEach(item=>candidates.add(item));
            
            if(Array.from(candidates).some(item => item.tile.layer > tile.layer && 
                rect.left < item.rect.right + 1 && rect.right > item.rect.left - 1 && 
                rect.top < item.rect.bottom + 1 && rect.bottom > item.rect.top - 1
            )) blocked.add(tile.id);
            
            const item={ tile, rect };
            for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){
                const key=x+','+y, list=buckets.get(key)||[];
                list.push(item); buckets.set(key,list);
            }
        });
        return { blocked, positions };
    }

    // === 渲染逻辑 ===
    function drawUI() {
        let holdHtml = '';
        for(let i=0; i<3; i++) holdHtml += `<div class="uy-slot">${hold[i] ? iconTypes[hold[i].icon] : ''}</div>`;
        $hold.html(holdHtml);

        let trayHtml = '';
        for(let i=0; i<TRAY_MAX; i++) {
            const pickable = isMoveMode && tray[i];
            trayHtml += `<div class="uy-slot ${pickable ? 'pickable' : ''}" data-i="${i}">${tray[i] ? iconTypes[tray[i].icon] : ''}</div>`;
        }
        $tray.html(trayHtml);

        $leftCount.text(`剩余：${tiles.filter(t => !t.gone).length}`);
        $status.text(isMoveMode ? '请点击下方一张牌移出' : `槽位：${tray.length}/${TRAY_MAX}`);
        $moveBadge.text(MOVEOUT_MAX - moveoutsUsed);
        $shuffleBadge.text(SHUFFLE_MAX - shufflesUsed);
        
        $moveBtn.prop('disabled', moveoutsUsed >= MOVEOUT_MAX || tray.length === 0);
        $shuffleBtn.prop('disabled', shufflesUsed >= SHUFFLE_MAX);
    }

    function draw() {
        const alive = tiles.filter(t => !t.gone);
        const cleared = tiles.length - alive.length;
        const progress = tiles.length ? Math.round(cleared / tiles.length * 100) : 0;
        
        $progFill.css('width', progress + '%');
        $progText.text(`进度 ${progress}%`);

        const boardRect = $board[0].getBoundingClientRect();
        const boardMetrics = {
            boardW: boardRect.width || 300,
            boardH: boardRect.height || 300,
            tileW: (boardRect.width || 300) * 0.10,
            tileH: (boardRect.width || 300) * 0.10 * (4/3)
        };

        const metrics = renderMetrics();
        const layout = blockedLayout(alive, metrics, boardMetrics);
        lastBlockedIds = layout.blocked;

        const minLayer = alive.length ? Math.min(...alive.map(t => t.layer)) : 0;
        
        const existing = new Map(Array.from($board.children()).filter(n => n.dataset.id).map(node => [Number(node.dataset.id), node]));

        alive.sort((a,b) => a.layer - b.layer || a.id - b.id).forEach(tile => {
            let node = existing.get(tile.id);
            if (!node) {
                node = document.createElement('button');
                node.className = 'uy-tile';
                node.dataset.id = tile.id;
                node.onclick = () => pick(tile.id);
                $board.append(node);
            } else {
                existing.delete(tile.id);
            }

            const isBlocked = layout.blocked.has(tile.id);
            if (node.classList.contains('blocked') !== isBlocked) node.classList.toggle('blocked', isBlocked);
            node.disabled = isBlocked || isGameOver;

            const pos = layout.positions.get(tile.id);
            node.style.left = pos.left + '%';
            node.style.top = pos.top + '%';
            node.style.zIndex = 10 + tile.layer - minLayer;
            node.innerText = iconTypes[tile.icon];
        });

        existing.forEach(node => node.remove());
        drawUI();
    }

    // === 核心交互 ===
    function resolveTriples() {
        const counts = {};
        tray.concat(hold).forEach(c => counts[c.icon] = (counts[c.icon] || 0) + 1);
        let matched = false;
        
        Object.keys(counts).forEach(iconStr => {
            const icon = Number(iconStr);
            while(counts[icon] >= 3) {
                let need = 3;
                for(let i=tray.length-1; i>=0 && need>0; i--) if(tray[i].icon === icon) { tray.splice(i,1); need--; }
                for(let i=hold.length-1; i>=0 && need>0; i--) if(hold[i].icon === icon) { hold.splice(i,1); need--; }
                counts[icon] -= 3;
                matched = true;
            }
        });
        return matched;
    }

    function pick(id) {
        if (isGameOver || isMoveMode || lastBlockedIds.has(id)) return;
        const tile = tiles.find(t => t.id === id && !t.gone);
        if (!tile) return;
        
        tile.gone = true;
        tray.push({ icon: tile.icon });
        
        const matched = resolveTriples();
        
        if (tray.length > TRAY_MAX && !matched) {
            isGameOver = true;
            $overlayText.text('💥 槽位已满，游戏结束');
            $overlay.css('display', 'flex');
            draw();
            return;
        }
        
        if (tiles.every(t => t.gone) && tray.length === 0 && hold.length === 0) {
            isGameOver = true;
            $overlayText.text('🎉 恭喜通关！');
            $overlay.css('display', 'flex');
        }
        
        draw();
    }

    $shuffleBtn.on('click', () => {
        if (isGameOver || shufflesUsed >= SHUFFLE_MAX) return;
        const alive = tiles.filter(t => !t.gone);
        if (!alive.length) return;
        
        const icons = shuffleArray(alive.map(t => t.icon));
        alive.forEach((t, i) => t.icon = icons[i]);
        shufflesUsed++;
        draw();
    });

    $moveBtn.on('click', () => {
        if (isGameOver || moveoutsUsed >= MOVEOUT_MAX || tray.length === 0) return;
        isMoveMode = !isMoveMode;
        draw();
    });

    $tray.on('click', '.uy-slot.pickable', function() {
        const i = Number($(this).data('i'));
        if (!isMoveMode || isGameOver || moveoutsUsed >= MOVEOUT_MAX || !tray[i]) return;
        
        hold.push(tray.splice(i, 1)[0]);
        moveoutsUsed++;
        isMoveMode = false;
        resolveTriples();
        
        if (tiles.every(t => t.gone) && tray.length === 0 && hold.length === 0) {
            isGameOver = true;
            $overlayText.text('🎉 恭喜通关！');
            $overlay.css('display', 'flex');
        }
        draw();
    });

    $('#uy-restart').on('click', () => {
        tiles = makeTiles();
        tray = [];
        hold = [];
        isGameOver = false;
        isMoveMode = false;
        shufflesUsed = 0;
        moveoutsUsed = 0;
        $overlay.hide();
        draw();
    });

    // 启动
    tiles = makeTiles();
    draw();
    
    // 窗口缩放时重算排版
    $(window).off('resize.uyangle').on('resize.uyangle', () => {
        if ($('#minigames-app').css('display') !== 'none' && $('#uy-board').length) {
            draw();
        }
    });
}
