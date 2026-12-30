import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener?(type: string, listener: () => void): void;
}

export function useWakeLock(active: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const [supported] = useState<boolean>(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator,
  );

  useEffect(() => {
    if (!supported) return;

    const acquire = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      try {
        const nav = navigator as unknown as {
          wakeLock: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
        };
        sentinelRef.current = await nav.wakeLock.request('screen');
      } catch {
        // Browser may reject (low battery, background, permission)
      }
    };

    const release = async () => {
      const s = sentinelRef.current;
      sentinelRef.current = null;
      if (s && !s.released) {
        try {
          await s.release();
        } catch {
          // ignore
        }
      }
    };

    const handleVisibility = () => {
      if (active && document.visibilityState === 'visible') {
        void acquire();
      }
    };

    if (active) {
      void acquire();
      document.addEventListener('visibilitychange', handleVisibility);
    } else {
      void release();
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void release();
    };
  }, [active, supported]);

  return { supported };
}
