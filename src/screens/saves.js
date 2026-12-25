// Saves: backup codes you keep yourself, and the cloud backup.
import { restore, savedText, setAside, unpack } from '../save.js';
import { track } from '../site/analytics.js';
import { fromCode, toCode } from '../site/backup.js';
import { canGoOnline, carryOn, findOnline, online, setOnline, showCode } from '../site/online.js';
import { app } from '../state.js';
import { $, onTap, show } from '../ui/sheet.js';
import { resume, showStart, summary } from './menu.js';

const KEY = 'tired-metal-backup'; // when you last made a code
// Safari on an iPhone clears what a page has kept after a week or so without a visit, but not a Home Screen app's.
const homeScreen = 'standalone' in navigator && !navigator.standalone;
const FORTNIGHT = 14 * 864e5;

function lastBackup() {
  try {
    return +localStorage.getItem(KEY) || 0;
  } catch {
    return 0;
  }
}
function backedUp() {
  try {
    localStorage.setItem(KEY, Date.now());
  } catch {}
}
const day = (t) => new Date(t).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });

// Time for a reminder? Not until there's something worth losing.
export const backupDue = () =>
  app.game.log.length >= 3 && Date.now() - Math.max(lastBackup(), online.on ? online.last : 0) > FORTNIGHT;

export function showSaves() {
  const last = lastBackup(),
    old = setAside(),
    cloud = !online.on ? 'Off. Keeps a copy online, under a private code.' : online.failed ? "On, but the last copy didn't go. It'll try again." : online.last ? `On. Last copy ${day(online.last)}.` : 'On.';
  show(
    'saves',
    `<h1>Saves</h1><p>Your airline saves itself in this browser. A backup keeps it safe if the phone is lost or cleared.</p>
    <button class="opt" id="make">Make a backup code<small>${last ? `Last one ${day(last)}.` : 'Text you can keep in a note or a file.'}</small></button>
    ${canGoOnline ? `<button class="opt" id="cloud">Cloud backup<small>${cloud}</small></button>` : ''}
    <button class="opt" id="paste">Restore an airline<small>From a backup code${canGoOnline ? ' or a cloud code' : ''}.</small></button>
    ${old ? `<button class="opt" id="old">Bring back your last airline<small>${summary(old.game)}.</small></button>` : ''}
    ${homeScreen ? `<p class="tip"><b>Keep it on your Home Screen.</b> Tap Share, then Add to Home Screen. It opens full screen, and your phone is less likely to clear it. It starts with its own saves, so make a backup code first and restore it there.</p>` : ''}
    <div class="row"><button class="go" id="back">Done</button></div>`,
  );
  onTap('#make', showBackup);
  onTap('#cloud', showCloud);
  onTap('#paste', () => showRestore());
  onTap('#old', () => showFound(old, old));
  onTap('#back', () => showStart());
}

async function showBackup() {
  const code = await toCode(savedText());
  show(
    'backup',
    `<h1>Your backup code</h1><p>Keep all of it. Restore it here on any phone.</p>
    <textarea id="code" rows="4" readonly aria-label="Backup code"></textarea>
    <div class="row"><button class="alt" id="copy">Copy</button><button class="alt" id="file">Save as a file</button></div>
    <div class="row"><button class="go" id="back">Done</button></div>`,
  );
  $('#code').value = code;
  onTap('#copy', async (b) => {
    if (!(await copyText(code, $('#code')))) return (b.textContent = 'Select it and copy');
    b.textContent = 'Copied';
    backedUp();
  });
  onTap('#file', () => keepFile(code));
  onTap('#back', showSaves);
}

async function copyText(text, box) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    box?.select();
    return !!box && document.execCommand('copy');
  }
}

// The phone's share sheet if it has one, so the file can go to Files or Notes. Otherwise a download.
async function keepFile(code) {
  const now = new Date(),
    date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-'),
    file = new File([code + '\n'], `tired-metal-backup-${date}.txt`, { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return backedUp();
    } catch (e) {
      if (e.name === 'AbortError') return; // changed their mind
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  backedUp();
}

function showCloud() {
  show(
    'cloud',
    `<h1>Cloud backup</h1><p>${online.on ? "This code is the only way to bring your airline back on a new phone, so keep it somewhere safe. Don't share it." : 'Sends a copy of your airline to Longlight after each year, under a private code. Nothing about you goes with it.'}</p>
    ${online.on ? `<p class="code">${showCode(online.code)}</p><p>${online.failed ? "The last copy didn't go. It'll try again." : online.last ? `Last copy ${day(online.last)}.` : ''}</p>` : ''}
    <div class="row">${online.on ? '<button class="alt" id="off">Turn off</button><button class="alt" id="copy">Copy the code</button>' : '<button class="go" id="on">Turn it on</button>'}</div>
    <div class="row"><button class="${online.on ? 'go' : 'alt'}" id="back">Done</button></div>`,
  );
  onTap('#on', async (b) => {
    b.disabled = true;
    b.textContent = 'Sending a copy…';
    track('cloud_backup', { on: true });
    await setOnline(true, savedText());
    if (app.view === 'cloud') showCloud();
  });
  onTap('#off', () => {
    setOnline(false);
    showCloud();
  });
  onTap('#copy', async (b) => {
    b.textContent = (await copyText(showCode(online.code))) ? 'Copied' : 'Write it down instead';
  });
  onTap('#back', showSaves);
}

function showRestore() {
  show(
    'restore',
    `<h1>Restore an airline</h1><p id="why">Paste a backup code${canGoOnline ? ', or type a cloud code' : ''}.</p>
    <textarea id="code" rows="4" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Code"></textarea>
    <div class="row"><button class="alt" id="back">Back</button><button class="go" id="find">Find it</button></div>`,
  );
  onTap('#back', showSaves);
  onTap('#find', async (b) => {
    const typed = $('#code').value;
    b.disabled = true;
    // backup codes have a colon in them, and cloud codes don't
    const found = canGoOnline && typed.trim() && !typed.includes(':') ? await findOnline(typed) : await fromCode(typed);
    if (app.view !== 'restore') return;
    b.disabled = false;
    const theirs = found.text && unpack(found.text);
    if (theirs) return showFound(found, theirs);
    $('#why').textContent = found.problem || "That code doesn't hold an airline this version can open.";
  });
}

function showFound(found, theirs) {
  show(
    'found',
    `<h1>Found an airline</h1><p>${summary(theirs.game)}${theirs.at ? `, saved ${day(+theirs.at)}` : ''}.</p><p>The one on this phone (${summary(app.game)}) is put aside.</p>
    <div class="row"><button class="alt" id="back">Keep mine</button><button class="go" id="use">Use this one</button></div>`,
  );
  onTap('#back', showSaves);
  onTap('#use', () => {
    if (found.code) carryOn(found.code, found.savedAt);
    const screen = restore(found.text);
    app.mode = '';
    resume.go(screen);
  });
}
