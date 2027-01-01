<script lang="ts" setup>
// Interactive 3D WebGPU (with 3D-extruded Canvas 2D fallback) beveled cube field for the hero
// background, modeled on Nitro's CubeField; Nuxt UI has no 3D GPU canvas component.
import type { CopyArea, CubePalette, CubeRenderer, CubeScene, Rgb } from "~/lib/cubeLogo";
import {
  buildHeroCubeField,
  createCanvas2dCubeRenderer,
  createWebGpuCubeRenderer,
  CubeSimulation,
  PointerLight,
  Tilt,
} from "~/lib/cubeLogo";

const { copy = null } = defineProps<{
  /** Holds the words in front of the cubes, one block per child. */
  copy?: HTMLElement | null;
}>();

const BLEED = 1;
/** Pixels around the words where cubes soften so the hero copy stands out cleanly. */
const COPY_ROOM = 26;
const REST: readonly [number, number] = [-0.07, 0.05];

const canvas = ref<HTMLCanvasElement>();
const canvasKey = ref<number>(0);

const colorMode = useColorMode();
const { primaryColor } = useTenant();

function cssToRgb(expression: string, fallback: Rgb): Rgb {
  const probe = document.createElement("canvas");
  probe.width = 1;
  probe.height = 1;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) return fallback;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = expression;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data;
  if (a === 0) return fallback;
  return [r / 255, g / 255, b / 255];
}

function readPalette(): CubePalette {
  const styles = getComputedStyle(document.documentElement);
  const isDark = document.documentElement.classList.contains("dark");
  const primaryRaw = styles.getPropertyValue("--ui-primary").trim() || (isDark ? "#6db893" : "#2f6b4f");
  const neutralRaw = isDark ? "#28332d" : "#dce4df";
  return {
    neutral: cssToRgb(neutralRaw, isDark
      ? [0.16, 0.2, 0.18]
      : [0.86, 0.89, 0.87]),
    accent: cssToRgb(primaryRaw, isDark
      ? [0.43, 0.72, 0.58]
      : [0.18, 0.42, 0.31]),
    isDark,
  };
}

/** The school's colour may be applied a moment after this starts, so it is looked at again while drawing. */
let paletteKey = "";
function refreshPalette(scene: CubeScene) {
  const root = document.documentElement;
  const key = `${getComputedStyle(root).getPropertyValue("--ui-primary")}|${root.classList.contains("dark")}`;
  if (key === paletteKey) return;
  paletteKey = key;
  scene.palette = readPalette();
}

/** Where the words are, in the canvas's own measure, with a little room around them. */
function readCopy(el: HTMLCanvasElement): CopyArea[] {
  const box = el.getBoundingClientRect();
  if (box.height === 0) return [];
  return Array.from(copy?.children ?? [], (block) => {
    const { left, top, width, height } = block.getBoundingClientRect();
    return [
      ((left + width / 2 - box.left - box.width / 2) / box.height) * BLEED,
      ((top + height / 2 - box.top) / box.height - 0.5) * BLEED,
      ((width / 2 + COPY_ROOM) / box.height) * BLEED,
      ((height / 2 + COPY_ROOM) / box.height) * BLEED,
    ] as const;
  });
}

let dispose: (() => void) | undefined;
let activeScene: CubeScene | null = null;
let repaint: (() => void) | null = null;
let remeasure: (() => void) | null = null;
let unmounted = false;

watch([
  () => colorMode.value,
  primaryColor,
], () => {
  requestAnimationFrame(() => {
    if (!activeScene) return;
    refreshPalette(activeScene);
    repaint?.();
  });
});

// Parent template refs mount after child onMounted, so re-measure as soon as `copy` arrives.
watch(() => copy, (el) => {
  if (el) {
    requestAnimationFrame(() => remeasure?.());
  }
}, { flush: "post" });

onMounted(start);
onBeforeUnmount(() => {
  unmounted = true;
  repaint = null;
  remeasure = null;
  activeScene = null;
  dispose?.();
  dispose = undefined;
});

async function start() {
  const el = canvas.value;
  if (!el) return;

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const compact = window.innerWidth < 640;
  const field = buildHeroCubeField(compact);
  if (field.cubes.length === 0) return;

  const scene: CubeScene = {
    field,
    cubes: new CubeSimulation(field.cubes, still),
    tilt: new Tilt(REST[0], REST[1]),
    light: new PointerLight(),
    palette: readPalette(),
    bleed: BLEED,
    copy: [],
  };
  activeScene = scene;

  if ("gpu" in navigator) {
    const renderer = await createWebGpuCubeRenderer(el, scene).catch(() => null);
    if (unmounted) {
      renderer?.dispose?.();
      return;
    }
    if (renderer) {
      dispose = run(el, scene, renderer, still);
      void renderer.lost?.then(async () => {
        if (!unmounted) {
          dispose?.();
          await startFallback(scene, still);
        }
      });
      return;
    }
    await startFallback(scene, still);
    return;
  }

  dispose = run(el, scene, createCanvas2dCubeRenderer(el, scene), still);
}

