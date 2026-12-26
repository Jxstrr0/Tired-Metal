// One line under the top bar with a button, for things that can't wait for the next screen.
export function offer(text, button, fn = () => {}) {
  document.querySelector('#notice')?.remove();
  const box = document.createElement('div'),
    words = document.createElement('span'),
    b = document.createElement('button');
  box.id = 'notice';
  box.setAttribute('role', 'status');
  words.textContent = text;
  b.textContent = button;
  b.onclick = () => {
    box.remove();
    fn();
  };
  box.append(words, b);
  document.body.append(box);
  return box;
}
