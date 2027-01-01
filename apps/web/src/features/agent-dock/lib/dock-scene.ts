import { createRef, type RefObject } from 'react';

import { prefersReducedMotion } from '../../../shared/lib';

import {
  addCenterY,
  clamp,
  DOCK_LEFT,
  DOCK_PAD,
  dockBand,
  dockHeight,
  dockPath,
  handlePath,
  LIQUID_BLEED,
  LIQUID_PAD,
  liquidClip,
  neckPath,
  PANEL_HEIGHT,
  panelShape,
  SEAT,
  SEAT_CENTER_X,
  SEAT_PITCH,
  SEAT_VIEW_INSET,
  seatCenterY,
  seatsHeight,
  seatView,
  seatViewTop,
} from './dock-geometry';
import { markScrollFades } from './scroll-fades';
import { SHELF_GAP, spreadShelf } from './shelf-layout';
import { Feel, SpringLoop, type Spring } from './spring';

const TUCK_DISTANCE = 96;
/** Seats trail the body a little while the dock stretches. */
const SEAT_LAG = 0.3;
export const SEAT_FADE = 24;
const DROP_IN_X = DOCK_LEFT - 120;
const DROP_OUT_X = DOCK_LEFT - 110;
const SEAT_APPEARS_MS = 260;
const MAX_STRETCH = 14;
const STRETCH_PER_SPEED = 9;

type SceneParts = {
  stage: HTMLDivElement;
  liquid: HTMLDivElement;
  body: SVGPathElement;
  neck: SVGPathElement;
  panelBody: HTMLDivElement;
  drop: HTMLDivElement;
  bodyEdge: SVGPathElement;
  panelEdge: SVGRectElement;
  handle: SVGPathElement;
  handleHit: SVGPathElement;
  hitArea: HTMLDivElement;
  seatScroll: HTMLDivElement;
  seatList: HTMLDivElement;
  addSeat: HTMLDivElement;
  panel: HTMLElement;
};

type SceneRefs = {
  [Name in keyof SceneParts]: RefObject<SceneParts[Name] | null>;
};

const createSceneRefs = (): SceneRefs => ({
  stage: createRef(),
  liquid: createRef(),
  body: createRef(),
  neck: createRef(),
  panelBody: createRef(),
  drop: createRef(),
  bodyEdge: createRef(),
  panelEdge: createRef(),
  handle: createRef(),
  handleHit: createRef(),
  hitArea: createRef(),
  seatScroll: createRef(),
  seatList: createRef(),
  addSeat: createRef(),
  panel: createRef(),
});

type Seat = {
  y: Spring;
  scale: Spring;
  element: HTMLElement | null;
  appearTimer?: number;
};

export type ShelfItem = {
  key: string;
  /** Null for the card that stands for the folded ones. */
  agentId: string | null;
  element: HTMLElement;
};

type ShelfCard = ShelfItem & { height: number; y: Spring; placed: boolean };

const sameOrder = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id, i) => id === right[i]);

const maxScroll = (seats: number) => seatsHeight(seats) - seatView(seats);

/**
 * Moves the dock outside React: springs change on every frame, and the shapes
 * depend on each other.
 */
export class DockScene {
  public readonly refs = createSceneRefs();

  private readonly loop = new SpringLoop(() => this.render());
  private readonly height = this.loop.add(dockHeight(0), Feel.Wobbly);
  private readonly addY = this.loop.add(addCenterY(0), Feel.Wobbly);
  private readonly listHeight = this.loop.add(SEAT_VIEW_INSET, Feel.Soft);
  private readonly panelOpen = this.loop.add(0, Feel.Opening);
  private readonly closing = this.loop.add(0, Feel.Soft);
  private readonly neckY = this.loop.add(PANEL_HEIGHT / 2, Feel.Wobbly);
  private readonly neckSize = this.loop.add(0, Feel.Snappy);
  private readonly originY = this.loop.add(PANEL_HEIGHT / 2, Feel.Snappy);
  private readonly dropX = this.loop.add(SEAT_CENTER_X, Feel.Soft);
  private readonly dropY = this.loop.add(PANEL_HEIGHT / 2, Feel.Soft);
  private readonly dropRadius = this.loop.add(0, Feel.Snappy);
  private readonly stretch = this.loop.add(0, Feel.Stretch);
  private readonly tuck: Spring;

