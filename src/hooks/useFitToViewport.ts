import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * Height that lets an element run from where it starts down to the bottom of the scrolling page area
 * (the app's <main>), minus a gap. Used so tables and the pipeline board fill the window with no dead
 * space under them and no page-level double scrollbars. Re-measures on resize and layout changes.
 */
export function useFitToViewport(ref: RefObject<HTMLElement | null>, { enabled = true, bottomGap = 40, min = 320 } = {}) {
  const [height, setHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scroller = el.closest("main");
        const scrollerTop = scroller?.getBoundingClientRect().top ?? 0;
        const top = el.getBoundingClientRect().top - scrollerTop + (scroller?.scrollTop ?? 0);
        const viewport = scroller?.clientHeight ?? window.innerHeight;
        setHeight(Math.max(min, Math.round(viewport - top - bottomGap)));
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    // Content above the element can change height (filters wrap, chips appear).
    let n: HTMLElement | null = el.parentElement;
    for (let i = 0; n && i < 3; i++, n = n.parentElement) ro.observe(n);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref, enabled, bottomGap, min]);

  return height;
}
