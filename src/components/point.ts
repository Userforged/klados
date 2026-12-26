export interface Point {
    readonly x: number;
    readonly y: number;
}

/** A point, and the size of what shows there. */
export interface Spot extends Point {
    readonly scale: number;
}
