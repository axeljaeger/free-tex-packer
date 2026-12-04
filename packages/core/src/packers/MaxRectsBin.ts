import Rect from '../math/Rect';
import type { Packable } from '../types';
import { type MethodProps, Packer } from './Packer';

const METHOD = {
    BestShortSideFit: 'BestShortSideFit',
    BestLongSideFit: 'BestLongSideFit',
    BestAreaFit: 'BestAreaFit',
    BottomLeftRule: 'BottomLeftRule',
    ContactPointRule: 'ContactPointRule',
} as const;

/** A score passed by reference, as in Jukka Jylänki's original MaxRects code. */
interface Score {
    value: number;
}

/** MaxRects bin packing after Jukka Jylänki, "A Thousand Ways to Pack the Bin". */
class MaxRectsBin extends Packer {
    readonly usedRectangles: Rect[] = [];
    readonly freeRectangles: Rect[] = [];

    constructor(
        readonly binWidth: number,
        readonly binHeight: number,
        readonly allowRotate = false,
    ) {
        super();
        this.freeRectangles.push(new Rect(0, 0, binWidth, binHeight));
    }

    override pack<T extends Packable>(data: T[], method: string): T[] {
        return this.insert2(data, method);
    }

    /** Places a single rectangle; returns an empty rect (height 0) when it does not fit. */
    insert(width: number, height: number, method: string = METHOD.BestShortSideFit): Rect {
        const newNode = this.findPosition(width, height, method, { value: 0 }, { value: 0 });
        if (newNode.height === 0) {
            return newNode;
        }

        this.placeRectangle(newNode);
        return newNode;
    }

    /** Places the best-scoring rectangle first, then the next, until none fit. Consumes `rectangles`. */
    insert2<T extends Packable>(rectangles: T[], method: string): T[] {
        const res: T[] = [];

        while (rectangles.length > 0) {
            let bestScore1 = Infinity;
            let bestScore2 = Infinity;
            let bestRectangleIndex = -1;
            let bestNode = new Rect();

            rectangles.forEach((rectangle, i) => {
                const score1 = { value: 0 };
                const score2 = { value: 0 };
                const newNode = this.scoreRectangle(rectangle.frame.w, rectangle.frame.h, method, score1, score2);

                if (score1.value < bestScore1 || (score1.value === bestScore1 && score2.value < bestScore2)) {
                    bestScore1 = score1.value;
                    bestScore2 = score2.value;
                    bestNode = newNode;
                    bestRectangleIndex = i;
                }
            });

            if (bestRectangleIndex === -1) {
                return res;
            }

            this.placeRectangle(bestNode);
            const [rect] = rectangles.splice(bestRectangleIndex, 1);
            if (!rect) return res;

            rect.frame.x = bestNode.x;
            rect.frame.y = bestNode.y;

            if (rect.frame.w !== bestNode.width || rect.frame.h !== bestNode.height) {
                rect.rotated = true;
            }

            res.push(rect);
        }
        return res;
    }

    occupancy(): number {
        let usedSurfaceArea = 0;
        for (const rect of this.usedRectangles) {
            usedSurfaceArea += rect.width * rect.height;
        }
        return usedSurfaceArea / (this.binWidth * this.binHeight);
    }

    private findPosition(width: number, height: number, method: string, score1: Score, score2: Score): Rect {
        switch (method) {
            case METHOD.BestShortSideFit:
                return this.findPositionForNewNodeBestShortSideFit(width, height, score1, score2);
            case METHOD.BottomLeftRule:
                return this.findPositionForNewNodeBottomLeft(width, height, score1, score2);
            case METHOD.ContactPointRule:
                return this.findPositionForNewNodeContactPoint(width, height, score1);
            case METHOD.BestLongSideFit:
                return this.findPositionForNewNodeBestLongSideFit(width, height, score2, score1);
            case METHOD.BestAreaFit:
                return this.findPositionForNewNodeBestAreaFit(width, height, score1, score2);
            default:
                return new Rect();
        }
    }

