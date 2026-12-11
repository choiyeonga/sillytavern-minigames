import { qs, qsa, delay, shuffleArray, showGameOver, saveProgress } from './engine.js';

export function init(container, savedState) {
    container.empty();
    const box = container[0];

    // 补齐原版缺失的 CSS，加入纵向 Flex 防溢出
    const styleId = 'tk-css-original';
    if (!$('#' + styleId).length) {
        const css = `
        .wb-turkey { display: flex; flex-direction: column; height: 100%; width: 100%; padding: 10px; box-sizing: border-box; font-family: sans-serif; overflow: hidden; }
        .wb-turkey-top { display: flex; flex-direction: column; gap: 6px; margin-bottom: 6px; flex-shrink: 0; }
        .wb-turkey-stats { display: flex; gap: 5px; }
        .wb-turkey-stat { flex: 1; background: var(--bg-card); padding: 4px; border-radius: 6px; text-align: center; color: var(--text-main); }
        .wb-turkey-stat small { font-size: 10px; color: var(--text-sub); display: block; }
        .wb-turkey-stat b { font-size: 14px; }
        .wb-turkey-danger { display: flex; align-items: center; gap: 10px; font-size: 11px; color: var(--text-sub); font-weight: bold; }
        .wb-turkey-danger-bar { flex: 1; height: 4px; background: #45475a; border-radius: 2px; overflow: hidden; display: flex; gap: 1px; }
        .wb-turkey-danger-bar span { flex: 1; background: transparent; }
        .wb-turkey-danger-bar span.on { background: #f38ba8; }
        .wb-turkey-danger-bar.warn span.on { background: #f9e2af; }
        .wb-turkey-danger-bar.critical span.on { background: #f38ba8; animation: pulse-danger 0.5s infinite alternate; }
        @keyframes pulse-danger { from { opacity: 1; } to { opacity: 0.5; } }
        
        /* 最核心修复：让棋盘自适应高度缩放 */
        .wb-turkey-board-wrap { 
            flex: 1; 
            display: flex; 
            justify-content: center; 
            align-items: center; 
            overflow: hidden; 
            margin-bottom: 6px;
        }
        .wb-turkey-board { 
            position: relative; 
            background: var(--bg-play, #1e1e2e); 
            border-radius: 8px; 
            box-shadow: inset 0 4px 15px rgba(0,0,0,0.5); 
            touch-action: none; 
            transform-origin: center center;
        }
        
        .wb-turkey-block { position: absolute; border-radius: 4px; border: 1px solid rgba(255,255,255,0.3); background: var(--c); display: flex; justify-content: center; align-items: center; color: #fff; font-weight: bold; font-size: 12px; box-shadow: inset 0 -2px 0 rgba(0,0,0,0.2); transition: top 0.15s, left 0.15s; }
        .wb-turkey-block.row-push { transition: none; }
        .wb-turkey-block.row-push.run { transition: top 0.24s ease-in-out; }
        .wb-turkey-block.sel { z-index: 10; box-shadow: 0 0 10px #fff; border-color: #fff; transform: scale(1.02); }
        .wb-turkey-block.shatter { animation: tk-shatter 0.3s forwards; }
        @keyframes tk-shatter { 100% { transform: scale(0) rotate(45deg); opacity: 0; } }
        
        .wb-turkey-tools { display: flex; gap: 6px; flex-shrink: 0; }
        .wb-turkey-tool { flex: 1; padding: 8px; border-radius: 6px; border: none; background: var(--bg-card); color: var(--text-main); font-weight: bold; cursor: pointer; font-size: 12px; }
        .wb-turkey-tool.active { background: var(--accent); color: #111; }
        .wb-turkey-tool:disabled { opacity: 0.5; }
        .wb-turkey-combo { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #f9e2af; font-size: 24px; font-weight: 900; text-shadow: 0 2px 4px #000; pointer-events: none; animation: pop-combo 0.8s forwards; }
        @keyframes pop-combo { 0% { opacity: 0; transform: translate(-50%, -20%) scale(0.5); } 30% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); } 100% { opacity: 0; transform: translate(-50%, -80%) scale(1); } }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    const W=8,H=10,COLORS=['#FF7B7B','#FFD66B','#5FD1C8','#6CA8FF','#B28DFF'];
    const rid=()=> 'tk_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
    const detailBase=()=>({ score:0, moves:0, clearedLines:0, maxClear:0, maxChain:0, maxCombo:0, noClearStreak:0, thunderUsed:0, stardustUsed:0, hammerUsed:0, toolsUsed:{}, noTool3000:false, clutch:false, amazingClear:false, clearAllCount:0, badLuck:false, toolsAll:false, badRows:[] });
    let st;
    
    function rowBlocks(row, opts={}){
      const top=highestRowFromBlocks(st?.blocks||[]), maxOcc=top<=2?5:7, needOne=opts.needOne || top<=1 || (st?.noOneRows||0)>=4;
      for(let tries=0;tries<80;tries++){
        const occ=Math.max(4, Math.min(maxOcc, 4+Math.floor(Math.random()*4))); let lengths=[]; let left=occ;
        if(needOne){ lengths.push(1); left--; }
        while(left>0 && lengths.length<4){ const maxLen=(st&&st.fourRows>=2)?Math.min(3,left):Math.min(4,left); const l=Math.min(left,1+Math.floor(Math.random()*maxLen)); lengths.push(l); left-=l; }
        if(left>0) continue; if(lengths.length<2 || lengths.length>4) continue;
        lengths=shuffleArray(lengths); const cells=Array(W).fill(0), blocks=[];
        for(const len of lengths){ let starts=[]; for(let c=0;c<=W-len;c++){ let ok=true; for(let k=0;k<len;k++) if(cells[c+k]) ok=false; if(ok) starts.push(c); } if(!starts.length) break; const col=starts[Math.floor(Math.random()*starts.length)]; for(let k=0;k<len;k++) cells[col+k]=1; blocks.push({id:rid(),row,col,len,color:COLORS[Math.floor(Math.random()*COLORS.length)],split:false}); }
        const used=cells.filter(Boolean).length; if(blocks.length===lengths.length && used>=1 && used<=7 && used<8 && (!needOne || blocks.some(b=>b.len===1))) return blocks;
      }
      return [{id:rid(),row,col:Math.floor(Math.random()*W),len:1,color:COLORS[Math.floor(Math.random()*COLORS.length)],split:false},{id:rid(),row,col:Math.floor(Math.random()*6),len:2,color:COLORS[Math.floor(Math.random()*COLORS.length)],split:false}];
    }

    function initial(){ let blocks=[], ones=0; for(let r=6;r<10;r++){ const bs=rowBlocks(r,{needOne:ones<2}); bs.forEach(b=>{ if(b.len===1) ones++; blocks.push(b); }); } return { blocks, score:0, moves:0, combo:0, tools:{thunder:3,stardust:3,hammer:3}, noOneRows:0, fourRows:0, details:detailBase(), seen:{}, over:false }; }
    
    st = (savedState && Array.isArray(savedState.blocks)) ? Object.assign(initial(), savedState) : initial(); 
    st.tools=Object.assign({thunder:3,stardust:3,hammer:3},st.tools||{}); 
    st.details=Object.assign(detailBase(),st.details||{}); 
    st.seen=st.seen||{}; 

    let busy=false, over=false, selectedTool='', drag=null;
    let turkeyPushFrame=0, turkeyPushTimer=0, turkeyPushResolve=null;

    // 加入 board-wrap 容器来居中缩放
    box.innerHTML='<div class="wb-turkey"><div class="wb-turkey-top"><div class="wb-turkey-stats"><div class="wb-turkey-stat"><small>分数</small><b id="tk-score">0</b></div><div class="wb-turkey-stat"><small>消除</small><b id="tk-lines">0</b></div><div class="wb-turkey-stat"><small>连击</small><b id="tk-combo">0</b></div><div class="wb-turkey-stat"><small>移动</small><b id="tk-moves">0</b></div></div><div class="wb-turkey-danger"><div class="wb-turkey-danger-bar" id="tk-danger"></div><span id="tk-danger-text">安全</span></div><div class="wb-turkey-hint" id="tk-hint"></div></div><div class="wb-turkey-board-wrap"><div class="wb-turkey-board" id="tk-board"></div></div><div class="wb-turkey-tools"><button class="wb-turkey-tool" data-tool="thunder">☁ 云雷<span class="badge" id="tk-thunder">3</span></button><button class="wb-turkey-tool" data-tool="stardust">✦ 星尘<span class="badge" id="tk-stardust">3</span></button><button class="wb-turkey-tool" data-tool="hammer">🔨 粉碎<span class="badge" id="tk-hammer">3</span></button></div></div>';
    
    const turkeyBoard = qs('#tk-board', box);
    const turkeyWrap = qs('.wb-turkey-board-wrap', box);
    const turkeyBlockElements = new Map();
    
    turkeyBoard.onclick = e => { const el = e.target.closest('.wb-turkey-block'); if (!el || !turkeyBoard.contains(el)) return; e.stopPropagation(); const block = st.blocks.find(x => x.id === el.dataset.id); if (selectedTool && block) useTool(block); };
    turkeyBoard.onpointerdown = e => { const el = e.target.closest('.wb-turkey-block'); if (el && turkeyBoard.contains(el)) startDrag(e, el); };
    
    draw(); save(); 
    setTimeout(fitScreen, 50);
    $(window).off('resize.turkey').on('resize.turkey', fitScreen);

    qsa('.wb-turkey-tool',box).forEach(b=>b.onclick=()=>chooseTool(b.dataset.tool));

    function save(){ if(!over && window.triggerMinigameSave) window.triggerMinigameSave('turkey'); }
    if (window.registerMinigameSave) window.registerMinigameSave(() => over ? null : st);

    // 核心：计算缩放和格子大小
    let currentCellSize = 40;
    function fitScreen() {
        const rect = turkeyWrap.getBoundingClientRect();
        const maxW = rect.width || window.innerWidth;
        const maxH = rect.height || 400;
        
        // 保持 8:10 的宽高比，选择较小的那个以充满容器
        const cellW = maxW / W;
        const cellH = maxH / H;
        currentCellSize = Math.floor(Math.min(cellW, cellH));
        
        turkeyBoard.style.width = (currentCellSize * W) + 'px';
        turkeyBoard.style.height = (currentCellSize * H) + 'px';
        
        draw();
    }

    function grid(ignore){ const g=Array.from({length:H},()=>Array(W).fill(null)); st.blocks.forEach(b=>{ if(b.id===ignore) return; for(let c=b.col;c<b.col+b.len;c++) if(b.row>=0&&b.row<H&&c>=0&&c<W) g[b.row][c]=b; }); return g; }
    function highestRowFromBlocks(bs){ return bs.length?Math.min(...bs.map(b=>b.row)):H; }
    function highest(){ return highestRowFromBlocks(st.blocks); }
    function canAt(b,col){ if(col<0||col+b.len>W) return false; const g=grid(b.id); for(let c=col;c<col+b.len;c++) if(g[b.row]?.[c]) return false; return true; }
    function faceFor(b){ const faces=['-v-','^v^','owo','-u-','>v<','^_^','ouo','-ᴗ-','>u<','uvu']; const n=String(b.id||'').split('').reduce((a,ch)=>a+ch.charCodeAt(0),0); return faces[n%faces.length]; }
    function chooseTool(t){ if(busy||over) return; if((st.tools[t]||0)<=0) return; selectedTool=selectedTool===t?'':t; draw(); }
    function toolHint(){ return selectedTool==='thunder'?'选择一个方块释放云雷':selectedTool==='stardust'?'选择一种颜色':selectedTool==='hammer'?'选择一个长度大于1的方块':''; }

    async function useTool(block){ 
        if(!selectedTool||busy||over) return; 
        if(selectedTool==='hammer'&&block.len<=1){ flash(block.id); return; } 
        const danger=highest()<=2; busy=true; const t=selectedTool; selectedTool=''; st.tools[t]--; st.details.toolsUsed[t]=true; 
        if(t==='thunder'){ st.details.thunderUsed++; const cx=block.col+Math.floor(block.len/2), cy=block.row; const doomed=st.blocks.filter(b=>{ for(let c=b.col;c<b.col+b.len;c++) if(Math.abs(c-cx)<=1&&Math.abs(b.row-cy)<=1) return true; return false; }); await animateThunder(doomed); st.blocks=st.blocks.filter(b=>!doomed.some(x=>x.id===b.id)); }
        if(t==='stardust'){ st.details.stardustUsed++; st.blocks=st.blocks.filter(b=>b.color!==block.color); }
        if(t==='hammer'){ st.details.hammerUsed++; st.blocks=st.blocks.filter(b=>b.id!==block.id); for(let c=0;c<block.len;c++) st.blocks.push({id:rid(),row:block.row,col:block.col+c,len:1,color:block.color,split:true}); }
        st.details.toolsAll=['thunder','stardust','hammer'].every(x=>st.details.toolsUsed[x]); await settle(false); await refillIfAlmostClear(); if(danger&&!over){ st.details.clutch=true; } draw(); save(); busy=false; 
    }

    async function animateThunder(blocks){
      if(!blocks || !blocks.length) return;
      blocks.forEach(b=>{ const el=qs('.wb-turkey-block[data-id="'+b.id+'"]'); if(el) el.classList.add('shatter'); });
      await delay(340);
    }

    function gravity(){ let moved=false, any=true; while(any){ any=false; const bs=st.blocks.slice().sort((a,b)=>b.row-a.row); for(const b of bs){ if(b.row>=H-1) continue; const g=grid(b.id); let ok=true; for(let c=b.col;c<b.col+b.len;c++) if(g[b.row+1]?.[c]) ok=false; if(ok){ b.row++; moved=any=true; } } } return moved; }
    function fullRows(){ const g=grid(); const rows=[]; for(let r=0;r<H;r++) if(g[r].every(Boolean)) rows.push(r); return rows; }
    function occupiedRows(){ return new Set(st.blocks.map(b=>b.row).filter(r=>r>=0&&r<H)).size; }
    function turkeyIsActive(){ return turkeyBoard.isConnected&&!over; }

    async function settle(countCombo){ 
        let chain=0,total=0,maxR=0; gravity(); draw(); await delay(120); if(!turkeyIsActive()) return total; 
        let rows=fullRows(); 
        while(rows.length){ 
            chain++; maxR=Math.max(maxR,rows.length); 
            const set=new Set(rows), clearing=st.blocks.filter(b=>set.has(b.row)); 
            drawClearing(clearing); st.blocks=st.blocks.filter(b=>!set.has(b.row)); 
            const base=100*rows.length*rows.length, mult=1+(chain-1)*.5; 
            st.score+=Math.round(base*mult); st.details.clearedLines+=rows.length; total+=rows.length; st.details.maxChain=Math.max(st.details.maxChain,chain); st.details.maxClear=Math.max(st.details.maxClear,rows.length); 
            await delay(210); if(!turkeyIsActive()) return total; 
            gravity(); draw(); await delay(120); if(!turkeyIsActive()) return total; 
            rows=fullRows(); 
        }
        if(countCombo){ if(total){ st.combo++; st.details.noClearStreak=0; if(st.combo>=2){ st.score+=50*(st.combo-1); showCombo(st.combo); } } else { st.combo=0; st.details.noClearStreak++; } st.details.maxCombo=Math.max(st.details.maxCombo,st.combo); }
        return total; 
    }

    function addGeneratedRow(row){ const bs=rowBlocks(row); const hasOne=bs.some(b=>b.len===1), occ=bs.reduce((a,b)=>a+b.len,0); st.noOneRows=hasOne?0:(st.noOneRows||0)+1; st.fourRows=bs.some(b=>b.len===4)?((st.fourRows||0)+1):0; st.blocks.push(...bs); }
    function addRow(){ st.blocks.forEach(b=>b.row--); const needOne=st.noOneRows>=4 || highest()<=1; const bs=rowBlocks(9,{needOne}); const hasOne=bs.some(b=>b.len===1), occ=bs.reduce((a,b)=>a+b.len,0); st.noOneRows=hasOne?0:(st.noOneRows||0)+1; st.fourRows=bs.some(b=>b.len===4)?((st.fourRows||0)+1):0; st.blocks.push(...bs); if(st.blocks.some(b=>b.row<0)){ gameOver(); return; } }

    function normalizeStartBoard(){ gravity(); if(!st.blocks.length) for(let r=7;r<10;r++) addGeneratedRow(r); }
    function refillToThreeRows(){ gravity(); const rows=Array.from(new Set(st.blocks.map(b=>b.row))).sort((a,b)=>a-b); const keepRows=rows.slice(-1); if(keepRows.length){ st.blocks=st.blocks.filter(b=>b.row===keepRows[0]).map(b=>Object.assign(b,{row:7})); for(let r=8;r<10;r++) addGeneratedRow(r); } else { st.blocks=[]; for(let r=7;r<10;r++) addGeneratedRow(r); } }

    async function refillIfAlmostClear(){ if(over) return false; gravity(); if(occupiedRows()>1) return false; st.score+=300; st.details.amazingClear=true; st.details.clearAllCount=(st.details.clearAllCount||0)+1; showCombo('竟然全部消除 +300'); for(let attempt=0;attempt<3&&!over&&occupiedRows()<=1;attempt++){ refillToThreeRows(); draw(); await delay(360); if(!turkeyIsActive()) return true; await settle(false); if(!turkeyIsActive()) return true; gravity(); } if(!over&&occupiedRows()<=1){ refillToThreeRows(); draw(); } return true; }

    async function afterMove(wasTop){ const cleared=await settle(true); if(!turkeyIsActive()) return; if(wasTop&&cleared>=2&&!over) st.details.clutch=true; const refilled=cleared ? await refillIfAlmostClear() : false; if(!turkeyIsActive()) return; if(!refilled){ addRow(); if(!over){ await animateTurkeyRowPush(); if(!turkeyIsActive()) return; await settle(false); if(!turkeyIsActive()) return; await refillIfAlmostClear(); if(!turkeyIsActive()) return; } } draw(); save(); }
    
    function gameOver(){ over=true; showGameOver('turkey','游戏结束','本局分数：'+st.score+'分，消除'+st.details.clearedLines+'行',{outcome:'score',score:st.score},{details:Object.assign({},st.details,{score:st.score,moves:st.moves})}); if(window.saveMinigameScore) window.saveMinigameScore('turkey', st.score); save(); }

    function draw(){ 
        const board=turkeyBoard; if(!board?.isConnected) return; 
        const cell=currentCellSize; 
        const high=highest(), filled=high>=H?0:H-high, dangerClass=high<=0?'critical':high<=1?'danger':high<=3?'warn':'safe'; 
        qs('#tk-danger').className='wb-turkey-danger-bar '+dangerClass; 
        qs('#tk-danger').innerHTML = Array.from({length:10},(_,i)=>'<span class="'+(i<filled?'on':'')+'"></span>').join('');
        qs('#tk-danger-text').textContent=dangerClass==='safe'?'安全':dangerClass==='warn'?'注意':'危险'; 
        qs('#tk-hint').textContent=toolHint(); 
        [['#tk-score',st.score],['#tk-lines',st.details.clearedLines],['#tk-combo',st.combo||0],['#tk-moves',st.moves||0],['#tk-thunder',st.tools.thunder],['#tk-stardust',st.tools.stardust],['#tk-hammer',st.tools.hammer]].forEach(([a,b])=>{const el=qs(a);if(el)el.textContent=b;}); 
        qsa('.wb-turkey-tool',box).forEach(b=>{b.classList.toggle('active',selectedTool===b.dataset.tool); b.disabled=(st.tools[b.dataset.tool]||0)<=0;}); 
        renderTurkeyBlocks(cell); 
    }
    
    function renderTurkeyBlocks(cell){
      const live=new Set(st.blocks.map(block=>block.id));
      turkeyBlockElements.forEach((element,id)=>{ if(!live.has(id)){ element.remove(); turkeyBlockElements.delete(id); } });
      st.blocks.forEach(block=>{
        let element=turkeyBlockElements.get(block.id);
        if(!element){
          element=document.createElement('div');
          element.className='wb-turkey-block';
          element.dataset.id=block.id;
          const face=document.createElement('span');
          face.className='wb-turkey-face';
          element.appendChild(face);
          turkeyBlockElements.set(block.id,element);
          turkeyBoard.appendChild(element);
        }
        element.classList.toggle('dim',selectedTool==='hammer'&&block.len<=1);
        if(!drag||drag.id!==block.id) element.classList.remove('sel');
        element.style.setProperty('--c',block.color);
        element.style.left=(block.col*cell+2)+'px';
        element.style.top=(block.row*cell+2)+'px';
        element.style.width=(block.len*cell-4)+'px';
        element.style.height=(cell-4)+'px';
        const face=element.firstElementChild, text=faceFor(block);
        if(face&&face.textContent!==text) face.textContent=text;
      });
    }

    function finishTurkeyRowPush(){ if(turkeyPushFrame){ cancelAnimationFrame(turkeyPushFrame); turkeyPushFrame=0; } if(turkeyPushTimer){ clearTimeout(turkeyPushTimer); turkeyPushTimer=0; } qsa('.wb-turkey-block.row-push',turkeyBoard).forEach(el=>el.classList.remove('row-push','run')); const resolve=turkeyPushResolve; turkeyPushResolve=null; if(resolve) resolve(); }
    
    function animateTurkeyRowPush(){ finishTurkeyRowPush(); draw(); const blocks=qsa('.wb-turkey-block',turkeyBoard); if(!blocks.length) return Promise.resolve(); blocks.forEach(el=>el.classList.add('row-push')); void turkeyBoard.offsetHeight; return new Promise(resolve=>{ turkeyPushResolve=resolve; turkeyPushFrame=requestAnimationFrame(()=>{ turkeyPushFrame=0; if(!turkeyIsActive()||over){ finishTurkeyRowPush(); return; } blocks.forEach(el=>{ if(el.isConnected) el.classList.add('run'); }); turkeyPushTimer=setTimeout(finishTurkeyRowPush,240); }); }); }

    function startDrag(e, target){ if(busy||over||selectedTool) return; const b=st.blocks.find(x=>x.id===target.dataset.id); if(!b) return; e.preventDefault(); const cell=currentCellSize; drag={id:b.id,startX:e.clientX,startCol:b.col,col:b.col,cell}; target.classList.add('sel'); document.addEventListener('pointermove',moveDrag,{passive:false}); document.addEventListener('pointerup',endDrag,{once:true}); }
    function moveDrag(e){ if(!drag) return; e.preventDefault(); const b=st.blocks.find(x=>x.id===drag.id); if(!b) return; let col=drag.startCol+Math.round((e.clientX-drag.startX)/drag.cell); while(col<drag.col&&canAt(b,col)===false) col++; while(col>drag.col&&canAt(b,col)===false) col--; col=Math.max(0,Math.min(W-b.len,col)); drag.col=canAt(b,col)?col:drag.col; preview(b,drag.col,!canAt(b,col)); }
    async function endDrag(){ document.removeEventListener('pointermove',moveDrag); const d=drag; drag=null; qsa('.wb-turkey-preview').forEach(x=>x.remove()); const b=st.blocks.find(x=>x.id===d?.id); if(!b){draw();return;} if(d.col===b.col||!canAt(b,d.col)){ draw(); return; } busy=true; const wasTop=highest()===0; b.col=d.col; st.moves++; st.details.moves=st.moves; draw(); await delay(130); if(turkeyIsActive()) await afterMove(wasTop); busy=false; }

    function preview(b,col,bad){ const board=turkeyBoard; if(!board) return; qsa('.wb-turkey-preview',board).forEach(x=>x.remove()); const cell=currentCellSize; const el=document.createElement('div'); el.className='wb-turkey-preview'+(bad?' bad':''); el.style.left=(col*cell+2)+'px'; el.style.top=(b.row*cell+2)+'px'; el.style.width=(b.len*cell-4)+'px'; board.appendChild(el); }
    function flash(id){ const el=qs('.wb-turkey-block[data-id="'+id+'"]'); if(el){el.classList.add('bad'); setTimeout(()=>el.classList.remove('bad'),180);} }
    function drawClearing(blocks){ blocks.forEach(block=>turkeyBlockElements.get(block.id)?.classList.add('clear')); }
    function showCombo(n){ const board=qs('#tk-board'); if(!board) return; const el=document.createElement('div'); el.className='wb-turkey-combo'; el.textContent=typeof n==='number' ? 'COMBO ×'+n : String(n); board.appendChild(el); setTimeout(()=>el.remove(),850); }

    normalizeStartBoard();
    draw();
}
