import { Group } from "three";
import type { Enemies, Hit, Impact } from "./enemies";
import { createGel, type GelBody } from "./gel";
import { groundHeight } from "./ground";
import { clamp01, lerp, seededRandom } from "./noise";
import { distanceBetween, type Place, type Spot } from "./places";

export interface SlimeKind {
  color: string;
  crowned: boolean;
  scale: number;
  health: number;
  damage: number;
  sight: number;
  hopSpeed: number;
  hopHeight: number;
  rest: number;
  respawnSeconds: number;
  /** Extra reach of the shockwave when it lands. Zero for none. */
  shock: number;
}

export const DEW_SLIME: SlimeKind = {
  color: "#2a9fe0",
  crowned: false,
  scale: 1,
  health: 3,
  damage: 9,
  sight: 10,
  hopSpeed: 4.6,
  hopHeight: 4.6,
  rest: 0.75,
  respawnSeconds: 9,
  shock: 0,
};
export const OLD_GLOOP: SlimeKind = {
  color: "#8247dc",
  crowned: true,
  scale: 4.2,
  health: 34,
  damage: 22,
  sight: 26,
  hopSpeed: 8.5,
  hopHeight: 11,
  rest: 1.25,
  respawnSeconds: 45,
  shock: 2.6,
};

const GRAVITY = 17;
const CROUCH_SECONDS = 0.28;
const HURT_FADE = 6;
const BODY_RADIUS = 0.72;
const KNOCKBACK = 6;
const CLEARS_SHOCK_AT = 0.45;

interface Slime extends Spot {
  gel: GelBody;
  home: Spot;
  health: number;
  height: number;
  rise: number;
  driftX: number;
  driftZ: number;
  wait: number;
  respawn: number;
  turn: number;
  flat: number;
  tall: number;
  landed: boolean;
}

export class Slimes implements Enemies {
  readonly group = new Group();
  private readonly slimes: Slime[];
  private readonly random: () => number;
  private landings: Spot[] = [];

  constructor(
    private readonly place: Place,
    private readonly kind: SlimeKind,
    count: number,
    colors: readonly string[] = [kind.color],
  ) {
    this.random = seededRandom(place.x * 7 + place.z);
    this.slimes = Array.from({ length: count }, (_, i) => {
      const gel = createGel(colors[i % colors.length] ?? kind.color, kind.crowned);
      this.group.add(gel.root);
      const home = count === 1 ? { x: place.x, z: place.z } : this.randomSpot();
      return {
        gel,
        home,
        ...home,
        health: kind.health,
        height: 0,
        rise: 0,
        driftX: 0,
        driftZ: 0,
        wait: this.random() * 1.5,
        respawn: 0,
        turn: this.random() * 6,
        flat: 0,
        tall: 1,
        landed: true,
      };
    });
  }

  /** Health of an awake one in sight of the spot, as a share, for the boss bar. */
  healthNear(spot: Spot): number | undefined {
    const awake = this.slimes.find(
      (slime) => slime.respawn <= 0 && distanceBetween(slime, spot) < this.kind.sight,
    );
    return awake && awake.health / this.kind.health;
  }

  get awake(): readonly Spot[] {
    return this.slimes.filter((slime) => slime.respawn <= 0);
  }

  /** Hits everyone inside a circle, for skills and ultimates. */
  blast(at: Spot, radius: number, power: number): Impact[] {
    return this.strike(at, 0, radius - 0.5, power, true);
  }

  nearest(spot: Spot): (Spot & { distance: number; size: number; airborne: boolean }) | undefined {
    const awake = this.slimes.filter((slime) => slime.respawn <= 0);
    const closest = awake.reduce<Slime | undefined>(
      (best, slime) =>
        best && distanceBetween(best, spot) <= distanceBetween(slime, spot) ? best : slime,
      undefined,
    );
    if (!closest) return undefined;
    return {
      x: closest.x,
      z: closest.z,
      distance: distanceBetween(closest, spot),
      size: BODY_RADIUS * this.kind.scale,
      airborne: !closest.landed,
    };
  }

  /** Where big ones have just landed. */
  takeLandings(): Spot[] {
    const { landings } = this;
    this.landings = [];
    return landings;
  }

  /** Moves everyone and returns the damage dealt to the hero in this step. */
  update(hero: Spot & { y: number }, delta: number, canHurt: boolean): Hit | undefined {
    const visible = distanceBetween(hero, this.place) < this.place.radius + 110;
    this.group.visible = visible;
    if (!visible) return undefined;
    let hit: Hit | undefined;
    for (const slime of this.slimes) {
      if (slime.respawn > 0) this.waitToReturn(slime, delta);
      else if (this.move(slime, hero, delta) && canHurt)
        hit = { damage: this.kind.damage, from: { x: slime.x, z: slime.z } };
      this.show(slime, delta);
    }
    return hit;
  }

