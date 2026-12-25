import { computed, ElementRef, signal } from '@angular/core';

/** A rectangle in floor pixels. */
export interface FloorBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Zoom and pan for the Floor Map's two tabs, Equipment positions and Rooms & places. The canvas is scaled
 * by `zoom`, then moved by `pan` inside the viewport. The viewport's template binds (wheel) to `onWheel`
 * and (mousedown) to `startPan`; anything draggable on the canvas stops its mousedown from getting there.
 */
export abstract class FloorZoom {
  /** The element the canvas is seen through; it clips what doesn't fit. */
  abstract viewportRef?: ElementRef<HTMLElement>;
  /** The part of the floor the canvas draws. */
  abstract readonly view: () => FloorBox;
  /** The part Fit shows: all of the canvas, unless an editor narrows it. */
  protected frame(): FloorBox {
    return this.view();
  }

  readonly ZOOM_STEP = 1.25;
  zoom = signal(1);
  pan = signal({ x: 0, y: 0 });
  // Not the number pipe: its locale code lands in the shared initial chunk (bundle budget).
  zoomPercent = computed(() => Math.round(this.zoom() * 100));
  /** Whether the last pan (or drag) moved, so the click that ends it isn't taken for a click. */
  protected moved = false;

  /** Scales by `factor` (from the whole canvas in view up to 400%) keeping the viewport point (x, y) still. */
  zoomAt(factor: number, x: number, y: number) {
    const z = this.zoom();
    // Never smaller than the whole canvas, so zooming out always ends with all of it in view.
    const next = Math.min(4, Math.max(this.zoomToShow(this.view()) || 0.1, z * factor));
    const p = this.pan();
    this.zoom.set(next);
    this.setPan(x - ((x - p.x) * next) / z, y - ((y - p.y) * next) / z);
  }

  /**
   * Moves the canvas without losing it: a side bigger than the viewport keeps covering it, a smaller one stays
   * inside. Either gives way as far as it takes to centre the frame, which may be off to one side of the canvas.
   */
  protected setPan(x: number, y: number) {
    const v = this.view();
    const box = this.viewportRef?.nativeElement;
    if (!v.width || !box?.clientWidth || !box.clientHeight) return this.pan.set({ x, y });
    const z = this.zoom();
    const f = this.frame();
    const keep = (p: number, shown: number, size: number, middle: number) => {
      const room = shown - size * z;
      const centred = shown / 2 - middle * z;
      return Math.min(Math.max(p, Math.min(0, room, centred)), Math.max(0, room, centred));
    };
    this.pan.set({
      x: keep(x, box.clientWidth, v.width, f.x - v.x + f.width / 2),
      y: keep(y, box.clientHeight, v.height, f.y - v.y + f.height / 2),
    });
  }

  zoomButton(factor: number) {
    const box = this.viewportRef?.nativeElement;
    this.zoomAt(factor, (box?.clientWidth ?? 0) / 2, (box?.clientHeight ?? 0) / 2);
  }

  /** Mouse wheel, or a trackpad pinch (which browsers send as a wheel event with ctrlKey). */
  onWheel(event: WheelEvent) {
    event.preventDefault(); // no page scroll, and no browser zoom on ctrl+wheel/pinch
    const dy = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY; // Firefox counts lines
    const rect = this.viewportRef!.nativeElement.getBoundingClientRect();
    this.zoomAt(
      Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.002)),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }

  startPan(event: MouseEvent) {
    if (event.button !== 0) return;
    event.preventDefault(); // don't select the room labels while dragging
    const start = { x: event.clientX - this.pan().x, y: event.clientY - this.pan().y };
    this.moved = false;
    const onMove = (e: MouseEvent) => {
      this.moved ||= Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > 3;
      this.setPan(e.clientX - start.x, e.clientY - start.y);
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  /** Shows the whole frame, centred. Does nothing while the viewport is hidden (its tab isn't open). */
  fit() {
    const f = this.frame();
    const z = this.zoomToShow(f);
    if (!z) return;
    const box = this.viewportRef!.nativeElement;
    const v = this.view();
    this.zoom.set(z);
    this.setPan(
      box.clientWidth / 2 - (f.x - v.x + f.width / 2) * z,
      box.clientHeight / 2 - (f.y - v.y + f.height / 2) * z,
    );
  }

  /** The zoom (400% at most) that shows all of `part` with a small margin, or 0 while the viewport is hidden. */
  private zoomToShow(part: FloorBox) {
    const box = this.viewportRef?.nativeElement;
    if (!part.width || !part.height || !box?.clientWidth || !box.clientHeight) return 0;
    return Math.min(4, Math.min(box.clientWidth / part.width, box.clientHeight / part.height) * 0.95);
  }
}
