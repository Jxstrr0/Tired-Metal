// Everything the game shares with longlight.games, started in one place. Each part is off anywhere but the live address,
// so the private play page, tests and a copy on your own computer never talk to anything.
import { onSave } from '../save.js';
import { LIVE_HOST } from '../version.js';
import { startAnalytics } from './analytics.js';
import { copy } from './online.js';
import { keepStamp } from './passport.js';
import { supporter } from './supporter.js';
import { keepFresh } from './update.js';

export function joinSite() {
  if (location.hostname !== LIVE_HOST) return;
  onSave(copy);
  onSave(keepStamp);
  onSave(() => navigator.storage?.persist?.().catch(() => {})); // ask the browser not to clear the save
  supporter.check();
  startAnalytics();
  keepFresh();
}
