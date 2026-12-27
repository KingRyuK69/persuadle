import type { Enemies, Hit, Impact } from "../enemies";
import { clamp01, seededRandom } from "../noise";
import { distanceBetween, type Spot } from "../places";
import type { Obstacle } from "../trees";
import {
  ANGRY_BELOW,
  ANGRY_HASTE,
  type Attack,
  FOE_KINDS,
  type FoeKind,
  type FoeName,
  type Shape,
} from "./foeKinds";
import type { FoePost } from "./plan";

export type FoeState =
  "asleep" | "rising" | "hunting" | "winding" | "striking" | "recovering" | "stunned" | "dead";

export interface Foe extends Spot {
  name: FoeName;
  kind: FoeKind;
  waits: boolean;
  state: FoeState;
  /** Seconds in this state. */
  since: number;
  health: number;
  turn: number;
  speed: number;
  hurt: number;
  angry: boolean;
  attack: Attack | undefined;
  wait: number;
  hasHit: boolean;
  pushX: number;
  pushZ: number;
}

/** A patch of floor that is about to hurt, for drawing and for dodging. */
export interface Danger extends Spot {
  shape: Shape;
  turn: number;
  /** 0 when it appears, 1 when it lands. */
  share: number;
}

export interface Bolt extends Spot {
  turn: number;
  age: number;
}

export type FoeEvent = Spot & {
  type: "woke" | "swung" | "landed" | "crashed" | "raged" | "shot";
  foe: Foe | undefined;
};

/** The floor as foes see it. */
export interface Ground {
  allows(x: number, z: number, margin: number): boolean;
  pillars: readonly Obstacle[];
}

const HERO_RADIUS = 0.35;
const CLEARS_SHOCK_AT = 0.45;
const MOST_AT_ONCE = 2;
const LOCKS_AIM_AT = 0.62;
const BOLT_SPEED = 9.5;
const BOLT_SECONDS = 2.2;
const FALL_EVERY = 0.42;
const STUNNED_BY_PILLAR = 3;
const STUNNED_POWER = 1.6;
const PUSH = 5;
const STEP_LENGTH = 0.4;
const SHRUGS_OFF_PUSH = 1.2;

interface Falling extends Spot {
  radius: number;
  damage: number;
  age: number;
  tell: number;
}

function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Everyone hostile on one dungeon floor. It knows nothing of how they look. */
export class Foes implements Enemies {
  readonly all: readonly Foe[];
  readonly bolts: Bolt[] = [];
  private falling: Falling[] = [];
  private events: FoeEvent[] = [];
  private readonly random = seededRandom(41);

  constructor(
    private readonly posts: readonly FoePost[],
    private readonly ground: Ground,
  ) {
    this.all = posts.map((post) => this.place(post));
  }

  /** Everyone back to their post, asleep and whole. */
  reset(): void {
    this.posts.forEach((post, i) => {
      Object.assign(this.all[i] as Foe, this.place(post));
    });
    this.falling = [];
    this.events = [];
    this.bolts.length = 0;
  }

  private place({ foe: name, x, z, waits = false }: FoePost): Foe {
    return {
      name,
      kind: FOE_KINDS[name],
      waits,
      x,
      z,
      state: "asleep",
      since: 0,
      health: FOE_KINDS[name].health,
      turn: 0,
      speed: 0,
      hurt: 0,
      angry: false,
      attack: undefined,
      wait: 0.3 + this.random() * 0.6,
      hasHit: false,
      pushX: 0,
      pushZ: 0,
    };
  }

  get awake(): readonly Foe[] {
    return this.all.filter(({ state }) => state !== "asleep" && state !== "dead");
  }

  /** Foes that must fall before the way opens. The boss's own guards fall with him. */
  get left(): number {
    return this.all.filter(({ state, waits }) => state !== "dead" && !waits).length;
  }

  get boss(): Foe | undefined {
    return this.all.find(({ kind }) => kind.isBoss);
  }

  get dangers(): Danger[] {
    const fromFoes = this.all.flatMap(({ state, attack, x, z, turn, since, angry }) => {
      const isShown =
        state === "winding" && attack && !["bolt", "falling"].includes(attack.shape.type);
      if (!isShown) return [];
      return [{ x, z, turn, shape: attack.shape, share: clamp01(since / tellOf(attack, angry)) }];
    });
    const fromAbove = this.falling
      .filter(({ age }) => age >= 0)
      .map(({ x, z, radius, age, tell }) => ({
        x,
        z,
        turn: 0,
        shape: { type: "circle", radius } as const,
        share: clamp01(age / tell),
      }));
    return [...fromFoes, ...fromAbove];
  }

