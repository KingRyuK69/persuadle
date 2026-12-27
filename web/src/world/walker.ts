import { Vector3 } from "three";
import type { Controls } from "./controls";
import { groundHeight, POND, WALKABLE_RADIUS } from "./ground";
import { clamp01, lerp } from "./noise";
import type { Spot } from "./places";
import type { Obstacle } from "./trees";

interface Gait {
  speed: number;
  sprint: number;
  grip: number;
  turn: number;
  jump: number;
}

const ON_FOOT: Gait = { speed: 6.6, sprint: 9.6, grip: 11, turn: 13, jump: 6.4 };
const ON_HORSE: Gait = { speed: 13, sprint: 19.5, grip: 3.4, turn: 5.2, jump: 8 };
const GRAVITY = 17;
const WADING_DEPTH = POND.waterLevel - 0.35;
const CELL_SIZE = 16;
const BUILDING_RADIUS = 2.5;

/** Answers whether a point is on the floor, at least `margin` from any wall. */
export type Walls = (x: number, z: number, margin: number) => boolean;

const GIRTH = 0.45;

export class Walker {
  readonly position = new Vector3();
  facing = 0;
  speed = 0;
  lean = 0;
  airborne = false;
  riding = false;
  /** Set while walls, rather than the ring around the valley, decide where the hero may go. */
  walls: Walls | undefined;
  private readonly velocity = new Vector3();
  private readonly cells = new Map<string, Obstacle[]>();

  constructor(
    start: Spot,
    obstacles: readonly Obstacle[],
    private readonly bounds: Spot & { radius: number } = { x: 0, z: 0, radius: WALKABLE_RADIUS },
  ) {
    this.moveTo(start);
    for (const obstacle of obstacles) this.file(obstacle);
  }

  /** Lets go of any speed, for scenes where the hero only watches. */
  hold(): void {
    this.velocity.set(0, this.velocity.y, 0);
    this.speed = 0;
  }

  moveTo({ x, z }: Spot): void {
    this.position.set(x, groundHeight(x, z), z);
    this.velocity.set(0, 0, 0);
    this.airborne = false;
  }

  /** Returns true on the step a jump begins. */
  update(controls: Controls, delta: number): boolean {
    const gait = this.riding ? ON_HORSE : ON_FOOT;
    const { x, y, run } = controls.move;
    const amount = clamp01(Math.hypot(x, y));
    const heading = controls.yaw + Math.atan2(-x, y);
    const topSpeed = (run ? gait.sprint : gait.speed) * amount;
    const grip = 1 - Math.exp(-delta * (this.airborne ? 1.6 : gait.grip));
    if (amount > 0.05) this.turn(heading + Math.PI, delta, gait.turn);
    const direction = this.riding ? this.facing : heading + Math.PI;
    this.velocity.x += (Math.sin(direction) * topSpeed - this.velocity.x) * grip;
    this.velocity.z += (Math.cos(direction) * topSpeed - this.velocity.z) * grip;

    const { x: fromX, z: fromZ } = this.position;
    this.tryMove(this.velocity.x * delta, this.velocity.z * delta);
    if (delta > 0) {
      this.velocity.x = slowed(this.velocity.x, (this.position.x - fromX) / delta);
      this.velocity.z = slowed(this.velocity.z, (this.position.z - fromZ) / delta);
    }
    const jumped = controls.takeJump() && !this.airborne;
    if (jumped) {
      this.velocity.y = gait.jump;
      this.airborne = true;
    }
    this.applyHeight(delta);
    if (amount <= 0.05) this.lean = lerp(this.lean, 0, 1 - Math.exp(-delta * 6));
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    return jumped;
  }

  /** Moves sideways out of the saddle, unless something is in the way. */
  stepAside(distance: number): void {
    this.tryMove(Math.cos(this.facing) * distance, -Math.sin(this.facing) * distance);
  }

  face(spot: Spot, delta: number): void {
    this.turn(Math.atan2(spot.x - this.position.x, spot.z - this.position.z), delta, 12);
  }

  /** Turns at once, for attacks that should land where the player means. */
  snapTo(spot: Spot): void {
    this.facing = Math.atan2(spot.x - this.position.x, spot.z - this.position.z);
  }

  lunge(speed: number): void {
    this.velocity.x = Math.sin(this.facing) * speed;
    this.velocity.z = Math.cos(this.facing) * speed;
  }