async function startFallback(scene: CubeScene, still: boolean) {
  dispose = undefined;
  canvasKey.value++;
  await nextTick();
  if (!unmounted && canvas.value) {
    dispose = run(canvas.value, scene, createCanvas2dCubeRenderer(canvas.value, scene), still);
  }
}

function run(
  el: HTMLCanvasElement,
  scene: CubeScene,
  renderer: CubeRenderer,
  still: boolean,
): () => void {
  const { cubes, tilt, light } = scene;
  let visible = true;
  let frame = 0;
  let last = 0;
  let lastMove = 0;

  function tick(now: number) {
    const seconds = Math.min(now - last, 50) / 1000;
    cubes.advance(seconds);
    tilt.advance(seconds);
    light.advance(seconds);
    last = now;
    refreshPalette(scene);
    renderer.draw();
    const resting = cubes.resting && tilt.resting && light.resting;
    frame = visible && !resting
      ? requestAnimationFrame(tick)
      : 0;
  }

  function wake() {
    if (visible && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  repaint = () => renderer.draw();

  /** Converts viewport pointer position into aspect-aware canvas world coordinates. */
  function locate(event: MouseEvent) {
    const box = el.getBoundingClientRect();
    const width = Math.max(1, box.width);
    const height = Math.max(1, box.height);
    const aspect = width / height;
    const u = (event.clientX - box.left) / width;
    const v = (event.clientY - box.top) / height;
    const inside = u >= -0.05 && u <= 1.05 && v >= -0.05 && v <= 1.05;
    return {
      x: (u - 0.5) * aspect * BLEED,
      y: (v - 0.5) * BLEED,
      inside,
    };
  }

  let hovering = false;

  function onPointerMove(event: PointerEvent) {
    if (!visible) return;
    const { x, y, inside } = locate(event);
    const nx = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    const ny = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    tilt.aim(nx, ny);
    wake();

    if (inside) {
      const [px, py] = tilt.unproject(x, y);
      cubes.movePointer(px, py, (event.timeStamp - lastMove) / 1000);
      light.move(px, py);
      lastMove = event.timeStamp;
      hovering = true;
    }
    else if (hovering) {
      hovering = false;
      cubes.releasePointer();
      light.release();
    }
  }

  function onPointerDown(event: PointerEvent) {
    if (still || event.button !== 0 || !visible) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("a, button, input, textarea, select, [role='tab'], [role='tablist']")) return;
    const { x, y, inside } = locate(event);
    if (inside) {
      cubes.explode(...tilt.unproject(x, y));
      wake();
    }
  }

  function onPointerGone() {
    hovering = false;
    cubes.releasePointer();
    light.release();
    tilt.aim(0, 0);
    wake();
  }

  function onPointerUp(event: PointerEvent) {
    if (event.pointerType !== "mouse") {
      onPointerGone();
    }
  }

  const listeners = new AbortController();
  const passiveOptions = { passive: true, signal: listeners.signal };

  let observedCopy: HTMLElement | null = null;
  const resizing = new ResizeObserver(() => measure());
  resizing.observe(el);

  function syncCopyObservers() {
    if (!copy || copy === observedCopy) return;
    observedCopy = copy;
    for (const block of copy.children) resizing.observe(block);
    copy.addEventListener("animationend", measure, passiveOptions);
  }

  function measure() {
    syncCopyObservers();
    renderer.resize?.();
    scene.copy = readCopy(el);
    renderer.draw();
  }

  const viewing = new IntersectionObserver(
    ([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) {
        wake();
      }
      else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    { threshold: 0.05 },
  );
  viewing.observe(el);

  syncCopyObservers();
  remeasure = measure;
  window.addEventListener("pointerdown", onPointerDown, passiveOptions);
  if (!still) {
    window.addEventListener("pointermove", onPointerMove, passiveOptions);
    window.addEventListener("pointerup", onPointerUp, passiveOptions);
    window.addEventListener("pointercancel", onPointerGone, passiveOptions);
    document.documentElement.addEventListener("pointerleave", onPointerGone, passiveOptions);
  }

  measure();
  wake();

  return () => {
    cancelAnimationFrame(frame);
    resizing.disconnect();
    viewing.disconnect();
    listeners.abort();
    renderer.dispose?.();
  };
}
</script>

<template>
  <canvas
    :key="canvasKey"
    ref="canvas"
    class="absolute inset-0 opacity-35 size-full pointer-events-none"
    aria-hidden="true"
  />
</template>