    private placeRectangle(node: Rect): void {
        let numRectanglesToProcess = this.freeRectangles.length;
        for (let i = 0; i < numRectanglesToProcess; i++) {
            const freeRect = this.freeRectangles[i];
            if (freeRect && this.splitFreeNode(freeRect, node)) {
                this.freeRectangles.splice(i, 1);
                i--;
                numRectanglesToProcess--;
            }
        }

        this.pruneFreeList();
        this.usedRectangles.push(node);
    }

    private scoreRectangle(width: number, height: number, method: string, score1: Score, score2: Score): Rect {
        score1.value = Infinity;
        score2.value = Infinity;

        const newNode = this.findPosition(width, height, method, score1, score2);
        if (method === METHOD.ContactPointRule) {
            // A higher contact score is better, but lower scores win in insert2.
            score1.value = -score1.value;
        }

        if (newNode.height === 0) {
            score1.value = Infinity;
            score2.value = Infinity;
        }

        return newNode;
    }

    private findPositionForNewNodeBottomLeft(width: number, height: number, bestY: Score, bestX: Score): Rect {
        const bestNode = new Rect();
        bestY.value = Infinity;

        for (const rect of this.freeRectangles) {
            if (rect.width >= width && rect.height >= height) {
                const topSideY = rect.y + height;
                if (topSideY < bestY.value || (topSideY === bestY.value && rect.x < bestX.value)) {
                    setNode(bestNode, rect, width, height);
                    bestY.value = topSideY;
                    bestX.value = rect.x;
                }
            }
            if (this.allowRotate && rect.width >= height && rect.height >= width) {
                const topSideY = rect.y + width;
                if (topSideY < bestY.value || (topSideY === bestY.value && rect.x < bestX.value)) {
                    setNode(bestNode, rect, height, width);
                    bestY.value = topSideY;
                    bestX.value = rect.x;
                }
            }
        }
        return bestNode;
    }

    private findPositionForNewNodeBestShortSideFit(
        width: number,
        height: number,
        bestShortSideFit: Score,
        bestLongSideFit: Score,
    ): Rect {
        const bestNode = new Rect();
        bestShortSideFit.value = Infinity;

        for (const rect of this.freeRectangles) {
            if (rect.width >= width && rect.height >= height) {
                const leftoverHoriz = Math.abs(rect.width - width);
                const leftoverVert = Math.abs(rect.height - height);
                const shortSideFit = Math.min(leftoverHoriz, leftoverVert);
                const longSideFit = Math.max(leftoverHoriz, leftoverVert);

                if (
                    shortSideFit < bestShortSideFit.value ||
                    (shortSideFit === bestShortSideFit.value && longSideFit < bestLongSideFit.value)
                ) {
                    setNode(bestNode, rect, width, height);
                    bestShortSideFit.value = shortSideFit;
                    bestLongSideFit.value = longSideFit;
                }
            }

            if (this.allowRotate && rect.width >= height && rect.height >= width) {
                const flippedLeftoverHoriz = Math.abs(rect.width - height);
                const flippedLeftoverVert = Math.abs(rect.height - width);
                const flippedShortSideFit = Math.min(flippedLeftoverHoriz, flippedLeftoverVert);
                const flippedLongSideFit = Math.max(flippedLeftoverHoriz, flippedLeftoverVert);

                if (
                    flippedShortSideFit < bestShortSideFit.value ||
                    (flippedShortSideFit === bestShortSideFit.value && flippedLongSideFit < bestLongSideFit.value)
                ) {
                    setNode(bestNode, rect, height, width);
                    bestShortSideFit.value = flippedShortSideFit;
                    bestLongSideFit.value = flippedLongSideFit;
                }
            }
        }

        return bestNode;
    }

