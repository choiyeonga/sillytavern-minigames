export function init(container) {
    container.empty();

    const styleId = 'game-screw-style-v3';
    if (!$('#' + styleId).length) {
        const css = `
        .sc-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 480px; font-family: sans-serif; user-select: none; -webkit-user-select: none; }
        
        /* 顶部收纳盒与等待区 */
        .sc-top { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-bottom: 15px; }
        .sc-boxes { display: flex; justify-content: center; gap: 8px; width: 100%; }
        
        /* 仿木制收纳盒 */
        .sc-box { 
            width: 55px; height: 55px; 
            border-radius: 8px; 
            background: linear-gradient(180deg, #e6d3b3 0%, #d4b88c 100%);
            box-shadow: inset 0 4px 6px rgba(0,0,0,0.4), 0 2px 4px rgba(0,0,0,0.3);
            display: flex; justify-content: center; align-items: center; gap: 3px; 
            border: 2px solid #a68456;
        }
        .sc-box-hole { width: 10px; height: 10px; border-radius: 50%; background: #4a3b2c; box-shadow: inset 0 2px 4px rgba(0,0,0,0.8); }
        
        /* 等待区（孔位槽） */
        .sc-tray { 
            display: flex; justify-content: center; gap: 8px; height: 40px; align-items: center; 
            background: #2d2218; padding: 0 15px; border-radius: 20px; 
            box-shadow: inset 0 4px 8px rgba(0,0,0,0.8), 0 2px 2px rgba(255,255,255,0.1);
            border: 1px solid #1a130d;
        }
        .sc-tray-slot { 
            width: 24px; height: 24px; border-radius: 50%; background: #1a130d; 
            box-shadow: inset 0 3px 5px rgba(0,0,0,0.9); transition: 0.2s;
        }
        
        /* 游戏区域（深色背景凸显木板） */
        .sc-play-area { 
            position: relative; width: 100%; max-width: 400px; height: 400px; 
            background: radial-gradient(circle at center, #3a4a5a 0%, #1f2933 100%);
            border-radius: 16px; overflow: hidden; margin-top: 5px; 
            box-shadow: inset 0 0 30px rgba(0,0,0,0.8), 0 8px 20px rgba(0,0,0,0.5);
            border: 2px solid #111;
        }
        
        /* 逼真的 3D 木板（带厚度和材质） */
        .sc-board { 
            position: absolute; 
            background: linear-gradient(135deg, #8c6b4a 0%, #6b4f35 100%);
            border-radius: 10px; 
            /* 核心：用 box-shadow 模拟木板厚度 */
            box-shadow: 
                0 6px 0px #4a3728, 
                0 12px 15px rgba(0,0,0,0.6),
                inset 0 2px 2px rgba(255,255,255,0.2);
            border: 1px solid #5a402b;
            transition: transform 0.4s cubic-bezier(0.5, -0.5, 0.5, 1.5), opacity 0.4s ease; 
        }
        .sc-board.falling { transform: translateY(400px) rotate(25deg) !important; opacity: 0; }
        
        /* 螺丝底座（打孔处） */
        .sc-screw-base {
            position: absolute; width: 30px; height: 30px; border-radius: 50%;
            background: #2a1f15; box-shadow: inset 0 3px 6px rgba(0,0,0,0.8);
            display: flex; justify-content: center; align-items: center; z-index: 10;
        }

        /* SVG 金属螺丝（动态生成） */
        .sc-screw-svg {
            width: 24px; height: 24px;
            transition: transform 0.2s, filter 0.2s;
            cursor: pointer;
            filter: drop-shadow(0 3px 3px rgba(0,0,0,0.6));
        }
        /* 被遮挡的螺丝变暗 */
        .sc-screw-base.blocked .sc-screw-svg { cursor: not-allowed; filter: brightness(0.3) grayscale(0.8) drop-shadow(0 1px 1px rgba(0,0,0,0.8)); }
        .sc-screw-base.blocked { box-shadow: inset 0 4px 8px rgba(0,0,0,0.9); }
        
        /* 可点击的螺丝交互 */
        .sc-screw-base:not(.blocked):active .sc-screw-svg { transform: scale(0.85); }
        
        /* 游戏结束遮罩 */
        .sc-overlay { 
            position: absolute; top: 0; left: 0; right: 0; bottom: 0; 
            background: rgba(0,0,0,0.85); backdrop-filter: blur(4px);
            display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 50; 
        }
        .sc-overlay h2 { color: white; font-size: 1.8rem; margin-bottom: 20px; text-shadow: 0 2px 10px rgba(0,0,0,0.8); }
        
        .sc-btn { 
            padding: 12px 30px; border-radius: 25px; border: none; 
            background: linear-gradient(180deg, #ffd166 0%, #f4a261 100%); color: #333; 
            font-weight: bold; font-size: 1rem; cursor: pointer; 
            box-shadow: 0 4px 0 #d67b39, 0 6px 10px rgba(0,0,0,0.4);
            transition: 0.1s;
        }
        .sc-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 #d67b39, 0 2px 5px rgba(0,0,0,0.4); }
        .sc-status { font-size: 14px; color: #a6adc8; margin-top: 5px; font-weight: bold; text-align: center; }
        
        /* 飞行动画 */
        @keyframes flyToTray {
            0% { transform: scale(1) translate(0, 0); opacity: 1; }
            100% { transform: scale(0.5) translate(var(--fly-x), var(--fly-y)); opacity: 0; }
        }
        .sc-screw-base.flying { animation: flyToTray 0.3s ease-in forwards; pointer-events: none; }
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
    // 颜色对应的真实金属渐变色调
    const colorHex = { 'color-0': '#ef4444', 'color-1': '#3b82f6', 'color-2': '#22c55e', 'color-3': '#eab308', 'color-4': '#a855f7' };
    const boxCapacity = 3;
    const trayCapacity = 5;

    let boards = [], screws = [], boxSlots = {}, trayScrews = [];
    let isGameOver = false, isAnimating = false;

    const $boxes = $('#sc-boxes'), $tray = $('#sc-tray'), $playArea = $('#sc-play-area'), $overlay = $('#sc-overlay'), $overlayText = $('#sc-overlay-text'), $status = $('#sc-status');

    // 生成 SVG 螺丝的函数
    function getScrewSVG(colorHex) {
        return `
        <svg class="sc-screw-svg" viewBox="0 0 30 30">
            <defs>
                <radialGradient id="metal-${colorHex}" cx="30%" cy="30%" r="70%">
                    <stop offset="0%" stop-color="#ffffff"/>
                    <stop offset="30%" stop-color="${colorHex}"/>
                    <stop offset="100%" stop-color="#222222"/>
                </radialGradient>
            </defs>
            <!-- 金属外圈 -->
            <circle cx="15" cy="15" r="13" fill="url(#metal-${colorHex})" stroke="#111" stroke-width="1.5"/>
            <!-- 十字凹槽 -->
            <line x1="8" y1="15" x2="22" y2="15" stroke="#111" stroke-width="3" stroke-linecap="round"/>
            <line x1="15" y1="8" x2="15" y2="22" stroke="#111" stroke-width="3" stroke-linecap="round"/>
            <!-- 高光反射 -->
            <path d="M 6 10 Q 15 3 24 10" stroke="white" stroke-width="1.5" fill="none" opacity="0.6"/>
        </svg>
        `;
    }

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
                $(el).css('background', '#4a3b2c');
                $(el).css('box-shadow', 'inset 0 2px 4px rgba(0,0,0,0.8)');
            }
        });
    }

    function renderTray() {
        let trayHtml = '';
        for (let i = 0; i < trayCapacity; i++) {
            let bg = trayScrews[i] ? colorHex[trayScrews[i]] : '#1a130d';
            let shadow = trayScrews[i] ? `0 0 8px ${colorHex[trayScrews[i]]}` : 'inset 0 3px 5px rgba(0,0,0,0.9)';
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
            const w = 120 + Math.random() * 100;
            const h = 90 + Math.random() * 70;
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
            if (board.screws.every(s => s.isRemoved)) return;
            const $board = $(`<div class="sc-board" id="sc-board-${board.id}" style="left:${board.x}px; top:${board.y}px; width:${board.w}px; height:${board.h}px; z-index:${board.zIndex};"></div>`);
            
            board.screws.forEach(screw => {
                if (!screw.isRemoved) {
                    const $screwBase = $(`<div class="sc-screw-base ${screw.isBlocked ? 'blocked' : ''}" id="${screw.id}" style="left:${screw.x - board.x - 15}px; top:${screw.y - board.y - 15}px;"></div>`);
                    $screwBase.append(getScrewSVG(colorHex[screw.color]));

                    $screwBase.on('click', (e) => { 
                        e.stopPropagation(); 
                        handleScrewClick(screw, $screwBase, board); 
                    });
                    $board.append($screwBase);
                }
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
        boxSlots[color] = (boxSlots[color] || 0) + 1;
        updateBoxDisplay(color);

        if (boxSlots[color] >= boxCapacity) {
            boxSlots[color] -= boxCapacity;
            updateBoxDisplay(color);
            $status.text(`✨ 凑齐 3 个同色，已消除！`);
        } else {
            if (trayScrews.length < trayCapacity) {
                trayScrews.push(color);
                renderTray();
            }
            const remaining = boxCapacity - boxSlots[color];
            $status.text(`🔩 收入盒子，还差 ${remaining} 个消除`);
        }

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
