/**
 * hardest.js — Het lijstje "Lastigste noten": de noten met het hoogste
 * percentage fout.
 */

import { CLEFS, noteName, scientificName } from './notes.js';
import { stats } from './store.js';

const list = document.getElementById('hard');
const MAX_ROWS = 6;

export function renderHardest() {
  const rows = Object.entries(stats)
    .filter(([, record]) => record.bad > 0)
    .map(([key, record]) => {
      const clef = key.startsWith('treble') ? 'treble' : 'bass';
      return { clef, d: +key.slice(clef.length), record, share: record.bad / (record.ok + record.bad) };
    })
    .sort((a, b) => b.share - a.share || b.record.bad - a.record.bad)
    .slice(0, MAX_ROWS);

  if (!rows.length) {
    list.innerHTML = '<p class="empty">Nog geen fouten. Zodra je er een maakt, zie je hier welke noten extra aandacht nodig hebben.</p>';
    return;
  }

  list.innerHTML = rows.map(({ clef, d, record, share }) => `
    <div class="row">
      <span>${noteName(d, 0)} <small>${CLEFS[clef].glyph} ${scientificName(d, 0)}</small></span>
      <div class="bar"><i style="width:${Math.round(share * 100)}%"></i></div>
      <span class="n">${record.bad} van ${record.ok + record.bad}</span>
    </div>`).join('');
}
