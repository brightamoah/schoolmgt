/**
 * Interactive 3D beveled voxel-cube field for the hero background.
 * Built on Nitro's CubeField architecture: fixed-step spring-damper physics,
 * spring-damped 3D perspective tilt with exact aspect-aware pointer unprojection,
 * procedural beveled-cube WebGPU renderer (4x MSAA), and a 3D-extruded Canvas 2D fallback.
 */

export type Rgb = [number, number, number];

export interface CubePalette {
  neutral: Rgb;
  accent: Rgb;
  isDark: boolean;
}

export interface FieldCube {
  /** Centre in aspect-aware viewport heights: y in [-0.5, 0.5], x in [-0.5*aspect, 0.5*aspect]. */
  x: number;
  y: number;
  /** 0 = subtle architectural surface cube, 1 = school primary accent cube. */
  kind: 0 | 1;
  /** Relative size scale (0.55..1.0) so cubes taper organically toward the headline. */
  scale: number;
  /** Share of pointer force the cube yields to. */
  looseness: number;
}

export interface CubeFieldData {
  cubes: FieldCube[];
  /** Base edge length of one cube, in viewport heights. */
  cubeSize: number;
}

/** An area of the canvas with words in it: its centre and half its size, in viewport heights. */
export type CopyArea = readonly [x: number, y: number, halfWidth: number, halfHeight: number];

/** How many areas the renderers look at. */
export const MAX_COPY_AREAS = 8;
/** How far from the words a cube has its full colour again, in viewport heights. */
const COPY_EDGE = 0.075;
/** Turns the school's colour on (`true`) or off (`false`, grey) for cubes behind the hero text. */
const COLOUR_BEHIND_TEXT = false;
/** How strong cubes behind the hero text are: 0 hides them, 1 shows them like all the others. */
const COPY_STRENGTH = 0.4;

export interface CubeScene {
  field: CubeFieldData;
  cubes: CubeSimulation;
  tilt: Tilt;
  light: PointerLight;
  palette: CubePalette;
  bleed: number;
  /** Cubes behind these stay, but lose their colour, so the words in front are easy to read. */
  copy: CopyArea[];
}

export interface CubeRenderer {
  draw: () => void;
  resize?: () => void;
  lost?: Promise<unknown>;
  dispose?: () => void;
}

// ── Architectural Hero Background Cube Field Generator ───────────────────────────────────────────

function stableRandom(i: number, seed: number): number {
  const v = Math.sin(i * 127.1 + seed * 311.7 + 1.3) * 43_758.5453;
  return v - Math.floor(v);
}

/**
 * Generates a continuous architectural 3D micro-cube field across the entire hero backdrop, also behind
 * the words: there the renderers take the colour out of the cubes (`CubeScene.copy`).
 */
export function buildHeroCubeField(compact = false): CubeFieldData {
  const step = compact
    ? 0.044
    : 0.035;
  const cubeSize = step * 0.74;
  const halfCols = compact
    ? 12
    : 32;
  const halfRows = compact
    ? 12
    : 15;

  const cubes: FieldCube[] = [];
  let index = 0;

  for (let row = -halfRows; row <= halfRows; row++) {
    for (let col = -halfCols; col <= halfCols; col++) {
      index++;
      const x = col * step;
      const y = row * step;

      // Smooth radial distance from the centered hero copy — tapers density gently without creating a hole
      const centerDist = Math.hypot(x / (compact ? 0.34 : 0.48), (y + 0.16) / 0.24);
      const edgeWeight = Math.min(1, centerDist);

      // Organic cluster wave so the field feels sculpted rather than like a rigid grid
      const wave = 0.5 + 0.5 * Math.sin(x * 6.2 + y * 4.4) * Math.cos(x * 3.4 - y * 6.0);
      const keepChance = 0.36 + edgeWeight * 0.32 + wave * 0.16;
      if (stableRandom(index, 1) > keepChance) continue;

      const isAccent = stableRandom(index, 5) < (0.18 + edgeWeight * 0.1 + wave * 0.12)
        ? 1
        : 0;
      const scale = 0.62 + edgeWeight * 0.26 + stableRandom(index, 13) * 0.14;

      cubes.push({
        x,
        y,
        kind: isAccent,
        scale,
        looseness: 0.8 + stableRandom(index, 14) * 0.35,
      });
    }
  }

  return { cubes, cubeSize };
}

// ── Fixed-Step 3D Cube Physics Simulation ────────────────────────────────────────────────────────

const ASSEMBLE_SECONDS = 1.4;
const STEP = 1 / 120;
const SPRING = 92;
const DAMPING = 11.5;
const REACH = 0.24;
const PUSH = 18;
const DRAG = 10;
const MAX_POINTER_SPEED = 5.5;
const FLIGHT_DRAG = 3.0;
const FLIGHT_SECONDS = 0.28;
const RETURN_SECONDS = 0.72;

