export function init(container) {
    container.empty();

    const styleId = 'game-screw-style';
    if (!$('#' + styleId).length) {
        const css = `
        .sc-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 480px; font-family: sans-serif; user-select: none; -webkit-user-select: none; }
        .sc-top { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-bottom: 15px; }
        .sc-boxes { display: flex; justify-content: center; gap: 8px; width: 100%; flex-wrap: wrap; }
        .sc-box { width: 50px; height: 50px; border: 2px solid var(--border, #45475a); border-radius: 8px; background: var(--bg-card, #45475a); display: flex; justify-content: center; align-items: center; gap: 4px; transition: 0.2s; }
        .sc-box-hole { width: 10px; height: 10px; border-radius: 50%; background: var(--bg-main, #1e1e2e); border: 1px solid var(--text-sub, #a6adc8); }
        .sc-tray { display: flex; justify-content: center; gap: 6px; height: 36px; align-items: center; background: var(--bg-header, #313244); padding: 0 15px; border-radius: 20px; border: 1px dashed var(--border, #45475a); }
        .sc-tray-slot { width: 22px; height: 22px; border-radius: 50%; background: var(--bg-main, #1e1e2e); border: 1px solid var(--border, #45475a); transition: 0.2s; }
        .sc-play-area { position: relative; width: 100%; max-width: 400px; height: 380px; background: var(--bg-play, #11111b); border-radius: 12px; overflow: hidden; margin-top: 10px; box-shadow: inset 0 0 20px rgba(0,0,0,0.3); }
        .sc-board { position: absolute; background: rgba(137, 180, 250, 0.15); border: 2px solid rgba(137, 180, 250, 0.4); border-radius: 10px; box-shadow: 2px 4px 12px rgba(0,0,0,0.4); transition: transform 0.4s ease, opacity 0.4s ease; backdrop-filter: blur(2px); }
        .sc-board.falling { transform: translateY(300px) rotate(15deg) !important; opacity: 0; }
        .sc-screw { position: absolute; width: 26px; height: 26px; border-radius: 50%; border: 2px solid rgba(0,0,0,0.4); box-shadow: inset -2px -2px 4px rgba(0,0,0,0.5), inset 2px 2px 4px rgba(255,255,255,0.6), 0 2px 4px rgba(0,0,0,0.4); cursor: pointer; z-index: 10; transition: all 0.2s ease; display: flex; justify-content: center; align-items: center; }
        .sc-screw::after { content: ''; width: 8px; height: 2px; background: rgba(0,0,0,0.3); border-radius: 1px; transform: rotate(45deg); }
        .sc-screw.blocked { cursor: not-allowed; filter: brightness(0.4) grayscale(0.6); }
        .sc-screw.blocked:active { transform: none; }
        .sc-screw:not(.blocked):active { transform: scale(0.9); }
        .sc-screw.color-0 { background: #ef4444; } .sc-screw.color-1 { background: #3b82f6; } .sc-screw.color-2 { background: #22c55e; } .sc-screw.color-3 { background: #eab308; } .sc-screw.color-4 { background: #a855f7; }
        .sc-overlay { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.8); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 50; border-radius: 12px; }
        .sc-overlay h2 { color: white; font-size: 1.8rem; margin-bottom: 20px; }
        .sc-btn { padding: 10px 24px; border-radius: 8px; border: none; background: var(--accent, #89b4fa); color: #11111b; font-weight: bold; font-size: 1rem; cursor: pointer; }
        .sc-status { font-size: 14px; color: var(--text-sub, #a6adc8); margin-top: 5px; font-weight: bold; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="sc-wrapper">
        <div class="sc-top">
            <div class="sc-boxes" id="sc-boxes"></div>
            <div class="sc-tray" id="sc-tray"></div>
            <div class="sc-status" id="sc-status">规划拆除顺序，小心孔位塞满</div>
        </div>
        <div class="sc-play-area" id="sc-play-area">
            <div class="sc-overlay" id="sc-overlay">
                <h2 id="sc-overlay-text">游戏结束</h2>
                <button class="sc-btn" id="sc-overlay-btn">再来一局</button>
            </div>
        </div>
        <button class="sc-btn" id="sc-reset-btn" style="margin-top: 15px;">🔄 重新开始</button>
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
                $(el).css('background-color', colorHex[colorClass]);
                $(el).css('border-color', colorHex[colorClass]);
            } else {
                $(el).css('background-color', 'var(--bg-main)');
                $(el).css('border-color', 'var(--text-sub)');
            }
        });
    }

    function renderTray() {
        let trayHtml = '';
        for (let i = 0; i < trayCapacity; i++) {
            let bg = trayScrews[i] ? colorHex[trayScrews[i]] : 'var(--bg-main)';
            trayHtml += `<div class="sc-tray-slot" style="background-color: ${bg}; border-color: ${trayScrews[i] ? colorHex[trayScrews[i]] : 'var(--border)'}"></div>`;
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

        const numBoards = 5;
        for (let i = 0; i < numBoards; i++) {
            const w = 100 + Math.random() * 80;
            const h = 80 + Math.random() * 60;
            const board = {
                id: i, x: 20 + Math.random() * (360 - w), y: 20 + Math.random() * (340 - h), w, h,
                zIndex: numBoards - i, screws: []
            };
            const numScrews = 2 + Math.floor(Math.random() * 2);
            for (let j = 0; j < numScrews; j++) {
                const colorClass = colors[Math.floor(Math.random() * colors.length)];
                const screw = {
                    id: `screw-${i}-${j}`, boardId: i, color: colorClass,
                    x: board.x + 25 + Math.random() * (w - 50),
                    y: board.y + 25 + Math.random() * (h - 50),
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
            screw.isBlocked = boards.some(other => other.zIndex > sBoard.zIndex && screw.x >= other.x && screw.x <= other.x + other.w && screw.y >= other.y && screw.y <= other.y + other.h);
        });
    }

    function renderBoards() {
        $playArea.find('.sc-board, .sc-screw').remove();
        boards.forEach(board => {
            if (board.screws.every(s => s.isRemoved)) return;
            const $board = $(`<div class="sc-board" id="sc-board-${board.id}" style="left:${board.x}px; top:${board.y}px; width:${board.w}px; height:${board.h}px; z-index:${board.zIndex};"></div>`);
            board.screws.forEach(screw => {
                if (!screw.isRemoved) {
                    const $screw = $(`<div class="sc-screw ${screw.color} ${screw.isBlocked ? 'blocked' : ''}" id="${screw.id}" style="left:${screw.x - board.x - 13}px; top:${screw.y - board.y - 13}px;"></div>`);
                    $screw.on('click', (e) => { e.stopPropagation(); handleScrewClick(screw); });
                    $board.append($screw);
                }
            });
            $playArea.append($board);
        });
    }

    function handleScrewClick(screw) {
        if (screw.isBlocked || screw.isRemoved || isGameOver || isAnimating) return;
        isAnimating = true;
        screw.isRemoved = true;

        const color = screw.color;
        boxSlots[color] = (boxSlots[color] || 0) + 1;
        updateBoxDisplay(color);

        if (boxSlots[color] >= boxCapacity) {
            boxSlots[color] -= boxCapacity;
            updateBoxDisplay(color);
            $status.text(`✨ 凑齐 3 个 ${colorHex[color] === '#ef4444' ? '红色' : '同色'} 螺丝，已消除！`);
        } else {
            const remaining = boxCapacity - boxSlots[color];
            if (trayScrews.length < trayCapacity) {
                trayScrews.push(color);
                renderTray();
            }
            $status.text(`🔩 已收入 ${colorHex[color] === '#ef4444' ? '红色' : '同色'} 盒子，还差 ${remaining} 个消除`);
        }

        const board = boards.find(b => b.id === screw.boardId);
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
        $status.text('规划拆除顺序，小心孔位塞满');
    }

    $('#sc-overlay-btn').off('click').on('click', startGame);
    $('#sc-reset-btn').off('click').on('click', startGame);
    startGame();
}
