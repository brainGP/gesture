// Schedule work for newly presented video frames. Older browsers retain the
// animation-frame fallback; stop cancels exactly the callback we scheduled.
export function startVideoFrameLoop(video, observe, {
  requestFrame = callback => requestAnimationFrame(callback),
  cancelFrame = id => cancelAnimationFrame(id)
} = {}) {
  const native = typeof video.requestVideoFrameCallback === 'function' && typeof video.cancelVideoFrameCallback === 'function';
  let active = true, id;
  const schedule = () => { id = native ? video.requestVideoFrameCallback(tick) : requestFrame(tick); };
  const tick = (now, metadata) => {
    if (!active) return;
    if (observe(now, metadata || {mediaTime:video.currentTime}) === false) { active=false; return; }
    if (active) schedule();
  };
  schedule();
  return () => { if (!active) return; active=false; if(native)video.cancelVideoFrameCallback(id);else cancelFrame(id); };
}