    private findPositionForNewNodeBestLongSideFit(
        width: number,
        height: number,
        bestShortSideFit: Score,
        bestLongSideFit: Score,
    ): Rect {
        const bestNode = new Rect();
        bestLongSideFit.value = Infinity;

        for (const rect of this.freeRectangles) {
            if (rect.width >= width && rect.height >= height) {
                const leftoverHoriz = Math.abs(rect.width - width);
                const leftoverVert = Math.abs(rect.height - height);
                const shortSideFit = Math.min(leftoverHoriz, leftoverVert);
                const longSideFit = Math.max(leftoverHoriz, leftoverVert);

                if (
                    longSideFit < bestLongSideFit.value ||
                    (longSideFit === bestLongSideFit.value && shortSideFit < bestShortSideFit.value)
                ) {
                    setNode(bestNode, rect, width, height);
                    bestShortSideFit.value = shortSideFit;
                    bestLongSideFit.value = longSideFit;
                }
            }

            if (this.allowRotate && rect.width >= height && rect.height >= width) {
                const leftoverHoriz = Math.abs(rect.width - height);
                const leftoverVert = Math.abs(rect.height - width);
                const shortSideFit = Math.min(leftoverHoriz, leftoverVert);
                const longSideFit = Math.max(leftoverHoriz, leftoverVert);

                if (
                    longSideFit < bestLongSideFit.value ||
                    (longSideFit === bestLongSideFit.value && shortSideFit < bestShortSideFit.value)
                ) {
                    setNode(bestNode, rect, height, width);
                    bestShortSideFit.value = shortSideFit;
                    bestLongSideFit.value = longSideFit;
                }
            }
        }
        return bestNode;
    }

    private findPositionForNewNodeBestAreaFit(
        width: number,
        height: number,
        bestAreaFit: Score,
        bestShortSideFit: Score,
    ): Rect {
        const bestNode = new Rect();
        bestAreaFit.value = Infinity;

        for (const rect of this.freeRectangles) {
            const areaFit = rect.width * rect.height - width * height;

            if (rect.width >= width && rect.height >= height) {
                const leftoverHoriz = Math.abs(rect.width - width);
                const leftoverVert = Math.abs(rect.height - height);
                const shortSideFit = Math.min(leftoverHoriz, leftoverVert);

                if (
                    areaFit < bestAreaFit.value ||
                    (areaFit === bestAreaFit.value && shortSideFit < bestShortSideFit.value)
                ) {
                    setNode(bestNode, rect, width, height);
                    bestShortSideFit.value = shortSideFit;
                    bestAreaFit.value = areaFit;
                }
            }

            if (this.allowRotate && rect.width >= height && rect.height >= width) {
                const leftoverHoriz = Math.abs(rect.width - height);
                const leftoverVert = Math.abs(rect.height - width);
                const shortSideFit = Math.min(leftoverHoriz, leftoverVert);

                if (
                    areaFit < bestAreaFit.value ||
                    (areaFit === bestAreaFit.value && shortSideFit < bestShortSideFit.value)
                ) {
                    setNode(bestNode, rect, height, width);
                    bestShortSideFit.value = shortSideFit;
                    bestAreaFit.value = areaFit;
                }
            }
        }
        return bestNode;
    }

    private contactPointScoreNode(x: number, y: number, width: number, height: number): number {
        let score = 0;

        if (x === 0 || x + width === this.binWidth) score += height;
        if (y === 0 || y + height === this.binHeight) score += width;

        for (const rect of this.usedRectangles) {
            if (rect.x === x + width || rect.x + rect.width === x)
                score += commonIntervalLength(rect.y, rect.y + rect.height, y, y + height);
            if (rect.y === y + height || rect.y + rect.height === y)
                score += commonIntervalLength(rect.x, rect.x + rect.width, x, x + width);
        }
        return score;
    }

    private findPositionForNewNodeContactPoint(width: number, height: number, bestContactScore: Score): Rect {
        const bestNode = new Rect();
        bestContactScore.value = -1;

        for (const rect of this.freeRectangles) {
            if (rect.width >= width && rect.height >= height) {
                const score = this.contactPointScoreNode(rect.x, rect.y, width, height);
                if (score > bestContactScore.value) {
                    setNode(bestNode, rect, width, height);
                    bestContactScore.value = score;
                }
            }
            if (this.allowRotate && rect.width >= height && rect.height >= width) {
                const score = this.contactPointScoreNode(rect.x, rect.y, height, width);
                if (score > bestContactScore.value) {
                    setNode(bestNode, rect, height, width);
                    bestContactScore.value = score;
                }
            }
        }
        return bestNode;
    }

