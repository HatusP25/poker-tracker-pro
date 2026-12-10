import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type { CameraShot, Cue, Scene } from '@/lib/wrapped/scenes';
import { CHIP_HALF, chipGeometry, chipMaterial, feltTexture } from './chip';
import { buildLayout, type LabelSpec, type Layout, type Pose } from './formations';
import { sampleText } from './sampleText';

type Rapier = typeof RAPIER_NS;

/**
 * The table, the lamp, and 480 chips.
 *
 * One instance lives for the whole show, so a chip that spelled the year is the
 * same chip that later sits in somebody's stack. The stage is imperative on
 * purpose: React decides which scene is on, and this decides how to get there
 * from wherever the chips happen to be.
 */

/**
 * Loaded once per page. Initialising the engine a second time swaps its memory
 * out from under any world already running, which crashes it.
 */
let rapierOnce: Promise<Rapier> | null = null;
const loadRapier = (): Promise<Rapier> =>
  (rapierOnce ??= import('@dimforge/rapier3d-compat').then(async ({ default: rapier }) => {
    await rapier.init();
    return rapier;
  }));

const SHOTS: Record<CameraShot, { p: [number, number, number]; look: [number, number, number] }> = {
  front: { p: [0, 3.3, 15.5], look: [0, 2.35, 0] },
  table: { p: [0, 7.4, 13.5], look: [0, 0.7, 0] },
  low: { p: [0, 3, 15.5], look: [0, 2.05, 0] },
};

const FOV = 32;
const MORPH = 1.15;
const STAGGER = 0.75;

const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

interface LiveLabel extends LabelSpec {
  el: HTMLElement;
}

export interface ChipStageOptions {
  /** No physics, no morphs, no loop: draw each scene's end state once. */
  still: boolean;
}

