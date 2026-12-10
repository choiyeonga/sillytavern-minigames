export function init(container) {
    container.empty();

    const styleId = 'game-screw-canvas-final-god';
    if (!$('#' + styleId).length) {
        const css = `
        .screw-wrapper { display: flex; flex-direction: column; align-items: center; width: 420px; font-family: sans-serif; transform-origin: top center; transition: transform 0.2s; }
        
        /* 顶部信息栏：更加紧凑 */
        .screw-top-ui { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-bottom: 8px; width: 100%; }
        .screw-info-bar { display: flex; justify-content: space-between; width: 100%; font-size: 13px; font-weight: bold; color: #333; padding: 0 10px; box-sizing: border-box; }
        .screw-info-bar span { background: rgba(255,255,255,0.8); padding: 4px 8px; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.05); }
        
        /* 收纳盒：尺寸缩小 */
        .screw-boxes { display: flex; justify-content: center; gap: 12px; width: 100%; }
        .screw-box-item { width: 44px; height: 44px; background: #fff; border-radius: 8px; display: flex; justify-content: center; align-items: center; gap: 3px; box-shadow: 0 2px 6px rgba(0,0,0,0.1); border: 2px solid #e0e0e0; transition: all 0.2s; }
        .screw-box-hole { width: 8px; height: 8px; border-radius: 50%; background: #e0e0e0; }
        
        /* 托盘与按钮：尺寸缩小 */
        .screw-tools { display: flex; justify-content: space-between; align-items: center; width: 100%; padding: 0 15px; box-sizing: border-box; }
        .screw-tray { display: flex; gap: 5px; background: rgba(0,0,0,0.1); padding: 5px 10px; border-radius: 15px; align-items: center; }
        .screw-tray-slot { width: 14px; height: 14px; border-radius: 50%; background: rgba(0,0,0,0.1); border: 1px solid rgba(0,0,0,0.05); }
        .screw-btn-add { padding: 6px 10px; font-size: 12px; background: #fff; border: 2px solid #a9d7f5; color: #333; border-radius: 15px; cursor: pointer; font-weight: bold; transition: 0.2s; }
        .screw-btn-add:disabled { opacity: 0.5; cursor: not-allowed; }
        
        /* 画布容器：保持 420x560 比例 */
        .screw-canvas-container { position: relative; width: 420px; height: 560px; border-radius: 12px; overflow: hidden; box-shadow: 0 8px 20px rgba(0,0,0,0.15); touch-action: none; background: #a9d7f5; }
        canvas.screw-game-canvas { display: block; width: 100%; height: 100%; cursor: pointer; }
        
        /* 结束遮罩 */
        .screw-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(255,255,255,0.9); backdrop-filter: blur(5px); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 10; }
        .screw-overlay h2 { color: #333; margin-bottom: 5px; }
        .screw-overlay-sub { color: #666; font-size: 14px; margin-bottom: 15px; text-align: center; line-height: 1.5; }
        .screw-btn-restart { padding: 10px 20px; border-radius: 20px; border: none; background: #4f8df7; color: #fff; font-weight: bold; cursor: pointer; box-shadow: 0 4px 10px rgba(79,141,247,0.3); }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="screw-wrapper" id="screw-wrapper">
        <div class="screw-top-ui">
            <div class="screw-info-bar">
                <span id="screw-boxes-count">收纳盒子：0</span>
                <span id="screw-live-score">当前得分：0</span>
            </div>
            
            <div class="screw-boxes" id="screw-boxes"></div>
            
            <div class="screw-tools">
                <div class="screw-tray" id="screw-tray"></div>
                <button class="screw-btn-add" id="screw-add-box">增加盒子 <span id="screw-add-left">3</span></button>
            </div>
        </div>
        <div class="screw-canvas-container">
            <canvas class="screw-game-canvas" id="screw-canvas" width="420" height="560"></canvas>
            <div class="screw-overlay" id="screw-overlay">
                <h2 id="screw-overlay-text">游戏结束</h2>
                <div class="screw-overlay-sub" id="screw-overlay-sub"></div>
                <button class="screw-btn-restart" id="screw-restart">再来一局</button>
            </div>
        </div>
    </div>
    `;
    container.html(html);

    const canvas = document.getElementById('screw-canvas');
    const ctx = canvas.getContext('2d');
    const W = 420, H = 560;

    const colors = [
        { id: 'red', hex: '#ef3030' }, { id: 'cyan', hex: '#20cce3' }, { id: 'green', hex: '#9df043' },
        { id: 'purple', hex: '#9b45ec' }, { id: 'pink', hex: '#ec4eb2' }, { id: 'brown', hex: '#8b5337' }, 
        { id: 'gray', hex: '#9b9b9b' }, { id: 'blue', hex: '#4f8df7' }
    ];
    const panelTints = ['rgba(153,105,241,.58)','rgba(108,213,247,.48)','rgba(236,77,165,.48)','rgba(238,194,118,.62)','rgba(195,244,83,.58)','rgba(249,92,108,.50)','rgba(167,197,228,.42)'];
    const shapes = ['capsule','capsule','l','tri','circle','crescent','heart','flower','square','wing','diamond'];

    let over = false, endless = true; 
    let panels = [], boxQueue = [], boxes = [], boxIndex = 0, maxBoxes = 3, tray = [];
    let screwTimer = null;
    let startTime = Date.now();

    let details = { removed:0, packed:0, matches:0, fallen:0, maxTray:0 };
    let addBoxUses = 0;

    const $boxes = $('#screw-boxes'), $tray = $('#screw-tray'), $overlay = $('#screw-overlay'), $overlayText = $('#screw-overlay-text'), $overlaySub = $('#screw-overlay-sub');
    const $addBtn = $('#screw-add-box'), $addLeft = $('#screw-add-left');
    const $boxesCount = $('#screw-boxes-count'), $liveScore = $('#screw-live-score');

    // === 核心：自适应缩放 ===
    function fitScreen() {
        const $wrap = $('#screw-wrapper');
        if (!$wrap.length) return;
        const $parent = $wrap.parent(); 
        const parentW = $parent.width() || window.innerWidth;
        const parentH = $parent.height() || window.innerHeight;
        
        const contentW = 420; 
        const contentH = $wrap[0].scrollHeight || 700; 
        
        // 计算缩放比例，留出一点边距
        const scale = Math.min((parentW - 10) / contentW, (parentH - 10) / contentH, 1);
        
        $wrap.css({
            'transform': `scale(${scale})`,
            'margin': '0 auto'
        });
    }
    
    setTimeout(fitScreen, 50);
    $(window).off('resize.screw').on('resize.screw', fitScreen);

    // --- 原版数学库 ---
    const rngFromSeed = seed => { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
    const rnd = (rand, min, max) => min + rand() * (max - min);
    const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
    const shuffle = (rand, arr) => { const out = arr.slice(); for(let i=out.length-1;i>0;i--){ const j=Math.floor(rand()*(i+1)); const tmp=out[i]; out[i]=out[j]; out[j]=tmp; } return out; };
    const rotatePoint = (x, y, angle) => ({ x: x * Math.cos(angle||0) - y * Math.sin(angle||0), y: x * Math.sin(angle||0) + y * Math.cos(angle||0) });
    const localToWorld = (p, lx, ly) => { const r = rotatePoint(lx, ly, p.a || 0); return { x: p.x + r.x, y: p.y + r.y }; };
    const worldToLocal = (p, x, y) => rotatePoint(x - p.x, y - p.y, -(p.a || 0));
    const screwWorld = (p, s) => s.anchor ? { x: s.anchor.x, y: s.anchor.y } : localToWorld(p, s.lx, s.ly);
    const normAngle = a => { while(a > Math.PI) a -= Math.PI * 2; while(a < -Math.PI) a += Math.PI * 2; return a; };
    const colorById = id => colors.find(col => col.id === id) || colors[0];
    const colorIndex = id => Math.max(0, colors.findIndex(col => col.id === id));

    function makeLocalHoles(rand, shape, w, h){
        if(shape === 'capsule') return [[-w*.32,-h*.2],[w*.32,-h*.18],[rnd(rand,-w*.08,w*.08),h*.2]];
        if(shape === 'square') return [[-w*.26,-h*.25],[w*.28,-h*.25],[rnd(rand,-w*.14,w*.14),h*.26]];
        if(shape === 'wing') return [[-w*.28,-h*.2],[w*.28,-h*.12],[rnd(rand,-w*.08,w*.1),h*.2]];
        if(shape === 'diamond') return [[0,-h*.28],[-w*.26,h*.08],[w*.25,h*.1]];
        if(shape === 'crescent') return [[-w*.24,-h*.18],[w*.18,-h*.03],[-w*.12,h*.24]];
        if(shape === 'tri') return [[0,-h*.24],[-w*.24,h*.18],[w*.25,h*.2]];
        if(shape === 'l') return [[-w*.28,-h*.2],[-w*.27,h*.28],[w*.2,h*.25]];
        if(shape === 'heart') return [[-w*.22,-h*.12],[w*.22,-h*.12],[0,h*.24]];
        if(shape === 'flower') return [[0,-h*.28],[-w*.25,h*.16],[w*.25,h*.16]];
        if(shape === 'circle') return [[-w*.22,-h*.2],[w*.22,-h*.16],[0,h*.26]];
        return [[-w*.32,-h*.18],[w*.3,-h*.16],[rnd(rand,-w*.14,w*.16),h*.2]];
    }

    function localHoleInside(shape, lx, ly, w, h){
        if(shape === 'circle') return lx*lx + ly*ly <= (w*.42)*(w*.42);
        if(shape === 'capsule') return Math.abs(lx) <= w/2 - h/2 && Math.abs(ly) <= h*.38 || Math.hypot(Math.abs(lx) - (w/2 - h/2), ly) <= h*.38;
        if(shape === 'square') return Math.abs(lx) <= w*.42 && Math.abs(ly) <= h*.42;
        if(shape === 'diamond') return Math.abs(lx) / (w*.43) + Math.abs(ly) / (h*.43) <= 1;
        if(shape === 'wing') return Math.abs(lx) <= w*.42 && Math.abs(ly) <= h*.28 && ly > -h*.36 + Math.abs(lx) * .18;
        if(shape === 'crescent'){ const d=Math.hypot(lx, ly); return d <= w*.42 && d >= w*.27 && !(lx > w*.08 && ly < h*.18 && ly > -h*.24); }
        if(shape === 'tri'){
            const x1=0, y1=-h*.42, x2=w*.42, y2=h*.42, x3=-w*.42, y3=h*.42;
            const d = (y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);
            const a = ((y2-y3)*(lx-x3)+(x3-x2)*(ly-y3))/d;
            const b = ((y3-y1)*(lx-x3)+(x1-x3)*(ly-y3))/d;
            const g = 1 - a - b;
            return a >= .05 && b >= .05 && g >= .05;
        }
        if(shape === 'l') return (lx >= -w*.42 && lx <= -w*.12 && ly >= -h*.42 && ly <= h*.42) || (lx >= -w*.42 && lx <= w*.42 && ly >= h*.12 && ly <= h*.42);
        if(shape === 'heart'){
            const nx = lx / (w*.42), ny = (ly + h*.05) / (h*.43);
            return Math.pow(nx*nx + ny*ny - 1, 3) - nx*nx * Math.pow(ny, 3) <= .16 && ly <= h*.32;
        }
        if(shape === 'flower'){
            if(lx*lx + ly*ly <= (w*.17)*(w*.17)) return true;
            for(let i=0;i<6;i++){ const r=rotatePoint(lx, ly, -i * Math.PI / 3), dx=r.x, dy=r.y + h*.22; if((dx*dx)/(w*.13*w*.13) + (dy*dy)/(h*.23*h*.23) <= 1) return true; }
            return false;
        }
        return Math.abs(lx) <= w*.42 && Math.abs(ly) <= h*.42;
    }

    function fitHoleCount(rand, shape, holes, count, w, h){
        const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        const minTarget = Math.max(42, Math.min(w, h) * .34);
        const candidates = holes.filter(pt => localHoleInside(shape, pt[0], pt[1], w, h));
        for(let i=0;i<36;i++){ const a = i / 36 * Math.PI * 2 + rnd(rand, -.18, .18); const pt = [Math.cos(a) * w * rnd(rand, .18, .36), Math.sin(a) * h * rnd(rand, .18, .36)]; if(localHoleInside(shape, pt[0], pt[1], w, h)) candidates.push(pt); }
        for(let i=0;i<80 && candidates.length < count;i++){ const pt = [rnd(rand, -w*.4, w*.4), rnd(rand, -h*.4, h*.4)]; if(localHoleInside(shape, pt[0], pt[1], w, h)) candidates.push(pt); }
        if(!candidates.length) candidates.push([0, 0]);
        let best = candidates[0] || [0, 0];
        candidates.forEach(pt => { if(Math.hypot(pt[0], pt[1]) > Math.hypot(best[0], best[1])) best = pt; });
        const out = [best];
        while(out.length < count && candidates.length){
            let chosen = null, chosenScore = -1;
            candidates.forEach(pt => {
                if(out.some(existing => existing === pt)) return;
                const nearest = Math.min(...out.map(existing => dist(existing, pt)));
                const edgeBonus = Math.hypot(pt[0] / Math.max(1, w), pt[1] / Math.max(1, h)) * 18;
                const score = nearest + edgeBonus;
                if(nearest >= minTarget * .82 && score > chosenScore){ chosen = pt; chosenScore = score; }
            });
            if(!chosen){
                candidates.forEach(pt => {
                    if(out.some(existing => existing === pt)) return;
                    const nearest = Math.min(...out.map(existing => dist(existing, pt)));
                    if(nearest > chosenScore){ chosen = pt; chosenScore = nearest; }
                });
            }
            if(!chosen) break;
            out.push(chosen);
        }
        return out.slice(0, count);
    }

    function panelContains(p, x, y){
        const q = worldToLocal(p, x, y), lx=q.x, ly=q.y, w=p.w, h=p.h;
        if(p.shape === 'circle') return lx*lx + ly*ly <= (w*.5)*(w*.5);
        if(p.shape === 'capsule') return Math.abs(lx) <= w/2 - h/2 && Math.abs(ly) <= h/2 || Math.hypot(Math.abs(lx) - (w/2 - h/2), ly) <= h/2;
        if(p.shape === 'square') return Math.abs(lx) <= w/2 && Math.abs(ly) <= h/2;
        if(p.shape === 'diamond') return Math.abs(lx) / (w/2) + Math.abs(ly) / (h/2) <= 1;
        if(p.shape === 'wing') return Math.abs(lx) <= w/2 && Math.abs(ly) <= h*.34 && ly > -h*.44 + Math.abs(lx) * .18;
        if(p.shape === 'crescent'){ const d=Math.hypot(lx, ly); return d <= w*.5 && d >= w*.22 && !(lx > w*.1 && ly < h*.22 && ly > -h*.28); }
        if(p.shape === 'tri'){
            const x1=0, y1=-h/2, x2=w/2, y2=h/2, x3=-w/2, y3=h/2;
            const d = (y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);
            const a = ((y2-y3)*(lx-x3)+(x3-x2)*(ly-y3))/d;
            const b = ((y3-y1)*(lx-x3)+(x1-x3)*(ly-y3))/d;
            const g = 1 - a - b;
            return a >= 0 && b >= 0 && g >= 0;
        }
        if(p.shape === 'l') return (lx >= -w/2 && lx <= -w*.08 && ly >= -h/2 && ly <= h/2) || (lx >= -w/2 && lx <= w/2 && ly >= h*.08 && ly <= h/2);
        if(p.shape === 'heart'){
            const nx = lx / (w*.46), ny = (ly + h*.05) / (h*.48);
            return Math.pow(nx*nx + ny*ny - 1, 3) - nx*nx * Math.pow(ny, 3) <= .35 && ly <= h*.38;
        }
        if(p.shape === 'flower'){
            if(lx*lx + ly*ly <= (w*.2)*(w*.2)) return true;
            for(let i=0;i<6;i++){ const r=rotatePoint(lx, ly, -i * Math.PI / 3), dx=r.x, dy=r.y + h*.22; if((dx*dx)/(w*.17*w*.17) + (dy*dy)/(h*.28*h*.28) <= 1) return true; }
            return false;
        }
        return Math.abs(lx) <= w/2 && Math.abs(ly) <= h/2;
    }

    function panelCoversScrew(panel, pt){
        const r = 10;
        return [[0,0],[-r,0],[r,0],[0,-r],[0,r],[-r*.65,-r*.65],[r*.65,-r*.65],[-r*.65,r*.65],[r*.65,r*.65]]
            .some(d => panelContains(panel, pt.x + d[0], pt.y + d[1]));
    }

    function isScrewReachable(p, s){
        if(p.gone || p.falling || s.gone) return false;
        const pt = screwWorld(p, s);
        return !panels.some(o => o !== p && !o.gone && o.z > p.z && panelCoversScrew(o, pt));
    }

    function currentScrews(){
        const hits = [];
        panels.forEach(p => (p.screws || []).forEach(s => { if(!s.gone) hits.push({ p, s, pt:screwWorld(p, s), reachable:isScrewReachable(p, s) }); }));
        return hits.sort((a,b) => a.p.z - b.p.z);
    }

    function blockingFrontScrewForPanel(p, oldX, oldY){
        for(const o of panels){
            if(o === p || o.gone || o.z <= p.z) continue;
            for(const s of (o.screws || [])){
                if(s.gone) continue;
                const pt = screwWorld(o, s);
                if(!panelContains(p, pt.x, pt.y)) continue;
                if(Number.isFinite(oldX) && Number.isFinite(oldY)){
                    const px = p.x, py = p.y;
                    p.x = oldX; p.y = oldY;
                    const alreadyCovered = panelContains(p, pt.x, pt.y);
                    p.x = px; p.y = py;
                    if(alreadyCovered) continue;
                }
                return { p:o, s, pt };
            }
        }
        return null;
    }

    const makeLevel = () => {
        const rand = rngFromSeed((Date.now() ^ Math.floor(Math.random()*1e9))>>>0);
        const panelCount = (endless ? 28 : 42) + Math.floor(rand() * (endless ? 5 : 6));
        const panels = []; const layout = Math.floor(rand() * 4);
        function template(i){
            const col = i % 5, row = Math.floor(i / 5) % 7; const ring = i / panelCount * Math.PI * 2;
            if(layout === 0) return { x:38 + col * 86 + rnd(rand,-18,18), y:46 + row * 118 + rnd(rand,-20,20), a:(i % 2 ? .58 : -.58) + rnd(rand,-.28,.28), shape:i % 6 === 0 ? 'l' : (i % 4 === 0 ? 'circle' : pick(rand, shapes)) };
            if(layout === 1) return { x:36 + (i % 6) * 70 + rnd(rand,-18,18), y:52 + Math.floor(i / 6) * 124 + (i % 2 ? 24 : -8) + rnd(rand,-16,16), a:(i % 2 ? 1 : -1) * rnd(rand,.16,.62), shape:i % 4 === 0 ? 'wing' : (i % 5 === 0 ? 'capsule' : pick(rand, shapes)) };
            if(layout === 2){
                const slots = [[52,58],[210,54],[366,62],[56,190],[188,174],[342,188],[68,324],[214,316],[360,328],[52,462],[204,456],[366,464]];
                const s = slots[i % slots.length];
                return { x:s[0] + rnd(rand,-24,24), y:s[1] + rnd(rand,-20,20) + Math.floor(i / slots.length) * 20, a:(i % 2 ? .82 : -.82) + rnd(rand,-.22,.22), shape:i % 6 === 0 ? 'l' : (i % 3 === 0 ? 'square' : pick(rand, shapes)) };
            }
            return { x:210 + Math.cos(ring) * (116 + (i % 4) * 28) + rnd(rand,-14,14), y:268 + Math.sin(ring) * (176 + (i % 3) * 28) + rnd(rand,-14,14), a:ring + rnd(rand,-.42,.42), shape:i % 7 === 0 ? 'heart' : pick(rand, shapes) };
        }
        const templates = Array.from({ length:panelCount }, (_, i) => template(i));
        const fixedTwoScrewShapes = ['flower','star','heart'];
        const screwCounts = templates.map(t => fixedTwoScrewShapes.includes(t.shape) ? 2 : 2 + Math.floor(rand() * 3));
        let screwTotal = screwCounts.reduce((sum, n) => sum + n, 0);
        while(screwTotal % 3){ if(screwTotal % 3 === 1){ const idx = screwCounts.findIndex((n, i) => n > 2 && !fixedTwoScrewShapes.includes(templates[i].shape)); if(idx >= 0){ screwCounts[idx]--; screwTotal--; } else break; } else { const idx = screwCounts.findIndex((n, i) => n < 4 && !fixedTwoScrewShapes.includes(templates[i].shape)); if(idx >= 0){ screwCounts[idx]++; screwTotal++; } else break; } }
        
        const boxCount = Math.max(3, screwTotal / 3);
        const topColors = []; for(let i=0;i<boxCount;i+=3){ topColors.push(...shuffle(rand, colors).slice(0, Math.min(3, boxCount - i)).map(col => col.id)); }
        const boxQueue = topColors.slice();
        const screwColors = shuffle(rand, topColors.flatMap(color => [color, color, color]));
        let colorOffset = 0;
        for(let i=0;i<panelCount;i++){
            const count = screwCounts[i], slice = screwColors.slice(colorOffset, colorOffset + count);
            if(count >= 3 && slice.every(color => color === slice[0])){
                const swapAt = screwColors.findIndex((color, idx) => idx >= colorOffset + count && color !== slice[0]);
                if(swapAt >= 0){ const tmp = screwColors[colorOffset + count - 1]; screwColors[colorOffset + count - 1] = screwColors[swapAt]; screwColors[swapAt] = tmp; }
            }
            colorOffset += count;
        }
        for(let i=0;i<panelCount;i++){
            const t = templates[i], shape = t.shape;
            const w = shape === 'capsule' ? rnd(rand, 150, 222) : shape === 'l' ? rnd(rand, 132, 174) : shape === 'square' ? rnd(rand, 108, 148) : shape === 'wing' ? rnd(rand, 150, 210) : rnd(rand, 104, 158);
            const h = shape === 'capsule' ? rnd(rand, 48, 66) : shape === 'l' ? rnd(rand, 118, 160) : (shape === 'circle' || shape === 'flower' || shape === 'crescent' ? w : shape === 'wing' ? rnd(rand, 76, 112) : rnd(rand, 86, 132));
            const a = t.a;
            const marginX = Math.min(W / 2 - 14, Math.abs(Math.cos(a))* w / 2 + Math.abs(Math.sin(a)) * h / 2 + 14);
            const marginY = Math.min(H / 2 - 14, Math.abs(Math.sin(a))* w / 2 + Math.abs(Math.cos(a)) * h / 2 + 14);
            const x = Math.max(marginX, Math.min(W - marginX, t.x));
            const y = Math.max(marginY, Math.min(H - marginY, t.y));
            const count = screwCounts[i];
            const holes = fitHoleCount(rand, shape, makeLocalHoles(rand, shape, w, h), count, w, h);
            const offset = screwCounts.slice(0, i).reduce((sum, n) => sum + n, 0);
            panels.push({
                id:'p'+i, z:i, shape, x, y, w, h, a, color:panelTints[i % panelTints.length],
                screws:holes.map((pt, j) => ({ id:'p'+i+'s'+j, lx:pt[0], ly:pt[1], color:screwColors[offset + j] || topColors[(i + j) % topColors.length], gone:false })),
                vx:0, vy:0, va:0, gone:false, falling:false, hanging:false, stuck:false
            });
        }
        return { panels, boxQueue, boxes:boxQueue.slice(0, 3).map(color => ({ color, fill:0 })), boxIndex:Math.min(3, boxQueue.length) };
    };

    function refillBoxes(){
        while(boxes.length < maxBoxes && boxIndex < boxQueue.length) boxes.push({ color:boxQueue[boxIndex++], fill:0 });
        let moved = false;
        for(let i=0;i<tray.length;i++) if(boxes.some(b => b.color === tray[i] && b.fill < 3)){ moved = true; break; }
        return moved;
    }
    function acceptBox(color){ return boxes.find(b => b.color === color && b.fill < 3); }
    function addToBox(color){
        const b = acceptBox(color);
        if(!b) return false;
        b.fill++;
        if(b.fill >= 3){
            const idx = boxes.indexOf(b);
            if(idx >= 0) boxes.splice(idx, 1);
            details.packed += 3; details.matches++;
            if(refillBoxes()) setTimeout(() => { if(!over){ drainTray(); drawUI(); scheduleScrewStep(); } }, 0);
        }
        return true;
    }
    function drainTray(){
        let moved = true;
        while(moved){
            moved = false;
            for(let i=0;i<tray.length;i++){
                if(acceptBox(tray[i])){
                    const color = tray.splice(i, 1)[0];
                    addToBox(color);
                    moved = true; break;
                }
            }
        }
    }

    function liveAnchors(p){ return (p.screws || []).filter(s => !s.gone); }
    function panelVisualExtents(p){
        const ca = Math.abs(Math.cos(p.a || 0)), sa = Math.abs(Math.sin(p.a || 0));
        return {
            x: Math.min(W / 2 - 14, ca * (p.w || 0) / 2 + sa * (p.h || 0) / 2 + 14),
            y: Math.min(H / 2 - 14, sa * (p.w || 0) / 2 + ca * (p.h || 0) / 2 + 14)
        };
    }
    function clampPanelInsideCanvas(p, allowBottomExit){
        const e = panelVisualExtents(p);
        p.x = Math.max(e.x, Math.min(W - e.x, p.x));    
        p.y = allowBottomExit ? Math.max(e.y, p.y) : Math.max(e.y, Math.min(H - e.y, p.y));
    }

    function updatePanelState(p){
        if(p.gone || p.falling) return;
        if(p.stuck){
            if(blockingFrontScrewForPanel(p)){ p.vx = 0; p.vy = 0; p.va = 0; p.hanging = false; return; }
            p.stuck = false;
        }
        const anchors = liveAnchors(p);
        if(!anchors.length){
            p.falling = true; p.stuck = false; p.hanging = false; p.vy = Math.max(1.8, p.vy || 0); p.vx = 0; p.va = 0;
        } else if(anchors.length === 1){
            const a = anchors[0], pt = a.anchor || screwWorld(p, a);
            a.anchor = { x:pt.x, y:pt.y };
            if(p.pivot !== a.id){ p.hangTicks = 0; p.hangSettled = false; }
            p.hanging = true; p.pivot = a.id; 
            if(!p.va) p.va = ((p.x < pt.x) ? -.015 : .015);
        } else {
            p.hanging = false;
        }
    }

    function step(){
        if(over) return;
        panels.forEach(p => {
            if(p.gone) return;
            const anchors = liveAnchors(p);
            if(p.stuck){
                if(blockingFrontScrewForPanel(p)){ p.vx = 0; p.vy = 0; p.va = 0; return; }
                p.stuck = false;
                if(!anchors.length){ p.falling = true; p.hanging = false; p.vy = Math.max(1.8, p.vy || 0); p.vx = 0; p.va = 0; }
            }
            if(p.falling){
                const oldX = p.x, oldY = p.y;
                const noScrewDrop = anchors.length === 0;
                p.vy = Math.min(noScrewDrop ? 15 : 11.5, (p.vy || 0) + (noScrewDrop ? .72 : .48));
                p.vx = noScrewDrop ? 0 : (p.vx || 0) * .992;
                p.y += p.vy; p.x += p.vx || 0;
                clampPanelInsideCanvas(p, true);
                
                const blocker = blockingFrontScrewForPanel(p, oldX, oldY);
                if(blocker){
                    p.x = oldX; p.y = oldY; p.vx = 0; p.vy = 0; p.va = 0; p.falling = false; p.hanging = false; p.stuck = true; return;
                }
                if(!noScrewDrop) panels.forEach(o => {
                    if(o === p || o.gone || o.falling) return;
                    const hitW = (p.w + o.w) * .32, hitH = (p.h + o.h) * .32;
                    const dx = p.x - o.x, dy = p.y - o.y;
                    const overlapX = hitW - Math.abs(dx), overlapY = hitH - Math.abs(dy);
                    if(overlapX > 0 && overlapY > 0){
                        const side = dx < 0 ? -1 : 1;
                        if(overlapX < overlapY){
                            p.x += side * (overlapX + .8);
                            clampPanelInsideCanvas(p, true);
                            p.vx = side * Math.max(1.18, Math.abs(p.vx || 0) * .82);
                        } else {
                            p.y += (dy < 0 ? -1 : 1) * (overlapY + .8);
                            clampPanelInsideCanvas(p, true);
                            p.vy = dy < 0 ? Math.max(.85, p.vy * .26) : Math.max(1.7, p.vy * .62);
                            p.vx += side * .52;
                        }
                    }
                });
                const ext = panelVisualExtents(p);
                if((noScrewDrop && p.y - ext.y > H + 20) || p.y > H + 120){ p.gone=true; details.fallen++; }
            } else if(!p.stuck && anchors.length === 1){
                const s = anchors[0], pivot = s.anchor || screwWorld(p, s);
                const target = Math.PI / 2 - Math.atan2(-s.ly, -s.lx);
                const delta = normAngle((p.a || 0) - target);
                p.hangTicks = (p.hangTicks || 0) + 1;
                if(p.hangSettled || (p.hangTicks > 18 && Math.abs(delta) < .018 && Math.abs(p.va || 0) < .012) || (p.hangTicks > 105 && Math.abs(p.va || 0) < .04)){
                    p.a = target; p.va = 0; p.hangSettled = true;
                } else {
                    p.va = ((p.va || 0) - delta * .018) * .88;
                    p.a += p.va;
                }
                const local = rotatePoint(s.lx, s.ly, p.a || 0);
                p.x = pivot.x - local.x; p.y = pivot.y - local.y;
            }
        });
        if(panels.every(p => p.gone)) { if(endless) extendEndless(); else finish(); return; }
        maybeExtendEndless();
    }

    function extendEndless(){
        const next = makeLevel();
        const active = panels.filter(p => !p.gone);
        const zLift = next.panels.length + 1;
        const layer = details.endlessLayers || 1;
        const nextPanels = next.panels.map((p, i) => Object.assign(
            { vx:0, vy:0, va:0, gone:false, falling:false, hanging:false },
            p,
            {
                id:'e' + layer + '_' + (p.id || i),
                z:i,
                screws:(p.screws || []).map((s, j) => Object.assign({}, s, { id:'e' + layer + '_' + (s.id || (i + 's' + j)) }))
            }
        ));
        panels = nextPanels.concat(active.map(p => Object.assign({}, p, { z:(Number(p.z) || 0) + zLift })));
        boxQueue = boxQueue.concat(next.boxQueue || []);
        details.endlessLayers = (details.endlessLayers || 1) + 1;
        refillBoxes();
        drainTray();
        drawUI();
    }
    function maybeExtendEndless(){
        if(!endless || over) return;
        if(currentScrews().length <= 24 || panels.filter(p => !p.gone).length <= 8) extendEndless();
    }

    function removeScrew(hit){
        const color = hit.s.color;
        const wasFull = tray.length >= 5;
        hit.s.gone = true;
        details.removed++;
        details.maxTray = Math.max(details.maxTray || 0, tray.length);
        
        if(acceptBox(color)) addToBox(color);
        else {
            if(wasFull){ fail(); return; }
            tray.push(color);
        }
        panels.forEach(updatePanelState);
        drainTray();
        details.maxTray = Math.max(details.maxTray || 0, tray.length);
        
        drawUI();
        if(panels.every(p => p.gone)) { if(endless) extendEndless(); else finish(); }
    }

    function fail(){
        over=true;
        let scoreText = '';
        if(endless){
            const boxCount = 3 + Math.max(0, Math.min(3, addBoxUses || 0));
            const multipliers = { 3:2.2, 4:1.75, 5:1.35, 6:1.05 };
            const multiplier = multipliers[boxCount] || 1.05;
            const baseScore = Math.max(0, (details.matches || 0) * 120);
            const score = Math.round(baseScore * multiplier);
            scoreText = `本局分数：<b>${score}</b> 分<br><span style="font-size:12px;opacity:0.8">(基础分 ${baseScore} × 盒子倍率 ${multiplier})</span>`;
        } else {
            scoreText = `本局分数：<b>0</b> 分<br><span style="font-size:12px;opacity:0.8">(托盘已满，挑战失败)</span>`;
        }
        $overlayText.text('💥 游戏结束');
        $overlaySub.html(scoreText + '<br>已打包 ' + details.packed + ' 颗螺丝');
        $overlay.css('display', 'flex');
        if(screwTimer) { clearTimeout(screwTimer); screwTimer = null; }
    }

    function finish(){
        over=true;
        const durationSec = Math.round((Date.now()-startTime)/1000);
        const score = Math.max(800, 5200 - durationSec*7 - details.maxTray*90 - addBoxUses*650);
        let scoreText = `本局分数：<b>${score}</b> 分<br><span style="font-size:12px;opacity:0.8">(用时 ${durationSec} 秒，打包 ${details.packed} 颗)</span>`;
        if (addBoxUses > 0) scoreText += `<br><span style="font-size:12px;color:#f38ba8">(使用增加盒子扣了 ${addBoxUses*650} 分)</span>`;
        $overlayText.text('🎉 恭喜通关！');
        $overlaySub.html(scoreText);
        $overlay.css('display', 'flex');
        if(screwTimer) { clearTimeout(screwTimer); screwTimer = null; }
    }

    function drawUI(){
        const pct = Math.round(panels.filter(p=>p.gone).length / panels.length * 100);
        details.progress = pct;
        
        if (endless) {
            const boxCount = 3 + Math.max(0, Math.min(3, addBoxUses || 0));
            const multipliers = { 3:2.2, 4:1.75, 5:1.35, 6:1.05 };
            const multiplier = multipliers[boxCount] || 1.05;
            const baseScore = Math.max(0, (details.matches || 0) * 120);
            const currentScore = Math.round(baseScore * multiplier);
            
            $boxesCount.text(`收纳盒子：${details.matches || 0}`);
            $liveScore.text(`当前得分：${currentScore}`);
        } else {
            $boxesCount.text(`进度：${pct}%`);
            $liveScore.text(`打包：${details.matches || 0}`);
        }

        $boxes.html(boxes.map((b,i) => {
            const col = colorById(b.color);
            return '<div class="screw-box-item" style="border-color:'+col.hex+'55;">' + [0,1,2].map(n => '<span class="screw-box-hole" style="' + (n < b.fill ? 'background:'+col.hex+';box-shadow:0 0 5px '+col.hex : '') + '"></span>').join('') + '</div>';
        }).join(''));
        
        $tray.html(Array.from({length:5},(_,i)=>'<div class="screw-tray-slot" style="' + (tray[i] ? 'background:'+colorById(tray[i]).hex : '') + '"></div>').join(''));
        
        const left = Math.max(0, 3 - addBoxUses);
        $addBtn.prop('disabled', left <= 0 || boxes.length >= 6 || boxIndex >= boxQueue.length);
        $addLeft.text(left);
    }

    function drawPanel(p){
        ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.a || 0); ctx.fillStyle=p.color; ctx.strokeStyle='rgba(255,255,255,.96)'; ctx.lineWidth=7; ctx.lineJoin='round'; ctx.lineCap='round';
        if(p.shape==='tri'){ ctx.beginPath(); ctx.moveTo(0,-p.h/2); ctx.lineTo(p.w/2,p.h/2); ctx.lineTo(-p.w/2,p.h/2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='l'){ ctx.beginPath(); ctx.moveTo(-p.w/2,-p.h/2); ctx.lineTo(-p.w*.08,-p.h/2); ctx.lineTo(-p.w*.08,p.h*.08); ctx.lineTo(p.w/2,p.h*.08); ctx.lineTo(p.w/2,p.h/2); ctx.lineTo(-p.w/2,p.h/2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='capsule'){ ctx.beginPath(); ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,p.h/2); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='square'){ ctx.beginPath(); ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,10); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='diamond'){ ctx.beginPath(); ctx.moveTo(0,-p.h/2); ctx.lineTo(p.w/2,0); ctx.lineTo(0,p.h/2); ctx.lineTo(-p.w/2,0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='wing'){ ctx.beginPath(); ctx.moveTo(-p.w/2,p.h*.2); ctx.bezierCurveTo(-p.w*.42,-p.h*.5,-p.w*.1,-p.h*.18,0,-p.h*.1); ctx.bezierCurveTo(p.w*.18,-p.h*.48,p.w*.5,-p.h*.28,p.w/2,p.h*.14); ctx.bezierCurveTo(p.w*.18,p.h*.34,-p.w*.18,p.h*.36,-p.w/2,p.h*.2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='crescent'){ ctx.beginPath(); ctx.arc(0,0,p.w/2,.18*Math.PI,1.82*Math.PI); ctx.bezierCurveTo(p.w*.04,p.h*.12,p.w*.05,-p.h*.18,p.w*.38,-p.h*.31); ctx.bezierCurveTo(p.w*.08,-p.h*.02,p.w*.08,p.h*.14,p.w*.36,p.h*.32); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='ring'){ ctx.beginPath(); ctx.arc(0,0,p.w/2,0,Math.PI*2); ctx.arc(0,0,p.w/4,0,Math.PI*2,true); ctx.fill('evenodd'); ctx.beginPath(); ctx.arc(0,0,p.w/2,0,Math.PI*2); ctx.stroke(); }
        else if(p.shape==='heart'){ ctx.beginPath(); ctx.moveTo(0,p.h*.35); ctx.bezierCurveTo(-p.w*.52,0,-p.w*.36,-p.h*.46,0,-p.h*.18); ctx.bezierCurveTo(p.w*.36,-p.h*.46,p.w*.52,0,0,p.h*.35); ctx.fill(); ctx.stroke(); }
        else if(p.shape==='flower'){
            for(let i=0;i<6;i++){ ctx.save(); ctx.rotate(i * Math.PI / 3); ctx.beginPath(); ctx.ellipse(0,-p.h*.22,p.w*.16,p.h*.28,0,0,Math.PI*2); ctx.stroke(); ctx.restore(); }
            for(let i=0;i<6;i++){ ctx.save(); ctx.rotate(i * Math.PI / 3); ctx.beginPath(); ctx.ellipse(0,-p.h*.22,p.w*.16,p.h*.28,0,0,Math.PI*2); ctx.fill(); ctx.restore(); }
            ctx.beginPath(); ctx.arc(0,0,p.w*.18,0,Math.PI*2); ctx.fill();
        }
        else { ctx.beginPath(); ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,12); ctx.fill(); ctx.stroke(); }
        ctx.restore();
    }

    function drawScrew(pt, colorId, reachable){
        const col=colorById(colorId).hex;
        ctx.save();
        ctx.globalAlpha = reachable ? 1 : .52;
        ctx.fillStyle=col; ctx.strokeStyle=reachable ? 'rgba(20,20,20,.55)' : 'rgba(20,20,20,.34)'; ctx.lineWidth=2;
        ctx.beginPath(); ctx.arc(pt.x,pt.y,reachable ? 13 : 11,0,Math.PI*2); ctx.fill(); ctx.stroke();
        const g=ctx.createRadialGradient(pt.x-4,pt.y-5,2,pt.x,pt.y,14);
        g.addColorStop(0,'rgba(255,255,255,.75)'); g.addColorStop(1,'rgba(0,0,0,.12)');
        ctx.fillStyle=g; ctx.beginPath(); ctx.arc(pt.x,pt.y,reachable ? 12 : 10,0,Math.PI*2); ctx.fill();
        ctx.strokeStyle='rgba(255,255,255,.82)'; ctx.lineWidth=2;
        ctx.beginPath();
        if(colorIndex(colorId) % 2){ ctx.moveTo(pt.x-6,pt.y); ctx.lineTo(pt.x+6,pt.y); }
        else { ctx.moveTo(pt.x-5,pt.y); ctx.lineTo(pt.x+5,pt.y); ctx.moveTo(pt.x,pt.y-5); ctx.lineTo(pt.x,pt.y+5); }
        ctx.stroke();
        if(reachable){ ctx.strokeStyle='rgba(255,255,255,.45)'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(pt.x,pt.y,15,0,Math.PI*2); ctx.stroke(); }
        ctx.restore();
    }

    function draw(){
        const bg=ctx.createLinearGradient(0,0,0,H); bg.addColorStop(0,'#c9ebff'); bg.addColorStop(.55,'#a9d7f5'); bg.addColorStop(1,'#bfe4ff'); ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
        ctx.save();
        ctx.globalAlpha=.18; ctx.fillStyle='#ffffff';
        ctx.beginPath(); ctx.moveTo(220,20); ctx.lineTo(380,90); ctx.lineTo(292,150); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(110,270); ctx.lineTo(230,330); ctx.lineTo(120,380); ctx.closePath(); ctx.fill();
        ctx.restore();
        const activePanels = panels.filter(p=>!p.gone).sort((a,b)=>a.z-b.z);
        activePanels.forEach(p => {
            drawPanel(p);
            (p.screws || []).filter(s=>!s.gone).forEach(s => drawScrew(screwWorld(p, s), s.color, isScrewReachable(p, s)));
        });
        activePanels.forEach(p => {
            (p.screws || []).filter(s=>!s.gone && isScrewReachable(p, s)).forEach(s => drawScrew(screwWorld(p, s), s.color, true));
        });
    }

    function screwPhysicsActive(){
        return panels.some(p => !p.gone && (p.falling || (!p.stuck && liveAnchors(p).length === 1 && !p.hangSettled)));
    }

    function scheduleScrewStep(){
        if(screwTimer || over || !screwPhysicsActive()) return;
        screwTimer = setTimeout(() => {
            screwTimer = null;
            step();
            draw();
            scheduleScrewStep();
        }, 33);
    }

    canvas.onpointerdown = e => {
        e.preventDefault();
        if (over) return;
        const r = canvas.getBoundingClientRect();
        const x = (e.clientX - r.left) * W / r.width;
        const y = (e.clientY - r.top) * H / r.height;
        
        const mobileTouch = window.innerWidth <= 768;
        const hitRadius = mobileTouch ? 28 : 15;
        const hit = currentScrews().reverse().find(h => h.reachable && Math.hypot(h.pt.x-x, h.pt.y-y) <= hitRadius);
        
        if(hit) {
            removeScrew(hit);
            draw();
            scheduleScrewStep();
        }
    };

    $addBtn.on('click', () => {
        if (over || addBoxUses >= 3 || maxBoxes >= 6) return;
        maxBoxes++;
        addBoxUses++;
        details.addBoxUses = addBoxUses;
        refillBoxes();
        drainTray();
        drawUI();
        setTimeout(fitScreen, 100);
    });

    function start() {
        if (screwTimer) { clearTimeout(screwTimer); screwTimer = null; }
        $overlay.hide();
        const made = makeLevel();
        panels = made.panels;
        boxQueue = made.boxQueue;
        boxes = made.boxes;
        boxIndex = made.boxIndex;
        maxBoxes = 3;
        addBoxUses = 0;
        tray = [];
        details = { removed:0, packed:0, matches:0, fallen:0, maxTray:0, endlessLayers:1 };
        over = false;
        startTime = Date.now();
        drawUI();
        draw();
        scheduleScrewStep();
        setTimeout(fitScreen, 100);
    }

    $('#screw-restart').off('click').on('click', start);
    start();
}
