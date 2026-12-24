import { SLACK } from './sheet.ts';

export type Way = 'left' | 'right' | 'up' | 'down';

interface Boxes {
    readonly frame: HTMLElement;
    /** Scrolls sideways. */
    readonly across: HTMLElement;
    /** Scrolls up and down. */
    readonly down: HTMLElement;
}

interface Answers {
    /** There is a drawing to move. */
    readonly drawn: () => boolean;
    /** Rounds remain that way. */
    readonly hasMoreRounds: (way: Way) => boolean;
    readonly wheelStarts: () => void;
    /** The finger is up, or the wheel has stopped after turning this way. */
    readonly released: (turned?: Way) => void;
}

/** A finger moves this far before its direction is read. */
const DIRECTION = 12;
/** What stands around the drawing counts as scrollable beyond this: less is a rounding, not a page. */
const AROUND = 16;
/** A wheel tells no end: silent for this long, it has stopped. */
const WHEEL_REST = 120;
const LIGHT = 250;
/** How far an arrow key scrolls a page, in pixels. */
const ARROW = 40;

const KEYS: Readonly<Record<string, Way>> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    PageUp: 'up',
    PageDown: 'down',
    Home: 'up',
    End: 'down',
    ' ': 'down',
};
const SHIFTED: typeof KEYS = { ' ': 'up' };

const passive = { passive: true };
const isVertical = (way: Way): boolean => way === 'up' || way === 'down';
const direction = (x: number, y: number): Way => {
    if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right';
    return y < 0 ? 'up' : 'down';
};

/** Follows the finger and the wheel over the frame, and lights the edge they push past. */
export class Gestures {
    readonly #boxes: Boxes;
    readonly #answers: Answers;
    /** The fingers put down on the drawing: others may rest elsewhere on the page. */
    readonly #fingers = new Set<number>();
    #wheel = false;
    #wheelTimer = 0;
    /** How far the wheel has turned on each axis: a turn never ends quite straight, so its last event alone says little. */
    #turned = { x: 0, y: 0 };
    #wheelWay: Way = 'down';
    #lightTimer = 0;
    #touch: { x: number; y: number; way?: Way } | undefined;

