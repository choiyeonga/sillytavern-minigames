export function init(container, savedState) {
    container.empty();

    const styleId = 'game-popstar-pure';
    if (!$('#' + styleId).length) {
        const css = `
        .popstar-wrapper { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 460px; height: 100%; padding: 10px; box-sizing: border-box; font-family: sans-serif; user-select: none; position: relative; }
        .popstar-top { display: flex; justify-content: space-between; width: 100%; gap: 5px; margin-bottom: 10px; flex-wrap: wrap; }
        .popstar-stat { background: var(--bg-card, #313244); padding: 6px 8px; border-radius: 6px; font-size: 13px; color: var(--text-main, #cdd6f4); font-weight: bold; flex: 1; text-align: center; }
        .popstar-stat.target-met { color: #a6e3a1; border: 1px solid #a6e3a1; }
        .popstar-stage { position: relative; width: 100%; flex: 1; display: flex; justify-content: center; align-items: center; overflow: hidden; }
        .popstar-board { position: relative; width: 100%; max-width: min(100%, 460px); aspect-ratio: 1/1; background: transparent; border-radius: 8px; box-shadow: inset 0 4px 15px rgba(0,0,0,0.2); }
        .popstar-cell { position: absolute; width: 10%; height: 10%; display: flex; justify-content: center; align-items: center; transition: top 0.3s cubic-bezier(0.5, 0, 0.5, 1), left 0.3s cubic-bezier(0.5, 0, 0.5, 1), transform 0.2s, opacity 0.2s; cursor: pointer; z-index: 1; border: none; background: transparent; padding: 0; }
        .popstar-cell.removing