    private splitFreeNode(freeNode: Rect, usedNode: Rect): boolean {
        const freeRectangles = this.freeRectangles;
        if (
            usedNode.x >= freeNode.x + freeNode.width ||
            usedNode.x + usedNode.width <= freeNode.x ||
            usedNode.y >= freeNode.y + freeNode.height ||
            usedNode.y + usedNode.height <= freeNode.y
        )
            return false;

        if (usedNode.x < freeNode.x + freeNode.width && usedNode.x + usedNode.width > freeNode.x) {
            if (usedNode.y > freeNode.y && usedNode.y < freeNode.y + freeNode.height) {
                const newNode = freeNode.clone();
                newNode.height = usedNode.y - newNode.y;
                freeRectangles.push(newNode);
            }

            if (usedNode.y + usedNode.height < freeNode.y + freeNode.height) {
                const newNode = freeNode.clone();
                newNode.y = usedNode.y + usedNode.height;
                newNode.height = freeNode.y + freeNode.height - (usedNode.y + usedNode.height);
                freeRectangles.push(newNode);
            }
        }

        if (usedNode.y < freeNode.y + freeNode.height && usedNode.y + usedNode.height > freeNode.y) {
            if (usedNode.x > freeNode.x && usedNode.x < freeNode.x + freeNode.width) {
                const newNode = freeNode.clone();
                newNode.width = usedNode.x - newNode.x;
                freeRectangles.push(newNode);
            }

            if (usedNode.x + usedNode.width < freeNode.x + freeNode.width) {
                const newNode = freeNode.clone();
                newNode.x = usedNode.x + usedNode.width;
                newNode.width = freeNode.x + freeNode.width - (usedNode.x + usedNode.width);
                freeRectangles.push(newNode);
            }
        }

        return true;
    }

    /** Removes free rectangles that lie completely inside another one. */
    private pruneFreeList(): void {
        const freeRectangles = this.freeRectangles;
        for (let i = 0; i < freeRectangles.length; i++) {
            for (let j = i + 1; j < freeRectangles.length; j++) {
                const a = freeRectangles[i];
                const b = freeRectangles[j];
                if (!a || !b) continue;
                if (Rect.hitTest(a, b)) {
                    freeRectangles.splice(i, 1);
                    i--;
                    break;
                }
                if (Rect.hitTest(b, a)) {
                    freeRectangles.splice(j, 1);
                    j--;
                }
            }
        }
    }

    static get type(): string {
        return 'MaxRectsBin';
    }

    static get methods(): typeof METHOD {
        return METHOD;
    }

    static getMethodProps(id = ''): MethodProps {
        switch (id) {
            case METHOD.BestShortSideFit:
                return {
                    name: 'Best short side fit',
                    description:
                        'Positions the Rectangle against the short side of a free Rectangle into which it fits the best.',
                };
            case METHOD.BestLongSideFit:
                return {
                    name: 'Best long side fit',
                    description:
                        'Positions the Rectangle against the long side of a free Rectangle into which it fits the best.',
                };
            case METHOD.BestAreaFit:
                return {
                    name: 'Best area fit',
                    description: 'Positions the Rectangle into the smallest free Rectangle into which it fits.',
                };
            case METHOD.BottomLeftRule:
                return { name: 'Bottom left rule', description: 'Does the Tetris placement.' };
            case METHOD.ContactPointRule:
                return {
                    name: 'Contact point rule',
                    description:
                        'Chooses the placement where the Rectangle touches other Rectangles as much as possible.',
                };
            default:
                throw Error(`Unknown method ${id}`);
        }
    }
}

function setNode(node: Rect, at: Rect, width: number, height: number): void {
    node.x = at.x;
    node.y = at.y;
    node.width = width;
    node.height = height;
}

function commonIntervalLength(i1start: number, i1end: number, i2start: number, i2end: number): number {
    if (i1end < i2start || i2end < i1start) {
        return 0;
    }
    return Math.min(i1end, i2end) - Math.max(i1start, i2start);
}

export default MaxRectsBin;