function easeQuart(x: number): number {
  return x < 0.5
    ? 8 * x ** 4
    : 1 - (-2 * x + 2) ** 4 / 2;
}

export class CubeSimulation {
  readonly count: number;
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  readonly dz: Float32Array;

  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly vz: Float32Array;
  private readonly pointer = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  };

  private time = 0;
  private sinceExplosion = Number.POSITIVE_INFINITY;
  private pending = 0;
  private moving = true;

  constructor(
    private readonly cubes: FieldCube[],
    assembled: boolean,
  ) {
    this.count = cubes.length;
    this.dx = new Float32Array(this.count);
    this.dy = new Float32Array(this.count);
    this.dz = new Float32Array(this.count);
    this.vx = new Float32Array(this.count);
    this.vy = new Float32Array(this.count);
    this.vz = new Float32Array(this.count);
    if (assembled) {
      this.time = ASSEMBLE_SECONDS;
      this.moving = false;
    }
  }

  get resting(): boolean {
    return this.time >= ASSEMBLE_SECONDS && !this.moving;
  }

  get exploded(): boolean {
    return this.sinceExplosion < Number.POSITIVE_INFINITY;
  }

  movePointer(x: number, y: number, seconds: number) {
    const { pointer } = this;
    if (pointer.active && seconds > 0) {
      const vx = (x - pointer.x) / seconds;
      const vy = (y - pointer.y) / seconds;
      const limit = Math.min(1, MAX_POINTER_SPEED / (Math.hypot(vx, vy) || 1));
      pointer.vx = vx * limit;
      pointer.vy = vy * limit;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
    this.moving = true;
  }

  releasePointer() {
    this.pointer.active = false;
    this.moving = true;
  }

  explode(x: number, y: number) {
    for (let i = 0; i < this.count; i++) {
      const cube = this.cubes[i]!;
      const ox = cube.x + this.dx[i]! - x;
      const oy = cube.y + this.dy[i]! - y;
      const distance = Math.hypot(ox, oy) || 1e-3;
      if (distance > 1.1) continue;
      const falloff = Math.exp(-distance * 2.1);
      const speed = (0.45 + 2.1 * stableRandom(i, 6)) * falloff;
      const spin = (stableRandom(i, 8) - 0.5) * 0.9;
      this.vx[i]! += (ox / distance - (oy / distance) * spin) * speed;
      this.vy[i]! += (oy / distance + (ox / distance) * spin) * speed;
      this.vz[i]! += (0.35 - stableRandom(i, 11) * 1.35) * 2.2 * falloff;
    }
    this.sinceExplosion = 0;
    this.moving = true;
  }

  advance(seconds: number) {
    this.time += seconds;
    this.pending += seconds;
    while (this.pending >= STEP) {
      this.pending -= STEP;
      this.step();
    }
  }

  assembly(i: number): number {
    return easeQuart(this.progress(i));
  }

  progress(i: number): number {
    const progress = this.time / ASSEMBLE_SECONDS;
    return Math.min(1, Math.max(0, (progress - stableRandom(i, 9) * 0.4) / 0.6));
  }

  scatter(i: number): [x: number, y: number] {
    const angle = stableRandom(i, 3) * Math.PI * 2;
    const radius = 0.16 + stableRandom(i, 4) * 0.42;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }

  private grip(i: number): number {
    const t = (this.sinceExplosion - FLIGHT_SECONDS * (1 + stableRandom(i, 12))) / RETURN_SECONDS;
    return t >= 1
      ? 1
      : Math.max(0, t) ** 2;
  }

  private step() {
    const { pointer, dx, dy, dz, vx, vy, vz } = this;
    this.sinceExplosion += STEP;
    let energy = 0;

    for (let i = 0; i < this.count; i++) {
      const grip = this.grip(i);
      const spring = SPRING * grip;
      const damping = FLIGHT_DRAG + (DAMPING - FLIGHT_DRAG) * grip;
      let ax = -spring * dx[i]! - damping * vx[i]!;
      let ay = -spring * dy[i]! - damping * vy[i]!;
      let az = -spring * dz[i]! - damping * vz[i]!;

      if (pointer.active) {
        const cube = this.cubes[i]!;
        const ox = cube.x + dx[i]! - pointer.x;
        const oy = cube.y + dy[i]! - pointer.y;
        const distance = Math.hypot(ox, oy) || 1e-3;
        if (distance < REACH) {
          const near = (1 - distance / REACH) ** 2;
          const weight = (0.7 + stableRandom(i, 7) * 0.6) * cube.looseness * grip;
          ax += ((ox / distance) * PUSH + pointer.vx * DRAG) * near * weight;
          ay += ((oy / distance) * PUSH + pointer.vy * DRAG) * near * weight;
          // Lift nearby cubes slightly forward toward the viewer on hover
          az -= near * 14 * weight;
        }
      }

      vx[i]! += ax * STEP;
      vy[i]! += ay * STEP;
      vz[i]! += az * STEP;
      dx[i]! += vx[i]! * STEP;
      dy[i]! += vy[i]! * STEP;
      dz[i]! += vz[i]! * STEP;
      energy = Math.max(
        energy,
        Math.abs(vx[i]!),
        Math.abs(vy[i]!),
        Math.abs(vz[i]!),
        Math.abs(ax) * STEP,
      );
    }

    pointer.vx *= 0.94;
    pointer.vy *= 0.94;

    this.moving = energy > 0.002 || this.sinceExplosion < FLIGHT_SECONDS * 2 + RETURN_SECONDS;
    if (!this.moving) {
      this.sinceExplosion = Number.POSITIVE_INFINITY;
      dz.fill(0);
      if (!pointer.active) {
        dx.fill(0);
        dy.fill(0);
        vx.fill(0);
        vy.fill(0);
      }
    }
  }
}

