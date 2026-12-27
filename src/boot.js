// Runs before the game: if it can't start, say why instead of showing an empty page.
let safe = ''; // only said to somebody who has an airline
try {
  if (localStorage.getItem('tired-metal-1')) safe = ' Your airline is safe.';
} catch {}
const stuck = (words) => {
  const line = document.getElementById('bootmsg');
  if (!line) return;
  const again = document.createElement('button');
  again.textContent = 'Try again';
  again.onclick = () => location.reload();
  line.textContent = words;
  line.append(again);
};
window.onerror = (message) =>
  stuck(
    /webgl/i.test(message)
      ? `This browser couldn't start 3D graphics, and the game needs them.${safe} Close some tabs and try again, or open it in another browser.`
      : /SyntaxError|does not provide/i.test(message) // old and new files mixed, after an update on a poor signal
        ? `Part of the game is out of date.${safe} Try again with a good signal.`
        : 'It did not load: ' + message,
  );
// A file that never came is only reported on the script that asked for it
addEventListener(
  'error',
  (e) => e.target?.type === 'module' && stuck(`Part of the game didn't arrive.${safe} Check your signal.`),
  true,
);