export class ChipStage {
  private readonly host: HTMLElement;
  private readonly labelHost: HTMLElement;
  private readonly still: boolean;
  private readonly n: number;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 90);
  private readonly chips: THREE.InstancedMesh;
  private readonly felt: THREE.MeshStandardMaterial;
  private readonly lamp: THREE.SpotLight;
  private readonly dust: ReturnType<typeof makeDust>;
  private readonly observer: ResizeObserver;
  private readonly disposables: { dispose(): void }[] = [];

  // Where every chip is now, and where it was when the current move began.
  private readonly pos: THREE.Vector3[];
  private readonly quat: THREE.Quaternion[];
  private readonly size: Float32Array;
  private readonly tint: THREE.Color[];
  private readonly fromPos: THREE.Vector3[];
  private readonly fromQuat: THREE.Quaternion[];
  private readonly fromSize: Float32Array;
  private readonly fromTint: THREE.Color[];
  private readonly delay: Float32Array;
  private readonly lift: Float32Array;
  /** Which slot of the formation each chip takes. Shuffled per move. */
  private readonly slot: Uint16Array;

  private layout: Layout;
  private labels: LiveLabel[] = [];
  private current: Scene | null = null;
  private clock = 0;
  private movedAt = -100;
  private last = 0;
  private frame = 0;
  private paused = false;
  private disposed = false;
  private aspect = 1.6;

  private readonly feltTarget = new THREE.Color('#0B6B45');
  private readonly feltNow = new THREE.Color('#0B6B45');
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly camPosTarget = new THREE.Vector3();
  private readonly camLookTarget = new THREE.Vector3();
  private readonly pointer = new THREE.Vector2();
  private readonly pointerNow = new THREE.Vector2();

  // Physics
  private rapier: Rapier | null = null;
  private world: RAPIER_NS.World | null = null;
  private bodies: (RAPIER_NS.RigidBody | null)[] = [];
  private pour: { at: number } | null = null;

  constructor(host: HTMLElement, labelHost: HTMLElement, { still }: ChipStageOptions) {
    this.host = host;
    this.labelHost = labelHost;
    this.still = still;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    host.appendChild(this.renderer.domElement);

    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    this.n = still ? 280 : small ? 360 : 480;

    // ---- Table and light ----
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.42;
    this.scene.fog = new THREE.Fog('#000', 17, 46);

    const weave = feltTexture();
    this.felt = new THREE.MeshStandardMaterial({ map: weave, roughness: 1, metalness: 0, envMapIntensity: 0.25 });
    const table = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), this.felt);
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    this.scene.add(table);

    this.lamp = new THREE.SpotLight('#FFE9C4', 820, 60, 0.62, 1, 2);
    this.lamp.position.set(4.5, 17, 9.5);
    this.lamp.target.position.set(0, 1.5, -0.5);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(2048, 2048);
    this.lamp.shadow.bias = -0.0006;
    this.lamp.shadow.normalBias = 0.02;
    this.lamp.shadow.radius = 5;
    this.lamp.shadow.camera.near = 4;
    this.lamp.shadow.camera.far = 45;
    const rim = new THREE.DirectionalLight('#9CC4FF', 0.9);
    rim.position.set(-9, 6, -7);
    const key = new THREE.DirectionalLight('#FFF4E0', 0.7);
    key.position.set(-3, 5, 12);
    this.scene.add(this.lamp, this.lamp.target, rim, key);

    this.dust = makeDust(still ? 0 : 260);
    this.scene.add(this.dust);
    this.disposables.push(this.dust.geometry, this.dust.material);

    // ---- Chips ----
    const geometry = chipGeometry(small ? 28 : 44);
    const material = chipMaterial();
    this.chips = new THREE.InstancedMesh(geometry, material, this.n);
    this.chips.castShadow = true;
    this.chips.receiveShadow = true;
    this.chips.frustumCulled = false;
    this.scene.add(this.chips);
    this.disposables.push(pmrem, env, weave, this.felt, table.geometry, geometry, material, material.map!, this.chips);

    const each = <T>(make: () => T) => Array.from({ length: this.n }, make);
    this.pos = each(() => new THREE.Vector3(0, 24, 0));
    this.quat = each(() => new THREE.Quaternion());
    this.tint = each(() => new THREE.Color('#E9A820'));
    this.fromPos = each(() => new THREE.Vector3(0, 24, 0));
    this.fromQuat = each(() => new THREE.Quaternion());
    this.fromTint = each(() => new THREE.Color());
    this.size = new Float32Array(this.n);
    this.fromSize = new Float32Array(this.n);
    this.delay = new Float32Array(this.n);
    this.lift = new Float32Array(this.n);
    this.slot = Uint16Array.from({ length: this.n }, (_, i) => i);
    for (let i = 0; i < this.n; i++) this.chips.setColorAt(i, this.tint[i]);
    this.layout = buildLayout({ kind: 'scatter' }, this.layoutOptions());

    this.setShot('table');
    this.camPos.copy(this.camPosTarget).add(new THREE.Vector3(0, 5, 6));
    this.camLook.copy(this.camLookTarget);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();

    if (!still) {
      window.addEventListener('pointermove', this.onPointer);
      // Two megabytes is fine on a laptop and rude on somebody's phone plan. On a
      // small screen the chips glide into place instead.
      if (!small) void this.loadPhysics();
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  // ---- Public ----

  go(scene: Scene): void {
    this.current = scene;
    this.freePhysics();
    this.feltTarget.set(scene.felt);
    this.setShot(scene.camera);

    for (let i = 0; i < this.n; i++) {
      this.fromPos[i].copy(this.pos[i]);
      this.fromQuat[i].copy(this.quat[i]);
      this.fromSize[i] = this.size[i];
      this.fromTint[i].copy(this.tint[i]);
      this.delay[i] = Math.random() * STAGGER;
      this.lift[i] = 0.8 + Math.random() * 2.6;
    }
    if (!scene.keep) this.shuffle();
    this.layout = buildLayout(scene.formation, this.layoutOptions());
    this.movedAt = this.clock;
    for (let i = 0; i < this.n; i++) {
      // A chip that is already where it belongs has no reason to leap.
      this.layout.pose(this.slot[i], 0, this.scratch);
      if (this.scratch.p.distanceTo(this.pos[i]) < 0.3) this.lift[i] = 0;
    }
    this.showLabels();

    if (scene.formation.kind === 'pour' && !this.still) this.pour = { at: this.clock };
    if (this.still) this.drawStill();
  }

  /** Hand every visible chip to gravity, with a kick. */
  release({ kick, camera }: NonNullable<Cue['release']>): void {
    if (camera) this.setShot(camera);
    if (this.still || !this.rapier) return;
    this.clearLabels();
    this.openWorld();
    for (let i = 0; i < this.n; i++) {
      if (this.size[i] < 0.06) continue;
      const body = this.addBody(i);
      const p = this.pos[i];
      // Only what is standing gets kicked. Chips already on the felt stay put.
      if (p.y < 0.2) continue;
      const push = kick * (0.4 + Math.random() * 0.8);
      const angle = Math.random() * Math.PI * 2;
      body.setLinvel(
        { x: Math.cos(angle) * push + p.x * 0.12 * kick, y: Math.random() * push * 0.9, z: Math.sin(angle) * push * 0.6 + push * 0.4 },
        true
      );
      body.setAngvel(
        { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 9, z: (Math.random() - 0.5) * 9 },
        true
      );
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('pointermove', this.onPointer);
    this.observer.disconnect();
    this.freePhysics();
    this.clearLabels();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ---- Frame ----

  private readonly tick = (now: number): void => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const real = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const dt = this.paused ? 0 : real;
    this.clock += dt;

    if (this.pour) this.stepPour();
    if (this.world && dt > 0) this.stepPhysics(dt);
    if (!this.world) this.stepMorph();
    this.writeChips();
    this.dust.rotation.y = this.clock * 0.025;
    this.dust.position.y = Math.sin(this.clock * 0.2) * 0.4;
    this.stepCamera(real);
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  };

  private readonly scratch: Pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
  private readonly matrix = new THREE.Matrix4();
  private readonly scaleV = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  private readonly spinAxis = new THREE.Vector3(1, 0.4, 0.2).normalize();

  private stepMorph(): void {
    const t = this.clock - this.movedAt;
    for (let i = 0; i < this.n; i++) {
      const slot = this.slot[i];
      const k = Math.min(1, Math.max(0, (t - this.delay[i]) / MORPH));
      const to = this.scratch;
      this.layout.pose(slot, t, to);
      const target = this.layout.colors[slot];
      if (k >= 1) {
        this.pos[i].copy(to.p);
        this.quat[i].copy(to.q);
        this.size[i] = to.s;
        this.tint[i].copy(target);
        continue;
      }
      const e = easeInOut(k);
      const arc = Math.sin(Math.PI * e) * this.lift[i];
      this.pos[i].lerpVectors(this.fromPos[i], to.p, e);
      this.pos[i].y += arc * 0.6;
      this.pos[i].z += arc * 0.7;
      this.quat[i].slerpQuaternions(this.fromQuat[i], to.q, e);
      // A full tumble in flight, finished by the time it lands.
      if (this.lift[i] > 0) {
        this.spin.setFromAxisAngle(this.spinAxis, e * Math.PI * 2);
        this.quat[i].multiply(this.spin);
      }
      this.size[i] = this.fromSize[i] + (to.s - this.fromSize[i]) * e;
      this.tint[i].lerpColors(this.fromTint[i], target, e);
    }
  }

  private writeChips(): void {
    for (let i = 0; i < this.n; i++) {
      this.scaleV.setScalar(Math.max(0.0001, this.size[i]));
      this.matrix.compose(this.pos[i], this.quat[i], this.scaleV);
      this.chips.setMatrixAt(i, this.matrix);
      this.chips.setColorAt(i, this.tint[i]);
    }
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }

  private stepCamera(dt: number): void {
    const ease = 1 - Math.exp(-dt * 2.1);
    this.camPos.lerp(this.camPosTarget, ease);
    this.camLook.lerp(this.camLookTarget, ease);
    this.pointerNow.lerp(this.pointer, 1 - Math.exp(-dt * 3.2));
    this.applyCamera(
      this.pointerNow.x * 0.75 + Math.sin(this.clock * 0.22) * 0.3,
      this.pointerNow.y * 0.4
    );
    this.feltNow.lerp(this.feltTarget, 1 - Math.exp(-dt * 3));
    this.applyFelt();
  }

  private applyCamera(dx: number, dy: number): void {
    // A slow push in while a scene holds, so nothing is ever quite at rest.
    const push = this.still ? 0 : 0.07 * Math.min(1, Math.max(0, this.clock - this.movedAt) / 9);
    this.camera.position.copy(this.camPos).lerp(this.camLook, push);
    this.camera.position.x += dx;
    this.camera.position.y = Math.max(0.6, this.camera.position.y + dy);
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld();
  }

  private readonly dark = new THREE.Color();
  private applyFelt(): void {
    this.felt.color.copy(this.feltNow);
    this.dark.copy(this.feltNow).multiplyScalar(0.3);
    this.scene.background = this.dark;
    (this.scene.fog as THREE.Fog).color.copy(this.dark);
  }

  private drawStill(): void {
    for (let i = 0; i < this.n; i++) {
      const slot = this.slot[i];
      this.layout.pose(slot, 60, this.scratch);
      this.pos[i].copy(this.scratch.p);
      this.quat[i].copy(this.scratch.q);
      this.size[i] = this.scratch.s;
      this.tint[i].copy(this.layout.colors[slot]);
    }
    this.camPos.copy(this.camPosTarget);
    this.camLook.copy(this.camLookTarget);
    this.feltNow.copy(this.feltTarget);
    this.applyFelt();
    this.applyCamera(0, 0);
    this.writeChips();
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  // ---- Physics ----

  private async loadPhysics(): Promise<void> {
    try {
      const rapier = await loadRapier();
      if (!this.disposed) this.rapier = rapier;
    } catch (error) {
      // The show still plays: chips glide into place instead of falling.
      console.warn('Wrapped: physics unavailable', error);
    }
  }

  private openWorld(): void {
    this.freePhysics();
    const R = this.rapier!;
    this.world = new R.World({ x: 0, y: -15, z: 0 });
    this.world.createCollider(
      R.ColliderDesc.cuboid(80, 1, 80).setTranslation(0, -1, 0).setFriction(0.75).setRestitution(0.2)
    );
    this.bodies = new Array(this.n).fill(null);
  }

  private addBody(i: number): RAPIER_NS.RigidBody {
    const R = this.rapier!;
    const { x, y, z } = this.pos[i];
    const q = this.quat[i];
    const s = this.size[i];
    const body = this.world!.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setAngularDamping(0.9)
        .setLinearDamping(0.05)
    );
    this.world!.createCollider(
      R.ColliderDesc.cylinder(CHIP_HALF * s, s).setFriction(0.45).setRestitution(0.3),
      body
    );
    this.bodies[i] = body;
    return body;
  }

  /** Chips leave a point above the table in a stream and find their own way down. */
  private stepPour(): void {
    const age = this.clock - this.pour!.at;
    if (!this.rapier) {
      if (age > 4) this.pour = null; // Never loaded. The scatter layout stands in.
      return;
    }
    if (!this.world) {
      this.openWorld(); // Clears any pour in progress, so put this one back.
      this.pour = { at: this.clock };
    }
    const due = Math.min(this.n, Math.floor((this.clock - this.pour!.at) * 190));
    for (let i = 0; i < due; i++) {
      if (this.bodies[i]) continue;
      const side = i % 2 ? 1 : -1;
      this.pos[i].set(side * (2.6 + Math.random() * 1.4), 8.5 + Math.random() * 2, -1.5 + Math.random() * 2);
      this.quat[i].setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      this.size[i] = 0.42;
      this.tint[i].copy(this.layout.colors[i]);
      const body = this.addBody(i);
      body.setLinvel({ x: side * (Math.random() * 2 - 1.4), y: -4, z: Math.random() * 2 - 1 }, true);
    }
    if (due >= this.n) this.pour = null;
  }

  private stepPhysics(dt: number): void {
    const world = this.world!;
    world.timestep = Math.min(1 / 50, Math.max(1 / 240, dt));
    world.step();
    for (let i = 0; i < this.n; i++) {
      const body = this.bodies[i];
      if (!body) continue;
      const p = body.translation();
      const r = body.rotation();
      this.pos[i].set(p.x, p.y, p.z);
      this.quat[i].set(r.x, r.y, r.z, r.w);
    }
  }

  private freePhysics(): void {
    this.pour = null;
    this.world?.free();
    this.world = null;
    this.bodies = [];
  }

  // ---- Labels ----

  private clearLabels(): void {
    this.labels.forEach((l) => l.el.remove());
    this.labels = [];
  }

  private showLabels(): void {
    this.clearLabels();
    this.labels = this.layout.labels.map((spec, i) => {
      const el = document.createElement('div');
      el.className = `wr-label wr-label-${spec.kind}`;
      const inner = document.createElement('span');
      inner.textContent = spec.text;
      inner.style.animationDelay = `${1.1 + i * 0.05}s`;
      el.appendChild(inner);
      this.labelHost.appendChild(el);
      return { ...spec, el };
    });
  }

  private readonly projected = new THREE.Vector3();
  private placeLabels(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    for (const l of this.labels) {
      this.projected.copy(l.at).project(this.camera);
      const x = (this.projected.x * 0.5 + 0.5) * w;
      const y = (-this.projected.y * 0.5 + 0.5) * h;
      l.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }

  // ---- Framing ----

  /** Portrait screens stand further back, so the same scene fits. */
  private get pullBack(): number {
    return Math.min(2.1, Math.max(1, 1.5 / this.aspect));
  }

  private layoutOptions() {
    const distance = 15.5 * this.pullBack;
    const across = 2 * distance * Math.tan((FOV * Math.PI) / 360) * this.aspect;
    return { n: this.n, width: across * 0.84, sample: sampleText };
  }

  private setShot(shot: CameraShot): void {
    const { p, look } = SHOTS[shot];
    this.camLookTarget.set(...look);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 17 * this.pullBack;
    fog.far = 46 * this.pullBack;
    this.camPosTarget.set(...p).sub(this.camLookTarget).multiplyScalar(this.pullBack).add(this.camLookTarget);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.aspect = w / h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    if (!this.current) return;
    this.setShot(this.current.camera);
    if (this.still) this.go(this.current);
    else if (!this.world) this.layout = buildLayout(this.current.formation, this.layoutOptions());
  }

  private shuffle(): void {
    for (let i = this.n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.slot[i], this.slot[j]] = [this.slot[j], this.slot[i]];
    }
  }

  private readonly onPointer = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
  };
}

/** Motes in the lamplight. Barely there, and the air feels empty without them. */
function makeDust(count: number): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const geometry = new THREE.BufferGeometry();
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 12;
    at.set([Math.cos(angle) * r, Math.random() * 8, Math.sin(angle) * r], i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: '#FFE9C4',
      size: 0.035,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
}

/** Whether this browser can draw the stage at all. */
export function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!canvas.getContext('webgl2');
  } catch {
    return false;
  }
}
