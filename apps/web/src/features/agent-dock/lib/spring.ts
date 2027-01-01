import { prefersReducedMotion } from '../../../shared/lib';

type SpringFeel = { stiffness: number; damping: number };

export const Feel = {
  Soft: { stiffness: 170, damping: 19 },
  Snappy: { stiffness: 320, damping: 24 },
  Wobbly: { stiffness: 210, damping: 13 },
  Opening: { stiffness: 190, damping: 19 },
  Closing: { stiffness: 280, damping: 33 },
  Stretch: { stiffness: 300, damping: 30 },
  Tuck: { stiffness: 260, damping: 22 },
} as const satisfies Record<string, SpringFeel>;

const REST_VELOCITY = 0.01;
const REST_DISTANCE = 0.005;
const STEPS_PER_FRAME = 4;
const MAX_FRAME_SECONDS = 1 / 30;
const USUAL_FRAME_SECONDS = 1 / 60;

export class Spring {
  public velocity = 0;
  public target: number;
  private onRest: (() => void) | null = null;

  public constructor(
    public value: number,
    private feel: SpringFeel,
  ) {
    this.target = value;
  }

  public get moving(): boolean {
    return (
      Math.abs(this.velocity) >= REST_VELOCITY ||
      Math.abs(this.value - this.target) >= REST_DISTANCE
    );
  }

  public to(target: number, onRest?: () => void, feel?: SpringFeel): void {
    this.target = target;
    if (feel) this.feel = feel;
    this.onRest = onRest ?? null;
    if (prefersReducedMotion()) this.jump(target);
  }

  public jump(value: number): void {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  public step(seconds: number): boolean {
    const { stiffness, damping } = this.feel;
    const force =
      -stiffness * (this.value - this.target) - damping * this.velocity;
    this.velocity += force * seconds;
    this.value += this.velocity * seconds;
    if (this.moving) return true;

    this.jump(this.target);
    const { onRest } = this;
    this.onRest = null;
    onRest?.();
    return false;
  }
}

/** Runs its springs while at least one of them moves. */
export class SpringLoop {
  private readonly springs = new Set<Spring>();
  private frame = 0;
  private last = 0;

  public constructor(private readonly render: () => void) {}

  public get moving(): boolean {
    return [...this.springs].some((spring) => spring.moving);
  }

  public add(value: number, feel: SpringFeel): Spring {
    const spring = new Spring(value, feel);
    this.springs.add(spring);
    return spring;
  }

  public remove(spring: Spring): void {
    this.springs.delete(spring);
  }

  public start(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private readonly tick = (now: number): void => {
    const elapsed = (now - this.last) / 1000 || USUAL_FRAME_SECONDS;
    const seconds = Math.min(MAX_FRAME_SECONDS, elapsed) / STEPS_PER_FRAME;
    this.last = now;

    let moving = false;
    for (const spring of this.springs)
      for (let step = 0; step < STEPS_PER_FRAME; step++)
        moving = spring.step(seconds) || moving;

    this.render();
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };
}
