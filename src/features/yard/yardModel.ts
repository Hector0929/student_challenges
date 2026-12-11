export const YARD_SIZE = 24;
export const YARD_STEPS_PER_TILE = 2;
export const YARD_GRID_SIZE = YARD_SIZE * YARD_STEPS_PER_TILE;
export const HOUSE_CENTER = { x: 0, z: -7 };
export const HOUSE_WIDTH = 4.6;
export const HOUSE_DEPTH = 4.1;
export type YardSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export function yardSeason(month: number): YardSeason {
    if (month >= 3 && month <= 5) return 'spring';
    if (month >= 6 && month <= 8) return 'summer';
    if (month >= 9 && month <= 11) return 'autumn';
    return 'winter';
}

export interface YardPoint {
    /** 0.5 格網格上的整數 x 座標 */
    x: number;
    /** 0.5 格網格上的整數 z 座標 */
    z: number;
}

const DIRECTIONS: readonly YardPoint[] = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
    { x: 1, z: 1 },
    { x: 1, z: -1 },
    { x: -1, z: 1 },
    { x: -1, z: -1 },
];

export const yardPointKey = (x: number, z: number) => `${x},${z}`;

function isInBounds(point: YardPoint, size: number) {
    return Number.isInteger(point.x) && Number.isInteger(point.z) && point.x >= 0 && point.z >= 0 && point.x < size && point.z < size;
}

/** 以半格為單位進行八方向 BFS，回傳包含起點和終點的路徑。 */
export function findPath(start: YardPoint, goal: YardPoint, blocked: ReadonlySet<string>, size = YARD_GRID_SIZE): YardPoint[] | null {
    if (!isInBounds(start, size) || !isInBounds(goal, size) || blocked.has(yardPointKey(start.x, start.z)) || blocked.has(yardPointKey(goal.x, goal.z))) return null;

    const startKey = yardPointKey(start.x, start.z);
    const goalKey = yardPointKey(goal.x, goal.z);
    const previous = new Map<string, string | null>([[startKey, null]]);
    const points = new Map<string, YardPoint>([[startKey, start]]);
    const queue = [start];
    let head = 0;

    while (head < queue.length) {
        const current = queue[head++];
        const currentKey = yardPointKey(current.x, current.z);
        if (currentKey === goalKey) {
            const path: YardPoint[] = [];
            let key: string | null = currentKey;
            while (key !== null) {
                path.push(points.get(key)!);
                key = previous.get(key) ?? null;
            }
            return path.reverse();
        }

        for (const direction of DIRECTIONS) {
            const next = { x: current.x + direction.x, z: current.z + direction.z };
            const nextKey = yardPointKey(next.x, next.z);
            if (previous.has(nextKey) || blocked.has(nextKey) || !isInBounds(next, size)) continue;
            if (direction.x && direction.z) {
                if (blocked.has(yardPointKey(next.x, current.z)) || blocked.has(yardPointKey(current.x, next.z))) continue;
            }
            previous.set(nextKey, currentKey);
            points.set(nextKey, next);
            queue.push(next);
        }
    }

    return null;
}

/** 房門緊鄰左牆最前方一格；房間擴建時跟著尺寸移到正確位置。 */
export function roomDoorTile(roomSize: number): YardPoint {
    return { x: 0, z: Math.max(0, Math.floor(roomSize) - 1) };
}

/** 室外房屋旋轉 180 度，讓室內左牆與靠前的門朝向鏡頭。 */
export function yardDoorPosition(roomSize: number): YardPoint {
    const door = roomDoorTile(roomSize);
    return {
        x: HOUSE_CENTER.x + HOUSE_WIDTH / 2,
        z: HOUSE_CENTER.z - HOUSE_DEPTH * ((door.z + 0.5) / roomSize - 0.5),
    };
}
