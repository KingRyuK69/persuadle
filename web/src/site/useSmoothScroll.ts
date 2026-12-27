import Lenis from "lenis";
import { type RefObject, useEffect } from "react";

/** Gives the page a gentle glide. People who ask for less motion, and touch screens, keep their own. */
export function useSmoothScroll(page: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const wrapper = page.current;
    const content = wrapper?.firstElementChild;
    if (!wrapper || !content || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ wrapper, content, lerp: 0.09, anchors: true, autoRaf: true });
    return () => lenis.destroy();
  }, [page]);
}
