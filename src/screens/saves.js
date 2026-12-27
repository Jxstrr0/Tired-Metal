// Saves: backup codes you keep yourself, and the cloud backup.
import { restore, savedText, setAside, unpack } from '../save.js';
import { track } from '../site/analytics.js';
import { fromCode, toCode } from '../site/backup.js';
import { canGoOnline, carryOn, findOnline, keepMine, online, paused, setOnline, showCode } from '../site/online.js';
import { app } from '../state.js';
import { offer } from '../ui/notice.js';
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
const minute = (t) => new Date(t).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// Time for a reminder? Not until there's something worth losing.
export const backupDue = () =>
  app.game.log.length >= 3 && Date.now() - Math.max(lastBackup(), online.on ? online.last : 0) > FORTNIGHT;

export function showSaves() {
  const last = lastBackup(),
    old = setAside(),
    cloud = !online.on ? 'Off. Keeps a copy online, under a private code.' : online.other ? 'Paused. Another device has a different airline online.' : online.failed ? "On, but the last copy didn't go. It'll try again." : online.last ? `On. Last copy ${day(online.last)}.` : 'On.';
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
    <div class="row"><button id="copy">Copy</button><button id="file">Save as a file</button></div>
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

// Another device has sent its own airline under this code: say so, once.
let asked = null;
paused.ask = () => {
  asked?.remove();
  if (app.view === 'cloud') return showCloud();
  if (!online.other) return;
  const theirs = online.other.text && unpack(online.other.text);
  asked = offer(`Another device has ${theirs ? `an airline from ${theirs.game.year}` : 'a different airline'} online.`, 'Compare', () => {
    // only from where you could open the menu yourself, never in the middle of a flight
    if (app.mode !== 'start') {
      if (!['air', 'bench'].includes(app.view)) return offer("It's in Saves, under Cloud backup.", 'OK');
      showStart(app.view);
    }
    showCloud();
  });
};

// Two airlines under one code. Nothing is sent until the player picks one.
function showTwo() {
  const { text, savedAt } = online.other,
    theirs = text && unpack(text);
  show(
    'cloud',
    `<h1>Which airline?</h1><p id="why">Another device saved its airline under your cloud code. Nothing more is sent from here until you pick one.</p>
    <p><b>Online${savedAt ? `, saved ${minute(savedAt)}` : ''}:</b> ${theirs ? summary(theirs.game) : "an airline this version can't open"}.</p>
    <p><b>On this device:</b> ${summary(app.game)}.</p>
    <div class="row"><button id="mine">Keep this one</button>${theirs ? '<button class="go" id="get">Get the online one</button>' : ''}</div>
    <p class="tip">Keeping this one replaces the copy online.</p>
    <div class="row"><button id="off">Turn off</button><button id="back">Decide later</button></div>`,
  );
  onTap('#mine', async (b) => {
    b.disabled = true;
    b.textContent = 'Sending a copy…';
    await keepMine(savedText());
    if (app.view === 'cloud') showCloud();
  });
  onTap('#get', async (b) => {
    b.disabled = true;
    const found = await findOnline(online.code), // it may have flown on since
      now = found.text && unpack(found.text);
    if (app.view !== 'cloud') return;
    b.disabled = false;
    if (now) return showFound(found, now, showCloud);
    $('#why').textContent = found.problem || "This version can't open that airline.";
  });
  onTap('#off', () => {
    setOnline(false);
    showCloud();
  });
  onTap('#back', showSaves);
}

function showCloud() {
  asked?.remove();
  if (online.other) return showTwo();
  show(
    'cloud',
    `<h1>Cloud backup</h1><p>${online.on ? "This code is the only way to bring your airline back on a new phone, so keep it somewhere safe. Don't share it." : 'Sends a copy of your airline to Longlight after each year, under a private code. Nothing about you goes with it.'}</p>
    ${online.on ? `<p class="code">${showCode(online.code)}</p><p>${online.failed ? "The last copy didn't go. It'll try again." : online.last ? `Last copy ${day(online.last)}.` : ''}</p>` : ''}
    <div class="row">${online.on ? '<button id="off">Turn off</button><button id="copy">Copy the code</button>' : '<button class="go" id="on">Turn it on</button>'}</div>
    <div class="row"><button class="${online.on ? 'go' : ''}" id="back">Done</button></div>`,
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
    <div class="row"><button id="back">Back</button><button class="go" id="find">Find it</button></div>`,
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

function showFound(found, theirs, back = showSaves) {
  show(
    'found',
    `<h1>Found an airline</h1><p>${summary(theirs.game)}${theirs.at ? `, saved ${day(+theirs.at)}` : ''}.</p><p>The one on this phone (${summary(app.game)}) is put aside.</p>
    <div class="row"><button id="back">Keep mine</button><button class="go" id="use">Use this one</button></div>`,
  );
  onTap('#back', back);
  onTap('#use', () => {
    if (found.code) carryOn(found.code, found.savedAt, found.letters);
    const screen = restore(found.text);
    app.mode = '';
    resume.go(screen);
  });
}