  private readonly seats = new Map<string, Seat>();
  private readonly leaving = new Set<string>();
  private order: readonly string[] = [];
  /** The order the shelf follows, a dragged seat included. */
  private shelfOrder: readonly string[] = [];
  private openId: string | null = null;

  private parts: SceneParts | null = null;
  private shelf: ShelfCard[] = [];
  private shelfShown = false;
  private readonly shelfSizes = new ResizeObserver(() => {
    this.measureShelf();
    this.placeShelf();
  });

  public constructor(order: readonly string[], tucked: boolean) {
    this.tuck = this.loop.add(tucked ? TUCK_DISTANCE : 0, Feel.Tuck);
    this.setSeats(order);
  }

  public mount(): () => void {
    const entries = Object.entries(this.refs);
    this.parts = Object.fromEntries(
      entries.map(([name, ref]) => [name, ref.current]),
    ) as SceneParts;
    this.render();
    return () => {
      this.loop.stop();
      this.parts = null;
    };
  }

  public attachSeat(id: string, element: HTMLElement): () => void {
    const seat = this.seat(id);
    seat.element = element;
    this.drawSeat(seat);
    return () => {
      seat.element = null;
    };
  }

  /** Plays a single new seat as a drop, other changes apply at once. */
  public syncSeats(next: readonly string[]): void {
    if (sameOrder(this.order, next)) return;
    const added = next.filter((id) => !this.order.includes(id));
    const kept = next.slice(0, next.length - 1);
    const [id] = added;
    if (id && sameOrder(this.order, kept) && !prefersReducedMotion())
      this.dropIn(id);
    else this.setSeats(next);
  }

  /** The caller removes the seat once the drop is gone. */
  public dropOut(id: string, onGone: () => void): void {
    if (!this.order.includes(id) || this.leaving.has(id)) return;
    if (this.openId === id) this.closeChat();
    const seat = this.seat(id);
    window.clearTimeout(seat.appearTimer);
    this.leaving.add(id);
    this.dropX.jump(SEAT_CENTER_X);
    this.dropY.jump(seat.y.value - this.scrollTop);
    this.dropRadius.jump(SEAT / 2);
    this.dropX.to(DROP_OUT_X);
    this.dropRadius.to(0);
    seat.scale.to(0, () => {
      this.forgetSeat(id);
      this.order = this.order.filter((other) => other !== id);
      this.layout(this.order);
      onGone();
    });
    this.start();
  }

  public openChat(id: string): void {
    const index = this.order.indexOf(id);
    if (index < 0 || this.openId === id) return;
    const wasOpen = this.openId !== null;
    const scroll = this.scrollToReveal(index);
    this.scrollSeats(scroll);
    const y = this.visibleSeatY(id, this.order, scroll);

    this.openId = id;
    this.neckY.to(y);
    this.neckSize.to(1);
    if (!wasOpen) {
      this.originY.jump(y);
      if (this.panelOpen.value < 0.02) this.closing.jump(0);
      else this.closing.to(0);
      this.panelOpen.to(1, undefined, Feel.Opening);
    }
    this.start();
  }

  public closeChat(): void {
    if (!this.openId) return;
    this.originY.jump(this.visibleSeatY(this.openId));
    if (this.panelOpen.value > 0.98) this.closing.jump(1);
    else this.closing.to(1);
    this.panelOpen.to(0, () => this.neckSize.jump(0), Feel.Closing);
    this.openId = null;
    this.start();
  }

