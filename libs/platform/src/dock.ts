export const DockEdge = { Left: 'left', Right: 'right' } as const;
export type DockEdge = (typeof DockEdge)[keyof typeof DockEdge];

export interface DockPlacement {
  readonly visible: boolean;
  readonly edge: DockEdge;
  /** Place along the edge: 0 is the top, 1 is the bottom. */
  readonly offset: number;
}

export interface Screenshot {
  readonly url: string;
  /** False when only the app window could be captured. */
  readonly wholeScreen: boolean;
}

/** The main window uses it to control the dock above other apps. */
export interface DockApi {
  place(placement: DockPlacement): void;
}

/** Available only inside the dock window. */
export interface DockWindowApi {
  /** Clicks outside the dock go to the apps below it. */
  setPointerInside(inside: boolean): void;
  moveTo(offset: number): void;
  focus(): void;
  showMainWindow(): void;
  /** Captures the screen and covers it with this window, still invisible. */
  startScreenAsk(): Promise<Screenshot>;
  revealScreenAsk(): void;
  endScreenAsk(): void;
}