// ── Spring-Damped 3D Parallax Tilt & Exact Pointer Unprojection ──────────────────────────────────

export const CAMERA = 2.6;
const MAX_ANGLE = (11 * Math.PI) / 180;
const TILT_SPRING = 48;
const TILT_DAMPING = 12;

function lean(rest: number, towards: number): number {
  const share = Math.max(-1, Math.min(1, towards));
  return rest + share * (MAX_ANGLE - Math.sign(share) * rest);
}

export class Tilt {
  private yaw: number;
  private pitch: number;
  private yawSpeed = 0;
  private pitchSpeed = 0;
  private targetYaw: number;
  private targetPitch: number;
  private pending = 0;

  private sinYaw = 0;
  private cosYaw = 1;
  private sinPitch = 0;
  private cosPitch = 1;

  constructor(
    private readonly restYaw = 0,
    private readonly restPitch = 0,
  ) {
    this.yaw = this.targetYaw = restYaw;
    this.pitch = this.targetPitch = restPitch;
    this.turnTo();
  }

  get resting(): boolean {
    return this.yaw === this.targetYaw && this.pitch === this.targetPitch;
  }

  aim(x: number, y: number) {
    this.targetYaw = lean(this.restYaw, x);
    this.targetPitch = lean(this.restPitch, y);
  }

  advance(seconds: number) {
    if (this.resting) return;
    this.pending += seconds;
    while (this.pending >= STEP) {
      this.pending -= STEP;
      this.yawSpeed += (TILT_SPRING * (this.targetYaw - this.yaw) - TILT_DAMPING * this.yawSpeed) * STEP;
      this.pitchSpeed += (TILT_SPRING * (this.targetPitch - this.pitch) - TILT_DAMPING * this.pitchSpeed) * STEP;
      this.yaw += this.yawSpeed * STEP;
      this.pitch += this.pitchSpeed * STEP;
    }
    const away = Math.abs(this.targetYaw - this.yaw) + Math.abs(this.targetPitch - this.pitch);
    if (away + Math.abs(this.yawSpeed) + Math.abs(this.pitchSpeed) < 0.001) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.yawSpeed = 0;
      this.pitchSpeed = 0;
    }
    this.turnTo();
  }

  get turn(): [number, number, number, number] {
    return [
      this.sinYaw,
      this.cosYaw,
      this.sinPitch,
      this.cosPitch,
    ];
  }

  get back(): [number, number] {
    return [-this.sinYaw, -this.cosYaw * this.sinPitch];
  }

  project(x: number, y: number, z = 0): [x: number, y: number] {
    const depth = x * this.sinYaw + z * this.cosYaw;
    const scale = CAMERA / (CAMERA + y * this.sinPitch + depth * this.cosPitch);
    return [
      (x * this.cosYaw - z * this.sinYaw) * scale,
      (y * this.cosPitch - depth * this.sinPitch) * scale,
    ];
  }

  unproject(x: number, y: number): [x: number, y: number] {
    const zx = this.sinYaw * this.cosPitch;
    const zy = this.sinPitch;
    const a = CAMERA * this.cosYaw - x * zx;
    const b = -x * zy;
    const c = -CAMERA * this.sinYaw * this.sinPitch - y * zx;
    const d = CAMERA * this.cosPitch - y * zy;
    const determinant = a * d - b * c;
    return [
      (CAMERA * (x * d - y * b)) / determinant,
      (CAMERA * (y * a - x * c)) / determinant,
    ];
  }

  private turnTo() {
    this.sinYaw = Math.sin(this.yaw);
    this.cosYaw = Math.cos(this.yaw);
    this.sinPitch = Math.sin(this.pitch);
    this.cosPitch = Math.cos(this.pitch);
  }
}

