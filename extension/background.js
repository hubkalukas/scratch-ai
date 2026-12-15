// ScratchAI Bridge - Background Service Worker (Manifest V3)
// Locates an already-open Scratch 3.0 / TurboWarp tab, focuses it, and loads the .sb3 project into Scratch VM.

async function findScratchTab() {
  const tabs = await chrome.tabs.query({
    url: [
      'https://scratch.mit.edu/projects/*',
      'https://turbowarp.org/*'
    ]
  });
  if (!tabs || tabs.length === 0) return null;

  // Prefer an editor tab over a project viewer tab
  const editorTab = tabs.find(t => t.url && (t.url.includes('/editor') || t.url.includes('turbowarp.org')));
  return editorTab || tabs[0];
}

// Executed inside the Scratch/TurboWarp page (MAIN world)
async function injectSb3IntoScratchPage(sb3Base64, projectName) {
  try {
    const binStr = atob(sb3Base64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }

    // Helper: search React Fiber tree for Redux store -> scratchGui.vm
    function findScratchVM() {
      if (window.vm && typeof window.vm.loadProject === 'function') {
        return window.vm;
      }

      const candidates = [
        document.getElementById('app'),
        document.querySelector('[class*="stage-wrapper"]'),
        document.querySelector('[class*="gui_"]'),
        document.body && document.body.firstElementChild
      ].filter(Boolean);

      const visited = new Set();
      const queue = [];

      for (const el of candidates) {
        for (const key of Object.keys(el)) {
          if (key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$') || key.startsWith('__reactContainer$')) {
            queue.push(el[key]);
          }
        }
      }

      let steps = 0;
      while (queue.length > 0 && steps < 4000) {
        const node = queue.shift();
        if (!node || typeof node !== 'object' || visited.has(node)) continue;
        visited.add(node);
        steps++;

        // Check stateNode / memoizedProps / pendingProps for store or vm
        const propsList = [node.memoizedProps, node.pendingProps, node.stateNode && node.stateNode.props];
        for (const p of propsList) {
          if (!p || typeof p !== 'object') continue;
          if (p.vm && typeof p.vm.loadProject === 'function') return p.vm;
          if (p.store && typeof p.store.getState === 'function') {
            try {
              const st = p.store.getState();
              if (st && st.scratchGui && st.scratchGui.vm && typeof st.scratchGui.vm.loadProject === 'function') {
                return st.scratchGui.vm;
              }
            } catch (_) { /* ignore */ }
          }
        }

        if (node.child) queue.push(node.child);
        if (node.sibling) queue.push(node.sibling);
        if (node.return) queue.push(node.return);
      }
      return null;
    }

    const vm = findScratchVM();
    if (vm) {
      await vm.loadProject(bytes.buffer);
      return { ok: true, method: 'Scratch VM' };
    }

    // Fallback: try an existing .sb3 file input if present on page
    const fileInput = document.querySelector('input[type="file"][accept*=".sb3"]');
    if (fileInput) {
      const dt = new DataTransfer();
      const safeName = (projectName || 'scratch-ai') + '.sb3';
      dt.items.add(new File([bytes], safeName, { type: 'application/x.scratch.sb3' }));
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, method: 'file-input' };
    }

    return {
      ok: false,
      error: 'Na otevřené záložce Scratche nebyl nalezen běžící editor. Otevři přímo https://scratch.mit.edu/projects/editor/ (nebo klikni na Prohlédnout uvnitř).'
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'FIND_SCRATCH_TAB') {
    findScratchTab().then((tab) => {
      sendResponse({
        tab: tab ? { id: tab.id, title: tab.title, url: tab.url } : null
      });
    });
    return true;
  }

  if (msg.type === 'INJECT_SB3') {
    (async () => {
      const tab = await findScratchTab();
      if (!tab) {
        sendResponse({
          ok: false,
          error: 'Nebyla nalezena žádná otevřená záložka se Scratchem (scratch.mit.edu/projects/editor nebo turbowarp.org).'
        });
        return;
      }

      // Switch to the already-open Scratch window & tab
      try {
        await chrome.windows.update(tab.windowId, { focused: true });
        await chrome.tabs.update(tab.id, { active: true });
      } catch (_) { /* continue even if focus fails */ }

      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: 'MAIN',
          func: injectSb3IntoScratchPage,
          args: [msg.sb3Base64, msg.projectName || 'ScratchAI']
        });
        const first = results && results[0] ? results[0].result : null;
        sendResponse(first || { ok: false, error: 'Skript nevrátil výsledek.' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err && err.message ? err.message : err) });
      }
    })();
    return true;
  }
});
