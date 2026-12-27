import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  FogExp2,
  HalfFloatType,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Daylight } from "./daylight";
import { shared } from "./enchant";
import { type FrameReport, summarizeFrames } from "./frameMeter";
import { lowerQuality, QUALITIES, type QualityName, rememberQuality } from "./quality";

const SHADOW_DEPTH = 150;
const SMOOTH_FPS = 52;
const FAR_TOO_SLOW_FPS = 36;
/** Easing off has to buy at least this much speed to be kept. */
const WORTHWHILE_GAIN = 1.06;
const CHECK_SECONDS = 1.2;
const WARMUP_FRAMES = 20;
const SHARPNESS_STEP = 0.14;
const LOWEST_SHARPNESS = 0.55;

export interface SpeedReport extends FrameReport {
  quality: QualityName;
  pixels: string;
  triangles: number;
  drawCalls: number;
}

/** Owns the renderer, camera and lights, and keeps the picture smooth by trading away sharpness. */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(52, 1, 0.1, 1100);
  quality: QualityName = "medium";

  private isAdapting: boolean;
  private readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom = new UnrealBloomPass(new Vector2(1, 1), 0.2, 0.75, 0.92);
  private readonly sun = new DirectionalLight();
  private readonly fill = new HemisphereLight();
  private readonly fog = new FogExp2("#ffffff", 0.0036);
  private readonly resizeObserver: ResizeObserver;
  private frames: number[] = [];
  private measuring: number[] | undefined;
  private warmup = WARMUP_FRAMES;
  private sharpness = 1;
  private before: { fps: number; quality: QualityName; sharpness: number } | undefined;
  private readonly across = new Vector3();
  private readonly along = new Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    adaptive: boolean,
    firstQuality: QualityName,
    private readonly onQuality: (quality: QualityName) => void,
  ) {
    this.isAdapting = adaptive;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: QUALITIES[firstQuality].smoothEdges,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.sun.castShadow = true;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = SHADOW_DEPTH;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.2;
    this.scene.fog = this.fog;
    this.scene.add(this.sun, this.sun.target, this.fill);

    this.composer = new EffectComposer(
      this.renderer,
      new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }),
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /** Builds every shader before play starts, so nothing stutters into view. */
  async prepare(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  loop(step: (seconds: number) => void): void {
    this.renderer.setAnimationLoop((time) => step(time / 1000));
  }

  setQuality(name: QualityName): void {
    this.quality = name;
    const { shadowSize, shadowReach } = QUALITIES[name];
    Object.assign(this.sun.shadow.camera, {
      left: -shadowReach,
      right: shadowReach,
      top: shadowReach,
      bottom: -shadowReach,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
    if (this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.mapSize.setScalar(shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sharpness = 1;
    this.restartChecks();
    this.resize();
    this.onQuality(name);
  }

  light(daylight: Daylight, focus: Vector3, yaw: number): void {
    this.sun.color.copy(daylight.lightColor);
    this.sun.intensity = daylight.lightStrength;
    this.fill.color.copy(daylight.skyFill);
    this.fill.groundColor.copy(daylight.groundFill);
    this.fill.intensity = daylight.fillStrength;
    this.fog.density = daylight.mist;
    this.fog.color.copy(daylight.horizon).lerp(new Color(daylight.zenith), 0.22);

    shared.uSunDirection.value.copy(daylight.lightDirection);
    shared.uNight.value = daylight.night;
    shared.uSunColor.value.copy(daylight.lightColor).multiplyScalar(daylight.lightStrength / 3.2);

    const { shadowReach } = QUALITIES[this.quality];
    const texel = (shadowReach * 2) / this.sun.shadow.mapSize.x;
    const ahead = shadowReach * 0.35;
    const { position } = this.sun.target;
    position.set(focus.x - Math.sin(yaw) * ahead, focus.y, focus.z - Math.cos(yaw) * ahead);
    // Moving the shadows by whole dots, as the sun sees them, keeps their edges from crawling.
    this.across.set(0, 1, 0).cross(daylight.lightDirection).normalize();
    this.along.copy(daylight.lightDirection).cross(this.across);
    for (const axis of [this.across, this.along]) {
      const dots = position.dot(axis) / texel;
      position.addScaledVector(axis, (Math.round(dots) - dots) * texel);
    }
    this.sun.position.copy(daylight.lightDirection).multiplyScalar(72).add(position);
  }

  render(elapsed: number): void {
    this.renderer.info.reset();
    if (QUALITIES[this.quality].bloom) this.composer.render(elapsed);
    else this.renderer.render(this.scene, this.camera);
    this.recordFrame(elapsed);
  }

  measure(seconds: number): Promise<SpeedReport> {
    this.measuring = [];
    return new Promise((resolve) => {
      setTimeout(() => {
        const frames = this.measuring ?? [];
        this.measuring = undefined;
        const { triangles, calls } = this.renderer.info.render;
        const { width, height } = this.renderer.domElement;
        resolve({
          ...summarizeFrames(frames),
          quality: this.quality,
          pixels: `${width}x${height}`,
          triangles,
          drawCalls: calls,
        });
      }, seconds * 1000);
    });
  }

  /** Keeps the picture smooth from here on, without counting the pause that just happened. */
  settle(): void {
    this.restartChecks();
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === 0 || height === 0) return;
    const pixelRatio =
      Math.min(devicePixelRatio, QUALITIES[this.quality].pixelRatio) * this.sharpness;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloom.setSize((width * pixelRatio) / 2, (height * pixelRatio) / 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private restartChecks(): void {
    this.frames = [];
    this.warmup = WARMUP_FRAMES;
  }

  private recordFrame(elapsed: number): void {
    if (elapsed === 0 || document.hidden) return;
    if (this.warmup > 0) {
      this.warmup--;
      return;
    }
    this.measuring?.push(elapsed);
    if (!this.isAdapting) return;
    this.frames.push(elapsed);
    if (this.frames.length < CHECK_SECONDS * 20) return;
    const { seconds, averageFps } = summarizeFrames(this.frames);
    if (seconds < CHECK_SECONDS) return;
    this.frames = [];
    if (averageFps >= SMOOTH_FPS) {
      if (this.before && this.before.quality !== this.quality) rememberQuality(this.quality);
      this.before = undefined;
    } else if (this.before && averageFps < this.before.fps * WORTHWHILE_GAIN) this.giveBack();
    else this.easeOff(averageFps);
  }

  /** The browser is holding the speed down, as phones do to save power. Keep the better picture. */
  private giveBack(): void {
    const { before } = this;
    this.isAdapting = false;
    this.before = undefined;
    if (!before) return;
    if (before.quality !== this.quality) this.setQuality(before.quality);
    this.sharpness = before.sharpness;
    this.resize();
  }

  private easeOff(fps: number): void {
    this.before = { fps, quality: this.quality, sharpness: this.sharpness };
    const lower = lowerQuality(this.quality);
    const canSoften = this.sharpness - SHARPNESS_STEP >= LOWEST_SHARPNESS;
    if (lower && (fps < FAR_TOO_SLOW_FPS || !canSoften)) this.setQuality(lower);
    else if (canSoften) {
      this.sharpness -= SHARPNESS_STEP;
      this.restartChecks();
      this.resize();
    } else {
      this.isAdapting = false;
    }
  }
}
