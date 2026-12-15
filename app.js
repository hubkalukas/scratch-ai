// ScratchAI Studio - Main UI, Gemini API generator, Visual Block Renderer & Chrome Extension Bridge

(function () {
  'use strict';

  const STORAGE_KEY = 'scratch_ai_gemini_key';
  const STORAGE_MODEL = 'scratch_ai_gemini_model';
  const STORAGE_NOTICE = 'scratch_ai_notice_ok';

  // DOM references
  const apiKeyInput = document.getElementById('apiKeyInput');
  const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
  const toggleApiPanelBtn = document.getElementById('toggleApiPanelBtn');
  const apiPanel = document.getElementById('apiPanel');
  const apiKeyState = document.getElementById('apiKeyState');
  const modelSelect = document.getElementById('modelSelect');
  const promptInput = document.getElementById('promptInput');
  const generateBtn = document.getElementById('generateBtn');
  const messageBox = document.getElementById('messageBox');
  const templatesGrid = document.getElementById('templatesGrid');

  const projectTitleEl = document.getElementById('projectTitle');
  const projectStatsEl = document.getElementById('projectStats');
  const sendToScratchBtn = document.getElementById('sendToScratchBtn');
  const downloadSb3Btn = document.getElementById('downloadSb3Btn');
  const spriteTabsEl = document.getElementById('spriteTabs');
  const viewBlocksBtn = document.getElementById('viewBlocksBtn');
  const viewJsonBtn = document.getElementById('viewJsonBtn');
  const blocksViewport = document.getElementById('blocksViewport');
  const jsonViewport = document.getElementById('jsonViewport');

  const bridgeStatus = document.getElementById('bridgeStatus');
  const bridgeStatusText = document.getElementById('bridgeStatusText');
  const checkBridgeBtn = document.getElementById('checkBridgeBtn');
  const storageNotice = document.getElementById('storageNotice');
  const dismissNoticeBtn = document.getElementById('dismissNoticeBtn');

  // App state
  let currentSpec = null;
  let currentCompiled = null;
  let activeSpriteIdx = 0;
  let activeView = 'blocks';
  let bridgeInfo = { connected: false, scratchTab: null };

  // --- Helpers ---
  function showMessage(text, kind) {
    messageBox.textContent = text;
    messageBox.className = 'message-box is-' + (kind || 'info');
    messageBox.hidden = false;
  }

  function clearMessage() {
    messageBox.hidden = true;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateApiKeyState() {
    const key = localStorage.getItem(STORAGE_KEY) || '';
    if (key.trim()) {
      apiKeyState.textContent = 'Gemini API klíč je uložen lokálně';
      apiKeyState.classList.add('has-key');
      toggleApiPanelBtn.textContent = 'Upravit API klíč';
    } else {
      apiKeyState.textContent = 'Bez API klíče fungují šablony níže';
      apiKeyState.classList.remove('has-key');
      toggleApiPanelBtn.textContent = 'Nastavit Gemini API klíč';
    }
  }

  // --- Chrome Extension Bridge ---
  function updateBridgeUI() {
    bridgeStatus.classList.remove('is-ready', 'is-no-tab', 'is-disconnected');
    if (!bridgeInfo.connected) {
      bridgeStatus.classList.add('is-disconnected');
      bridgeStatusText.textContent = 'Rozšíření nepřipojeno';
    } else if (bridgeInfo.scratchTab) {
      bridgeStatus.classList.add('is-ready');
      const shortTitle = (bridgeInfo.scratchTab.title || 'Scratch').slice(0, 26);
      bridgeStatusText.textContent = 'Připojeno: ' + shortTitle;
    } else {
      bridgeStatus.classList.add('is-no-tab');
      bridgeStatusText.textContent = 'Doplněk aktivní, otevři Scratch';
    }
  }

  function pingBridge() {
    window.postMessage({ source: 'SCRATCH_AI_PAGE', type: 'PING' }, '*');
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'SCRATCH_AI_EXT') {
      return;
    }
    const msg = event.data;
    if (msg.type === 'PONG') {
      bridgeInfo.connected = true;
      bridgeInfo.scratchTab = msg.scratchTab || null;
      updateBridgeUI();
    } else if (msg.type === 'INJECT_RESULT') {
      sendToScratchBtn.disabled = false;
      sendToScratchBtn.textContent = 'Poslat do otevřeného Scratche';
      if (msg.ok) {
        showMessage('Projekt byl úspěšně nahrán do otevřeného okna Scratche (' + (msg.method || 'VM') + ').', 'ok');
      } else {
        showMessage('Nepodařilo se vložit do Scratche: ' + (msg.error || 'otevři záložku scratch.mit.edu/projects/editor'), 'error');
      }
    }
  });

  // --- Visual Scratch Block Renderer ---
  function formatKeyCs(k) {
    const map = {
      'space': 'mezerník',
      'up arrow': 'šipka nahoru',
      'down arrow': 'šipka dolů',
      'left arrow': 'šipka vlevo',
      'right arrow': 'šipka vpravo',
      'any': 'libovolná'
    };
    return map[String(k || '').toLowerCase()] || k || 'mezerník';
  }

  function renderExpr(expr) {
    if (expr === null || expr === undefined) return '<span class="sb-arg">0</span>';
    if (typeof expr === 'number' || typeof expr === 'string') {
      return '<span class="sb-arg">' + escapeHtml(expr) + '</span>';
    }
    const op = String(expr.op || '').toLowerCase();
    switch (op) {
      case 'var': case 'variable':
        return '<span class="sb-arg sb-arg-var">' + escapeHtml(expr.name || 'skóre') + '</span>';
      case 'arg': case 'param':
        return '<span class="sb-arg sb-arg-custom">' + escapeHtml(expr.name || 'param') + '</span>';
      case 'x': case 'x_position':
        return '<span class="sb-arg">souřadnice x</span>';
      case 'y': case 'y_position':
        return '<span class="sb-arg">souřadnice y</span>';
      case 'direction':
        return '<span class="sb-arg">směr</span>';
      case 'answer':
        return '<span class="sb-arg sb-arg-sensing">odpověď</span>';
      case 'mouse_x':
        return '<span class="sb-arg sb-arg-sensing">myš x</span>';
      case 'mouse_y':
        return '<span class="sb-arg sb-arg-sensing">myš y</span>';
      case 'mouse_down':
        return '<span class="sb-arg sb-arg-sensing">stisknuto tlačítko myši?</span>';
      case 'timer':
        return '<span class="sb-arg sb-arg-sensing">stopky</span>';
      case 'key_pressed':
        return '<span class="sb-arg sb-arg-sensing">klávesa ' + escapeHtml(formatKeyCs(expr.key)) + ' stisknuta?</span>';
      case 'touching':
        return '<span class="sb-arg sb-arg-sensing">dotýká se ' + escapeHtml(expr.target || 'okraj') + '?</span>';
      case 'distance_to':
        return '<span class="sb-arg sb-arg-sensing">vzdálenost k ' + escapeHtml(expr.target || 'myš') + '</span>';
      case 'random':
        return '<span class="sb-arg sb-arg-op">náhodné číslo od ' + renderExpr(expr.from) + ' do ' + renderExpr(expr.to) + '</span>';
      case 'add': case '+':
        return '<span class="sb-arg sb-arg-op">' + renderExpr(expr.a) + ' + ' + renderExpr(expr.b) + '</span>';
      case 'sub': case 'subtract': case '-':
        return '<span class="sb-arg sb-arg-op">' + renderExpr(expr.a) + ' - ' + renderExpr(expr.b) + '</span>';
      case 'mul': case 'multiply': case '*':
        return '<span class="sb-arg sb-arg-op">' + renderExpr(expr.a) + ' * ' + renderExpr(expr.b) + '</span>';
      case 'div': case 'divide': case '/':
        return '<span class="sb-arg sb-arg-op">' + renderExpr(expr.a) + ' / ' + renderExpr(expr.b) + '</span>';
      case 'gt': case '>':
        return '<span class="sb-arg sb-arg-bool">' + renderExpr(expr.a) + ' &gt; ' + renderExpr(expr.b) + '</span>';
      case 'lt': case '<':
        return '<span class="sb-arg sb-arg-bool">' + renderExpr(expr.a) + ' &lt; ' + renderExpr(expr.b) + '</span>';
      case 'eq': case 'equals': case '=': case '==':
        return '<span class="sb-arg sb-arg-bool">' + renderExpr(expr.a) + ' = ' + renderExpr(expr.b) + '</span>';
      case 'and':
        return '<span class="sb-arg sb-arg-bool">' + renderExpr(expr.a) + ' a zároveň ' + renderExpr(expr.b) + '</span>';
      case 'or':
        return '<span class="sb-arg sb-arg-bool">' + renderExpr(expr.a) + ' nebo ' + renderExpr(expr.b) + '</span>';
      case 'not':
        return '<span class="sb-arg sb-arg-bool">neplatí ' + renderExpr(expr.a || expr.value) + '</span>';
      case 'join':
        return '<span class="sb-arg sb-arg-op">spoj ' + renderExpr(expr.a) + ' a ' + renderExpr(expr.b) + '</span>';
      default:
        return '<span class="sb-arg">' + escapeHtml(op) + '</span>';
    }
  }

  function renderStatement(stmt) {
    if (!stmt || typeof stmt !== 'object') return '';
    const op = String(stmt.op || '').toLowerCase();

    const simple = (cat, html) => '<div class="sb-block sb-cat-' + cat + '">' + html + '</div>';
    const cBlock = (cat, headHtml, bodyList, elseList) => {
      let out = '<div class="sb-c-wrap sb-cat-' + cat + '" style="background:none;border:none;">';
      out += '<div class="sb-block sb-c-head sb-cat-' + cat + '">' + headHtml + '</div>';
      out += '<div class="sb-c-body">' + (bodyList || []).map(renderStatement).join('') + '</div>';
      if (elseList) {
        out += '<div class="sb-block sb-c-mid sb-cat-' + cat + '">jinak</div>';
        out += '<div class="sb-c-body">' + elseList.map(renderStatement).join('') + '</div>';
      }
      out += '<div class="sb-block sb-c-foot sb-cat-' + cat + '"></div></div>';
      return out;
    };

    switch (op) {
      case 'move': return simple('motion', 'dopředu o ' + renderExpr(stmt.steps ?? 10) + ' kroků');
      case 'turn_right': return simple('motion', 'otoč se doprava o ' + renderExpr(stmt.degrees ?? 15) + '°');
      case 'turn_left': return simple('motion', 'otoč se doleva o ' + renderExpr(stmt.degrees ?? 15) + '°');
      case 'goto_xy': return simple('motion', 'skoč na x: ' + renderExpr(stmt.x ?? 0) + ' y: ' + renderExpr(stmt.y ?? 0));
      case 'goto': return simple('motion', 'skoč na ' + renderExpr(stmt.target || 'náhodná pozice'));
      case 'glide_xy': return simple('motion', 'klouzej ' + renderExpr(stmt.secs ?? 1) + ' s na x: ' + renderExpr(stmt.x ?? 0) + ' y: ' + renderExpr(stmt.y ?? 0));
      case 'point_direction': return simple('motion', 'nastav směr ' + renderExpr(stmt.direction ?? 90));
      case 'point_towards': return simple('motion', 'namiř směrem k ' + renderExpr(stmt.target || 'myš'));
      case 'change_x': return simple('motion', 'změň x o ' + renderExpr(stmt.dx ?? 10));
      case 'set_x': return simple('motion', 'nastav x na ' + renderExpr(stmt.x ?? 0));
      case 'change_y': return simple('motion', 'změň y o ' + renderExpr(stmt.dy ?? 10));
      case 'set_y': return simple('motion', 'nastav y na ' + renderExpr(stmt.y ?? 0));
      case 'if_on_edge_bounce': return simple('motion', 'když narazíš na okraj, odraz se');
      case 'set_rotation_style': return simple('motion', 'styl otáčení ' + renderExpr(stmt.style || 'left-right'));

      case 'say_for': return simple('looks', 'bublina ' + renderExpr(stmt.message) + ' po ' + renderExpr(stmt.secs ?? 2) + ' s');
      case 'say': return simple('looks', 'bublina ' + renderExpr(stmt.message));
      case 'think_for': return simple('looks', 'mysli si ' + renderExpr(stmt.message) + ' po ' + renderExpr(stmt.secs ?? 2) + ' s');
      case 'show': return simple('looks', 'ukaž se');
      case 'hide': return simple('looks', 'skryj se');
      case 'set_size': return simple('looks', 'nastav velikost na ' + renderExpr(stmt.size ?? 100) + ' %');
      case 'change_size': return simple('looks', 'změň velikost o ' + renderExpr(stmt.change ?? 10));
      case 'change_effect': return simple('looks', 'změň efekt ' + escapeHtml(stmt.effect || 'COLOR') + ' o ' + renderExpr(stmt.change ?? 25));
      case 'clear_effects': return simple('looks', 'zruš grafické efekty');

      case 'wait': return simple('control', 'čekej ' + renderExpr(stmt.secs ?? 1) + ' s');
      case 'repeat': return cBlock('control', 'opakuj ' + renderExpr(stmt.times ?? 10) + 'krát', stmt.body || stmt.do);
      case 'forever': return cBlock('control', 'opakuj stále', stmt.body || stmt.do);
      case 'if': return cBlock('control', 'když ' + renderExpr(stmt.condition) + ' tak', stmt.body || stmt.then);
      case 'if_else': return cBlock('control', 'když ' + renderExpr(stmt.condition) + ' tak', stmt.body || stmt.then, stmt.else || stmt.elseBody || []);
      case 'wait_until': return simple('control', 'čekej dokud nenastane ' + renderExpr(stmt.condition));
      case 'repeat_until': return cBlock('control', 'opakuj dokud nenastane ' + renderExpr(stmt.condition), stmt.body || stmt.do);
      case 'stop': return simple('control', 'zastav ' + renderExpr(stmt.option || 'all'));
      case 'create_clone': return simple('control', 'naklonuj ' + renderExpr(stmt.target || 'sebe'));
      case 'delete_clone': return simple('control', 'zruš tento klon');

      case 'broadcast': return simple('events', 'vyšli zprávu ' + renderExpr(stmt.message || 'zpráva1'));
      case 'broadcast_wait': return simple('events', 'vyšli zprávu ' + renderExpr(stmt.message || 'zpráva1') + ' a čekej');

      case 'ask': return simple('sensing', 'zeptej se ' + renderExpr(stmt.question) + ' a čekej');
      case 'reset_timer': return simple('sensing', 'vynuluj stopky');

      case 'set_var': return simple('variables', 'nastav ' + renderExpr({ op: 'var', name: stmt.name }) + ' na ' + renderExpr(stmt.value ?? 0));
      case 'change_var': return simple('variables', 'změň ' + renderExpr({ op: 'var', name: stmt.name }) + ' o ' + renderExpr(stmt.by ?? stmt.value ?? 1));

      case 'pen_clear': return simple('pen', 'smaž plátno');
      case 'pen_down': return simple('pen', 'pero dolů');
      case 'pen_up': return simple('pen', 'pero nahoru');
      case 'pen_color': return simple('pen', 'nastav barvu pera na ' + renderExpr(stmt.color || '#2563EB'));
      case 'pen_change_color': return simple('pen', 'změň barvu pera o ' + renderExpr(stmt.by ?? 10));
      case 'pen_size': return simple('pen', 'nastav tloušťku pera na ' + renderExpr(stmt.size ?? 3));

      case 'call':
      case 'call_custom': {
        const args = Array.isArray(stmt.args)
          ? stmt.args
          : (stmt.args && typeof stmt.args === 'object' ? Object.values(stmt.args) : []);
        const argHtml = args.map(a => ' ' + renderExpr(a)).join('');
        return simple('custom', escapeHtml(stmt.name || 'můj blok') + argHtml);
      }

      default: return simple('control', escapeHtml(op));
    }
  }

  function renderHat(script) {
    const ev = String(script.event || 'flag').toLowerCase();
    if (ev === 'key' || ev === 'when_key') {
      return '<div class="sb-block sb-hat sb-cat-events">po stisku klávesy ' + renderExpr(formatKeyCs(script.key)) + '</div>';
    }
    if (ev === 'clicked' || ev === 'sprite_clicked') {
      return '<div class="sb-block sb-hat sb-cat-events">po kliknutí na postavu</div>';
    }
    if (ev === 'broadcast' || ev === 'receive') {
      return '<div class="sb-block sb-hat sb-cat-events">po obdržení zprávy ' + renderExpr(script.message || 'zpráva1') + '</div>';
    }
    if (ev === 'clone' || ev === 'start_as_clone') {
      return '<div class="sb-block sb-hat sb-cat-control">když startuje klon</div>';
    }
    if (ev === 'define' || ev === 'custom' || ev === 'custom_block' || ev === 'procedure') {
      const pList = Array.isArray(script.params) ? script.params : [];
      const pHtml = pList.map(p => {
        const pName = typeof p === 'string' ? p : (p.name || 'param');
        return ' <span class="sb-arg sb-arg-custom">' + escapeHtml(pName) + '</span>';
      }).join('');
      return '<div class="sb-block sb-hat sb-cat-custom">definuj <strong>' + escapeHtml(script.name || 'můj blok') + '</strong>' + pHtml + '</div>';
    }
    return '<div class="sb-block sb-hat sb-cat-events">po kliknutí na zelenou vlajku</div>';
  }

  function renderCurrentProject() {
    if (!currentSpec || !currentCompiled) return;
    const stats = currentCompiled.stats;
    projectTitleEl.textContent = currentSpec.title || 'Nový Scratch projekt';
    const bPart = stats.broadcasts > 0 ? ', ' + stats.broadcasts + (stats.broadcasts === 1 ? ' zpráva' : ' zpráv') : '';
    projectStatsEl.textContent =
      stats.sprites + (stats.sprites === 1 ? ' postava' : (stats.sprites < 5 ? ' postavy' : ' postav')) + ', ' +
      stats.variables + (stats.variables === 1 ? ' proměnná' : ' proměnných') + bPart + ', ' +
      stats.blocks + ' bloků (' + Math.max(1, Math.round(stats.bytes / 1024)) + ' KB)';

    const sprites = currentSpec.sprites || [];
    if (activeSpriteIdx >= sprites.length) activeSpriteIdx = 0;

    spriteTabsEl.innerHTML = '';
    sprites.forEach((sp, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-btn' + (idx === activeSpriteIdx ? ' is-active' : '');
      btn.textContent = sp.name || ('Postava ' + (idx + 1));
      btn.addEventListener('click', () => {
        activeSpriteIdx = idx;
        renderCurrentProject();
      });
      spriteTabsEl.appendChild(btn);
    });

    if (activeView === 'json') {
      blocksViewport.hidden = true;
      jsonViewport.hidden = false;
      jsonViewport.textContent = JSON.stringify(currentSpec, null, 2);
    } else {
      jsonViewport.hidden = true;
      blocksViewport.hidden = false;
      const sprite = sprites[activeSpriteIdx];
      if (!sprite || !Array.isArray(sprite.scripts) || sprite.scripts.length === 0) {
        blocksViewport.innerHTML = '<p style="color:#5C5952;margin:0;">Tato postava zatím nemá žádné skripty.</p>';
      } else {
        blocksViewport.innerHTML = sprite.scripts.map((sc) => {
          return '<div class="script-column">' +
            renderHat(sc) +
            (sc.blocks || []).map(renderStatement).join('') +
            '</div>';
        }).join('');
      }
    }
  }

  function loadSpec(spec) {
    currentSpec = spec;
    currentCompiled = window.ScratchBuilder.compileProject(spec);
    activeSpriteIdx = 0;
    renderCurrentProject();
  }

  // --- Gemini API Generator ---
  const SYSTEM_INSTRUCTION = `Jsi expert na programování v Scratch 3.0. Podle uživatelského zadání vrať POUZE platný JSON objekt (bez markdownu, bez vysvětlení), který popisuje kompletní, funkční Scratch projekt.

Povolená struktura JSON:
{
  "title": "Krátký název projektu",
  "backdrop": "plain" | "meadow" | "space" | "chalkboard",
  "variables": [ { "name": "skóre", "value": 0, "visible": true } ],
  "sprites": [
    {
      "name": "Kočka",
      "costume": "cat" | "apple" | "star" | "rocket" | "ball" | "paddle" | "pencil" | "obstacle" | "coin" | "ghost" | "laser" | "heart" | "dog" | "fish",
      "x": 0,
      "y": 0,
      "size": 85,
      "rotationStyle": "all around" | "left-right" | "don't rotate",
      "scripts": [
        {
          "event": "flag" | "key" | "clicked" | "broadcast" | "clone" | "define",
          "key": "space" | "up arrow" | "down arrow" | "left arrow" | "right arrow",
          "message": "nazev_zpravy",
          "name": "nazev_vlastniho_bloku (jen pro event=define)",
          "params": [ { "name": "vyska", "type": "string" | "boolean" } ],
          "warp": false,
          "blocks": [ ... ]
        }
      ]
    }
  ]
}

Povolené příkazy v "blocks":
- Pohyb: { "op": "move", "steps": 10 }, { "op": "turn_right", "degrees": 15 }, { "op": "turn_left", "degrees": 15 }, { "op": "goto_xy", "x": 0, "y": 0 }, { "op": "goto", "target": "random"|"mouse"|"JmenoPostavy" }, { "op": "glide_xy", "secs": 1, "x": 0, "y": 0 }, { "op": "point_direction", "direction": 90 }, { "op": "point_towards", "target": "mouse"|"JmenoPostavy" }, { "op": "change_x", "dx": 10 }, { "op": "set_x", "x": 0 }, { "op": "change_y", "dy": 10 }, { "op": "set_y", "y": 0 }, { "op": "if_on_edge_bounce" }, { "op": "set_rotation_style", "style": "left-right" }
- Vzhled: { "op": "say_for", "message": "Ahoj!", "secs": 2 }, { "op": "say", "message": "Ahoj" }, { "op": "think_for", "message": "Hmm", "secs": 2 }, { "op": "show" }, { "op": "hide" }, { "op": "set_size", "size": 80 }, { "op": "change_size", "change": 10 }, { "op": "change_effect", "effect": "COLOR", "change": 25 }, { "op": "clear_effects" }
- Ovládání: { "op": "wait", "secs": 1 }, { "op": "repeat", "times": 10, "body": [...] }, { "op": "forever", "body": [...] }, { "op": "if", "condition": <expr>, "body": [...] }, { "op": "if_else", "condition": <expr>, "then": [...], "else": [...] }, { "op": "wait_until", "condition": <expr> }, { "op": "repeat_until", "condition": <expr>, "body": [...] }, { "op": "stop", "option": "all"|"this script" }, { "op": "create_clone", "target": "_myself_" }, { "op": "delete_clone" }
- Události: { "op": "broadcast", "message": "start" }, { "op": "broadcast_wait", "message": "start" }
- Vnímání: { "op": "ask", "question": "Otázka?" }, { "op": "reset_timer" }
- Proměnné: { "op": "set_var", "name": "skóre", "value": 0 }, { "op": "change_var", "name": "skóre", "by": 1 }
- Pero: { "op": "pen_clear" }, { "op": "pen_down" }, { "op": "pen_up" }, { "op": "pen_color", "color": "#2563EB" }, { "op": "pen_change_color", "by": 10 }, { "op": "pen_size", "size": 3 }
- Vlastní bloky (Moje bloky): definice jako skript s "event": "define", "name": "skoč", "params": ["výška"], "warp": false, "blocks": [...]; volání příkazem { "op": "call", "name": "skoč", "args": [12] }; čtení parametru uvnitř definice výrazem { "op": "arg", "name": "výška" }

Povolené výrazy (<expr>) kdekoliv v hodnotách/podmínkách:
- číslo nebo text
- { "op": "var", "name": "skóre" }
- { "op": "arg", "name": "výška" } (parametr vlastního bloku)
- { "op": "x" }, { "op": "y" }, { "op": "direction" }, { "op": "answer" }, { "op": "mouse_x" }, { "op": "mouse_y" }, { "op": "mouse_down" }, { "op": "timer" }
- { "op": "key_pressed", "key": "right arrow" }
- { "op": "touching", "target": "Kočka" | "edge" | "mouse" }
- { "op": "distance_to", "target": "Kočka" | "mouse" }
- { "op": "random", "from": -200, "to": 200 }
- { "op": "add"|"sub"|"mul"|"div"|"gt"|"lt"|"eq"|"and"|"or"|"join", "a": <expr>, "b": <expr> }
- { "op": "not", "a": <expr> }

Pravidla:
- Používej pouze výše uvedené opkódy.
- Pro komunikaci a spolupráci mezi více postavami aktivně používej: "broadcast" + "event": "broadcast", "touching" s přesným názvem jiné postavy, "point_towards" (pronásledování), "goto" (přesun k jiné postavě, např. střela na loď), "create_clone" jiné postavy, "distance_to" a sdílené globální proměnné.
- Jména postav v "touching.target", "point_towards.target", "goto.target", "distance_to.target" a "create_clone.target" musí přesně odpovídat "sprites[].name".
- Vytvoř smysluplný, hned hratelný/spustitelný projekt po kliknutí na zelenou vlajku.`;

  async function generateWithGemini(promptText) {
    const apiKey = (localStorage.getItem(STORAGE_KEY) || '').trim();
    if (!apiKey) {
      apiPanel.hidden = false;
      toggleApiPanelBtn.setAttribute('aria-expanded', 'true');
      showMessage('Pro vlastní prompt vlož nejprve svůj Gemini API klíč výše, nebo vyber jednu ze 4 šablon níže.', 'info');
      return;
    }

    const preferred = modelSelect.value || 'gemini-3.5-flash-lite';
    const fallbackChain = [preferred, 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash']
      .filter((v, i, arr) => arr.indexOf(v) === i);

    generateBtn.disabled = true;
    generateBtn.textContent = 'Generuji Scratch bloky...';
    clearMessage();

    try {
      let data = null;
      let lastError = 'Nepodařilo se kontaktovat Gemini API.';

      for (const model of fallbackChain) {
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: 'application/json'
            }
          })
        });

        const body = await response.json();
        if (response.ok) {
          data = body;
          if (model !== preferred) {
            modelSelect.value = model;
            localStorage.setItem(STORAGE_MODEL, model);
          }
          break;
        }

        const errMsg = body?.error?.message || ('HTTP ' + response.status);
        lastError = errMsg;
        // Retry next model only if this model is deprecated/unavailable
        const isModelIssue = response.status === 404 || /no longer available|not found|deprecated/i.test(errMsg);
        if (!isModelIssue) {
          throw new Error(errMsg);
        }
      }

      if (!data) {
        throw new Error(lastError);
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Model nevrátil žádný text.');
      }

      const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!parsed || !Array.isArray(parsed.sprites) || parsed.sprites.length === 0) {
        throw new Error('Vygenerovaný JSON neobsahuje žádné postavy (sprites).');
      }

      loadSpec(parsed);
      showMessage('Projekt "' + (parsed.title || 'Nový projekt') + '" je připraven. Klikni na Poslat do otevřeného Scratche nebo Stáhnout .sb3.', 'ok');
    } catch (err) {
      showMessage('Chyba při generování: ' + err.message, 'error');
    } finally {
      generateBtn.disabled = false;
      generateBtn.textContent = 'Vygenerovat Scratch projekt';
    }
  }

  // --- Download .sb3 & Send to Scratch ---
  function downloadSb3() {
    if (!currentCompiled) return;
    const blob = new Blob([currentCompiled.sb3Bytes], { type: 'application/x.scratch.sb3' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (currentSpec?.title || 'scratch-projekt')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scratch-projekt';
    a.href = url;
    a.download = safeName + '.sb3';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function sendToOpenScratch() {
    if (!currentCompiled) return;
    if (!bridgeInfo.connected) {
      showMessage('Doplněk prohlížeče není připojen. Nainstaluj si doplněk níže (30 sekund), nebo klikni na Stáhnout .sb3.', 'error');
      document.getElementById('extension-setup').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    sendToScratchBtn.disabled = true;
    sendToScratchBtn.textContent = 'Odesílám do Scratche...';
    const base64 = window.ScratchBuilder.bytesToBase64(currentCompiled.sb3Bytes);
    window.postMessage({
      source: 'SCRATCH_AI_PAGE',
      type: 'INJECT_SB3',
      projectName: currentSpec?.title || 'ScratchAI projekt',
      sb3Base64: base64
    }, '*');
  }

  // --- Render templates ---
  function initTemplates() {
    templatesGrid.innerHTML = '';
    (window.SCRATCH_TEMPLATES || []).forEach((tpl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tpl-card' + (idx === 0 ? ' is-selected' : '');
      btn.innerHTML =
        '<span class="tpl-title">' + escapeHtml(tpl.title) + '</span>' +
        '<span class="tpl-desc">' + escapeHtml(tpl.summary) + '</span>';
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tpl-card').forEach(el => el.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        promptInput.value = tpl.prompt;
        clearMessage();
        loadSpec(tpl.spec);
      });
      templatesGrid.appendChild(btn);
    });
  }

  // --- Wire events ---
  toggleApiPanelBtn.addEventListener('click', () => {
    const nextHidden = !apiPanel.hidden;
    apiPanel.hidden = nextHidden;
    toggleApiPanelBtn.setAttribute('aria-expanded', String(!nextHidden));
  });

  saveApiKeyBtn.addEventListener('click', () => {
    const val = apiKeyInput.value.trim();
    if (val) {
      localStorage.setItem(STORAGE_KEY, val);
      showMessage('API klíč uložen lokálně v prohlížeči.', 'ok');
    } else {
      localStorage.removeItem(STORAGE_KEY);
      showMessage('API klíč byl smazán.', 'info');
    }
    updateApiKeyState();
  });

  modelSelect.addEventListener('change', () => {
    localStorage.setItem(STORAGE_MODEL, modelSelect.value);
  });

  generateBtn.addEventListener('click', () => {
    const text = promptInput.value.trim();
    if (!text) {
      showMessage('Napiš nejprve krátký popis, co má program ve Scratchi dělat.', 'info');
      promptInput.focus();
      return;
    }
    generateWithGemini(text);
  });

  downloadSb3Btn.addEventListener('click', downloadSb3);
  sendToScratchBtn.addEventListener('click', sendToOpenScratch);
  checkBridgeBtn.addEventListener('click', () => {
    pingBridge();
    setTimeout(() => {
      if (!bridgeInfo.connected) {
        showMessage('Doplněk zatím nebyl nalezen. Zkontroluj instalaci v sekci Návod k propojení níže.', 'info');
      }
    }, 350);
  });

  viewBlocksBtn.addEventListener('click', () => {
    activeView = 'blocks';
    viewBlocksBtn.classList.add('is-active');
    viewJsonBtn.classList.remove('is-active');
    renderCurrentProject();
  });

  viewJsonBtn.addEventListener('click', () => {
    activeView = 'json';
    viewJsonBtn.classList.add('is-active');
    viewBlocksBtn.classList.remove('is-active');
    renderCurrentProject();
  });

  dismissNoticeBtn.addEventListener('click', () => {
    localStorage.setItem(STORAGE_NOTICE, '1');
    storageNotice.hidden = true;
  });

  // --- Boot ---
  const savedKey = localStorage.getItem(STORAGE_KEY);
  if (savedKey) apiKeyInput.value = savedKey;
  const savedModel = localStorage.getItem(STORAGE_MODEL);
  const validModels = Array.from(modelSelect.options).map(o => o.value);
  if (savedModel && validModels.includes(savedModel)) {
    modelSelect.value = savedModel;
  } else {
    modelSelect.value = 'gemini-3.5-flash-lite';
    localStorage.setItem(STORAGE_MODEL, 'gemini-3.5-flash-lite');
  }
  updateApiKeyState();

  if (!localStorage.getItem(STORAGE_NOTICE)) {
    storageNotice.hidden = false;
  }

  initTemplates();
  if (window.SCRATCH_TEMPLATES && window.SCRATCH_TEMPLATES[0]) {
    promptInput.value = window.SCRATCH_TEMPLATES[0].prompt;
    loadSpec(window.SCRATCH_TEMPLATES[0].spec);
  }

  updateBridgeUI();
  pingBridge();
  setInterval(pingBridge, 4000);
})();
