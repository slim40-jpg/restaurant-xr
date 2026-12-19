/**
 * @file    src/ui/table-card-style.mjs
 * @brief   Feuille de style de la fiche de table (préfixe `tcard-`).
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-19
 * @role    Séparée de table-card.mjs pour garder la fiche sous 200 lignes.
 */

/** Feuille de style locale, préfixée `tcard-` pour éviter toute collision. */
export const STYLE_TEXT = `
.tcard { position: fixed; top: 50%; right: 18px; transform: translateY(-50%); z-index: 200;
  width: min(360px, 34vw); max-height: 70vh; display: flex; flex-direction: column; box-sizing: border-box;
  border: 1px solid rgba(176, 140, 87, 0.55); border-radius: 14px; background: #0d0d16; color: #e8e8f0;
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55); overflow: hidden; }
.tcard[hidden] { display: none; } .tcard-close:hover { background: rgba(176, 140, 87, 0.14); }
.tcard-head { display: flex; align-items: flex-start; gap: 10px; padding: 14px 16px 10px;
  border-bottom: 1px solid rgba(176, 140, 87, 0.28); }
.tcard-title { margin: 0; font-size: 15px; letter-spacing: 0.02em; color: #f3e7d3; }
.tcard-close { margin-left: auto; width: 28px; height: 28px; border: 1px solid rgba(176, 140, 87, 0.5); border-radius: 8px; background: transparent; color: #b08c57; font-size: 16px; line-height: 1; cursor: pointer; }
.tcard-body { padding: 12px 16px; overflow-y: auto; }
.tcard-facts { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0 0 14px; }
.tcard-facts dt { color: #9a9ab0; font-size: 12px; } .tcard-facts dd { margin: 0; }
.tcard-status { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.tcard-dot { width: 8px; height: 8px; border-radius: 50%; } .tcard-course + .tcard-course { margin-top: 12px; }
.tcard-course-title { margin: 0 0 6px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #b08c57; }
.tcard-items { list-style: none; margin: 0; padding: 0; }
.tcard-item { display: grid; grid-template-columns: 1fr auto; grid-template-areas: "name price" "desc desc";
  gap: 1px 10px; padding: 6px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.tcard-item:last-child { border-bottom: 0; } .tcard-item-name { grid-area: name; color: #f0f0f6; }
.tcard-item-price { grid-area: price; color: #d8bd8f; white-space: nowrap; } .tcard-item-desc { grid-area: desc; color: #8e8ea6; font-size: 11.5px; }
.tcard-item-tag { margin-left: 6px; padding: 0 5px; border-radius: 999px; background: rgba(176, 140, 87, 0.16);
  color: #cbb489; font-size: 10px; text-transform: uppercase; }
.tcard-foot { display: grid; gap: 8px; padding: 12px 16px 14px; border-top: 1px solid rgba(176, 140, 87, 0.28); }
.tcard-try { width: 100%; padding: 9px 12px; border: 1px solid #b08c57; border-radius: 10px; background: transparent;
  color: #f0dcb4; font: 600 13px system-ui, sans-serif; cursor: pointer; } .tcard-try:hover { background: rgba(176, 140, 87, 0.14); }
.tcard-reserve { width: 100%; padding: 10px 12px; border: 0; border-radius: 10px; background: #b08c57;
  color: #1a1206; font: 600 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer; }
.tcard-when { margin: 0; color: #d8bd8f; font-size: 12px; text-align: center; } .tcard-when:empty { display: none; }
.tcard-reserve:hover:not(:disabled) { background: #c39d63; } .tcard-reserve:disabled {
  background: #2a2a3a; color: #7c7c92; cursor: not-allowed; }
.tcard-close:focus-visible, .tcard-reserve:focus-visible { outline: 2px solid #e6c88f; outline-offset: 2px; }
`;