  takeEvents(): FoeEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  strike(from: Spot, facing: number, reach: number, power: number, allAround = false): Impact[] {
    const impacts: Impact[] = [];
    for (const foe of this.all) {
      const distance = distanceBetween(foe, from);
      if (foe.state === "dead" || distance > reach + foe.kind.radius) continue;
      if (foe.state === "asleep" && foe.waits) continue;
      const towards = Math.atan2(foe.x - from.x, foe.z - from.z);
      const isAhead = Math.abs(turnBetween(facing, towards)) < 1.15;
      if (!allAround && !isAhead && distance > foe.kind.radius + 0.5) continue;
      if (foe.kind.isBoss && (foe.state === "asleep" || foe.state === "rising")) continue;
      impacts.push(this.wound(foe, power, towards));
    }
    return impacts;
  }

  blast(at: Spot, radius: number, power: number): Impact[] {
    return this.strike(at, 0, radius, power, true);
  }

  update(hero: Spot & { y: number }, delta: number, canHurt: boolean): Hit | undefined {
    let hit: Hit | undefined;
    const suffer = (damage: number, from: Spot) => {
      if (canHurt && damage > (hit?.damage ?? 0)) hit = { damage, from: { x: from.x, z: from.z } };
    };
    for (const foe of this.all) {
      if (foe.state === "dead") {
        foe.since += delta;
        continue;
      }
      suffer(this.live(foe, hero, delta), foe);
    }
    this.keepApart();
    this.moveBolts(hero, delta, suffer);
    this.dropFalling(hero, delta, suffer);
    return hit;
  }

  private wound(foe: Foe, power: number, towards: number): Impact {
    const damage = power * (foe.state === "stunned" ? STUNNED_POWER : 1);
    if (foe.state === "asleep") this.wake(foe);
    foe.health -= damage;
    foe.hurt = 1;
    if (foe.kind.scale < SHRUGS_OFF_PUSH) {
      foe.pushX = Math.sin(towards) * PUSH;
      foe.pushZ = Math.cos(towards) * PUSH;
    }
    const killed = foe.health <= 0;
    if (killed) this.fell(foe);
    else if (foe.kind.isBoss && !foe.angry && foe.health < foe.kind.health * ANGRY_BELOW)
      this.enrage(foe);
    return { spot: { x: foe.x, z: foe.z }, damage, killed, what: foe.name };
  }

  private fell(foe: Foe): void {
    this.become(foe, "dead");
    if (!foe.kind.isBoss) return;
    this.falling = [];
    this.bolts.length = 0;
    for (const other of this.all) if (other.state !== "dead") this.become(other, "dead");
  }

  private enrage(foe: Foe): void {
    foe.angry = true;
    this.become(foe, "rising");
    this.tell("raged", foe);
    for (const other of this.all) if (other.waits && other.state === "asleep") this.wake(other);
  }

  private wake(foe: Foe): void {
    this.become(foe, "rising");
    this.tell("woke", foe);
  }

  private become(foe: Foe, state: FoeState): void {
    foe.state = state;
    foe.since = 0;
    foe.speed = 0;
  }

  private tell(type: FoeEvent["type"], at: Spot, foe = at as Foe): void {
    this.events.push({ type, x: at.x, z: at.z, foe: "kind" in at ? foe : undefined });
  }

  /** Lives one step of a foe's life and returns the damage it does. */
  private live(foe: Foe, hero: Spot & { y: number }, delta: number): number {
    foe.since += delta;
    foe.hurt = Math.max(0, foe.hurt - delta * 5);
    const slowing = Math.exp(-delta * 8);
    this.walk(foe, foe.pushX * delta, foe.pushZ * delta);
    foe.pushX *= slowing;
    foe.pushZ *= slowing;
    const haste = foe.angry ? ANGRY_HASTE : 1;
    const distance = distanceBetween(foe, hero);
    switch (foe.state) {
      case "asleep":
        if (!foe.waits && distance < foe.kind.sight && this.canSee(foe, hero)) this.wake(foe);
        return 0;
      case "rising":
        this.face(foe, hero, delta, 3);
        if (foe.since >= foe.kind.rise / haste) this.become(foe, "hunting");
        return 0;
      case "hunting":
        this.hunt(foe, hero, distance, delta, haste);
        return 0;
      case "winding":
        return this.wind(foe, hero, distance, delta);
      case "striking":
        return this.carryThrough(foe, hero, delta);
      case "recovering":
        if (foe.since >= (foe.attack?.recover ?? 1) / haste) this.become(foe, "hunting");
        return 0;
      case "stunned":
        if (foe.since >= STUNNED_BY_PILLAR) this.become(foe, "hunting");
        return 0;
      default:
        return 0;
    }
  }

