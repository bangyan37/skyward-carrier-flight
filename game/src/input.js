// Keyboard and mouse input, gathered in one place so the flight model only
// ever reads a clean intent: pitch, bank, throttle delta, boost and drop.

export function createInput(canvas) {
  const keys = new Set();
  const intent = {
    pitch: 0,
    bank: 0,
    throttleDelta: 0,
    boost: false,
    dropPressed: false,
    startPressed: false,
    pausePressed: false,
    restartPressed: false,
    mouseSteer: null,
  };
  let dropQueued = false;
  let startQueued = false;
  let pauseQueued = false;
  let restartQueued = false;

  const down = (event) => {
    keys.add(event.code);
    if (event.code === 'Space') { dropQueued = true; startQueued = true; event.preventDefault(); }
    if (event.code === 'Enter') startQueued = true;
    if (event.code === 'KeyP') pauseQueued = true;
    if (event.code === 'KeyR') restartQueued = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  };
  const up = (event) => keys.delete(event.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    intent.mouseSteer = {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
    };
  });
  canvas.addEventListener('pointerdown', () => { startQueued = true; dropQueued = true; });
  canvas.addEventListener('pointerleave', () => { intent.mouseSteer = null; });

  // Read the current intent once per frame; one-shot presses are consumed here
  // so a single tap can never fire twice across two frames.
  intent.read = () => {
    intent.pitch = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    intent.bank = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    intent.throttleDelta = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    intent.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    intent.dropPressed = dropQueued;
    intent.startPressed = startQueued;
    intent.pausePressed = pauseQueued;
    intent.restartPressed = restartQueued;
    dropQueued = startQueued = pauseQueued = restartQueued = false;
    return intent;
  };
  return intent;
}
