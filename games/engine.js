export const qs = (s, root = document) => root.querySelector(s);
export const qsa = (s, root = document) => Array.from(root.querySelectorAll(s));
export const esc = s => String(s == null ? '' : s).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
export const safeObject = v => (!!v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
export const safeArray = v => Array.isArray(v) ? v : [];
export const shuffleArray = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const delay = ms => new Promise(r => setTimeout(r, ms));
export const showGameOver = (game, title, text, extra, data) => {
    if (data && data.score !== undefined && window.saveMinigameScore) window.saveMinigameScore(game, data.score);
    alert(`${title}\n${text}`);
};
export const toast = text => console.log(text);
export const speak = () => {}; 
export const setScore = () => {};
export const saveProgress = () => {};
export const currentGameDurationMs = () => 0;
export function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(Math.max(0, Math.min(255, (n>>16) + 255*amt)));
    const g = Math.round(Math.max(0, Math.min(255, ((n>>8)&255) + 255*amt)));
    const b = Math.round(Math.max(0, Math.min(255, (n&255) + 255*amt)));
    return `rgb(${r},${g},${b})`;
}