  knockFrom(spot: Spot, force: number): void {
    const away = Math.atan2(this.position.x - spot.x, this.position.z - spot.z);
    this.velocity.set(Math.sin(away) * force, force * 0.42, Math.cos(away) * force);
    this.airborne = true;
  }

  /** How far the camera can pull back before it would enter a building. */
  clearDistance(from: Vector3, direction: Vector3, wanted: number): number {
    for (let distance = 1; distance < wanted; distance += 0.4) {
      const x = from.x + direction.x * distance;
      const z = from.z + direction.z * distance;
      const isInside = this.nearby(x, z).some(
        (obstacle) =>
          obstacle.radius > (this.walls ? 1 : BUILDING_RADIUS) &&
          Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius,
      );
      const isBehindWall = this.walls !== undefined && !this.walls(x, z, 0.3);
      if (isInside || isBehindWall) return Math.max(1.1, distance - 0.5);
    }
    return wanted;
  }

  private nearby(x: number, z: number): readonly Obstacle[] {
    return this.cells.get(`${Math.floor(x / CELL_SIZE)},${Math.floor(z / CELL_SIZE)}`) ?? [];
  }

  private file(obstacle: Obstacle): void {
    const reach = obstacle.radius + 1;
    const last = (value: number) => Math.floor((value + reach) / CELL_SIZE);
    for (let cx = Math.floor((obstacle.x - reach) / CELL_SIZE); cx <= last(obstacle.x); cx++) {
      for (let cz = Math.floor((obstacle.z - reach) / CELL_SIZE); cz <= last(obstacle.z); cz++) {
        const key = `${cx},${cz}`;
        this.cells.set(key, [...(this.cells.get(key) ?? []), obstacle]);
      }
    }
  }

  private tryMove(dx: number, dz: number): void {
    const { position } = this;
    let x = position.x + dx;
    let z = position.z + dz;
    const girth = this.riding ? 0.35 : 0;
    for (const obstacle of this.nearby(x, z)) {
      const awayX = x - obstacle.x;
      const awayZ = z - obstacle.z;
      const distance = Math.hypot(awayX, awayZ);
      const radius = obstacle.radius + girth;
      if (distance >= radius || distance === 0) continue;
      x = obstacle.x + (awayX / distance) * radius;
      z = obstacle.z + (awayZ / distance) * radius;
    }
    if (this.walls) {
      if (this.walls(x, z, GIRTH)) this.position.set(x, position.y, z);
      else if (this.walls(x, position.z, GIRTH)) position.x = x;
      else if (this.walls(position.x, z, GIRTH)) position.z = z;
      return;
    }
    const { bounds } = this;
    const fromCenter = Math.hypot(x - bounds.x, z - bounds.z);
    if (fromCenter > bounds.radius) {
      x = bounds.x + ((x - bounds.x) * bounds.radius) / fromCenter;
      z = bounds.z + ((z - bounds.z) * bounds.radius) / fromCenter;
    }
    if (!isTooDeep(x, z)) position.set(x, position.y, z);
    else if (!isTooDeep(x, position.z)) position.x = x;
    else if (!isTooDeep(position.x, z)) position.z = z;
  }

  private applyHeight(delta: number): void {
    const ground = groundHeight(this.position.x, this.position.z);
    if (!this.airborne) {
      this.position.y = ground;
      return;
    }
    this.velocity.y -= GRAVITY * delta;
    this.position.y += this.velocity.y * delta;
    if (this.position.y > ground) return;
    this.position.y = ground;
    this.velocity.y = 0;
    this.airborne = false;
  }

  private turn(target: number, delta: number, rate: number): void {
    const difference = Math.atan2(Math.sin(target - this.facing), Math.cos(target - this.facing));
    this.facing += difference * (1 - Math.exp(-delta * rate));
    const wanted =
      Math.max(-0.3, Math.min(0.3, -difference * 0.35)) * clamp01(this.speed / ON_FOOT.speed);
    this.lean += (wanted - this.lean) * (1 - Math.exp(-delta * 6));
  }
}

/** What is left of a speed after bumping into something. */
function slowed(wanted: number, managed: number): number {
  return Math.abs(managed) < Math.abs(wanted) ? managed : wanted;
}

function isTooDeep(x: number, z: number): boolean {
  return (
    Math.hypot(x - POND.x, z - POND.z) < POND.radius * 1.6 && groundHeight(x, z) < WADING_DEPTH
  );
}