// ── Hovering Pointer Light ───────────────────────────────────────────────────────────────────────

export class PointerLight {
  x = 0;
  y = 0;
  strength = 0;
  private target = 0;

  get resting(): boolean {
    return this.strength === this.target;
  }

  move(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.target = 1;
  }

  release() {
    this.target = 0;
  }

  advance(seconds: number) {
    this.strength += (this.target - this.strength) * (1 - Math.exp(-seconds * 7));
    if (Math.abs(this.target - this.strength) < 0.004) {
      this.strength = this.target;
    }
  }
}

// ── WebGPU Beveled 3D Cube Renderer (4x MSAA, zero external libraries) ───────────────────────────

const GPU_THICKNESS = 0.04;
const BOX_VERTICES = 36;

const WGSL_SHADER = `
struct Params {
  turn: vec4f,
  light: vec4f,
  metrics: vec4f,
  neutralColor: vec4f,
  accentColor: vec4f,
  copy: array<vec4f, ${MAX_COPY_AREAS}>,
};

@group(0) @binding(0) var<uniform> params: Params;

struct CubeIn {
  @builtin(vertex_index) vertex: u32,
  @location(0) homeScale: vec4f,
  @location(1) axis: vec3f,
  @location(2) offset: vec4f,
};

struct FragIn {
  @builtin(position) position: vec4f,
  @location(0) viewPos: vec3f,
  @location(1) localPos: vec3f,
  @location(2) @interpolate(flat) extent: vec3f,
  @location(3) @interpolate(flat) baseColor: vec3f,
  @location(4) @interpolate(flat) spin: vec4f,
  @location(5) @interpolate(flat) torn: f32,
  @location(6) @interpolate(flat) vivid: f32,
};

const NEAR = 0.4;
const FAR = 7.0;
const LIGHT_HEIGHT = 0.22;

fn corner(vertex: u32) -> vec3f {
  var quad = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0),
    vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0),
  );
  let face = vertex / 6u;
  let p = vec3f(quad[vertex % 6u], select(-1.0, 1.0, face >= 3u));
  switch face % 3u {
    case 0u: { return p.zxy; }
    case 1u: { return p.xzy; }
    default: { return p; }
  }
}

fn rotateQuat(p: vec3f, q: vec4f) -> vec3f {
  return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p);
}

fn applyTilt(p: vec3f) -> vec3f {
  let t = params.turn;
  let depth = p.x * t.x + p.z * t.y;
  return vec3f(p.x * t.y - p.z * t.x, p.y * t.w - depth * t.z, p.y * t.z + depth * t.w);
}

// 0 behind the words, 1 away from them. The edge differs a little per cube, so it does not look cut out.
fn vividness(p: vec2f, uneven: f32) -> f32 {
  var away = 10.0;
  for (var i = 0u; i < u32(params.accentColor.w); i++) {
    let area = params.copy[i];
    away = min(away, length(max(abs(p - area.xy) - area.zw, vec2f(0.0))));
  }
  return smoothstep(0.0, ${COPY_EDGE}, away - uneven * ${COPY_EDGE} * 0.4);
}

@vertex
fn vsMain(cube: CubeIn) -> FragIn {
  let bleed = params.light.w;
  let cubeSize = params.metrics.x * cube.homeScale.w;
  let thickness = params.metrics.y * cube.homeScale.w;
  let camera = params.metrics.z;
  let aspect = params.metrics.w;

  let away = length(cube.offset.xyz);
  let torn = smoothstep(0.02, 0.22, away);
  let size = cubeSize * cube.offset.w * (1.0 + min(away * 2.4, 0.28));
  let extent = vec3f(size, size, mix(thickness * cube.offset.w, size, torn)) / 2.0;
  let angle = min(away * 5.2, 6.2) / 2.0;
  let spin = vec4f(cube.axis * sin(angle), cos(angle));

  let localPos = corner(cube.vertex) * extent;
  let lift = min(away, 0.14) * 0.55;
  let center = vec3f(cube.homeScale.xy, extent.z - lift) + cube.offset.xyz;
  let viewPos = applyTilt(center + rotateQuat(localPos, spin));

  let dist = camera + viewPos.z;
  let w = dist / camera;
  let zDepth = (dist - NEAR) * FAR / (FAR - NEAR) / camera;

  let middle = applyTilt(center);
  let vivid = vividness(middle.xy * camera / (camera + middle.z), fract(cube.homeScale.w * 97.0));
  let isAccent = step(0.5, cube.homeScale.z)${COLOUR_BEHIND_TEXT ? "" : " * vivid"};
  var output: FragIn;
  output.position = vec4f(vec2f(viewPos.x / aspect, -viewPos.y) * 2.0 / bleed, zDepth, w);
  output.viewPos = viewPos;
  output.localPos = localPos;
  output.extent = extent;
  output.baseColor = mix(params.neutralColor.rgb, params.accentColor.rgb, isAccent);
  output.spin = spin;
  output.torn = torn;
  output.vivid = vivid;
  return output;
}

@fragment
fn fsMain(frag: FragIn) -> @location(0) vec4f {
  let camera = params.metrics.z;
  let isDark = params.neutralColor.w;

  let bevel = frag.extent.x * 0.34;
  let past = max(abs(frag.localPos) - (frag.extent - bevel), vec3f(0.0));
  let normal = applyTilt(rotateQuat(normalize(sign(frag.localPos) * past + vec3f(0.0, 0.0, -1e-6)), frag.spin));
  let eye = normalize(vec3f(0.0, 0.0, -camera) - frag.viewPos);

  let sun = normalize(vec3f(-0.48, -0.78, -1.0));
  let sky = 0.5 - 0.5 * normal.y;
  let baseAmbient = mix(0.24, 0.10, isDark);
  var diffuse = baseAmbient + 0.16 * sky + 1.05 * max(dot(normal, sun), 0.0);
  var shine = 0.22 * pow(max(dot(normal, normalize(sun + eye)), 0.0), 44.0);

  let toLight = applyTilt(vec3f(params.light.xy, -LIGHT_HEIGHT)) - frag.viewPos;
  let lamp = normalize(toLight);
  let near = params.light.z * exp(-dot(toLight, toLight) * 6.5) * mix(0.15, 1.0, frag.vivid);
  let lampDiffuse = near * 0.95 * max(dot(normal, lamp), 0.0);
  let lampShine = near * 0.78 * pow(max(dot(normal, normalize(lamp + eye)), 0.0), 22.0);
  diffuse += lampDiffuse;
  shine += lampShine;

  // Tint the pointer highlight subtly with the school's primary accent color
  let lampTint = mix(vec3f(1.0), params.accentColor.rgb, 0.55);
  let deep = (frag.localPos.z + frag.extent.z) / max(2.0 * frag.extent.z, 1e-5);
  let open = mix(1.0 - 0.65 * smoothstep(0.0, 1.0, deep), 1.0, frag.torn);

  let lit = frag.baseColor * diffuse + vec3f(shine) * mix(vec3f(1.0), lampTint, clamp(near, 0.0, 1.0)) + params.accentColor.rgb * (lampDiffuse * 0.28 + frag.torn * 0.12);
  let linearColor = lit * open;
  let strength = mix(${COPY_STRENGTH}, 1.0, frag.vivid);
  return vec4f(pow(clamp(linearColor, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)) * strength, strength);
}
`;

