import { clamp01 } from "./noise";

const STICK_RADIUS = 56;
const TOUCH_TURN = 0.0052;
const MOUSE_TURN = 0.0023;
const STICK_SIDE = 0.42;
const LOWEST_PITCH = -0.32;
const HIGHEST_PITCH = 1.1;

export interface StickState {
  originX: number;
  originY: number;
  x: number;
  y: number;
}

export type Action = "attack" | "skill" | "ultimate" | "dash" | "jump";

const ACTION_KEYS: Record<string, Action> = {
  KeyE: "skill",
  KeyQ: "ultimate",
  Space: "jump",
  KeyJ: "attack",
};

/**
 * Desktop: the mouse looks around while captured, and Alt or a menu frees it.
 * Touch: the left side moves, the rest looks around, and buttons call press().
 */
export class Controls {
  yaw = Math.PI;
  pitch = 0.05;
  distance = 5.2;
  sensitivity = 1;
  onStick: (stick: StickState | undefined) => void = () => {};
  onAction: (action: Action) => void = () => {};
  /** The player pressed Escape while the mouse was captured, which browsers use to free it. */
  onEscape: () => void = () => {};

  private isEnabled = true;
  private freedOnPurpose = false;
  private readonly keys = new Set<string>();
  private readonly abort = new AbortController();
  private jumpQueued = false;
  private sprinting = false;
  private look: { id: number; x: number; y: number } | undefined;
  private stick: (StickState & { id: number }) | undefined;

  constructor(private readonly surface: HTMLElement) {
    const { signal } = this.abort;
    window.addEventListener("keydown", (event) => this.keyDown(event), { signal });
    window.addEventListener("keyup", (event) => this.keyUp(event), { signal });
    window.addEventListener("blur", () => this.release(), { signal });
    document.addEventListener("pointerlockchange", () => this.lockChanged(), { signal });
    surface.addEventListener("pointerdown", (event) => this.pointerDown(event), { signal });
    surface.addEventListener("pointermove", (event) => this.pointerMove(event), { signal });
    surface.addEventListener("pointerup", (event) => this.pointerUp(event), { signal });
    surface.addEventListener("pointercancel", (event) => this.pointerUp(event), { signal });
    surface.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
    surface.addEventListener("wheel", (event) => this.zoom(event.deltaY), {
      signal,
      passive: true,
    });
  }

  get enabled(): boolean {
    return this.isEnabled;
  }

  set enabled(enabled: boolean) {
    this.isEnabled = enabled;
    if (enabled) return;
    this.release();
    this.freeMouse();
  }

  get isMouseCaptured(): boolean {
    return document.pointerLockElement === this.surface;
  }

  get move(): { x: number; y: number; run: boolean } {
    if (!this.enabled) return { x: 0, y: 0, run: false };
    if (this.stick) {
      const reach = clamp01(Math.hypot(this.stick.x, this.stick.y) / STICK_RADIUS);
      const angle = Math.atan2(this.stick.y, this.stick.x);
      return { x: Math.cos(angle) * reach, y: -Math.sin(angle) * reach, run: this.sprinting };
    }
    const held = (...codes: string[]) => (codes.some((code) => this.keys.has(code)) ? 1 : 0);
    const x = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft");
    const y = held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown");
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length, run: this.sprinting };
  }

  press(action: Action): void {
    if (!this.enabled) return;
    if (action === "jump") this.jumpQueued = true;
    if (action === "dash") this.sprinting = true;
    this.onAction(action);
  }

  stopSprinting(): void {
    this.sprinting = false;
  }

  takeJump(): boolean {
    const queued = this.jumpQueued && this.enabled;
    this.jumpQueued = false;
    return queued;
  }

  release(): void {
    this.keys.clear();
    this.sprinting = false;
    this.look = undefined;
    this.stick = undefined;
    this.onStick(undefined);
  }

  dispose(): void {
    this.enabled = false;
    this.abort.abort();
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || !this.enabled) return;
    if (event.code === "AltLeft" || event.code === "AltRight") {
      event.preventDefault();
      this.freeMouse();
      return;
    }
    this.keys.add(event.code);
    if (event.repeat) return;
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.press("dash");
    const action = ACTION_KEYS[event.code];
    if (!action || (event.code === "Space" && event.target instanceof HTMLButtonElement)) return;
    event.preventDefault();
    this.press(action);
  }

  private freeMouse(): void {
    if (!this.isMouseCaptured) return;
    this.freedOnPurpose = true;
    document.exitPointerLock();
  }

  private lockChanged(): void {
    if (this.isMouseCaptured) return;
    if (!this.freedOnPurpose && document.hasFocus()) this.onEscape();
    this.freedOnPurpose = false;
  }

  private keyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.sprinting = false;
  }

  private pointerDown(event: PointerEvent): void {
    if (!this.enabled) return;
    if (event.pointerType === "mouse") {
      if (!this.isMouseCaptured) {
        void Promise.resolve(this.surface.requestPointerLock()).catch(() => {});
        return;
      }
      if (event.button === 0) this.press("attack");
      if (event.button === 2) this.press("dash");
      return;
    }
    this.surface.setPointerCapture(event.pointerId);
    if (!this.stick && event.clientX < innerWidth * STICK_SIDE) {
      this.stick = {
        id: event.pointerId,
        originX: event.clientX,
        originY: event.clientY,
        x: 0,
        y: 0,
      };
      this.onStick(this.stick);
    } else {
      this.look = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }

  private pointerMove(event: PointerEvent): void {
    if (event.pointerType === "mouse") {
      if (this.isMouseCaptured)
        this.turn(event.movementX * MOUSE_TURN, event.movementY * MOUSE_TURN);
      return;
    }
    if (this.stick?.id === event.pointerId) {
      const dx = event.clientX - this.stick.originX;
      const dy = event.clientY - this.stick.originY;
      const limit = Math.min(1, STICK_RADIUS / (Math.hypot(dx, dy) || 1));
      this.stick = { ...this.stick, x: dx * limit, y: dy * limit };
      this.onStick(this.stick);
    } else if (this.look?.id === event.pointerId) {
      this.turn(
        (event.clientX - this.look.x) * TOUCH_TURN,
        (event.clientY - this.look.y) * TOUCH_TURN,
      );
      this.look = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }

  private pointerUp(event: PointerEvent): void {
    if (event.pointerType === "mouse" && event.button === 2) this.sprinting = false;
    if (this.stick?.id === event.pointerId) {
      this.stick = undefined;
      this.sprinting = false;
      this.onStick(undefined);
    }
    if (this.look?.id === event.pointerId) this.look = undefined;
  }

  private turn(sideways: number, upward: number): void {
    this.yaw -= sideways * this.sensitivity;
    this.pitch = Math.min(
      HIGHEST_PITCH,
      Math.max(LOWEST_PITCH, this.pitch + upward * this.sensitivity),
    );
  }

  private zoom(amount: number): void {
    this.distance = Math.min(9, Math.max(2.4, this.distance + amount * 0.004));
  }
}