  public setTucked(tucked: boolean): void {
    const target = tucked ? TUCK_DISTANCE : 0;
    if (this.tuck.target === target) return;
    this.tuck.to(target);
    this.start();
  }

  /** Speed is in pixels per millisecond, positive when the dock moves down. */
  public pull(speed: number): void {
    const stretch = clamp(speed * STRETCH_PER_SPEED, -MAX_STRETCH, MAX_STRETCH);
    const feel = Math.abs(stretch) < 1 ? Feel.Wobbly : Feel.Stretch;
    this.stretch.to(stretch, undefined, feel);
    if (this.loop.moving) this.loop.start();
  }

  public readonly followScroll = (): void => {
    const list = this.refs.seatScroll.current;
    if (list) markScrollFades(list);
    this.placeShelf();
    if (!this.openId) return;
    const y = this.visibleSeatY(this.openId);
    if (y === this.neckY.target && !this.neckY.moving) return;
    this.neckY.to(y);
    this.start();
  };

  public get seatOrder(): readonly string[] {
    return this.order;
  }

  public canDrag(id: string): boolean {
    return this.order.includes(id) && !this.leaving.has(id);
  }

  public seatY(id: string): number {
    return this.seat(id).y.value;
  }

  public holdSeat(id: string, y: number): void {
    this.seat(id).y.jump(y);
    this.start();
  }

  /** Shows an order while the user still drags a seat. */
  public previewOrder(order: readonly string[]): void {
    this.layout(order);
  }

  public commitOrder(order: readonly string[]): void {
    this.order = order;
    this.layout(order);
  }

  public updateShelf(items: readonly ShelfItem[], shown: boolean): void {
    const appeared = shown && !this.shelfShown;
    this.shelfShown = shown;
    const known = new Map(this.shelf.map((card) => [card.key, card]));
    this.shelf = items.map((item) => {
      const card = known.get(item.key);
      if (card?.element === item.element) {
        known.delete(item.key);
        return card;
      }
      this.shelfSizes.observe(item.element);
      const y = this.loop.add(0, Feel.Wobbly);
      return { ...item, height: 0, y, placed: false };
    });
    for (const card of known.values()) {
      this.shelfSizes.unobserve(card.element);
      this.loop.remove(card.y);
    }
    this.measureShelf();
    this.placeShelf(appeared);
  }

  private get scrollTop(): number {
    return this.refs.seatScroll.current?.scrollTop ?? 0;
  }

  private seat(id: string): Seat {
    const known = this.seats.get(id);
    if (known) return known;
    const seat: Seat = {
      y: this.loop.add(PANEL_HEIGHT / 2, Feel.Wobbly),
      scale: this.loop.add(1, Feel.Wobbly),
      element: null,
    };
    this.seats.set(id, seat);
    return seat;
  }

  private forgetSeat(id: string): void {
    const seat = this.seat(id);
    window.clearTimeout(seat.appearTimer);
    this.loop.remove(seat.y);
    this.loop.remove(seat.scale);
    this.leaving.delete(id);
    this.seats.delete(id);
  }

  private setSeats(next: readonly string[]): void {
    for (const id of this.order) {
      if (next.includes(id)) continue;
      if (this.openId === id) this.closeChat();
      this.forgetSeat(id);
    }
    for (const id of next) {
      const { scale, appearTimer } = this.seat(id);
      window.clearTimeout(appearTimer);
      if (this.leaving.delete(id)) scale.to(1);
      else scale.jump(1);
    }
    this.order = next;
    this.layout(next, true);
  }

