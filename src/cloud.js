// A second copy of the save, kept in your Claude account. It survives the iPhone clearing the page's storage, and it's
// there when you open the game on another device. Only the private page on claude.ai has this. Anywhere else, such as a
// website, window.claude doesn't exist and everything here quietly does nothing.
//
// The page has to be published with the `db` and `user` capabilities for it to work.
let folder = null; // set once we've heard what's already saved there
let held = true; // true until we know our save is the one to keep
let there = null; // the save that's in the account now
let next = null; // the save waiting to go
let busy = false;

let hurry = () => {}; // cuts the pause short

const wait = (ms) =>
  new Promise((done) => {
    hurry = done;
    setTimeout(done, ms);
  });

// The first answer that really came from the account, not from a copy in this browser.
const answer = (doc) =>
  new Promise((done, failed) => {
    let stop;
    stop = doc.onSnapshot((snap) => {
      if (snap.metadata.fromCache) return;
      done(snap);
      setTimeout(() => stop?.());
    }, failed);
  });

// What's saved in the account: { at, year, save }, or null.
export async function findCloudSave() {
  try {
    if (!window.claude?.use) return null;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = await user?.id();
    if (!db || !id) return null;
    const mine = (name) => db.doc(`data/users/${id}/${name}`);
    const snap = await answer(mine('save'));
    folder = mine;
    there = snap.exists ? snap.data() : null;
    return there;
  } catch {
    return null;
  }
}

export const cloudWorks = () => !!folder;

// Until this is called nothing is sent, so a new game can't write over an airline you haven't been offered yet.
export function releaseCloud() {
  held = false;
  pump();
}

export function sendToCloud(save) {
  next = save;
  pump();
}

// Leaving the page: don't wait for the pause.
export const flushCloud = () => hurry();

// One save at a time, and only the newest.
async function pump() {
  if (!folder || held || busy || !next) return;
  busy = true;
  await wait(document.hidden ? 0 : 1500);
  const going = next;
  next = null;
  try {
    // going back in time means a new airline, so keep the old one beside it
    if (there?.year > going.year) await folder('before').set({ ...there });
    await folder('save').set(going);
    there = going;
    busy = false;
    pump();
  } catch {
    next ??= going; // it goes along with the next save
    busy = false;
  }
}

// Other small notes, such as how the phone is doing.
export const noteToCloud = (name, body) => folder?.(name).set(body).catch(() => {});