const GPU_BUFFER_COPY_DST = 0x0008;
const GPU_BUFFER_VERTEX = 0x0020;
const GPU_BUFFER_UNIFORM = 0x0040;
const GPU_TEXTURE_RENDER_ATTACHMENT = 0x0010;

interface WebGpuTexture {
  readonly width: number;
  readonly height: number;
  createView: () => unknown;
  destroy: () => void;
}

interface WebGpuBuffer {
  destroy: () => void;
}

interface WebGpuRenderPass {
  setPipeline: (pipeline: unknown) => void;
  setBindGroup: (index: number, group: unknown) => void;
  setVertexBuffer: (slot: number, buffer: WebGpuBuffer) => void;
  draw: (vertexCount: number, instanceCount: number) => void;
  end: () => void;
}

interface WebGpuShaderModule {
  getCompilationInfo?: () => Promise<{ messages: Array<{ type: string; message: string }> }>;
}

interface WebGpuDevice {
  lost?: Promise<unknown>;
  queue: {
    writeBuffer: (
      buffer: WebGpuBuffer,
      offset: number,
      data: ArrayBufferView | ArrayBufferLike,
      dataOffset?: number,
      size?: number,
    ) => void;
    submit: (commands: unknown[]) => void;
  };
  pushErrorScope: (filter: string) => void;
  popErrorScope: () => Promise<{ message: string } | null>;
  createShaderModule: (desc: { code: string }) => WebGpuShaderModule;
  createRenderPipeline: (desc: unknown) => { getBindGroupLayout: (index: number) => unknown };
  createBuffer: (desc: { size: number; usage: number }) => WebGpuBuffer;
  createBindGroup: (desc: unknown) => unknown;
  createTexture: (desc: {
    size: [number, number];
    format: string;
    sampleCount?: number;
    usage: number;
  }) => WebGpuTexture;
  createCommandEncoder: () => {
    beginRenderPass: (desc: unknown) => WebGpuRenderPass;
    finish: () => unknown;
  };
  destroy: () => void;
}

interface WebGpuContext {
  configure: (config: { device: WebGpuDevice; format: string; alphaMode: string }) => void;
  getCurrentTexture: () => WebGpuTexture;
}