  private dropIn(id: string): void {
    const index = this.order.length;
    const next = [...this.order, id];
    const y = seatCenterY(index, next.length);
    const scroll = maxScroll(next.length);
    const seat = this.seat(id);
    seat.y.jump(y);
    seat.scale.jump(0);
    this.order = next;

    this.growList(next.length);
    this.scrollSeats(scroll);
    this.dropX.jump(DROP_IN_X);
    this.dropY.jump(addCenterY(index));
    this.dropRadius.jump(0);
    this.dropRadius.to(SEAT / 2);
    this.dropX.to(SEAT_CENTER_X, () => this.dropRadius.to(0));
    this.dropY.to(y - scroll);
    seat.appearTimer = window.setTimeout(() => {
      seat.scale.to(1);
      this.start();
    }, SEAT_APPEARS_MS);
    this.layout(next);
  }

  /** The list must have room before it can scroll to the new seat. */
  private growList(seats: number): void {
    this.listHeight.jump(SEAT_VIEW_INSET + seatsHeight(seats));
    const list = this.refs.seatList.current;
    if (list) list.style.height = `${this.listHeight.value}px`;
  }

  private layout(order: readonly string[], instant = false): void {
    const count = order.length;
    const move = (spring: Spring, value: number) =>
      instant ? spring.jump(value) : spring.to(value);

    move(this.height, dockHeight(count));
    move(this.addY, addCenterY(count));
    this.shelfOrder = order;
    this.placeShelf(instant);

    const listHeight = SEAT_VIEW_INSET + seatsHeight(count);
    if (listHeight > this.listHeight.value) this.listHeight.jump(listHeight);
    else move(this.listHeight, listHeight);

    order.forEach((id, index) => {
      move(this.seat(id).y, seatCenterY(index, count));
    });
    if (this.openId) move(this.neckY, this.visibleSeatY(this.openId, order));
    this.start();
  }

  /** Center of the seat, kept inside the visible part of the list. */
  private visibleSeatY(
    id: string,
    order = this.order,
    scroll = this.scrollTop,
  ): number {
    const count = order.length;
    const first = seatCenterY(0, count);
    const last = first + Math.max(0, seatView(count) - SEAT_PITCH);
    return clamp(seatCenterY(order.indexOf(id), count) - scroll, first, last);
  }

  private scrollToReveal(index: number): number {
    const count = this.order.length;
    const top = SEAT_VIEW_INSET + index * SEAT_PITCH;
    const height = SEAT_VIEW_INSET + seatView(count);
    const scroll = Math.min(
      top - SEAT_FADE,
      Math.max(this.scrollTop, top + SEAT + SEAT_FADE - height),
    );
    return clamp(scroll, 0, maxScroll(count));
  }