  strike(from: Spot, facing: number, reach: number, power: number, allAround = false): Impact[] {
    const impacts: Impact[] = [];
    for (const slime of this.slimes) {
      const range = reach + BODY_RADIUS * this.kind.scale;
      const distance = distanceBetween(slime, from);
      if (slime.respawn > 0 || distance > range || slime.height > 1.6 * this.kind.scale) continue;
      const towards = Math.atan2(slime.x - from.x, slime.z - from.z);
      const off = Math.abs(Math.atan2(Math.sin(towards - facing), Math.cos(towards - facing)));
      if (!allAround && off > 1.15 && distance > BODY_RADIUS * this.kind.scale + 0.5) continue;
      slime.health -= power;
      slime.gel.hurt.value = 1;
      if (this.kind.scale === 1) {
        slime.driftX = Math.sin(towards) * KNOCKBACK;
        slime.driftZ = Math.cos(towards) * KNOCKBACK;
        slime.rise = 2.4;
        slime.landed = false;
      }
      const killed = slime.health <= 0;
      if (killed) slime.respawn = this.kind.respawnSeconds;
      impacts.push({
        spot: { x: slime.x, z: slime.z },
        killed,
        damage: power,
        what: this.kind.crowned ? "gloop" : "slime",
      });
    }
    return impacts;
  }

  private randomSpot(): Spot {
    const angle = this.random() * Math.PI * 2;
    const distance = Math.sqrt(this.random()) * this.place.radius * 0.78;
    return {
      x: this.place.x + Math.cos(angle) * distance,
      z: this.place.z + Math.sin(angle) * distance,
    };
  }

  private waitToReturn(slime: Slime, delta: number): void {
    slime.respawn -= delta;
    if (slime.respawn > 0) return;
    const spot = this.slimes.length === 1 ? slime.home : this.randomSpot();
    Object.assign(slime, {
      ...spot,
      health: this.kind.health,
      height: 0,
      rise: 0,
      driftX: 0,
      driftZ: 0,
      wait: 1,
      landed: true,
    });
  }

  /** Returns true when the slime touches the hero. */
  private move(slime: Slime, hero: Spot & { y: number }, delta: number): boolean {
    const distance = distanceBetween(slime, hero);
    const heroHeight = hero.y - groundHeight(hero.x, hero.z);
    let shocked = false;
    const hunting =
      distance < this.kind.sight && distanceBetween(hero, this.place) < this.place.radius * 1.25;
    if (slime.landed) {
      slime.wait -= delta;
      slime.driftX *= Math.exp(-delta * 7);
      slime.driftZ *= Math.exp(-delta * 7);
      const target = hunting ? hero : slime.home;
      const wanted = Math.atan2(target.x - slime.x, target.z - slime.z);
      const difference = Math.atan2(Math.sin(wanted - slime.turn), Math.cos(wanted - slime.turn));
      if (hunting || slime.wait < 0.3) slime.turn += difference * (1 - Math.exp(-delta * 7));
      if (slime.wait <= 0) this.hop(slime, hunting ? distance : 2);
    } else {
      slime.rise -= GRAVITY * delta;
      slime.height += slime.rise * delta;
      if (slime.height <= 0) {
        slime.height = 0;
        slime.landed = true;
        slime.flat = 1;
        if (this.kind.shock > 0) {
          this.landings.push({ x: slime.x, z: slime.z });
          shocked =
            distance < BODY_RADIUS * this.kind.scale + this.kind.shock &&
            heroHeight < CLEARS_SHOCK_AT;
        }
        slime.wait = this.kind.rest * (hunting ? 1 : 2.2) * (0.8 + this.random() * 0.6);
      }
    }
    slime.x += slime.driftX * delta;
    slime.z += slime.driftZ * delta;
    const touching = distance < BODY_RADIUS * this.kind.scale + 0.28;
    return shocked || (touching && !slime.landed && slime.height + 0.3 < heroHeight + 1.7);
  }

  private hop(slime: Slime, distance: number): void {
    const airtime = (this.kind.hopHeight * 2) / GRAVITY;
    const speed = Math.min(this.kind.hopSpeed, distance / airtime + 0.4);
    slime.rise = this.kind.hopHeight;
    slime.height = 0.01;
    slime.landed = false;
    slime.driftX = Math.sin(slime.turn) * speed;
    slime.driftZ = Math.cos(slime.turn) * speed;
  }

  private show(slime: Slime, delta: number): void {
    const { root, hurt } = slime.gel;
    hurt.value = Math.max(0, hurt.value - delta * HURT_FADE);
    slime.flat = Math.max(0, slime.flat - delta * 3.6);
    const gone = slime.respawn > 0;
    const size = gone ? Math.max(0, 1 - (this.kind.respawnSeconds - slime.respawn) * 6) : 1;
    const crouch = slime.landed ? clamp01(1 - slime.wait / CROUCH_SECONDS) * 0.26 : 0;
    const stretch = slime.landed
      ? -crouch - Math.sin(slime.flat * Math.PI) * 0.32
      : Math.min(0.24, Math.abs(slime.rise) * 0.035);
    const breath = slime.landed ? Math.sin(slime.wait * 7 + slime.home.x) * 0.02 : 0;
    slime.tall = lerp(slime.tall, 1 + stretch + breath, 1 - Math.exp(-delta * 26));
    const { tall } = slime;
    root.visible = size > 0;
    root.position.set(slime.x, groundHeight(slime.x, slime.z) + slime.height, slime.z);
    root.rotation.y = slime.turn;
    root.scale.set(
      (this.kind.scale * size) / Math.sqrt(tall),
      this.kind.scale * size * tall,
      (this.kind.scale * size) / Math.sqrt(tall),
    );
  }
}