interface WebGpuNavigator {
  requestAdapter: (options?: { powerPreference?: string }) => Promise<{ requestDevice: () => Promise<WebGpuDevice> } | null>;
  getPreferredCanvasFormat: () => string;
}

function cubeAxis(i: number): [number, number, number] {
  const z = 1 - 2 * ((i * 0.618_034) % 1);
  const radius = Math.sqrt(Math.max(0, 1 - z * z));
  const angle = i * 2.399_963;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius, z];
}

function toLinear(rgb: Rgb): Rgb {
  return [rgb[0] ** 2.2, rgb[1] ** 2.2, rgb[2] ** 2.2];
}

export async function createWebGpuCubeRenderer(
  canvas: HTMLCanvasElement,
  scene: CubeScene,
): Promise<CubeRenderer | null> {
  const gpu = (navigator as Navigator & { gpu?: WebGpuNavigator }).gpu;
  if (!gpu) return null;

  const adapter = await gpu.requestAdapter({ powerPreference: "low-power" })
    ?? await gpu.requestAdapter();
  if (!adapter) return null;

  const device = await adapter.requestDevice();
  const format = gpu.getPreferredCanvasFormat();

  device.pushErrorScope("validation");
  const module = device.createShaderModule({ code: WGSL_SHADER });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module,
      entryPoint: "vsMain",
      buffers: [
        {
          arrayStride: 28,
          stepMode: "instance",
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x4" },
            { shaderLocation: 1, offset: 16, format: "float32x3" },
          ],
        },
        {
          arrayStride: 16,
          stepMode: "instance",
          attributes: [
            { shaderLocation: 2, offset: 0, format: "float32x4" },
          ],
        },
      ],
    },
    fragment: {
      module,
      entryPoint: "fsMain",
      targets: [
        { format },
      ],
    },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count: 4 },
  });

  const info = await module.getCompilationInfo?.();
  const shaderError = info?.messages.some(m => m.type === "error") ?? false;
  const validationError = await device.popErrorScope();
  if (shaderError || validationError) {
    device.destroy();
    return null;
  }

  const context = canvas.getContext("webgpu") as WebGpuContext | null;
  if (!context) {
    device.destroy();
    return null;
  }
  context.configure({ device, format, alphaMode: "premultiplied" });

  const { field, cubes, tilt, light, bleed } = scene;
  const staticData = new Float32Array(cubes.count * 7);
  for (let i = 0; i < cubes.count; i++) {
    const cube = field.cubes[i]!;
    const [ax, ay, az] = cubeAxis(i);
    const o = i * 7;
    staticData[o] = cube.x;
    staticData[o + 1] = cube.y;
    staticData[o + 2] = cube.kind;
    staticData[o + 3] = cube.scale;
    staticData[o + 4] = ax;
    staticData[o + 5] = ay;
    staticData[o + 6] = az;
  }

  const staticBuffer = device.createBuffer({
    size: Math.max(28, staticData.byteLength),
    usage: GPU_BUFFER_VERTEX | GPU_BUFFER_COPY_DST,
  });
  device.queue.writeBuffer(staticBuffer, 0, staticData);

  const offsets = new Float32Array(cubes.count * 4);
  const offsetBuffer = device.createBuffer({
    size: Math.max(16, offsets.byteLength),
    usage: GPU_BUFFER_VERTEX | GPU_BUFFER_COPY_DST,
  });

  const uniformData = new Float32Array(20 + MAX_COPY_AREAS * 4);
  const uniformBuffer = device.createBuffer({
    size: uniformData.byteLength,
    usage: GPU_BUFFER_UNIFORM | GPU_BUFFER_COPY_DST,
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      {
        binding: 0,
        resource: { buffer: uniformBuffer },
      },
    ],
  });

  let msaaTexture: WebGpuTexture | null = null;
  let depthTexture: WebGpuTexture | null = null;
  let disposed = false;

  function ensureAttachments(width: number, height: number) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    if (msaaTexture && depthTexture && depthTexture.width === w && depthTexture.height === h) {
      return { msaa: msaaTexture, depth: depthTexture };
    }
    msaaTexture?.destroy();
    depthTexture?.destroy();
    msaaTexture = device.createTexture({
      size: [w, h],
      format,
      sampleCount: 4,
      usage: GPU_TEXTURE_RENDER_ATTACHMENT,
    });
    depthTexture = device.createTexture({
      size: [w, h],
      format: "depth24plus",
      sampleCount: 4,
      usage: GPU_TEXTURE_RENDER_ATTACHMENT,
    });
    return { msaa: msaaTexture, depth: depthTexture };
  }

  function resize() {
    if (disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round((rect.width || canvas.clientWidth || 1) * dpr));
    const h = Math.max(1, Math.round((rect.height || canvas.clientHeight || 1) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ensureAttachments(w, h);
  }

  resize();

  return {
    lost: device.lost,
    resize,
    draw() {
      if (disposed || cubes.count === 0 || canvas.width < 1 || canvas.height < 1) return;
      for (let i = 0; i < cubes.count; i++) {
        const placed = cubes.assembly(i);
        const [sx, sy] = placed < 1
          ? cubes.scatter(i)
          : [0, 0];
        const o = i * 4;
        offsets[o] = cubes.dx[i]! + sx * (1 - placed);
        offsets[o + 1] = cubes.dy[i]! + sy * (1 - placed);
        offsets[o + 2] = cubes.dz[i]!;
        offsets[o + 3] = placed;
      }

      const colorTexture = context.getCurrentTexture();
      const aspect = colorTexture.width / Math.max(1, colorTexture.height);
      const [sy, cy, sp, cp] = tilt.turn;
      const neutralLin = toLinear(scene.palette.neutral);
      const accentLin = toLinear(scene.palette.accent);

      uniformData[0] = sy;
      uniformData[1] = cy;
      uniformData[2] = sp;
      uniformData[3] = cp;
      uniformData[4] = light.x;
      uniformData[5] = light.y;
      uniformData[6] = light.strength;
      uniformData[7] = bleed;
      uniformData[8] = field.cubeSize;
      uniformData[9] = GPU_THICKNESS;
      uniformData[10] = CAMERA;
      uniformData[11] = aspect;
      uniformData[12] = neutralLin[0];
      uniformData[13] = neutralLin[1];
      uniformData[14] = neutralLin[2];
      uniformData[15] = scene.palette.isDark ? 1 : 0;
      uniformData[16] = accentLin[0];
      uniformData[17] = accentLin[1];
      uniformData[18] = accentLin[2];
      uniformData[19] = Math.min(scene.copy.length, MAX_COPY_AREAS);
      scene.copy.slice(0, MAX_COPY_AREAS).forEach((area, i) => uniformData.set(area, 20 + i * 4));

      device.queue.writeBuffer(uniformBuffer, 0, uniformData);
      device.queue.writeBuffer(offsetBuffer, 0, offsets);

      const { msaa, depth } = ensureAttachments(colorTexture.width, colorTexture.height);

      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: msaa.createView(),
            resolveTarget: colorTexture.createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: "clear",
            storeOp: "discard",
          },
        ],
        depthStencilAttachment: {
          view: depth.createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "discard",
        },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.setVertexBuffer(0, staticBuffer);
      pass.setVertexBuffer(1, offsetBuffer);
      pass.draw(BOX_VERTICES, cubes.count);
      pass.end();
      device.queue.submit([
        encoder.finish(),
      ]);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      msaaTexture?.destroy();
      depthTexture?.destroy();
      staticBuffer.destroy();
      offsetBuffer.destroy();
      uniformBuffer.destroy();
      device.destroy();
    },
  };
}

