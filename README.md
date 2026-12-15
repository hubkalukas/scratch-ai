# ScratchAI

Webová aplikace pro GitHub Pages, která z textového promptu generuje funkční projekty pro **Scratch 3.0** (`.sb3`), zobrazí jejich bloky v přehledném náhledu a přes doplněk prohlížeče Chrome je dokáže vložit přímo do již otevřeného okna `scratch.mit.edu/projects/editor` nebo `turbowarp.org/editor`.

## Funkce
- **Generování z promptu (Gemini API):** Uživatel si v prohlížeči vloží vlastní API klíč z Google AI Studio (klíč se ukládá pouze do lokálního `localStorage`, nikdy není v kódu ani na serveru).
- **4 okamžitě použitelné šablony bez API klíče:** Chytání jablek, Skákající kočka, Barevná spirála perem, Vesmírný kvíz.
- **Vlastní kompilátor `.sb3`:** Vytváří platný archiv Scratch 3.0 (`project.json` + vektorové SVG kostýmy s MD5 hashi) přímo v prohlížeči bez externích knihoven.
- **Přímé odeslání do otevřeného okna Scratche:** Součástí repozitáře je otevřený Manifest V3 doplněk ve složce `extension/` (ke stažení i jako `scratch-ai-bridge.zip` přímo z webu).

## Jak propojit s otevřeným oknem Scratche
1. Stáhni `scratch-ai-bridge.zip` ze stránky (nebo použij složku `extension/`).
2. V Chrome otevři `chrome://extensions`, zapni **Režim pro vývojáře** a klikni na **Načíst rozbalené**.
3. Otevři v jedné záložce [Scratch Editor](https://scratch.mit.edu/projects/editor/) (nebo [TurboWarp](https://turbowarp.org/editor)) a v druhé tento web.
4. Klikni na **Poslat do otevřeného Scratche** — doplněk přepne na otevřenou záložku Scratche a nahraje vygenerovaný projekt přímo do editoru.

## Licence
MIT (viz `LICENSE`).