  private scrollSeats(top: number): void {
    if (Math.abs(this.scrollTop - top) < 1) return;
    this.refs.seatScroll.current?.scrollTo({
      top,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }

  private shelfCenters(): number[] {
    const anchor = addCenterY(this.shelfOrder.length) - SEAT / 2;
    const boxes = this.shelf.map(({ agentId, height }) => {
      const seated =
        agentId !== null &&
        this.shelfOrder.includes(agentId) &&
        !this.leaving.has(agentId);
      const wanted = seated
        ? this.visibleSeatY(agentId, this.shelfOrder)
        : anchor - height / 2;
      return { agentId, wanted, height };
    });
    const tops = boxes
      .filter(({ agentId }) => agentId !== null)
      .map(({ wanted, height }) => wanted - height / 2);
    for (const box of boxes)
      if (box.agentId === null && tops.length > 0)
        box.wanted = Math.min(...tops) - SHELF_GAP - box.height / 2;
    return spreadShelf(boxes);
  }

  private placeShelf(instant = false): void {
    if (!this.shelfShown || this.shelf.length === 0) return;
    const centers = this.shelfCenters();
    let moved = false;
    this.shelf.forEach((card, index) => {
      const center = centers[index]!;
      if (instant || !card.placed) {
        card.y.jump(center);
        card.placed = card.height > 0;
      } else if (card.y.target !== center) {
        card.y.to(center);
        moved = true;
      }
    });
    this.drawShelf();
    if (moved) this.start();
  }

  private measureShelf(): void {
    for (const card of this.shelf) {
      const height = card.element.offsetHeight;
      if (height > 0) card.height = height;
    }
  }

  private start(): void {
    // Springs without motion still have to report that they rest.
    if (this.loop.moving || prefersReducedMotion()) this.loop.start();
    else this.render();
  }

  private render(): void {
    if (!this.parts) return;
    this.drawDock(this.parts);
    this.drawPanel(this.parts);
    this.drawDrop(this.parts);
    this.drawShelf();
    for (const seat of this.seats.values()) this.drawSeat(seat);
  }

  private drawDock(parts: SceneParts): void {
    const height = this.height.value;
    const stretch = this.stretch.value;
    const lag = stretch * SEAT_LAG;
    const band = dockBand(height, stretch);
    const handle = handlePath(height, stretch);

    parts.stage.style.setProperty('--dock-tuck', `${this.tuck.value}px`);
    parts.liquid.style.clipPath = liquidClip(height, stretch);
    parts.body.setAttribute('d', dockPath(height, stretch, LIQUID_BLEED));
    parts.bodyEdge.setAttribute('d', dockPath(height, stretch));
    parts.handle.setAttribute('d', handle);
    parts.handleHit.setAttribute('d', handle);
    parts.hitArea.style.top = `${band.top - LIQUID_PAD}px`;
    parts.hitArea.style.height = `${band.bottom - band.top}px`;

    const addTop = this.addY.value - SEAT / 2 - lag;
    parts.addSeat.style.transform = `translateY(${addTop}px)`;
    const view = height - DOCK_PAD * 2 - SEAT + SEAT_VIEW_INSET;
    parts.seatScroll.style.top = `${seatViewTop(height) - lag}px`;
    parts.seatScroll.style.height = `${Math.max(0, view)}px`;
    const list = Math.max(0, this.listHeight.value);
    parts.seatList.style.height = `${list}px`;
  }

  private drawPanel(parts: SceneParts): void {
    const shape = panelShape({
      progress: this.panelOpen.value,
      closing: this.closing.value,
      originY: this.originY.value,
      dockHeight: this.height.value,
    });
    const { left, top, width, height, radius, grown } = shape;

    Object.assign(parts.panelBody.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
      borderRadius: `${radius}px`,
      opacity: shape.visible ? '1' : '0',
    });
    const edge = {
      x: LIQUID_PAD + left,
      y: LIQUID_PAD + top,
      width,
      height,
      rx: radius,
    };
    for (const [name, value] of Object.entries(edge))
      parts.panelEdge.setAttribute(name, String(value));
    parts.panelEdge.style.opacity = String(clamp((grown - 0.5) / 0.3, 0, 1));

    const reveal = clamp((grown - 0.86) / 0.14, 0, 1);
    parts.panel.style.opacity = String(reveal);
    parts.panel.style.transform = `scale(${0.96 + 0.04 * reveal})`;

    const neck = Math.min(this.neckSize.value, shape.neckRoom);
    parts.neck.setAttribute(
      'd',
      neckPath(this.neckY.value, neck, this.height.value, this.stretch.value),
    );
  }

  private drawDrop({ drop }: SceneParts): void {
    const { dropX, dropY, dropRadius } = this;
    const scale = Math.max(0, dropRadius.value) / (SEAT / 2);
    drop.style.transform = `translate(${dropX.value}px, ${dropY.value}px) translate(-50%, -50%) scale(${scale})`;
  }

  private drawSeat({ element, y, scale }: Seat): void {
    if (!element) return;
    const top = y.value - SEAT / 2 - seatViewTop(this.height.value);
    element.style.transform = `translateY(${top}px) scale(${Math.max(0, scale.value)})`;
  }

  private drawShelf(): void {
    const lag = this.stretch.value * SEAT_LAG;
    for (const { element, y, height } of this.shelf)
      element.style.top = `${y.value - height / 2 - lag}px`;
  }
}
