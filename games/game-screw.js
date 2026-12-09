export function init(container) {
    container.empty();

    // 1. 注入极致质感 CSS（纯代码实现 3D 效果）
    const styleId = 'game-screw-style-v2';
    if (!$('#' + styleId).length) {
        const css = `
        .sc-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 480px; font-family: sans-serif; user-select: none; -webkit-user-select: none; }
        
        /* 顶部盒子与等待区 */
        .sc-top { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-bottom: 15px; }
        .sc-boxes { display: flex; justify-content: center; gap: 8px; width: 100%; }
        
        /* 精致的盒子样式：带内阴影 */
        .sc-box { 
            width: 55px; height: 55px; 
            border-radius: 10px; 
            background: #2a2a35;
            box-shadow: inset 0 3px 6px rgba(0,0,0,0.6), 0 1px 2px rgba(255,255,255,0.1);
            display: flex; justify-content: center; align-items: center; gap: 3px; 
            border: 1px solid #1a1a20;
        }
        .sc-box-hole { width: 10px; height: 10px; border-radius: 50%; background: #111; box-shadow: inset 0 1px 3px rgba(0,0,0,0.8); }
        
        /* 等待区（孔位） */
        .sc-tray { 
            display: flex; justify-content: center; gap: 8px; height: 40px; align-items: center; 
            background: #1e1e24; padding: 0 15px; border-radius: 20px; 
            box-shadow: inset 0 2px 5px rgba(0,0,0,0.5);
            border: 1px solid #333;
        }
        .sc-tray-slot { 
            width: 24px; height: 24px; border-radius: 50%; background: #111; 
            box-shadow: inset 0 2px 4px rgba(0,0,0,0.8); transition: 0.2s;
        }
        
        /* 游戏区域 */
        .sc-play-area { 
            position: relative; width: 100%; max-width: 400px; height: 400px; 
            background: radial-gradient(circle at center, #2a2d34 0%, #15171b 100%);
            border-radius: 16px; overflow: hidden; margin-top: 5px; 
            box-shadow: inset 0 0 20px rgba(0,0,0,0.8), 0 5px 15px rgba(0,0,0,0.5);
            border: 2px solid #333;
        }
        
        /* 3D 质感木板：带玻璃反光和厚实阴影 */
        .sc-board { 
            position: absolute; 
            background: linear-gradient(135deg, rgba(255,255,255,0.15) 0%, rgba(255,255,255,0.05) 100%);
            border: 1px solid rgba(255,255,255,0.2);
            border-radius: 12px; 
            box-shadow: 3px 5px 15px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.3);
            backdrop-filter: blur(4px);
            transition: transform 0.4s cubic-bezier(0.5, -0.5, 0.5, 1.5), opacity 0.4s ease; 
        }
        .sc-board.falling { transform: translateY(400px) rotate(25deg) !important; opacity: 0; }
        
        /* 3D 金属十字螺丝 */
        .sc-screw { 
            position: absolute; width: 26px; height: 26px; border-radius: 50%; 
            cursor: pointer; z-index: 10; transition: transform 0.2s ease, filter 0.2s;
            /* 金属高光和阴影 */
            box-shadow: inset -2px -2px 5px rgba(0,0,0,0.6), inset 2px 2px 5px rgba(255,255,255,0.7), 0 3px 6px rgba(0,0,0,0.5);
            display: flex; justify-content: center; align-items: center;
        }
        /* 十字凹槽 */
        .sc-screw::before, .sc-screw::after {
            content: ''; position: absolute; background: rgba(0,0,0,0.5); border-radius: 1px;
            box-shadow: inset 0 1px 1px rgba(0,0,0,0.5);
        }
        .sc-screw::before { width: 14px; height: 3px; transform: rotate(45deg); }
        .sc-screw::after { width: 14px; height: 3px; transform: rotate(-45deg); }
        
        /* 被遮挡的螺丝变暗 */
        .sc-screw.blocked { cursor: not-allowed; filter: brightness(0.4) grayscale(0.5); }
        .sc-screw.blocked:active { transform: none; }
        .sc-screw:not(.blocked):active { transform: scale(0.85); }
        
        /* 螺丝颜色（使用高饱和渐变色） */
        .sc-screw.color-0 { background: radial-gradient(circle at 30% 30%, #ff7b7b, #ef4444, #991b1b); } 
        .sc-screw.color-1 { background: radial-gradient(circle at 30% 30%, #7bb3ff, #3b82f6, #1e3a8a); } 
        .sc-screw.color-2 { background: radial-gradient(circle at 30% 30%, #7bff9f, #22c55e, #14532d); } 
        .sc-screw.color-3 { background: radial-gradient(circle at 30% 30%, #ffdf7b, #eab308, #713f12); } 
        .sc-screw.color-4 { background: radial-gradient(circle at 30% 30%, #d8b4fe, #a855f7, #4c1d95); }
        
        /* 游戏结束遮罩 */
        .sc-overlay { 
            position: absolute; top: 0; left: 0; right: 0; bottom: 0; 
            background: rgba(0,0,0,0.85); backdrop-filter: blur(5px);
            display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 50; 
        }
        .sc-overlay h2 { color: white; font-size: 1.8rem; margin-bottom: 20px; text-shadow: 0 2px 10px rgba(255,255,255,0.3); }
        
        .sc-btn { 
            padding: 12px 30px; border-radius: 25px; border: none; 
            background: linear-gradient(135deg, #89b4fa, #b4befe); color: #111; 
            font-weight: bold; font-size: 1rem; cursor: pointer; 
            box-shadow: 0 4px 15px rgba(137,180,250,0.4);
            transition: 0.2s;
        }
        .sc-btn:active { transform: scale(0.95); }
        .sc-status { font-size: 14px; color: #a6adc8; margin-top: 5px; font-weight: bold; text-align: center; }
        
        /* 螺丝飞行动画 */
        @keyframes flyToTray {
            0% { transform: scale(1) translate(0, 0); opacity: 1; }
            100% { transform: scale(0.5) translate(var(--fly-x), var(--fly-y)); opacity: 0; }
        }
        .sc-screw.flying {
            animation: flyToTray 0.3s cubic-bezier(0.5, -0.5, 0.5, 1.5) forwards;
            pointer-events: none;
        }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="sc-wrapper">
        <div class="sc-top">
            <div class="sc-boxes" id="sc-boxes"></div>
            <div class="sc-tray" id="sc-tray"></div>
            <div class="sc-status" id="sc-status">点击上层未被遮挡的螺丝</div>
        </div>
        <div class="sc-play-area" id="sc-play-area">
            <div class="sc-overlay" id="sc-overlay">
                <h2 id="sc-overlay-text">游戏结束</h2>
                <button class="sc-btn" id="sc-overlay-btn">再来一局</button>
            </div>
        </div>
        <button class="sc-btn" id="sc-reset-btn" style="margin-top: 15px; padding: 8px 20px; font-size: 14px;">🔄 重新开始</button>
    </div>
    `;
    container.html(html);

    const colors = ['color-0', 'color-1', 'color-2', 'color-3', 'color-4'];
    const colorHex = { 'color-0': '#ef4444', 'color-1': '#3b82f6', 'color-2': '#22c55e', 'color-3': '#eab308', 'color-4': '#a855f7' };
    const boxCapacity = 3;
    const trayCapacity = 5;

    let boards = [], screws = [], boxSlots = {}, trayScrews = [];
    let isGameOver = false, isAnimating = false;

    const $boxes = $('#sc-boxes'), $tray = $('#sc-tray'), $playArea = $('#sc-play-area'), $overlay = $('#sc-overlay'), $overlayText = $('#sc-overlay-text'), $status = $('#sc-status');

    function renderBoxes() {
        let boxHtml = '';
        colors.forEach((color, index) => {
            boxHtml += `<div class="sc-box" id="sc-box-${index}">
                <div class="sc-box-hole"></div><div class="sc-box-hole"></div><div class="sc-box-hole"></div>
            </div>`;
        });
        $boxes.html(boxHtml);
    }

    function updateBoxDisplay(colorClass) {
        const idx = colors.indexOf(colorClass);
        const count = boxSlots[colorClass] || 0;
        const $box = $(`#sc-box-${idx}`);
        $box.find('.sc-box-hole').each((i, el) => {
            if (i < count) {
                $(el).css('background', colorHex[colorClass]);
                $(el).css('box-shadow', `0 0 8px ${colorHex[colorClass]}, inset 0 1px 2px rgba(255,255,255,0.5)`);
            } else {
                $(el).css('background', '#111');
                $(el).css('box-shadow', 'inset 0 1px 3px rgba(0,0,0,0.8)');
            }
        });
    }

    function renderTray() {
        let trayHtml = '';
        for (let i = 0; i < trayCapacity; i++) {
            let bg = trayScrews[i] ? colorHex[trayScrews[i]] : '#111';
            let shadow = trayScrews[i] ? `0 0 8px ${colorHex[trayScrews[i]]}` : 'inset 0 2px 4px rgba(0,0,0,0.8)';
            trayHtml += `<div class="sc-tray-slot" style="background: ${bg}; box-shadow: ${shadow}"></div>`;
        }
        $tray.html(trayHtml);
    }

    function checkTrayFull() {
        if (trayScrews.length >= trayCapacity) {
            isGameOver = true;
            $overlayText.text('💥 等待区塞满，游戏结束');
            $overlay.css('display', 'flex');
        }
    }

    function generateLevel() {
        boards = []; screws = []; trayScrews = []; boxSlots = {};
        colors.forEach(c => boxSlots[c] = 0);
        isGameOver = false; isAnimating = false;

        // 生成 6 块重叠的板子
        const numBoards = 6;
        for (let i = 0; i < numBoards; i++) {
            const w = 120 + Math.random() * 100;
            const h = 90 + Math.random() * 70;
            const board = {
                id: i, 
                x: 20 + Math.random() * (360 - w), 
                y: 20 + Math.random() * (360 - h), 
                w, h,
                zIndex: numBoards - i, // 后生成的层级更高
                screws: []
            };
            // 每块板子 2-3 个螺丝
            const numScrews = 2 + Math.floor(Math.random() * 2);
            for (let j = 0; j < numScrews; j++) {
                // 保证颜色数量能凑齐
                const colorClass = colors[Math.floor(Math.random() * colors.length)];
                const screw = {
                    id: `screw-${i}-${j}`, boardId: i, color: colorClass,
                    x: board.x + 30 + Math.random() * (w - 60),
                    y: board.y + 30 + Math.random() * (h - 60),
                    isRemoved: false, isBlocked: false
                };
                board.screws.push(screw);
                screws.push(screw);
            }
            boards.push(board);
        }
        calculateBlockedStatus();
    }

    function calculateBlockedStatus() {
        screws.forEach(screw => {
            if (screw.isRemoved) { screw.isBlocked = false; return; }
            const sBoard = boards.find(b => b.id === screw.boardId);
            
            // 判断螺丝是否被更高级的板子遮挡
            screw.isBlocked = boards.some(other => 
                other.zIndex > sBoard.zIndex && 
                screw.x >= other.x && screw.x <= other.x + other.w && 
                screw.y >= other.y && screw.y <= other.y + other.h
            );
        });
    }

    function renderBoards() {
        $playArea.find('.sc-board').remove();
        
        // 按层级从低到高渲染
        const sortedBoards = [...boards].sort((a, b) => a.zIndex - b.zIndex);

        sortedBoards.forEach(board => {
            if (board.screws.every(s => s.isRemoved)) return;
            const $board = $(`<div class="sc-board" id="sc-board-${board.id}" style="left:${board.x}px; top:${board.y}px; width:${board.w}px; height:${board.h}px; z-index:${board.zIndex};"></div>`);
            
            board.screws.forEach(screw => {
                if (!screw.isRemoved) {
                    const $screw = $(`<div class="sc-screw ${screw.color} ${screw.isBlocked ? 'blocked' : ''}" id="${screw.id}" style="left:${screw.x - board.x - 13}px; top:${screw.y - board.y - 13}px;"></div>`);
                    
                    $screw.on('click', (e) => { 
                        e.stopPropagation(); 
                        handleScrewClick(screw, $screw, board); 
                    });
                    $board.append($screw);
                }
            });
            $playArea.append($board);
        });
    }

    function handleScrewClick(screw, $screwEl, board) {
        if (screw.isBlocked || screw.isRemoved || isGameOver || isAnimating) return;
        isAnimating = true;
        screw.isRemoved = true;

        // 飞行动画
        const $playRect = $playArea[0].getBoundingClientRect();
        const $screwRect = $screwEl[0].getBoundingClientRect();
        
        // 计算飞向等待区的坐标偏移
        const targetX = $playRect.width / 2 - ($screwRect.left - $playRect.left);
        const targetY = -($screwRect.top - $playRect.top) - 20; 

        $screwEl.css({
            '--fly-x': `${targetX}px`,
            '--fly-y': `${targetY}px`,
            'z-index': 999
        }).addClass('flying');

        // 等待动画结束后处理逻辑
        setTimeout(() => {
            $screwEl.remove();
            processScrewLogic(screw, board);
        }, 250);
    }

    function processScrewLogic(screw, board) {
        const color = screw.color;
        boxSlots[color] = (boxSlots[color] || 0) + 1;
        updateBoxDisplay(color);

        if (boxSlots[color] >= boxCapacity) {
            boxSlots[color] -= boxCapacity;
            updateBoxDisplay(color);
            $status.text(`✨ 凑齐 3 个同色，已消除！`);
        } else {
            // 如果盒子里不够 3 个，且等待区有空位，放入等待区
            if (trayScrews.length < trayCapacity) {
                trayScrews.push(color);
                renderTray();
            }
            const remaining = boxCapacity - boxSlots[color];
            $status.text(`🔩 收入盒子，还差 ${remaining} 个消除`);
        }

        // 检查板子是否空了
        if (board.screws.every(s => s.isRemoved)) {
            $(`#sc-board-${board.id}`).addClass('falling');
            setTimeout(() => $(`#sc-board-${board.id}`).remove(), 400);
        }

        calculateBlockedStatus();
        renderBoards();
        checkTrayFull();

        if (!isGameOver && screws.every(s => s.isRemoved)) {
            isGameOver = true;
            $overlayText.text('🎉 恭喜通关！');
            $overlay.css('display', 'flex');
        }
        isAnimating = false;
    }

    function startGame() {
        $overlay.hide();
        renderBoxes();
        renderTray();
        generateLevel();
        renderBoards();
        $status.text('点击上层未被遮挡的螺丝');
    }

    $('#sc-overlay-btn').off('click').on('click', startGame);
    $('#sc-reset-btn').off('click').on('click', startGame);
    startGame();
}
