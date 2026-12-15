// Runs on the ScratchAI web page and relays messages to the extension background worker.
(function () {
  'use strict';

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'SCRATCH_AI_PAGE') {
      return;
    }

    const msg = event.data;
    if (msg.type === 'PING') {
      chrome.runtime.sendMessage({ type: 'FIND_SCRATCH_TAB' }, (resp) => {
        if (chrome.runtime.lastError) return;
        window.postMessage({
          source: 'SCRATCH_AI_EXT',
          type: 'PONG',
          scratchTab: resp && resp.tab ? resp.tab : null
        }, '*');
      });
    } else if (msg.type === 'INJECT_SB3') {
      chrome.runtime.sendMessage({
        type: 'INJECT_SB3',
        sb3Base64: msg.sb3Base64,
        projectName: msg.projectName
      }, (resp) => {
        if (chrome.runtime.lastError) {
          window.postMessage({
            source: 'SCRATCH_AI_EXT',
            type: 'INJECT_RESULT',
            ok: false,
            error: chrome.runtime.lastError.message
          }, '*');
          return;
        }
        window.postMessage(Object.assign({
          source: 'SCRATCH_AI_EXT',
          type: 'INJECT_RESULT'
        }, resp || { ok: false, error: 'Bez odpovědi z doplňku.' }), '*');
      });
    }
  });
})();
