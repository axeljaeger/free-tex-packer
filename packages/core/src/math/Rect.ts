export interface RectLike {
    x: number;
    y: number;
    width: number;
    height: number;
}

export default class Rect implements RectLike {
    constructor(
        public x = 0,
        public y = 0,
        public width = 0,
        public height = 0,
    ) {}

    clone(): Rect {
        return new Rect(this.x, this.y, this.width, this.height);
    }

    /** Whether this rectangle lies completely inside `other`. */
    hitTest(other: RectLike): boolean {
        return Rect.hitTest(this, other);
    }

    /** Whether `a` lies completely inside `b`. */
    static hitTest(a: RectLike, b: RectLike): boolean {
        return a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
    }
}
