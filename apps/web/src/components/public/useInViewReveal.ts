import { useEffect, useRef, useState } from "react";

interface UseInViewRevealOptions {
  /** Fraction of element visible before revealing (0–1). */
  threshold?: number;
  /** IntersectionObserver rootMargin. */
  rootMargin?: string;
}

function shouldRevealImmediately(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof IntersectionObserver === "undefined") return true;
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return true;
  }
  return false;
}

/**
 * Fires once when an element enters the viewport.
 * Falls back to visible immediately if IntersectionObserver is unavailable
 * or prefers-reduced-motion is enabled so content is never stuck hidden.
 */
export function useInViewReveal<T extends HTMLElement = HTMLDivElement>({
  threshold = 0.12,
  rootMargin = "0px 0px -40px 0px",
}: UseInViewRevealOptions = {}) {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState<boolean>(shouldRevealImmediately);

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, threshold, rootMargin]);

  return { ref, visible };
}
