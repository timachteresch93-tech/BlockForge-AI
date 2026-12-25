import { useCallback, useEffect, useRef, useState } from "react";

const NEAR_END = 48;

/** Hält einen Scrollbereich am Ende, solange der Nutzer nicht selbst nach oben scrollt. */
export function useStickToEnd() {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const sticky = useRef(true);
  const [atEnd, setAtEnd] = useState(true);

  const scrollToEnd = useCallback(() => {
    sticky.current = true;
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, []);

  useEffect(() => {
    const box = scroller.current;
    const inner = content.current;
    if (!box || !inner) return;
    // Meldet auch die Größe beim Start, dadurch beginnt der Chat unten
    const observer = new ResizeObserver(() => sticky.current && scrollToEnd());
    observer.observe(inner);
    observer.observe(box);
    let last = box.scrollTop;
    const onScroll = () => {
      const near = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END;
      // Wächst der Inhalt, ist man kurz nicht am Ende. Nur Hochscrollen löst die Haftung.
      if (near) sticky.current = true;
      else if (box.scrollTop < last) sticky.current = false;
      last = box.scrollTop;
      setAtEnd(near || sticky.current);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", onScroll);
    };
  }, [scrollToEnd]);

  return { scroller, content, atEnd, scrollToEnd };
}
