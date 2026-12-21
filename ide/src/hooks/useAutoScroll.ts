import { DependencyList, useCallback, useEffect, useLayoutEffect, useRef } from 'react';

interface UseAutoScrollOptions {
  enabled: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  paused?: boolean;
  deps: DependencyList;
  bottomThresholdPx?: number;
  resumeThresholdPx?: number;
}

/**
 * Keeps a scrollable log container pinned to the bottom without letting
 * programmatic scrolls, layout shifts, or burst updates disable auto-scroll.
 */
export function useAutoScroll<T extends HTMLElement = HTMLDivElement>({
  enabled,
  onEnabledChange,
  paused = false,
  deps,
  bottomThresholdPx = 24,
  resumeThresholdPx = 8,
}: UseAutoScrollOptions) {
  const containerRef = useRef<T>(null);
  const programmaticLockRef = useRef(false);
  const unlockRafRef = useRef<number | null>(null);
  const lastScrollTopRef = useRef(0);

  const releaseProgrammaticLock = useCallback(() => {
    if (unlockRafRef.current !== null) {
      window.cancelAnimationFrame(unlockRafRef.current);
    }
    unlockRafRef.current = window.requestAnimationFrame(() => {
      unlockRafRef.current = null;
      programmaticLockRef.current = false;
      if (containerRef.current) {
        lastScrollTopRef.current = containerRef.current.scrollTop;
      }
    });
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    programmaticLockRef.current = true;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
    releaseProgrammaticLock();
  }, [releaseProgrammaticLock]);

  useLayoutEffect(() => {
    if (!enabled || paused) return;
    scrollToBottom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, paused, scrollToBottom, ...deps]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (enabled && !paused) {
        scrollToBottom();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, paused, scrollToBottom]);

  useEffect(() => {
    return () => {
      if (unlockRafRef.current !== null) {
        window.cancelAnimationFrame(unlockRafRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const currentTop = el.scrollTop;
    const prevTop = lastScrollTopRef.current;
    const distanceFromBottom = el.scrollHeight - currentTop - el.clientHeight;
    lastScrollTopRef.current = currentTop;

    if (programmaticLockRef.current) return;

    if (enabled) {
      if (currentTop < prevTop && distanceFromBottom > bottomThresholdPx) {
        onEnabledChange?.(false);
      }
    } else if (currentTop > prevTop && distanceFromBottom <= resumeThresholdPx) {
      onEnabledChange?.(true);
    }
  }, [enabled, onEnabledChange, bottomThresholdPx, resumeThresholdPx]);

  return { containerRef, handleScroll, scrollToBottom };
}
