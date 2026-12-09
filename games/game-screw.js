export function init(container) {
    container.empty();

    const styleId = 'game-screw-style-final';
    if (!$('#' + styleId).length) {
        const css = `
        .sc-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 480px; font-family: sans-serif; user-select: none; -webkit-user-select: none; }
        
        /* 顶部收纳盒与等待区 */
        .sc-top { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-bottom: 15px; }
        .sc-boxes { display: flex; justify-content: center; gap: 15px; width: 100%; }
        
        /* 极致高级的毛玻璃工具盒 */
        .sc-box { 
            width: 65px; height: 65px; 
            border-radius: 16px; 
            background: rgba(255,255,255,0.1);
            backdrop-filter: blur(10px);
            box-shadow: inset 0 2px 6px rgba(255,255,255,0.2), 0 4px 10px rgba(0,0,0,0.3);
            display: flex; justify-content: center; align-items: center; gap: 4px; 
            border: 1px solid rgba(255,255,255,0.2);
        }
        .sc-box-hole { width: 12px; height: 12px; border-radius: 50%; background: rgba(0,0,0,0.3); box-shadow: inset 0 2px 4px rgba(0,0,0,0.5); }
        
        /* 等待区（临时托盘） */
        .sc-tray { 
            display: flex; justify-content: center; gap: 10px; height: 44px; align-items: center; 
            background: rgba(0,0,0,0.4); padding: 0 15px; border-radius: 22px; 
            box-shadow: inset 0 3px 6px rgba(0,0,0,0.6);
            border: 1px solid rgba(255,255,255,0.1);
        }
        .sc-tray-slot { 
            width: 26px; height: 26px; border-radius: 50%; background: rgba(0,0,0,0.3); 
            box-shadow: inset 0 2px 4px rgba(0,0,0,0.6); transition: 0.2s;
        }
        
        /* 游戏区域背景 */
        .sc-play-area { 
            position: relative; width: 100%; max-width: 400px; height: 400px; 
            background: linear-gradient(180deg, #1e1e24 0%, #111 100%);
            border-radius: 20px; overflow: hidden; margin-top: 5px; 
            box-shadow: inset 0 0 20px rgba(0,0,0,0.9), 0 8px 20px rgba(0,0,0,0.4);
            border: 1px solid rgba(255,255,255,0.05);
        }
        
        /* 极具质感的玻璃板 */
        .sc-board { 
            position: absolute; 
            background: rgba(255, 255, 255, 0.15);
            border: 2px solid rgba(255, 255, 255, 0.4);
            border-radius: 12px; 
            box-shadow: 0 10px 20px rgba(0,0,0,0.4), inset 0 2px 4px rgba(255,255,255,0.3);
            backdrop-filter: blur(4px);
            transform-origin: top center; /* 悬挂摆动基准点 */
        }
        /* 悬挂摆动动画 */
        .sc-board.hanging { animation: swing 1s infinite ease-in-out alternate; }
        @keyframes swing { 0% { transform: rotate(-3deg); } 100% { transform: rotate(3deg); } }
        
        /* 重力下落动画 */
        .sc-board.falling { 
            animation: fall 0.6s cubic-bezier(0.5, 0, 1, 1) forwards; 
            pointer-events: none;
        }
        @keyframes fall { 0% { transform: translateY(0) rotate(0); opacity: 1; } 100% { transform: translateY(400px) rotate(15deg); opacity: 0; } }
        
        /* 3D 螺丝 */
        .sc-screw { 
            position: absolute; width: 28px; height: 28px; border-radius: 50%; 
            cursor: pointer; z-index: 10; transition: transform 0.1s, filter 0.2s;
            box-shadow: inset -3px -3px 8px rgba(0,0,0,0.6), inset 3px 3px 8px rgba(255,255,255,0.8), 0 4px 6px rgba(0,0,0,0.5);
            display: flex; justify-content: center; align-items: center;
        }
        .sc-screw::after { 
            content: ''; width: 14px; height: 3px; background: rgba(0,0,0,0.4); 
            border-radius: 2px; transform: rotate(45deg); box-shadow: 0 1px 1px rgba(255,255,255,0.4); 
        }
        .sc-screw:active { transform: scale(0.9); }
        .sc-screw.blocked { cursor: not-allowed; filter: brightness(0.4) grayscale(0.6); }
        .sc-screw.blocked:active { transform: none; }
        
        /* 螺丝颜色 */
        .sc-screw.color-0 { background: radial-gradient(circle at 30% 30%, #ff8a8a, #f38ba8, #b02a4a); } 
        .sc-screw.color-1 { background: radial-gradient(circle at 30% 30%, #8ab4ff, #89b4fa, #2a5eb0); } 
        .sc-screw.color-2 { background: radial-gradient(circle at 30% 30%, #8affa1, #a6e3a1, #2ea043); } 
        .sc-screw.color-3 { background: radial-gradient(circle at 30% 30%, #fff38a, #f9e2af, #b0922a); } 
        .sc-screw.color-4 { background: radial-gradient(circle at 30% 30%, #dcaaff, #cba6f7, #7c3aed); }
        
        /* 游戏结束遮罩 */
        .sc-overlay { 
            position: absolute; top: 0; left: 0; right: 0; bottom: 0; 
            background: rgba(0,0,0,0.8); backdrop-filter: blur(8px);
            display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 50; 
        }
        .sc-overlay h2 { color: white; font-size: 1.5rem; margin-bottom: 20px; font-weight: 300; letter-spacing: 2px; }
        
        .sc-btn { 
            padding: 12px 30px; border-radius: 25px; border: none; 
            background: rgba(255,255,255,0.9); color: #111; 
            font-weight: bold; font-size: 1rem; cursor: pointer; 
            box-shadow: 0 4px 15px rgba(255,255,255,0.2);
            transition: 0.2s;
        }
        .sc-btn:active { transform: scale(0.95); }
        .sc-status { font-size: 13px; color: #888; margin-top: 10px; letter-spacing: 1px; }
        
        /* 螺丝飞出 */
        @keyframes flyToTray {
            0% { transform: scale(1) translate(0, 0); opacity: 1; }
            100% { transform: scale(0.3) translate(var(--fly-x), var(--fly-y)); opacity: 0; }
        }
        .sc-screw.flying { animation: flyToTray 0.3s cubic-bezier(0.5, -0.5, 0.5, 1.5) forwards; pointer-events: none; }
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
                <button class="sc-btn" id="sc-overlay-btn">重新开始</button>
            </div>
        </div>
        <button class="sc-btn" id="sc-reset-btn" style="margin-top: 15px; padding: 8px 20px; font-size: 13px; background: transparent; border: 1px solid #555; color: #aaa;">重开本局</button>
    </div>
    `;
    container.html(html);

    const colors = ['color-0', 'color-1', 'color-2', 'color-3', 'color-4'];
    const colorHex = { 'color-0': '#f38ba8', 'color-1': '#89b4fa', 'color-2': '#a6e3a1', 'color-3': '#f9e2af', 'color-4': '#cba6f7' };
    
    // 原版规则：只显示 3 个随机颜色工具盒
    let activeColors = [];
    let boards = [], screws = [], boxSlots = {}, trayScrews = [];
    let isGameOver = false, isAnimating = false;
    const trayCapacity = 5; // 原版规则：5格托盘
    const boxCapacity = 3;  // 原版规则：凑齐3个打包

    const $boxes = $('#sc-boxes'), $tray = $('#sc-tray'), $playArea = $('#sc-play-area'), $overlay = $('#sc-overlay'), $overlayText = $('#sc-overlay-text'), $status = $('#sc-status');

    function renderBoxes() {
        let boxHtml = '';
        // 随机抽 3 个颜色作为当前工具盒
        activeColors = [...colors].sort(() => 0.5 - Math.random()).slice(0, 3);
        activeColors.forEach((color, index) => {
            boxHtml += `<div class="sc-box" id="sc-box-${index}">
                <div class="sc-box-hole"></div><div class="sc-box-hole"></div><div class="sc-box-hole"></div>
            </div>`;
        });
        $boxes.html(boxHtml);
    }

    function updateBoxDisplay(colorClass) {
        const idx = activeColors.indexOf(colorClass);
        if (idx === -1) return;
        const count = boxSlots[colorClass] || 0;
        const $box = $(`#sc-box-${idx}`);
        $box.find('.sc-box-hole').each((i, el) => {
            if (i < count) {
                $(el).css('background', colorHex[colorClass]);
                $(el).css('box-shadow', `0 0 8px ${colorHex[colorClass]}, inset 0 1px 2px rgba(255,255,255,0.5)`);
            } else {
                $(el).css('background', 'rgba(0,0,0,0.3)');
                $(el).css('box-shadow', 'inset 0 2px 4px rgba(0,0,0,0.5)');
            }
        });
    }

    function renderTray() {
        let trayHtml = '';
        for (let i = 0; i < trayCapacity; i++) {
            let bg = trayScrews[i] ? colorHex[trayScrews[i]] : 'rgba(0,0,0,0.3)';
            let shadow = trayScrews[i] ? `0 0 8px ${colorHex[trayScrews[i]]}` : 'inset 0 2px 4px rgba(0,0,0,0.6)';
            trayHtml += `<div class="sc-tray-slot" style="background: ${bg}; box-shadow: ${shadow}"></div>`;
        }
        $tray.html(trayHtml);
    }

    function checkTrayFull() {
        if (trayScrews.length >= trayCapacity) {
            isGameOver = true;
            $overlayText.text('💥 孔位塞满，游戏结束');
            $overlay.css('display', 'flex');
        }
    }

    function generateLevel() {
        boards = []; screws = []; trayScrews = []; boxSlots = {};
        colors.forEach(c => boxSlots[c] = 0);
        isGameOver = false; isAnimating = false;

        const numBoards = 6;
        for (let i = 0; i < numBoards; i++) {
            const w = 120 + Math.random() * 80;
            const h = 90 + Math.random() * 60;
            const board = {
                id: i, 
                x: 20 + Math.random() * (360 - w), 
                y: 20 + Math.random() * (360 - h), 
                w, h,
                zIndex: numBoards - i, 
                screws: []
            };
            const numScrews = 2 + Math.floor(Math.random() * 2);
            for (let j = 0; j < numScrews; j++) {
                // 尽量使用当前工具盒的颜色
                const colorClass = activeColors.includes(colors[j % 3]) ? colors[j % 3] : colors[Math.floor(Math.random() * 5)];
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
            screw.isBlocked = boards.some(other => 
                other.zIndex > sBoard.zIndex && 
                screw.x >= other.x && screw.x <= other.x + other.w && 
                screw.y >= other.y && screw.y <= other.y + other.h
            );
        });
    }

    function renderBoards() {
        $playArea.find('.sc-board').remove();
        const sortedBoards = [...boards].sort((a, b) => a.zIndex - b.zIndex);

        sortedBoards.forEach(board => {
            const activeScrews = board.screws.filter(s => !s.isRemoved);
            if (activeScrews.length === 0) return;

            const $board = $(`<div class="sc-board" id="sc-board-${board.id}" style="left:${board.x}px; top:${board.y}px; width:${board.w}px; height:${board.h}px; z-index:${board.zIndex};"></div>`);
            
            // 原版规则：只剩1个螺丝时悬挂摆动
            if (activeScrews.length === 1) {
                $board.addClass('hanging');
            }

            activeScrews.forEach(screw => {
                const $screw = $(`<div class="sc-screw ${screw.color} ${screw.isBlocked ? 'blocked' : ''}" id="${screw.id}" style="left:${screw.x - board.x - 14}px; top:${screw.y - board.y - 14}px;"></div>`);
                $screw.on('click', (e) => { 
                    e.stopPropagation(); 
                    handleScrewClick(screw, $screw, board); 
                });
                $board.append($screw);
            });
            $playArea.append($board);
        });
    }

    function handleScrewClick(screw, $screwEl, board) {
        if (screw.isBlocked || screw.isRemoved || isGameOver || isAnimating) return;
        isAnimating = true;
        screw.isRemoved = true;

        const $playRect = $playArea[0].getBoundingClientRect();
        const $screwRect = $screwEl[0].getBoundingClientRect();
        
        const targetX = $playRect.width / 2 - ($screwRect.left - $playRect.left);
        const targetY = -($screwRect.top - $playRect.top) - 20; 

        $screwEl.css({
            '--fly-x': `${targetX}px`,
            '--fly-y': `${targetY}px`,
            'z-index': 999
        }).addClass('flying');

        setTimeout(() => {
            $screwEl.remove();
            processScrewLogic(screw, board);
        }, 250);
    }

    function processScrewLogic(screw, board) {
        const color = screw.color;
        
        // 逻辑：如果是当前激活的工具盒颜色，直接进盒子
        if (activeColors.includes(color)) {
            boxSlots[color] = (boxSlots[color] || 0) + 1;
            updateBoxDisplay(color);

            if (boxSlots[color] >= boxCapacity) {
                boxSlots[color] -= boxCapacity;
                updateBoxDisplay(color);
                $status.text(`✨ 凑齐 3 个，打包消除！`);
            } else {
                $status.text(`🔩 收入盒子，还差 ${boxCapacity - boxSlots[color]} 个消除`);
            }
        } else {
            // 不是当前盒子的颜色，放入托盘
            if (trayScrews.length < trayCapacity) {
                trayScrews.push(color);
                renderTray();
                $status.text(`⚠️ 颜色不匹配，放入临时托盘`);
            }
        }

        // 板子掉落逻辑
        if (board.screws.every(s => s.isRemoved)) {
            const $b = $(`#sc-board-${board.id}`);
            $b.removeClass('hanging').addClass('falling');
            setTimeout(() => $b.remove(), 600);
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
