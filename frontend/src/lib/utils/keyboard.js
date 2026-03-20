import { activePanel, followISS, showShareModal } from '../stores/ui.js';
import { get } from 'svelte/store';

export function setupKeyboardShortcuts() {
  function handler(e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toLowerCase()) {
      case 'f':
        followISS.update(v => !v);
        break;
      case 'c':
        activePanel.update(v => v === 'crew' ? null : 'crew');
        break;
      case 'p':
        activePanel.update(v => v === 'passes' ? null : 'passes');
        break;
      case 'escape':
        activePanel.set(null);
        showShareModal.set(false);
        break;
      case '/':
        e.preventDefault();
        activePanel.set('search');
        break;
    }
  }

  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}