    constructor(boxes: Boxes, answers: Answers) {
        this.#boxes = boxes;
        this.#answers = answers;
        const { frame, across } = boxes;
        frame.addEventListener('pointerenter', () => this.updateOverscroll());
        across.addEventListener('wheel', (event) => this.#turn(event), passive); // beside the drawing, the wheel is the page's
        frame.addEventListener('keydown', (event) => this.#press(event));
        frame.addEventListener('touchstart', (event) => this.#touchStart(event), passive);
        frame.addEventListener('touchmove', ({ touches }) => this.#touchMove(touches), passive);
    }

    /** A gesture is under way: a redraw would pull the drawing from under it. */
    get active(): boolean {
        return this.#fingers.size > 0 || this.#wheel;
    }

    /** Lets a gesture reach what stands around the drawing, set before it begins: once it has, the browser no longer looks. */
    updateOverscroll(): void {
        const { across, down } = this.#boxes;
        const leaves = (way: Way): boolean => !this.#answers.hasMoreRounds(way) && this.#around(way) !== null;
        across.style.overscrollBehaviorX = leaves('left') || leaves('right') ? 'auto' : 'none';
        down.style.overscrollBehaviorY = this.#around('up') || this.#around('down') ? 'auto' : 'none';
    }

    #turn({ deltaX, deltaY, shiftKey, ctrlKey }: WheelEvent): void {
        if (!this.#answers.drawn()) return;
        if (ctrlKey) return; // the browser's own zoom, two fingers on a trackpad included
        this.updateOverscroll();
        const [x, y] = shiftKey && !deltaX ? [deltaY, 0] : [deltaX, deltaY];
        if (!this.#wheel) {
            this.#answers.wheelStarts();
            this.#turned = { x: 0, y: 0 };
        }
        this.#wheel = true;
        this.#turned.x += Math.abs(x);
        this.#turned.y += Math.abs(y);
        const sideways = this.#turned.x > this.#turned.y;
        if (sideways ? x : y) this.#wheelWay = sideways ? direction(x, 0) : direction(0, y);
        this.#lock(sideways ? 'down' : 'across');
        this.#push(this.#wheelWay);
        clearTimeout(this.#wheelTimer);
        this.#wheelTimer = setTimeout(() => {
            this.#wheel = false;
            this.#lock();
            this.#answers.released(this.#wheelWay);
        }, WHEEL_REST);
    }

    /** One direction per gesture: a turn that leans a little would move both. */
    #lock(box?: 'across' | 'down'): void {
        this.#boxes.across.style.overflowX = box === 'across' ? 'hidden' : '';
        this.#boxes.down.style.overflowY = box === 'down' ? 'hidden' : '';
    }

    #press(event: KeyboardEvent): void {
        if (event.altKey || event.ctrlKey || event.metaKey) return; // the browser's own shortcuts, such as the page before
        const way = event.shiftKey ? SHIFTED[event.key] : KEYS[event.key];
        if (!way || event.defaultPrevented || (event.target as Element).closest('input, textarea, select, [contenteditable]')) return;
        if (event.key === ' ' && (event.target as Element).closest('button')) return; // it presses the button
        if (!this.#push(way) || !event.key.startsWith('Arrow')) return;
        // Browsers keep an arrow key inside a scroll that snaps, even at its end.
        event.preventDefault();
        const by = way === 'left' || way === 'up' ? -ARROW : ARROW;
        this.#around(way)?.scrollBy(isVertical(way) ? { top: by } : { left: by });
    }

    #touchStart({ target, touches: [one, two], changedTouches }: TouchEvent): void {
        // Heard on the element itself: the page may remove it under the finger, and its end would no longer reach the frame.
        for (const end of ['touchend', 'touchcancel'] as const) (target as HTMLElement).addEventListener(end, this.#touchEnd);
        for (const { identifier } of changedTouches) this.#fingers.add(identifier);
        this.updateOverscroll();
        this.#touch = one && !two ? { x: one.clientX, y: one.clientY } : undefined;
    }

    #touchMove([one]: TouchList): void {
        if (!this.#touch || !one) return;
        const x = this.#touch.x - one.clientX;
        const y = this.#touch.y - one.clientY;
        if (Math.hypot(x, y) < DIRECTION) return;
        this.#touch.way ??= direction(x, y); // one direction per gesture
        this.#push(this.#touch.way);
    }

    readonly #touchEnd = ({ changedTouches }: TouchEvent): void => {
        for (const { identifier } of changedTouches) this.#fingers.delete(identifier);
        if (this.#fingers.size) return;
        this.#dim(0);
        this.#answers.released();
    };

    /** Past the end or not. What holds the drawing can still scroll that way: the edge only marks the limit. Nothing can: it is a wall. */
    #push(way: Way): boolean {
        const { frame, across, down } = this.#boxes;
        if (this.#answers.hasMoreRounds(way) || remaining(isVertical(way) ? down : across, way) >= SLACK) return false;
        frame.dataset.edge = way;
        frame.classList.add('lit');
        frame.classList.toggle('wall', !this.#around(way));
        this.#dim();
        return true;
    }

    #dim(after = LIGHT): void {
        clearTimeout(this.#lightTimer);
        if (!this.#fingers.size) this.#lightTimer = setTimeout(() => this.#boxes.frame.classList.remove('lit', 'wall'), after);
    }

    /** What holds the drawing and can still scroll that way. */
    #around(way: Way): Element | null {
        const axis = isVertical(way) ? 'overflowY' : 'overflowX';
        for (let element = parent(this.#boxes.frame); element; element = parent(element)) {
            const scrolls = element === document.scrollingElement || /auto|scroll/.test(getComputedStyle(element)[axis]);
            if (scrolls && remaining(element, way) > AROUND) return element;
        }
        return null;
    }
}

/** The element that holds this one on screen, through slots and shadow roots. */
function parent(element: Element): Element | null {
    const { assignedSlot, parentElement } = element;
    const root = element.getRootNode();
    return assignedSlot ?? parentElement ?? (root instanceof ShadowRoot ? root.host : null);
}

function remaining(element: Element, way: Way): number {
    const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = element;
    const width = scrollWidth - clientWidth;
    const left = getComputedStyle(element).direction === 'rtl' ? width + scrollLeft : scrollLeft; // from right to left, it counts down from 0
    return { left, up: scrollTop, right: width - left, down: scrollHeight - clientHeight - scrollTop }[way];
}
