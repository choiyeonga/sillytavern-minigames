// 像素鸟（flappybird）：逻辑来自原版 src/games/flappy-bird.js，只把宿主接口接到酒馆存档。
import { createHost } from '../lib/wb-host.js?v=2.4.17';
import { createFlappyBirdGame } from './flappy-bird.js?v=2.4.17';

export function init(container, savedState) {
    const host = createHost(container, 'flappybird', savedState);
    const api = host.api;
    const wrap = container && container.jquery ? container[0] : container;
    const box = wrap.querySelector('#wb-gamebox');

    let game = null;
    const env = {
        document,
        window,
        root: box,
        isPaused: () => false,
        isActive: () => !overFlag,
        save(state, force) {
            try { api.saveProgress('flappybird', state); } catch (e) { }
        },
        setScore(score) {
            try { api.setScore('flappybird', score); } catch (e) { }
        },
        speak() { },
        finish(title, text, payload) {
            overFlag = true;
            try { api.showGameOver('flappybird', title || '本局结束', text || '', null, payload || null); } catch (e) { }
        }
    };

    let overFlag = false;
    const rawDestroy = host.destroy;
    host.destroy = function () {
        overFlag = true;
        try { game && game.destroy && game.destroy(); } catch (e) { }
        game = null;
        rawDestroy();
    };

    game = createFlappyBirdGame(savedState || null, env);
    return host;
}