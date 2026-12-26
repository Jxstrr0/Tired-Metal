// Turns off what an iPhone's browser does with a touch when that gets in the way of playing: the magnifier, the menu on a
// long press, and zooming the page. The rest is in css/style.css, next to `touch-action`. Boxes you type in or copy from
// keep all of it, and so do the sheet's scrolling and the game's own pinch and flick (play/thumb.js).

const TEXT = 'textarea, input:not([type="range"]), .code'; // hold to select, copy and paste
const PLAY = 'canvas, #hold'; // touched to play, never to scroll or click
const within = (e, sel) => (e.target.closest ? e.target.closest(sel) : null);

const firm = { passive: false }; // so the browser waits to hear whether we want the touch

// The page never zooms. Only Safari has these, and they come before it does anything.
for (const pinch of ['gesturestart', 'gesturechange'])
  document.addEventListener(pinch, (e) => e.preventDefault(), firm);

// Tapping twice, or twice and holding, is how Safari zooms and brings up the magnifier, and CSS can't stop the second one.
// So the browser doesn't get to see a second tap in the same spot, and we press the button ourselves.
const QUICK = 400, // ms
  CLOSE = 40; // pixels
let start = null, // the touch that's down: { x, y, at, ours }
  last = null; // where and when the last tap was
const far = (a, b, by) => Math.hypot(a.x - b.x, a.y - b.y) > by;

document.addEventListener(
  'touchstart',
  (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    if (e.touches.length > 1) start = last = null;
    else start = { x, y, at: e.timeStamp, ours: false };
    if (within(e, PLAY)) {
      document.activeElement?.closest(TEXT)?.blur(); // puts the keyboard away, as any tap outside a box does
      if (e.cancelable) e.preventDefault();
      start = null;
    } else if (start && last && !within(e, `${TEXT}, input`) && e.timeStamp - last.at < QUICK && !far(start, last, CLOSE)) {
      start.ours = e.cancelable;
      if (e.cancelable) e.preventDefault();
    }
  },
  firm,
);
document.addEventListener('touchend', (e) => {
  const { clientX: x, clientY: y } = e.changedTouches[0],
    tap = start && !far(start, { x, y }, 10) && e.timeStamp - start.at < 700;
  if (tap && start.ours && !within(e, ':disabled'))
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  last = tap ? { x, y, at: e.timeStamp } : null;
  start = null;
});
document.addEventListener('touchcancel', () => (start = last = null));

// The menu on a long press, and dragging a link or a picture off the page. A mouse keeps its right click.
document.addEventListener('contextmenu', (e) => {
  if (e.pointerType === 'touch' && !within(e, TEXT)) e.preventDefault();
});
document.addEventListener('dragstart', (e) => {
  if (!within(e, TEXT)) e.preventDefault();
});

// A swipe to scroll often starts on a slider, and a slider jumps to wherever it's touched. So what it says is held back
// until the thumb goes sideways or lifts. If the page scrolls instead, the slider goes back where it was.
let held = null; // { slider, was, x, y }
const letGo = () => {
  const { slider } = held;
  held = null;
  slider.dispatchEvent(new Event('input', { bubbles: true }));
};
addEventListener(
  'pointerdown',
  (e) => {
    const slider = e.target;
    held = e.pointerType === 'touch' && slider.type === 'range' ? { slider, was: slider.value, x: e.clientX, y: e.clientY } : null;
  },
  true,
);
addEventListener('input', (e) => held?.slider === e.target && e.stopPropagation(), true);
addEventListener(
  'pointermove',
  (e) => {
    if (!held) return;
    const across = Math.abs(e.clientX - held.x);
    if (across > 8 && across > Math.abs(e.clientY - held.y)) letGo();
  },
  true,
);
addEventListener('pointerup', () => held && letGo(), true);
addEventListener(
  'pointercancel', // the browser has taken the touch to scroll
  () => {
    if (held) held.slider.value = held.was;
    held = null;
  },
  true,
);
