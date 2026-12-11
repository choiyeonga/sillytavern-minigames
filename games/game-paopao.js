import { qs, qsa, delay, showGameOver, toast, speak, setScore, saveProgress, shuffleArray } from './engine.js';

export function init(container, savedState) {
    container.empty();
    const box = container[0];

    const styleId = 'game-paopao-css';
    if (!$('#' + styleId).length) {
        const css = `
        .wb-paopao-shell { position:relative; width:100%; height:100%; min-height:0; display:grid; place-items:center; touch-action:none; overflow:hidden; }
        .wb-paopao-canvas { display:block; border:0; background:transparent; touch-action:none; user-select:none; box-sizing:border-box; border-radius:12px; box-shadow:0 12px 30px rgba(87,128,150,.18); }
        .wb-paopao-bomb { position:absolute; left:12px; bottom:12px; min-width:54px; height:34px; padding:0 10px; border-radius:999px; z-index:5; background:var(--bg-card); color:var(--text-main); border:2px solid var(--border); font-weight:bold; }
        .wb-paopao-swap { position:absolute; width:28px; height:28px; padding:0; border-radius:999px; border:1px solid rgba(51,78,92,.38); background:transparent; box-shadow:none; color:rgba(51,78,92,.72); font-size:22px; line-height:1; z-index:5; cursor:pointer; }
        `;
        $('<style>').attr('id', styleId).html(css).appendTo('head');
    }

    box.innerHTML = '<div class="wb-paopao-shell"><canvas class="wb-paopao-canvas" id="wb-paopao-canvas"></canvas><button type="button" class="wb-paopao-bomb" id="wb-paopao-bomb" title="炸弹">💣 <span id="wb-paopao-bombs">5</span></button><button type="button" class="wb-paopao-swap" id="wb-paopao-swap" title="切换">⇄</button></div>';
    
    const c = qs('#wb-paopao-canvas'), ctx = c.getContext('2d');
    const colors = ['red','yellow','blue','green','purple','orange'];
    const palette = { red:'#f28b94', yellow:'#f3d878', blue:'#8fc7ee', green:'#96d7a7', purple:'#b9a4e8', orange:'#efb37e', bomb:'#6f7f91' };
    const N = 12, ROWS_INIT = 7, VISIBLE_ROWS = 16;

    let W = 360, H = 560, D = 32, R = 16, rowH = 27.7, lineY = 470, boardPad = 9, launch = { x:180, y:520 };
    let bubbles = [], falling = [], popping = [];
    let score = 0, shots = 0, pushes = 0, shotsSincePush = 0, bombs = 5, current = '', next = '', armedBomb = false;
    let flying = null, aiming = false, resolving = false, aimAngle = 0, over = false, raf = 0, aimRaf = 0, lastT = 0, finishTurnTimer = null, pendingTurnFinish = null;
    let seen = Object.assign({ aim:false, dangerTick:0, scoreMilestone:Math.floor(score/1000) }, savedState?.seen || {});
    let details = Object.assign({ shots:0, pushes:0, cleared:0, dropTotal:0, dangerCount:0, bombUsed:0, bombBad:false, highStreak:0, maxHighStreak:0, amazingClear:false, clearAllCount:0 }, savedState?.details || {});

    const cap = row => N;
    const key = (r,col) => r + ':' + col;
    const byKey = () => { const m = new Map(); bubbles.forEach(b => { if (!b.dead) m.set(key(b.r,b.c), b); }); return m; };
    const valid = (r,col) => r >= 0 && col >= 0 && col < cap(r
