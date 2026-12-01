// A game-clock pause after an anomaly. It delays automatic cues only;
// an explicit player action can always end it immediately.
export function createAftermathPause(duration = 5.5) {
  let wasBusy = false, remaining = 0;
  const reset = () => { wasBusy = false; remaining = 0; };
  return {
    get active() { return remaining > 0; },
    get remaining() { return remaining; },
    reset,
    cancel: reset,
    update(dt, bridge, enabled = true) {
      if (!enabled || !bridge) { reset(); return; }
      if (wasBusy && bridge.done && bridge.state === 'done') remaining = duration;
      else remaining = Math.max(0, remaining - Math.max(0, dt));
      wasBusy = !!bridge.busy;
    },
  };
}
