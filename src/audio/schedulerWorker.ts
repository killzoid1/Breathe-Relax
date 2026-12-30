// Dedicated Web Worker ticker so lookahead scheduling survives background tab throttling.
let intervalId: ReturnType<typeof setInterval> | null = null;

self.onmessage = (e: MessageEvent<{ type: 'start' | 'stop'; intervalMs?: number }>) => {
  if (e.data.type === 'start') {
    if (intervalId !== null) clearInterval(intervalId);
    const ms = e.data.intervalMs ?? 25;
    intervalId = setInterval(() => {
      self.postMessage('tick');
    }, ms);
  } else if (e.data.type === 'stop') {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }
};