// ── 3D-Extruded Canvas 2D Fallback Renderer ──────────────────────────────────────────────────────

const CANVAS_2D_THICKNESS = 0.036;

function rgbCss(rgb: Rgb, shade = 1): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * 255 * shade)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * 255 * shade)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * 255 * shade)));
  return `rgb(${r} ${g} ${b})`;
}

/** The same as `vividness()` in the shader. */
function vividness(copy: CopyArea[], x: number, y: number, uneven: number): number {
  let away = Number.POSITIVE_INFINITY;
  for (const [cx, cy, halfWidth, halfHeight] of copy) {
    away = Math.min(away, Math.hypot(
      Math.max(0, Math.abs(x - cx) - halfWidth),
      Math.max(0, Math.abs(y - cy) - halfHeight),
    ));
  }
  const t = Math.min(1, Math.max(0, away / COPY_EDGE - uneven * 0.4));
  return t * t * (3 - 2 * t);
}

/** Steps between the neutral colour and the accent. */
const TINTS = 8;

export function createCanvas2dCubeRenderer(
  canvas: HTMLCanvasElement,
  scene: CubeScene,
): CubeRenderer {
  const { field, cubes, tilt, bleed } = scene;
  const ctx = canvas.getContext("2d")!;
  const corners = new Float32Array(cubes.count * 8);
  const inPlace = field.cubes.map((_, i) => i);
  const order = [...inPlace];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round((rect.width || canvas.clientWidth || 1) * dpr));
    canvas.height = Math.max(1, Math.round((rect.height || canvas.clientHeight || 1) * dpr));
  }

  function layout() {
    const scale = canvas.height / bleed;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    for (let i = 0; i < cubes.count; i++) {
      const cube = field.cubes[i]!;
      const placed = cubes.assembly(i);
      let dx = cubes.dx[i]!;
      let dy = cubes.dy[i]!;
      const half = (field.cubeSize * cube.scale / 2) * placed * (1 + Math.min(Math.hypot(dx, dy) * 2.4, 0.28));
      if (placed < 1) {
        const [sx, sy] = cubes.scatter(i);
        dx += sx * (1 - placed);
        dy += sy * (1 - placed);
      }
      for (let corner = 0; corner < 4; corner++) {
        const right = corner === 1 || corner === 2
          ? half
          : -half;
        const down = corner > 1
          ? half
          : -half;
        const [px, py] = tilt.project(cube.x + dx + right, cube.y + dy + down, cubes.dz[i]!);
        corners[i * 8 + corner * 2] = centerX + px * scale;
        corners[i * 8 + corner * 2 + 1] = centerY + py * scale;
      }
    }
  }

  function drawWall(i: number, a: number, b: number, backX: number, backY: number) {
    const ax = corners[i * 8 + a * 2]!;
    const ay = corners[i * 8 + a * 2 + 1]!;
    const bx = corners[i * 8 + b * 2]!;
    const by = corners[i * 8 + b * 2 + 1]!;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + backX, by + backY);
    ctx.lineTo(ax + backX, ay + backY);
    ctx.fill();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (cubes.count === 0) return;
    layout();

    const { neutral, accent } = scene.palette;
    const tints = Array.from({ length: TINTS + 1 }, (_, step) => {
      const share = step / TINTS;
      const mix = (from: number, to: number) => from + (to - from) * share;
      const color: Rgb = [
        mix(neutral[0], accent[0]),
        mix(neutral[1], accent[1]),
        mix(neutral[2], accent[2]),
      ];
      return {
        front: rgbCss(color, 1),
        side: rgbCss(color, mix(0.68, 0.62)),
        edge: rgbCss(color, mix(0.5, 0.44)),
      };
    });
    const vivid = (i: number) => {
      const cube = field.cubes[i]!;
      // The middle between two opposite corners.
      const x = (corners[i * 8]! + corners[i * 8 + 4]!) / 2;
      const y = (corners[i * 8 + 1]! + corners[i * 8 + 5]!) / 2;
      const size = canvas.height / bleed;
      return vividness(
        scene.copy,
        (x - canvas.width / 2) / size,
        (y - canvas.height / 2) / size,
        (cube.scale * 97) % 1,
      );
    };
    /** Sets how strong a cube is, and gives its colours. */
    const prepare = (i: number) => {
      const amount = vivid(i);
      ctx.globalAlpha = cubes.assembly(i) * (COPY_STRENGTH + (1 - COPY_STRENGTH) * amount);
      return tints[field.cubes[i]!.kind === 1
        ? COLOUR_BEHIND_TEXT
          ? TINTS
          : Math.round(amount * TINTS)
        : 0]!;
    };

    const drawWalls = (i: number, backX: number, backY: number) => {
      const tint = prepare(i);
      ctx.fillStyle = tint.edge;
      drawWall(i, backY < 0
        ? 0
        : 3, backY < 0
        ? 1
        : 2, backX, backY);
      ctx.fillStyle = tint.side;
      drawWall(i, backX < 0
        ? 0
        : 1, backX < 0
        ? 3
        : 2, backX, backY);
    };

    const drawFront = (i: number) => {
      ctx.fillStyle = prepare(i).front;
      ctx.beginPath();
      ctx.moveTo(corners[i * 8]!, corners[i * 8 + 1]!);
      for (let corner = 1; corner < 4; corner++) {
        ctx.lineTo(corners[i * 8 + corner * 2]!, corners[i * 8 + corner * 2 + 1]!);
      }
      ctx.fill();
    };

    const scale = canvas.height / bleed;
    const [backX, backY] = tilt.back.map(v => v * scale) as [number, number];

    if (cubes.exploded) {
      order.sort((a, b) => cubes.dz[b]! - cubes.dz[a]!);
      for (const i of order) {
        const cube = field.cubes[i]!;
        const torn = Math.min(1, Math.hypot(cubes.dx[i]!, cubes.dy[i]!, cubes.dz[i]!) * 4);
        const depth = (CANVAS_2D_THICKNESS + (field.cubeSize - CANVAS_2D_THICKNESS) * torn) * cube.scale;
        drawWalls(i, backX * depth, backY * depth);
        drawFront(i);
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (Math.abs(backX) + Math.abs(backY) > 1) {
      for (const i of inPlace) {
        const depth = CANVAS_2D_THICKNESS * field.cubes[i]!.scale;
        drawWalls(i, backX * depth, backY * depth);
      }
    }
    for (const i of inPlace) {
      drawFront(i);
    }
    ctx.globalAlpha = 1;
  }

  resize();

  return {
    draw,
    resize,
  };
}
