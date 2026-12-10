// 请直接全选覆盖你的 game-linklink.js
export function init(container) {
    container.empty();

    const styleId = 'game-linklink-style-v2';
    if (!$('#' + styleId).length) {
        const css = `
        .ll-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 460px; font-family: sans-serif; user-select: none; background: transparent; }
        .ll-top { display: flex; justify-content: space-between; align-items: center; width: 100%; margin-bottom: 5px; background: var(--bg-card, #313244); padding: 8px 12px; border-radius: 8px; box-sizing: border-box; color: var(--text-main, #cdd6f4); }
        .ll-level { font-size: 13px; color: var(--text-sub, #a6adc8); }
        .ll-level b { font-size: 15px; color: var(--accent, #89b4fa); }
        .ll-progress { flex: 1; margin: 0 15px; text-align: center; font-size: 12px; color: var(--text-main, #cdd6f4); }
        .ll-bar { width: 100%; height: 6px; background: var(--bg-main, #1e1e2e); border-radius: 3px; margin-top: 4px; overflow: hidden; }
        .ll-fill { height: 100%; background: #a6e3a1; width: 0%; transition: width 0.3s; }
        .ll-fill.done { background: #f9e2af; }
        .ll-time { font-size: 16px; font-weight: bold; color: #a6e3a1; font-variant-numeric: tabular-nums; }
        .ll-time.warn { color: #f9e2af; }
        .ll-time.danger { color: #f38ba8; animation: ll-pulse 0.5s infinite alternate; }
        @keyframes ll-pulse { from { opacity: 1; } to { opacity: 0.5; } }
        
        .ll-boardwrap { position: relative; width: 100%; display: flex; justify-content: center; }
        .ll-board { 
            position: relative; width: 100%; display: grid; gap: 2px; 
            background: var(--bg-card, #1e1e2e); padding: 6px; border-radius: 12px; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5); 
            touch-action: none; box-sizing: border-box;
        }
        .ll-tile { 
            background: #f8fafc; border-radius: 6px; border: none; font-size: 20px;
            display: flex; justify-content: center; align-items: center;
            box-shadow: 0 2px 4px rgba(0,0,0,0.3); 
            transition: transform 0.1s, opacity 0.2s; cursor: pointer;
            aspect-ratio: 1/1; padding: 0;
        }
        /* === 关键修复：消除后的空槽完全透明，绝不冒白底 === */
        .ll-tile.empty { background: transparent; box-shadow: none; cursor: default; pointer-events: none; border: none; }
        
        .ll-tile.stone { background: #585b70; box-shadow: inset 0 4px 8px rgba(0,0,0,0.6); pointer-events: none; }
        .ll-tile.sel { transform: scale(0.9); background: #89b4fa; border: 2px solid #111; z-index: 2; }
        .ll-tile.hint { animation: ll-pulse 1s infinite alternate; }
        .ll-tile.gone { opacity: 0; pointer-events: none; }
        .ll-tile.bad { animation: ll-bad 0.2s; background: #f38ba8; }
        @keyframes ll-bad { 0%,100%{transform:translateX(0);} 50%{transform:translateX(-4px);} }
        
        .ll-line { position: absolute; inset: 0; pointer-events: none; z-index: 10; }
        .ll-line path { fill: none; stroke: #89b4fa; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5)); }
        .ll-line.hint path { stroke: #a6e3a1; stroke-dasharray: 5; animation: ll-dash 1s linear infinite; }
        @keyframes ll-dash { to { stroke-dashoffset: -10; } }
        
        .ll-tools { display: flex; gap: 6px; width: 100%; margin-top: 10px; }
        .ll-btn { flex: 1; padding: 8px 0; border-radius: 8px; border: none; background: var(--bg-card, #45475a); color: var(--text-main, #cdd6f4); font-weight: bold; cursor: pointer; display: flex; flex-direction: column; align-items: center; font-size: 12px; }
        .ll-btn i { font-size: 16px; font-style: normal; margin-bottom: 2px; }
        .ll-btn.active { background: var(--accent, #89b4fa); color: #111; }
        .ll-btn:disabled { opacity: 0.5; }
        .ll-badge { background: #f38ba8; color: #111; border-radius: 10px; padding: 0 5px; font-size: 10px; margin-left: 3px; }
        
        .ll-rule { width: 100%; text-align: center; font-size: 12px; color: #f9e2af; margin-top: 8px; }
        
        .ll-toast { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); background: rgba(0,0,0,0.8); color: #fff; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: bold; z-index: 100; pointer-events: none; animation: ll-toast 1.5s forwards; }
        @keyframes ll-toast { 0%{opacity:1; transform:translate(-50%, -50%) scale(0.8);} 20%{transform:translate(-50%, -50%) scale(1);} 80%{opacity:1;} 100%{opacity:0; transform:translate(-50%, -70%);} }
        
        .ll-overlay { position: absolute; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.85); display: none; justify-content: center; align-items: center; flex-direction: column; z-index: 100; border-radius: 12px; backdrop-filter: blur(4px); }
        .ll-overlay h2 { color: #fff; margin-bottom: 10px; }
        .ll-overlay p { color: #a6adc8; margin-bottom: 20px; }
        .ll-btn-restart { padding: 10px 24px; border-radius: 20px; border: none; background: var(--accent, #4f8df7); color: #fff; font-weight: bold; font-size: 16px; cursor: pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const html = `
    <div class="ll-wrapper">
        <div class="ll-top">
            <div class="ll-level"><small>当前关卡</small><br><b id="ll-level">第 1 关</b></div>
            <div class="ll-progress">
                <div id="ll-progress-text">本关 0 / 1800</div>
                <div class="ll-bar"><div class="ll-fill" id="ll-fill"></div></div>
            </div>
            <div class="ll-time" id="ll-time">01:30</div>
        </div>
        <div class="ll-boardwrap">
            <div class="ll-board" id="ll-board">
                <div class="ll-overlay" id="ll-overlay">
                    <h2 id="ll-overlay-title">游戏结束</h2>
                    <p id="ll-overlay-text"></p>
                    <button class="ll-btn-restart" id="ll-restart">重新开始</button>
                </div>
            </div>
        </div>
        <div class="ll-rule" id="ll-rule">本关规则：完全静止</div>
        <div class="ll-tools">
            <button class="ll-btn" data-tool="hint"><i>💡</i>提示<span class="ll-badge" id="ll-hint-left">2</span></button>
            <button class="ll-btn" data-tool="shuffle"><i>⇄</i>洗牌<span class="ll-badge" id="ll-shuffle-left">1</span></button>
            <button class="ll-btn" data-tool="freeze"><i>❄</i>冻结<span class="ll-badge" id="ll-freeze-left">1</span></button>
            <button class="ll-btn" data-tool="magic"><i>✦</i>消除<span class="ll-badge" id="ll-magic-left">0</span></button>
        </div>
    </div>
    `;
    container.html(html);

    // (后续逻辑代码与之前完全一致，无需改动，直接保留原版逻辑)
    // 也就是从 `const $board = $('#ll-board')...` 一直到最后的 `startLevel(1);` 
    // 你可以直接照抄之前的，或者在现有文件里找到对应的样式覆盖即可。
    // 这里为了防止你麻烦，我直接给全量：
    const $board = $('#ll-board'), $overlay = $('#ll-overlay');
    const $levelEl = $('#ll-level'), $timeEl = $('#ll-time'), $progText = $('#ll-progress-text'), $fill = $('#ll-fill'), $ruleEl = $('#ll-rule');

    const EMOJIS = ['🍓','🍊','🍋','🍎','🍇','🍉','🍒','🍑','🥝','🍄','🌻','🌙','⭐','☁️','🐟','🐚','🍬','🧁','🔔','🐾'];
    const LEVELS = [
        { rows:6, cols:6, tiles:36, icons:10, time:90, target:1800, mode:'none', name:'完全静止' },
        { rows:6, cols:8, tiles:48, icons:12, time:90, target:2400, mode:'none', name:'完全静止' },
        { rows:6, cols:8, tiles:48, icons:12, time:85, target:2400, mode:'down', name:'向下移动' },
        { rows:7, cols:8, tiles:56, icons:14, time:85, target:2800, mode:'up', name:'向上移动' },
        { rows:8, cols:8, tiles:64, icons:16, time:80, target:3200, mode:'left', name:'向左靠拢' },
        { rows:8, cols:8, tiles:64, icons:16, time:80, target:3200, mode:'right', name:'向右靠拢' },
        { rows:8, cols:9, tiles:72, icons:18, time:78, target:3600, mode:'hCenter', name:'水平向中心集中' },
        { rows:8, cols:9, tiles:68, icons:17, time:78, target:3400, stones:4, mode:'hOut', name:'4石块；水平分散' },
        { rows:8, cols:10, tiles:80, icons:20, time:75, target:4000, mode:'vCenter', name:'垂直向中心集中' },
        { rows:8, cols:10, tiles:72, icons:18, time:72, target:3600, stones:8, mode:'altDownLeft', name:'8石块；交替向下/左' },
        { rows:8, cols:10, tiles:72, icons:20, time:70, target:3600, stones:8, mode:'randomFixed', name:'8石块；开局随机规则' },
        { rows:8, cols:10, tiles:68, icons:20, time:68, target:3400, stones:12, mode:'switch5', name:'12石块；每5对切换规则' }
    ];
    const MODES = ['up','down','left','right','hCenter','hOut','vCenter'];
    const MODE_TEXT = { none:'完全静止', up:'向上移动', down:'向下移动', left:'向左靠拢', right:'向右靠拢', hCenter:'水平向中心集中', hOut:'水平向外侧分散', vCenter:'垂直向中心集中' };

    let st = null, selected = null, busy = false, over = false, timer = null, lastTick = Date.now(), hintPair = null, linePath = null, lineKind = '', frozenLeft = 0, warned30 = false, pendingRemovals = 0, fadingTiles = new Map();
    const delay = ms => new Promise(r => setTimeout(r, ms));
    const shuffleArray = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    function detailsBase() { return { score:0, level:1, maxCombo:0, hintUsed:0, shuffleUsed:0, freezeUsed:0, magicUsed:0, deadShuffles:0 }; }
    function newState() { return { level:1, totalScore:0, levelScore:0, combo:0, maxCombo:0, lastSuccessAt:0, tools:{hint:2,shuffle:1,freeze:1,magic:0}, board:[], details:detailsBase(), pairsCleared:0, mode:'none', timeLeft:90 }; }

    function stonePositions(rows, cols, n) {
        if(!n) return new Set();
        const pts=[]; const mids=[[Math.floor(rows/2)-1,Math.floor(cols/2)-1],[Math.floor(rows/2)-1,Math.floor(cols/2)],[Math.floor(rows/2),Math.floor(cols/2)-1],[Math.floor(rows/2),Math.floor(cols/2)]];
        if(n===4) pts.push(...mids); else if(n===8) for(let r=1;r<rows-1;r+=2){ pts.push([r,Math.floor(cols/2)-1],[r,Math.floor(cols/2)]); if(pts.length>=8) break; } else for(let r=1;r<rows-1;r+=2){ pts.push([r,2],[r,cols-3]); if(pts.length>=12) break; }
        return new Set(pts.slice(0,n).map(p=>p[0]+','+p[1]));
    }
    function makeIcons(count, kinds) { const icons=EMOJIS.slice(0,kinds), pairs=[]; for(let i=0;i<count/2;i++) pairs.push(icons[i%icons.length]); return shuffleArray(pairs); }
    function emptyBoard(rows, cols) { return Array.from({length:rows},()=>Array(cols).fill(null)); }
    function placePaired(rows, cols, tileCount, iconKinds, stones) {
        const b=emptyBoard(rows,cols), cells=[]; for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){ if(stones.has(r+','+c)) b[r][c]='#'; else cells.push([r,c]); }
        const icons=shuffleArray(makeIcons(tileCount, iconKinds).flatMap(x=>[x,x]));
        shuffleArray(cells).slice(0,icons.length).forEach((p,i)=>{ b[p[0]][p[1]]=icons[i]; });
        return b;
    }
    function randomMode(except) { const arr=MODES.filter(x=>x!==except); return arr[Math.floor(Math.random()*arr.length)]; }

    function startLevel(n) {
        const lv=LEVELS[Math.min(12, Math.max(1, n))-1], stones=stonePositions(lv.rows,lv.cols,lv.stones||0);
        st.rows=lv.rows; st.cols=lv.cols; st.level=n; st.levelScore=0; st.timeLeft=lv.time; st.initialTime=lv.time; st.target=lv.target;
        st.tools={hint:2,shuffle:1,freeze:1,magic:n>=5?1:0}; st.combo=0; st.lastSuccessAt=0; st.pairsCleared=0;
        warned30=false; frozenLeft=0; pendingRemovals=0; fadingTiles.clear(); selected=null; hintPair=null; linePath=null;
        st.mode = lv.mode==='randomFixed' || lv.mode==='switch5' ? randomMode() : lv.mode;
        
        let best=null, bestAdj=Infinity;
        for(let tries=0;tries<120;tries++){ const b=placePaired(lv.rows,lv.cols,lv.tiles,lv.icons,stones), legal=countLegalPairs(b).length; if(legal>=3){ best=b; break; } if(!best&&legal>0) best=b; }
        st.board=best || placePaired(lv.rows,lv.cols,lv.tiles,lv.icons,stones);

        $board.css({'grid-template-columns': `repeat(${st.cols}, 1fr)`});
        $overlay.hide(); over = false; draw(); startTimer();
    }

    function inRange(r,c){ return r>=-1&&r<=st.rows&&c>=-1&&c<=st.cols; }
    function passable(r,c,b,a,z){ if(r===a.r&&c===a.c) return true; if(r===z.r&&c===z.c) return true; if(r<0||r>=st.rows||c<0||c>=st.cols) return true; return !b[r][c]; }
    function findPath(a,z,b=st.board){
        if(!a||!z||b[a.r]?.[a.c]!==b[z.r]?.[z.c]) return null; const dirs=[[0,1],[1,0],[0,-1],[-1,0]], q=[]; let seq=0; const seen=new Map();
        dirs.forEach((d,i)=>{ const nr=a.r+d[0], nc=a.c+d[1]; if(inRange(nr,nc)&&passable(nr,nc,b,a,z)) q.push({r:nr,c:nc,dir:i,turns:0,len:1,path:[a,{r:nr,c:nc}],seq:seq++}); });
        while(q.length){
            q.sort((x,y)=>x.turns-y.turns||x.len-y.len||x.seq-y.seq); const cur=q.shift(), key=cur.r+','+cur.c+','+cur.dir+','+cur.turns;
            if(seen.has(key)&&seen.get(key)<=cur.len) continue; seen.set(key,cur.len);
            if(cur.r===z.r&&cur.c===z.c) return simplifyPath(cur.path);
            for(let i=0;i<dirs.length;i++){ const nt=cur.turns+(i===cur.dir?0:1); if(nt>2) continue; const nr=cur.r+dirs[i][0], nc=cur.c+dirs[i][1]; if(!inRange(nr,nc)||!passable(nr,nc,b,a,z)) continue; q.push({r:nr,c:nc,dir:i,turns:nt,len:cur.len+1,path:cur.path.concat([{r:nr,c:nc}]),seq:seq++}); }
        }
        return null;
    }
    function simplifyPath(path){ const out=[]; for(let i=0;i<path.length;i++){ if(i>0&&i<path.length-1){ const p=path[i-1], c=path[i], n=path[i+1]; if((p.r===c.r&&c.r===n.r)||(p.c===c.c&&c.c===n.c)) continue; } out.push(path[i]); } return out; }
    function countLegalPairs(b=st.board){
        const pairs=[]; for(let r1=0;r1<st.rows;r1++) for(let c1=0;c1<st.cols;c1++){ const v=b[r1][c1]; if(!v||v==='#') continue; for(let r2=r1;r2<st.rows;r2++) for(let c2=0;c2<st.cols;c2++){ if(r1===r2&&c2<=c1) continue; if(b[r2][c2]===v){ const path=findPath({r:r1,c:c1},{r:r2,c:c2},b); if(path) pairs.push({a:{r:r1,c:c1},b:{r:r2,c:c2},path}); } } } return pairs;
    }

    function compressLine(vals, dir) {
        const out=Array(vals.length).fill(null), segs=[]; let s=0;
        for(let i=0;i<=vals.length;i++){ if(i===vals.length||vals[i]==='#'){ segs.push([s,i]); if(i<vals.length) out[i]='#'; s=i+1; } }
        segs.forEach(([a,b])=>{ const items=vals.slice(a,b).filter(Boolean); if(dir==='end') for(let i=0;i<items.length;i++) out[b-items.length+i]=items[i]; else for(let i=0;i<items.length;i++) out[a+i]=items[i]; });
        return out;
    }
    function moveRows(m) {
        for(let r=0;r<st.rows;r++){ 
            if(m==='left'||m==='right') st.board[r]=compressLine(st.board[r],m==='right'?'end':'start'); 
            else { const mid=Math.floor(st.cols/2), left=compressLine(st.board[r].slice(0,mid),m==='hCenter'?'end':'start'), right=compressLine(st.board[r].slice(mid),m==='hCenter'?'start':'end'); st.board[r]=left.concat(right); } 
        }
    }
    function moveCols(m) {
        for(let c=0;c<st.cols;c++){ 
            const col=[]; for(let r=0;r<st.rows;r++) col.push(st.board[r][c]); let next;
            if(m==='up'||m==='down') next=compressLine(col,m==='down'?'end':'start'); 
            else { const mid=Math.floor(st.rows/2), top=compressLine(col.slice(0,mid),m==='vCenter'?'end':'start'), bot=compressLine(col.slice(mid),m==='vCenter'?'start':'end'); next=top.concat(bot); } 
            for(let r=0;r<st.rows;r++) st.board[r][c]=next[r]; 
        }
    }
    function applyAfterMove() {
        const lv=LEVELS[Math.min(12, st.level)-1]; let m=st.mode;
        if(lv.mode==='altDownLeft') m=(st.pairsCleared%2===1)?'down':'left';
        if(lv.mode==='switch5'&&st.pairsCleared>0&&st.pairsCleared%5===0){ st.mode=randomMode(st.mode); m=st.mode; showToast('本关规则：' + MODE_TEXT[m]); }
        if(m==='none') return; 
        if(m==='left'||m==='right'||m==='hCenter'||m==='hOut') moveRows(m); else moveCols(m);
    }
    async function ensurePlayable() {
        if(tilesLeft()===0) return; if(countLegalPairs().length) return;
        st.timeLeft=Math.max(0,st.timeLeft-5); st.details.deadShuffles++;
        showToast('没有可连接的图块，自动重新排列'); reshuffle(false); draw(); await delay(250);
    }
    function reshuffle(cost) {
        fadingTiles.clear(); pendingRemovals=0; const cells=tileCells(), vals=cells.map(([r,c])=>st.board[r][c]), original=st.board.map(row=>row.slice());
        for(let tries=0;tries<80;tries++){ const shuffled=shuffleArray(vals.slice()); st.board=original.map(row=>row.slice()); cells.forEach((p,i)=>{ st.board[p[0]][p[1]]=shuffled[i]; }); if(countLegalPairs().length) break; }
        if(cost){ st.totalScore=Math.max(0,st.totalScore-100); st.combo=0; st.details.shuffleUsed++; }
        draw();
    }
    function tileCells(){ const arr=[]; for(let r=0;r<st.rows;r++) for(let c=0;c<st.cols;c++) if(st.board[r][c]&&st.board[r][c]!=='#') arr.push([r,c]); return arr; }
    function tilesLeft(){ return tileCells().length; }

    $board.on('pointerdown', async (e) => {
        if(busy||over||pendingRemovals>0) return; 
        const $tile = $(e.target).closest('.ll-tile'); if(!$tile.length) return;
        const r = +$tile.data('r'), c = +$tile.data('c'), v = st.board[r][c];
        if(!v || v === '#') return;
        if(selected && selected.r === r && selected.c === c) { selected = null; draw(); return; }
        if(!selected) { selected = {r,c}; draw(); return; }
        if(st.board[selected.r][selected.c] === v) {
            const path = findPath(selected, {r,c});
            if(path) { await removePair(selected, {r,c}, path, false); }
            else { const old = selected; selected = {r,c}; markBad(old, {r,c}); draw(); }
        } else { selected = {r,c}; draw(); }
    });

    async function removePair(a,b,path,magic) {
        if(busy||over) return; const av=st.board[a.r]?.[a.c], bv=st.board[b.r]?.[b.c]; if(!av||!bv||av==='#'||bv==='#') return;
        hintPair=null; selected=null; linePath=path; lineKind=magic?'magic':''; draw(); await delay(110);
        fadingTiles.set(a.r+','+a.c,av); fadingTiles.set(b.r+','+b.c,bv); st.board[a.r][a.c]=null; st.board[b.r][b.c]=null; pendingRemovals++;
        let gain=100; 
        if(!magic){
            const ps=pathStats(path); gain += ps.turns===0?30:(ps.turns===1?20:10); if(ps.outside) gain+=10;
            const now=Date.now(); if(st.lastSuccessAt){ const gap=(now-st.lastSuccessAt)/1000; if(gap<=1.2) gain+=50; else if(gap<=2.5) gain+=25; st.combo = gap<=3 ? st.combo+1 : 1; } else st.combo=1;
            gain += Math.min(100, Math.max(0, st.combo-1)*10); st.lastSuccessAt=now;
        }
        st.maxCombo=Math.max(st.maxCombo,st.combo||0); st.levelScore+=gain; st.totalScore+=gain; st.pairsCleared++;
        if(linePath===path) linePath=null; draw();
        setTimeout(()=>{ fadingTiles.delete(a.r+','+a.c); fadingTiles.delete(b.r+','+b.c); pendingRemovals=Math.max(0,pendingRemovals-1); draw(); if(pendingRemovals===0) settleAfterRemovals(); },220);
    }
    async function settleAfterRemovals(){
        if(busy||over||pendingRemovals>0) return; 
        const lv=LEVELS[Math.min(12, st.level)-1], willMove=lv.mode!=='none';
        if(willMove){ selected=null; await delay(20); applyAfterMove(); draw(); await delay(55); }
        await ensurePlayable(); if(tilesLeft()===0) await levelClear(); draw();
    }
    function pathStats(path){ let turns=Math.max(0,path.length-2), len=0, outside=false; for(let i=0;i<path.length-1;i++){ len+=Math.abs(path[i].r-path[i+1].r)+Math.abs(path[i].c-path[i+1].c); } path.forEach(p=>{ if(p.r<0||p.r>=st.rows||p.c<0||p.c>=st.cols) outside=true; }); return {turns,len,outside}; }
    function markBad(a,b){ [a,b].forEach(p=>{ const $el=$(`.ll-tile[data-r="${p.r}"][data-c="${p.c}"]`); if($el.length){ $el.addClass('bad'); setTimeout(()=>$el.removeClass('bad'),200); } }); }
    function showToast(text){ const $el = $(`<div class="ll-toast">${text}</div>`); $board.append($el); setTimeout(()=>$el.remove(),1500); }

    $('.ll-btn').on('click', async function(){
        if(busy||over||pendingRemovals>0) return;
        const t = $(this).data('tool'); if(st.tools[t] <= 0) return;
        if(t === 'hint') { st.tools.hint--; if(!countLegalPairs().length) await ensurePlayable(); const pairs = countLegalPairs(); hintPair = pairs[Math.floor(Math.random()*pairs.length)]; if(hintPair) { linePath = hintPair.path; lineKind='hint'; draw(); setTimeout(()=>{ hintPair=null; linePath=null; draw(); },2000); } }
        if(t === 'shuffle') { st.tools.shuffle--; reshuffle(true); selected=null; }
        if(t === 'freeze') { st.tools.freeze--; frozenLeft=8; showToast('时间冻结 8 秒'); }
        if(t === 'magic') { st.tools.magic--; if(!countLegalPairs().length) await ensurePlayable(); const p = countLegalPairs()[0]; if(p) await removePair(p.a, p.b, p.path, true); }
        draw();
    });

    function startTimer() { if(timer) clearInterval(timer); lastTick = Date.now(); timer = setInterval(tick, 250); }
    function tick() {
        if(over) return; const now = Date.now(), dt = Math.min(.35, (now-lastTick)/1000); lastTick = now;
        if(busy) return; if(frozenLeft > 0) { frozenLeft = Math.max(0, frozenLeft - dt); drawUI(); return; }
        st.timeLeft = Math.max(0, st.timeLeft - dt);
        if(st.timeLeft <= 30 && !warned30) { warned30 = true; showToast('剩余 30 秒！'); }
        drawUI(); if(st.timeLeft <= 0 && tilesLeft() > 0) gameOver();
    }
    function drawUI() {
        $levelEl.text(`第 ${st.level} 关`); $progText.text(`本关 ${st.levelScore} / ${st.target}`);
        $fill.css('width', Math.min(100, st.levelScore / st.target * 100) + '%'); $fill.toggleClass('done', st.levelScore >= st.target);
        const m = Math.floor(st.timeLeft / 60), s = Math.floor(st.timeLeft % 60);
        $timeEl.text(`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`);
        $timeEl.removeClass('warn danger');
        if(frozenLeft > 0) $timeEl.addClass('warn'); else if(st.timeLeft <= 10) $timeEl.addClass('danger'); else if(st.timeLeft <= 30) $timeEl.addClass('warn');
        const lv = LEVELS[Math.min(12, st.level) - 1];
        $ruleEl.text('本关规则：' + (lv.mode === 'none' ? '完全静止' : MODE_TEXT[st.mode] || lv.name));
        $('.ll-btn').each(function() { const t = $(this).data('tool'); $(this).prop('disabled', st.tools[t] <= 0 || (t==='freeze' && frozenLeft>0)); $(`#ll-${t}-left`).text(t==='freeze' && frozenLeft>0 ? Math.ceil(frozenLeft) : st.tools[t]); });
    }
    async function levelClear() {
        busy = true; const remain = Math.ceil(st.timeLeft), fast = remain > st.initialTime/2;
        let bonus = remain*10 + (st.tools.hint||0)*50 + (st.tools.shuffle?100:0) + (st.tools.freeze?100:0) + (st.tools.magic?150:0);
        st.totalScore += bonus; showToast(`第 ${st.level} 关完成 +${bonus}`); 
        await delay(1200);
        if(st.level >= 12) { gameOver(true); return; }
        startLevel(st.level + 1); busy = false;
    }
    function gameOver(win = false) {
        over = true; busy = false; if(timer) clearInterval(timer);
        $overlay.show(); $('#ll-overlay-title').text(win ? '🎉 全部通关！' : '⏰ 时间到');
        $('#ll-overlay-text').text(win ? `累计总分：${st.totalScore}` : `到达第 ${st.level} 关，累计总分：${st.totalScore}`);
    }
    function draw() {
        if(over && !$overlay.is(':visible')) return;
        drawUI();
        let html = '';
        for (let r = 0; r < st.rows; r++) for (let c = 0; c < st.cols; c++) {
            const key = r + ',' + c, fading = fadingTiles.get(key), v = st.board[r][c] || fading;
            const sel = !fading && selected && selected.r === r && selected.c === c;
            const hp = !fading && hintPair && ((hintPair.a.r === r && hintPair.a.c === c) || (hintPair.b.r === r && hintPair.b.c === c));
            let cls = 'll-tile ';
            if(!v) cls += 'empty '; else if(v === '#') cls += 'stone '; else if(fading) cls += 'gone '; else if(sel) cls += 'sel '; else if(hp) cls += 'hint ';
            html += `<button class="${cls}" data-r="${r}" data-c="${c}">${v && v !== '#' ? v : ''}</button>`;
        }
        $board.html(html).append($overlay);
        if (linePath) renderLine();
    }
    function renderLine() {
        $('.ll-line').remove(); const rect = $board[0].getBoundingClientRect(); const svg = $(`<svg class="ll-line ${lineKind}"></svg>`); let d = '';
        linePath.forEach((p, i) => {
            const clampR = Math.max(0, Math.min(st.rows-1, p.r)), clampC = Math.max(0, Math.min(st.cols-1, p.c));
            const cell = $(`.ll-tile[data-r="${clampR}"][data-c="${clampC}"]`)[0]; if (!cell) return;
            const cr = cell.getBoundingClientRect(); let x = cr.left - rect.left + cr.width / 2; let y = cr.top - rect.top + cr.height / 2;
            if (p.c < 0) x = 0; else if (p.c >= st.cols) x = rect.width; if (p.r < 0) y = 0; else if (p.r >= st.rows) y = rect.height;
            if (i === 0) d += `M ${x} ${y}`; else d += ` L ${x} ${y}`;
        });
        svg.append(`<path d="${d}"></path>`); $board.append(svg);
    }
    $('#ll-restart').on('click', () => { st = newState(); $overlay.hide(); startLevel(1); });

    st = newState(); startLevel(1);
}
