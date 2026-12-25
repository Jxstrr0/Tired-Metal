// Runs before the game: if it can't start, say why instead of showing an empty page.
window.onerror = (message) => {
  const line = document.getElementById('bootmsg');
  if (!line) return;
  line.textContent = /webgl/i.test(message)
    ? "This browser couldn't start 3D graphics. Your airline is safe. Close some tabs or restart the phone, then try again."
    : 'It did not load: ' + message;
};
