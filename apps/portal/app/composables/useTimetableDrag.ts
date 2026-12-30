import type { ShallowRef } from "vue";

/** What is being dragged: a lesson from its `weekday:slot`, or a subject from the list beside the grid. */
export type TimetableDrag = { from: string } | { courseId: string };

export interface TimetableDragState {
  source: string | null;
  over: string | null;
  blocked: boolean;
}

const START_AFTER_PX = 6;
/** On a touch screen the first moment belongs to scrolling. */
const HOLD_MS = 280;
const EDGE_PX = 48;

/**
 * Drag and drop between the squares of a timetable, with a mouse, pen or finger. SortableJS orders lists; here a lesson
 * lands on an exact square and may swap with the one that is there. Inside `root`:
 * - `data-drag-lesson="weekday:slot"` or `data-drag-course="id"` can be dragged;
 * - `data-drop-cell="weekday:slot"` takes them;
 * - `data-drag-day="weekday"` opens that day when a lesson is held over it (phones show one day).
 */
export function useTimetableDrag(root: Readonly<ShallowRef<HTMLElement | null>>, options: {
  enabled: () => boolean;
  /** Whether a square cannot take it, for example because the teacher is busy then. */
  isBlocked: (drag: TimetableDrag, to: string) => boolean;
  drop: (drag: TimetableDrag, to: string) => void;
  openDay: (weekday: number) => void;
}) {
  const state = reactive<TimetableDragState>({ source: null, over: null, blocked: false });

  let pressed: { element: HTMLElement; drag: TimetableDrag; x: number; y: number; touch: boolean } | null = null;
  let ghost: HTMLElement | null = null;
  let grab = { x: 0, y: 0 };
  let hold: ReturnType<typeof setTimeout> | undefined;
  let day: { weekday: number; timer: ReturnType<typeof setTimeout> } | null = null;

  function leaveDay() {
    if (day) clearTimeout(day.timer);
    day = null;
  }

  function stop() {
    clearTimeout(hold);
    leaveDay();
    ghost?.remove();
    ghost = null;
    pressed = null;
    Object.assign(state, { source: null, over: null, blocked: false });
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", stop);
    window.removeEventListener("keydown", onKey, true);
  }

  function start(x: number, y: number) {
    if (!pressed) return;
    const box = pressed.element.getBoundingClientRect();
    grab = { x: x - box.left, y: y - box.top };
    ghost = pressed.element.cloneNode(true) as HTMLElement;
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("timetable-ghost");
    Object.assign(ghost.style, { width: `${box.width}px`, height: `${box.height}px` });
    document.body.append(ghost);
    if ("from" in pressed.drag) state.source = pressed.drag.from;
    place(x, y);
  }

  function place(x: number, y: number) {
    if (!ghost || !pressed) return;
    ghost.style.transform = `translate(${x - grab.x}px, ${y - grab.y}px)`;
    const under = document.elementFromPoint(x, y);
    const cell = under?.closest<HTMLElement>("[data-drop-cell]")?.dataset["dropCell"] ?? null;
    state.over = cell !== state.source
      ? cell
      : null;
    state.blocked = state.over !== null && options.isBlocked(pressed.drag, state.over);

    const weekday = Number(under?.closest<HTMLElement>("[data-drag-day]")?.dataset["dragDay"] ?? 0);
    if (weekday !== (day?.weekday ?? 0)) {
      leaveDay();
      if (weekday) {
        day = {
          weekday,
          timer: setTimeout(() => options.openDay(weekday), 350),
        };
      }
    }
    // A long day does not fit on every screen.
    const panel = root.value?.closest("[data-slot=body]") ?? document.documentElement;
    const area = panel.getBoundingClientRect();
    if (y < Math.max(area.top, 0) + EDGE_PX) panel.scrollBy({ top: -12 });
    else if (y > Math.min(area.bottom, window.innerHeight) - EDGE_PX) panel.scrollBy({ top: 12 });
  }

  function onMove(event: PointerEvent) {
    if (!pressed) return;
    if (ghost) {
      place(event.clientX, event.clientY);
      return;
    }
    const moved = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
    if (moved < START_AFTER_PX) return;
    // A finger that moves at once is scrolling.
    if (pressed.touch) stop();
    else start(event.clientX, event.clientY);
  }

  function onUp() {
    if (ghost && pressed) {
      const { drag } = pressed;
      const { over } = state;
      // The click that ends a drag must not open the lesson.
      const swallow = (event: MouseEvent) => {
        event.stopPropagation();
        event.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      stop();
      if (over) options.drop(drag, over);
      return;
    }
    stop();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    stop();
  }

  function onDown(event: PointerEvent) {
    if (!options.enabled() || event.button !== 0 || !event.isPrimary) return;
    const element = (event.target as HTMLElement).closest<HTMLElement>("[data-drag-lesson], [data-drag-course]");
    if (!element) return;
    stop();
    const { dragLesson: from, dragCourse: courseId } = element.dataset;
    const drag = from
      ? { from }
      : { courseId: courseId! };
    const { clientX: x, clientY: y } = event;
    pressed = {
      element,
      drag,
      x,
      y,
      touch: event.pointerType === "touch",
    };
    // The square itself may leave the page when another day opens, so its own touches are watched too.
    if (pressed.touch) {
      element.addEventListener("touchmove", onTouchMove, { passive: false });
      hold = setTimeout(start, HOLD_MS, x, y);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", onKey, true);
  }

  /** While something is being dragged the page must not scroll under the finger. */
  function onTouchMove(event: TouchEvent) {
    if (ghost && event.cancelable) event.preventDefault();
  }
  /** Holding a finger down would otherwise open the browser's menu. */
  function onMenu(event: Event) {
    if (ghost || pressed?.touch) event.preventDefault();
  }

  watch(root, (element, _previous, onCleanup) => {
    if (!element) return;
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    element.addEventListener("contextmenu", onMenu);
    onCleanup(() => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("touchmove", onTouchMove);
      element.removeEventListener("contextmenu", onMenu);
    });
  }, { flush: "post" });
  onBeforeUnmount(stop);

  return state;
}