  private hunt(foe: Foe, hero: Spot, distance: number, delta: number, haste: number): void {
    this.face(foe, hero, delta, 6);
    foe.wait -= delta;
    const attack = foe.wait <= 0 ? this.chooseAttack(foe, hero, distance) : undefined;
    if (attack) {
      foe.attack = attack;
      foe.hasHit = false;
      this.become(foe, "winding");
      return;
    }
    const closest = foe.kind.radius + 1.1;
    const wanted =
      distance < foe.kind.keepsAway
        ? -0.75
        : distance > Math.max(closest, foe.kind.keepsAway + 3)
          ? 1
          : 0;
    foe.speed = foe.kind.speed * haste * wanted;
    this.walk(foe, Math.sin(foe.turn) * foe.speed * delta, Math.cos(foe.turn) * foe.speed * delta);
  }

  private chooseAttack(foe: Foe, hero: Spot, distance: number): Attack | undefined {
    const attacking = this.all.filter(({ state }) => state === "winding" || state === "striking");
    if (!foe.kind.isBoss && attacking.length >= MOST_AT_ONCE) return undefined;
    const possible = foe.kind.attacks.filter(
      ({ nearest, farthest, angryOnly = false }) =>
        distance >= nearest && distance <= farthest && (foe.angry || !angryOnly),
    );
    if (possible.length === 0 || !this.canSee(foe, hero)) return undefined;
    const fresh = possible.filter((attack) => attack !== foe.attack);
    const choices = fresh.length > 0 ? fresh : possible;
    return choices[Math.floor(this.random() * choices.length)];
  }

  private wind(foe: Foe, hero: Spot & { y: number }, distance: number, delta: number): number {
    const { attack } = foe;
    if (!attack) return 0;
    const tell = tellOf(attack, foe.angry);
    if (foe.since < tell * LOCKS_AIM_AT) this.face(foe, hero, delta, 7);
    if (foe.since < tell) return 0;
    this.become(foe, "striking");
    const { shape } = attack;
    this.tell(shape.type === "circle" ? "landed" : shape.type === "bolt" ? "shot" : "swung", foe);
    switch (shape.type) {
      case "arc": {
        const towards = Math.atan2(hero.x - foe.x, hero.z - foe.z);
        const isAhead = Math.abs(turnBetween(foe.turn, towards)) < shape.angle;
        const isTouching = distance < foe.kind.radius + HERO_RADIUS + 0.2;
        return distance < shape.reach + HERO_RADIUS && (isAhead || isTouching) ? attack.damage : 0;
      }
      case "circle":
        return distance < shape.radius && hero.y < CLEARS_SHOCK_AT ? attack.damage : 0;
      case "bolt":
        this.bolts.push({ x: foe.x, z: foe.z, turn: foe.turn, age: 0 });
        return 0;
      case "falling":
        for (let i = 0; i < shape.count; i++)
          this.falling.push({
            x: hero.x,
            z: hero.z,
            radius: shape.radius,
            damage: attack.damage,
            age: -i * FALL_EVERY,
            tell: attack.tell,
          });
        return 0;
      case "line":
        return 0;
    }
  }

  /** A charge keeps moving until it is spent or meets stone. */
  private carryThrough(foe: Foe, hero: Spot, delta: number): number {
    const { attack } = foe;
    if (!attack || foe.since >= attack.strike) {
      foe.wait = 0.25 + this.random() * 0.45;
      this.become(foe, "recovering");
      return 0;
    }
    const { shape, damage } = attack;
    if (shape.type !== "line") return 0;
    foe.speed = shape.length / attack.strike;
    const steps = Math.ceil((foe.speed * delta) / STEP_LENGTH);
    for (let i = 0; i < steps; i++) {
      const stride = (foe.speed * delta) / steps;
      const x = foe.x + Math.sin(foe.turn) * stride;
      const z = foe.z + Math.cos(foe.turn) * stride;
      const isPillar = this.ground.pillars.some(
        (pillar) => distanceBetween(pillar, { x, z }) < pillar.radius + foe.kind.radius * 0.8,
      );
      if (isPillar || !this.ground.allows(x, z, foe.kind.radius)) {
        this.tell("crashed", foe);
        this.become(foe, isPillar ? "stunned" : "recovering");
        return 0;
      }
      foe.x = x;
      foe.z = z;
      if (foe.hasHit || distanceBetween(foe, hero) > shape.width / 2 + HERO_RADIUS) continue;
      foe.hasHit = true;
      return damage;
    }
    return 0;
  }

