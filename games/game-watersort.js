// 倒瓶子（watersort）：逻辑来自原版 src/games/water-sort.js，只把宿主接口接到酒馆存档。
import { createHost } from '../lib/wb-host.js?v=2.4.15';
import { createWaterSortGame } from './water-sort.js?v=2.4.15';

export function init(container, savedState) {
    const host = createHost(container, 'watersort', savedState);
    const api = host.api;
    const wrap = container && container.jquery ? container[0] : container;
    const box = wrap.querySelector('#wb-gamebox');

    let game = null;
    const env = {
        document,
        window,
        root: box,
        props: { has: () => false, pending: () => false },
        isPaused: () => false,
        save(state, force) {
            try { api.saveProgress('watersort', state); } catch (e) { }
        },
        setScore(score) {
            try { api.setScore('watersort', score); } catch (e) { }
        },
        speak() { },
        toast(msg) {
            try { api.toast(msg); } catch (e) { }
        },
        confirm(title, text, onOk) { if (typeof onOk === 'function') onOk(); },
        finish(title, text, payload) {
            try { api.showGameOver('watersort', title || '本局结算', text || '', null, payload || null); } catch (e) { }
        }
    };

    const rawDestroy = host.destroy;
    host.destroy = function () {
        try { game && game.destroy && game.destroy(); } catch (e) { }
        game = null;
        rawDestroy();
    };

    game = createWaterSortGame(savedState || null, env);
    return host;
}