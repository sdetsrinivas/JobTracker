import { useRef, useEffect, type PointerEvent } from "react";

// Capture on the card so a release outside its original column is still delivered.
export function useCardDrag(
  drop: (stage: string, group: string) => void,
  open: () => void,
) {
  const moved = useRef(false);
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    cancel.current();
    moved.current = false;
    const card = e.currentTarget,
      board = card.closest<HTMLElement>(".board")!;
    const { clientX: x0, clientY: y0, pointerId } = e;
    let x = x0,
      y = y0,
      frame = 0;
    let preview: HTMLElement | undefined,
      target: HTMLElement | null = null;
    const hit = () =>
      document.elementFromPoint(x, y)?.closest<HTMLElement>(".lane") ?? null;
    function paint() {
      const bounds = board.getBoundingClientRect();
      const speed = (pos: number, min: number, max: number) =>
        pos < min + 28 ? -9 : pos > max - 28 ? 9 : 0;
      board.scrollBy(
        speed(x, bounds.left, bounds.right),
        speed(y, bounds.top, bounds.bottom),
      );
      const lane = hit();
      if (lane !== target) {
        target?.classList.remove("over");
        target = lane;
        target?.classList.add("over");
      }
      frame = requestAnimationFrame(paint);
    }
    function move(ev: globalThis.PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      x = ev.clientX;
      y = ev.clientY;
      if (!preview) {
        if (Math.hypot(x - x0, y - y0) < 5) return;
        moved.current = true;
        const rect = card.getBoundingClientRect();
        preview = card.cloneNode(true) as HTMLElement;
        preview.classList.add("preview");
        preview.setAttribute("aria-hidden", "true");
        Object.assign(preview.style, {
          width: rect.width + "px",
          left: rect.left + "px",
          top: rect.top + "px",
        });
        document.body.append(preview);
        card.classList.add("moving");
        paint();
      }
      preview.style.transform =
        "translate(" + (x - x0) + "px," + (y - y0) + "px)";
    }
    function stop() {
      cancelAnimationFrame(frame);
      preview?.remove();
      target?.classList.remove("over");
      card.classList.remove("moving");
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerup", finish);
      card.removeEventListener("lostpointercapture", stop);
      window.removeEventListener("keydown", escape);
      if (card.hasPointerCapture(pointerId))
        card.releasePointerCapture(pointerId);
      cancel.current = () => {};
    }
    function escape(ev: KeyboardEvent) {
      if (ev.key === "Escape") stop();
    }
    function finish(ev: globalThis.PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      x = ev.clientX;
      y = ev.clientY;
      const lane = preview && hit();
      stop();
      if (lane?.dataset.stage)
        drop(lane.dataset.stage, lane.dataset.group || "");
    }
    card.setPointerCapture(pointerId);
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerup", finish);
    card.addEventListener("lostpointercapture", stop);
    window.addEventListener("keydown", escape);
    cancel.current = stop;
  }
  return {
    onPointerDown: start,
    onClick: (e: React.MouseEvent) => {
      if (!moved.current || e.detail === 0) open();
    },
  };
}