  private moveBolts(hero: Spot & { y: number }, delta: number, suffer: Suffer): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i] as Bolt;
      bolt.age += delta;
      bolt.x += Math.sin(bolt.turn) * BOLT_SPEED * delta;
      bolt.z += Math.cos(bolt.turn) * BOLT_SPEED * delta;
      const hasHit = distanceBetween(bolt, hero) < 0.5 + HERO_RADIUS && hero.y < 1.4;
      if (hasHit) suffer(FOE_KINDS.mute.attacks[0]?.damage ?? 0, bolt);
      if (hasHit || bolt.age > BOLT_SECONDS || this.isBlocked(bolt)) this.bolts.splice(i, 1);
    }
  }

  private dropFalling(hero: Spot & { y: number }, delta: number, suffer: Suffer): void {
    this.falling = this.falling.filter((blow) => {
      const isNew = blow.age < 0 && blow.age + delta >= 0;
      blow.age += delta;
      if (isNew) Object.assign(blow, { x: hero.x, z: hero.z });
      if (blow.age < blow.tell) return true;
      this.tell("landed", blow);
      if (distanceBetween(blow, hero) < blow.radius) suffer(blow.damage, blow);
      return false;
    });
  }

  private keepApart(): void {
    const { awake } = this;
    awake.forEach((foe, i) => {
      for (const other of awake.slice(i + 1)) {
        const distance = distanceBetween(foe, other);
        const overlap = foe.kind.radius + other.kind.radius + 0.35 - distance;
        if (overlap <= 0 || distance === 0) continue;
        const lighter = foe.kind.radius <= other.kind.radius ? foe : other;
        const anchor = lighter === foe ? other : foe;
        const share = overlap / distance;
        this.walk(lighter, (lighter.x - anchor.x) * share, (lighter.z - anchor.z) * share);
      }
    });
  }

  private face(foe: Foe, spot: Spot, delta: number, rate: number): void {
    const wanted = Math.atan2(spot.x - foe.x, spot.z - foe.z);
    foe.turn += turnBetween(foe.turn, wanted) * (1 - Math.exp(-delta * rate));
  }

  private walk(foe: Foe, dx: number, dz: number): void {
    let x = foe.x + dx;
    let z = foe.z + dz;
    for (const pillar of this.ground.pillars) {
      const distance = distanceBetween(pillar, { x, z });
      const room = pillar.radius + foe.kind.radius;
      if (distance >= room || distance === 0) continue;
      const awayX = (x - pillar.x) / distance;
      const awayZ = (z - pillar.z) / distance;
      const side = Math.sign(dx * awayZ - dz * awayX) || 1;
      const slide = Math.hypot(dx, dz) * side;
      x = pillar.x + awayX * room + awayZ * slide;
      z = pillar.z + awayZ * room - awayX * slide;
    }
    const { radius } = foe.kind;
    if (this.ground.allows(x, z, radius)) Object.assign(foe, { x, z });
    else if (this.ground.allows(x, foe.z, radius)) foe.x = x;
    else if (this.ground.allows(foe.x, z, radius)) foe.z = z;
  }

  private isBlocked({ x, z }: Spot): boolean {
    return (
      !this.ground.allows(x, z, 0) ||
      this.ground.pillars.some((pillar) => distanceBetween(pillar, { x, z }) < pillar.radius)
    );
  }

  private canSee(from: Spot, to: Spot): boolean {
    const steps = Math.ceil(distanceBetween(from, to) / 0.7);
    for (let i = 1; i < steps; i++) {
      const share = i / steps;
      const spot = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
      if (this.isBlocked(spot)) return false;
    }
    return true;
  }
}

type Suffer = (damage: number, from: Spot) => void;

function tellOf(attack: Attack, angry: boolean): number {
  return attack.tell / (angry ? ANGRY_HASTE : 1);
}
