/**
 * 我的房間的 three.js 引擎：草地、厚牆、方塊地板、家具、怪獸和自己，加上拖拉搬家與鏡頭。
 *
 * 座標：房間永遠是 7×7 個世界單位，擴建後每格變小（tile = 7 / n），和以前 SVG 版一樣大。
 * 格子 x 往畫面右下 = 世界 +x，格子 y 往畫面左下 = 世界 +z，(0,0) 是最裡面的角落。
 * 鏡頭是正交、俯角 30°（2:1 等角），所以世界座標和舊 SVG 的 viewBox 單位可以一對一換算：
 * 鏡頭的放大、拖動照舊用 roomCamera.ts 的純函式，React 端只拿到 viewBox。
 *
 * React 端握有房間資料，透過 update() 交給引擎；引擎只透過 callbacks 回報選取、搬家和鏡頭。
 */
import * as THREE from 'three';
import { A, FLOORS, GRID, ORIGIN_X, ORIGIN_Y, TROPHY_COLORS, WALL_H, WALLS, canPlace, isFlat, isMonsterKey, sizeOf, type RoomConfig } from '../roomModel';
import { clampCamera, fullCamera, gestureCamera, viewBoxOf, zoomAt, clientToView, type Box, type Camera } from '../roomCamera';
import type { RoomMonster } from '../roomMonsters';
import type { AvatarConfig } from '../../avatar/avatarParts';
import { WORLD_BOSSES } from '../../cosmetics/cosmetics';
import { alphaAt, billboard, drawAvatar } from '../../world3d/avatarBillboard';
import { box, disposeTree, glow, mat, part, seeded } from '../../world3d/kit';
import { roomDoorTile } from '../../yard/yardModel';
import { buildFurniture } from './furniture3d';

export type ItemRef = number | 'me';

/** 一個世界單位等於舊 SVG 幾個 viewBox 單位（格子寬 2A，對角線 √2） */
export const PX = (2 * A) / Math.SQRT2;
const K = 1 / PX;
const EL = Math.PI / 6;
const COS_EL = Math.cos(EL);
const HALF = GRID / 2;
/** 舊 SVG 的垂直像素 → 世界高度 */
const vpx = (px: number) => px / (PX * COS_EL);
/** 手指移動超過幾個螢幕像素才算拖動 */
const SLOP = 6;

export interface RoomWorldProps {
    room: RoomConfig;
    monsters: Map<string, RoomMonster>;
    avatar: AvatarConfig | null;
    avatarEmoji?: string;
    editable: boolean;
    selected: ItemRef | null;
    bossesBeaten: string[];
}

export interface RoomWorldCallbacks {
    onSelect?: (ref: ItemRef | null) => void;
    onMove?: (ref: ItemRef, x: number, y: number) => void;
    onCamera?: (cam: Camera) => void;
    onEnterYard?: () => void;
}

/** 舊 SVG 畫面上草地的一點 → 世界地面座標 */
export function groundFromView(px: number, py: number): [number, number] {
    const u = (px - ORIGIN_X) * K;
    const v = (py - ORIGIN_Y) * K;
    const a = u * Math.SQRT2;
    const b = (v * Math.SQRT2) / Math.sin(EL);
    return [-HALF + (a + b) / 2, -HALF + (b - a) / 2];
}

interface Slot {
    key: string;
    ref: ItemRef;
    root: THREE.Group;
    body: THREE.Object3D;
    bob?: number;
}

type Gesture =
    | { kind: 'pan'; start: Camera; startMid: [number, number]; moved: boolean; rect: DOMRect }
    | { kind: 'pinch'; start: Camera; startMid: [number, number]; startDist: number; rect: DOMRect };

interface Drag {
    ref: ItemRef;
    id: number;
    off: [number, number];
    sx: number;
    sy: number;
    at: [number, number];
    moved: boolean;
}

export class RoomWorld {
    readonly canvas: HTMLCanvasElement;
    private renderer: THREE.WebGLRenderer;
    private scene = new THREE.Scene();
    private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    private shell = new THREE.Group();
    private shelf = new THREE.Group();
    private items = new THREE.Group();
    private hint: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    private hintEdge: THREE.LineLoop<THREE.BufferGeometry, THREE.LineDashedMaterial>;
    private slots = new Map<string, Slot>();
    private textures = new Map<string, THREE.Texture>();
    private loader = new THREE.TextureLoader();
    private ray = new THREE.Raycaster();
    private ndc = new THREE.Vector2();
    private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    private resize: ResizeObserver;

    private props: RoomWorldProps | null = null;
    private shellKey = '';
    private shelfKey = '';
    private cam: Camera;
    private pointers = new Map<number, [number, number]>();
    private gesture: Gesture | null = null;
    private drag: Drag | null = null;
    private time = 0;
    private last = performance.now();
    private disposed = false;

    private readonly base: Box;
    private readonly cb: RoomWorldCallbacks;
    private readonly reduced: boolean;
    private readonly meMarker?: HTMLElement;
    private readonly doorMarker?: HTMLElement;

    constructor(container: HTMLElement, base: Box, cb: RoomWorldCallbacks, opts: { reducedMotion?: boolean; meMarker?: HTMLElement; doorMarker?: HTMLElement } = {}) {
        this.base = base;
        this.cb = cb;
        this.reduced = !!opts.reducedMotion;
        this.meMarker = opts.meMarker;
        this.doorMarker = opts.doorMarker;
        this.cam = fullCamera(base);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.setClearColor('#76B843');
        this.canvas = this.renderer.domElement;
        this.canvas.style.display = 'block';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.canvas.style.touchAction = 'none';
        container.appendChild(this.canvas);

        // 鏡頭從房間最裡面的牆角往右前上方看；牆角對到舊 SVG 的 (ORIGIN_X, ORIGIN_Y)
        const corner = new THREE.Vector3(-HALF, 0, -HALF);
        const dir = new THREE.Vector3(COS_EL / Math.SQRT2, Math.sin(EL), COS_EL / Math.SQRT2);
        this.camera.position.copy(corner).addScaledVector(dir, 60);
        this.camera.lookAt(corner);
        this.ray.camera = this.camera;

        this.buildOutdoors();
        this.scene.add(this.shell, this.shelf, this.items);

        this.hint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
        this.hint.renderOrder = 2;
        const edge = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5)]);
        this.hintEdge = new THREE.LineLoop(edge, new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.12, gapSize: 0.08 }));
        this.hint.visible = this.hintEdge.visible = false;
        this.scene.add(this.hint, this.hintEdge);

        this.canvas.addEventListener('pointerdown', this.onDown);
        this.canvas.addEventListener('pointermove', this.onMoveEvt);
        this.canvas.addEventListener('pointerup', this.onUp);
        this.canvas.addEventListener('pointercancel', this.onCancel);
        this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
        this.resize = new ResizeObserver(() => this.fit());
        this.resize.observe(container);
        this.fit();
        this.renderer.setAnimationLoop(this.frame);
    }

    /* ---------- 對外 ---------- */

    update(p: RoomWorldProps) {
        this.props = p;
        const n = sizeOf(p.room);
        const shellKey = `${p.room.wall}|${p.room.floor}|${n}`;
        if (shellKey !== this.shellKey) {
            this.shellKey = shellKey;
            this.clear(this.shell);
            this.buildShell(n, p.room.wall, p.room.floor);
            this.shelfKey = '';
        }
        const shelfKey = `${n}|${p.bossesBeaten.join(',')}`;
        if (shelfKey !== this.shelfKey) {
            this.shelfKey = shelfKey;
            this.clear(this.shelf);
            if (p.bossesBeaten.length) this.buildShelf(n, p.bossesBeaten);
        }
        this.syncItems();
    }

    zoomBy(factor: number) {
        this.setCam(zoomAt(this.cam, factor, this.cam.cx, this.cam.cy, this.base));
    }
    resetCamera() {
        this.setCam(fullCamera(this.base));
    }
    get camState() {
        return this.cam;
    }

    dispose() {
        this.disposed = true;
        this.renderer.setAnimationLoop(null);
        this.resize.disconnect();
        this.canvas.removeEventListener('pointerdown', this.onDown);
        this.canvas.removeEventListener('pointermove', this.onMoveEvt);
        this.canvas.removeEventListener('pointerup', this.onUp);
        this.canvas.removeEventListener('pointercancel', this.onCancel);
        this.canvas.removeEventListener('wheel', this.onWheel);
        disposeTree(this.scene);
        this.hint.geometry.dispose();
        this.hint.material.dispose();
        this.hintEdge.geometry.dispose();
        this.hintEdge.material.dispose();
        for (const t of this.textures.values()) t.dispose();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.canvas.remove();
    }

    /* ---------- 畫面 ---------- */

    private fit() {
        const parent = this.canvas.parentElement;
        if (!parent) return;
        const w = Math.max(1, parent.clientWidth);
        const h = Math.max(1, parent.clientHeight);
        this.renderer.setSize(w, h, false);
        this.applyCam();
    }

    private setCam(c: Camera) {
        this.cam = clampCamera(c, this.base);
        this.applyCam();
        this.cb.onCamera?.(this.cam);
    }

    private applyCam() {
        const vb = viewBoxOf(this.cam, this.base);
        const c = this.camera;
        c.left = (vb.x - ORIGIN_X) * K;
        c.right = (vb.x + vb.w - ORIGIN_X) * K;
        c.top = (ORIGIN_Y - vb.y) * K;
        c.bottom = (ORIGIN_Y - vb.y - vb.h) * K;
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
    }

    private frame = (now: number) => {
        if (this.disposed) return;
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        this.time += dt;
        const p = this.props;
        if (p) {
            const ts = GRID / sizeOf(p.room);
            for (const s of this.slots.values()) {
                if (s.bob !== undefined && !this.reduced) s.body.position.y = Math.max(0, Math.sin(this.time * 2.6 + s.bob)) * 0.12 * ts;
                const dragging = this.drag?.moved && this.drag.ref === s.ref;
                const lift = dragging ? 0.18 * ts : 0;
                s.root.position.y += (lift - s.root.position.y) * Math.min(1, dt * 18);
            }
            this.placeMarker();
            this.placeDoorMarker();
        }
        this.renderer.render(this.scene, this.camera);
    };

    /* ---------- 室外 ---------- */

    private buildOutdoors() {
        const hemi = new THREE.HemisphereLight('#ffffff', '#6b8f4a', 1.55);
        const sun = new THREE.DirectionalLight('#fff4e0', 2.3);
        sun.position.set(14, 18, 7);
        sun.target.position.set(0, 0, 0);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
        sun.shadow.bias = -0.0008;
        sun.shadow.normalBias = 0.03;
        this.scene.add(hemi, sun, sun.target);

        // 有切面的草地
        const rnd = seeded(42);
        const g = new THREE.PlaneGeometry(60, 60, 30, 30).rotateX(-Math.PI / 2).toNonIndexed();
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, -0.45);
        const greens = ['#76B843', '#68AA36', '#88C651', '#7EC049', '#6FB03C'].map((c) => new THREE.Color(c));
        const col: number[] = [];
        for (let i = 0; i < pos.count; i += 3) {
            const c = greens[Math.floor(rnd() * greens.length)];
            for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.computeVertexNormals();
        const lawn = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
        lawn.material.userData.own = true;
        lawn.receiveShadow = true;
        this.scene.add(lawn);

        // 左上角的水岸（照舊 SVG 的位置）
        const shore: [number, number][] = [
            [-84, -20],
            [112, -20],
            [-84, 108],
        ];
        const water: [number, number][] = [
            [-84, -20],
            [96, -20],
            [-84, 96],
        ];
        const flatShape = (pts: [number, number][], y: number, color: string) => {
            const s = new THREE.Shape(
                pts.map(([px, py]) => {
                    const [x, z] = groundFromView(px, py);
                    return new THREE.Vector2(x, -z);
                }),
            );
            const geo: THREE.BufferGeometry = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
            const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geo, mat(color));
            m.position.y = y;
            m.receiveShadow = true;
            this.scene.add(m);
            return m;
        };
        flatShape(shore, -0.4, '#549127');
        const w = flatShape(water, -0.38, '#3B90CA');
        const wg = w.geometry.toNonIndexed();
        const wc: number[] = [];
        const blues = ['#3B90CA', '#489DD7', '#3282BC', '#2B77AF'].map((c) => new THREE.Color(c));
        for (let i = 0; i < wg.attributes.position.count; i += 3) {
            const c = blues[(i / 3) % blues.length];
            for (let k = 0; k < 3; k++) wc.push(c.r, c.g, c.b);
        }
        wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
        w.geometry.dispose();
        w.geometry = wg;
        w.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
        w.material.userData.own = true;

        // 樹與石頭（座標照舊 SVG 版的擺法）
        const trees: [number, number, number][] = [
            [68, 46, 0.78],
            [115, 76, 0.72],
            [22, 136, 0.95],
            [-34, 168, 0.92],
            [-26, 266, 1.05],
            [118, 396, 0.95],
            [508, 214, 0.96],
            [496, 292, 1.06],
            [402, 376, 0.88],
            [560, 120, 1],
            [300, 430, 0.9],
            [-70, 400, 1],
        ];
        for (const [px, py, s] of trees) {
            const [x, z] = groundFromView(px, py);
            const t = new THREE.Group();
            t.position.set(x, -0.45, z);
            part(t, 'cyl', 0.28 * s, 0.5 * s, 0.28 * s, 0, 0, 0, '#7C4D2B');
            part(t, 'cone', 1.5 * s, 2.3 * s, 1.5 * s, 0, 0.35 * s, 0, rnd() > 0.5 ? '#46912B' : '#56A637', { ry: rnd() * 6 });
            this.scene.add(t);
        }
        const rocks: [number, number, number][] = [
            [92, 88, 0.85],
            [-8, 188, 1.05],
            [-44, 322, 1.1],
            [448, 384, 1],
        ];
        for (const [px, py, s] of rocks) {
            const [x, z] = groundFromView(px, py);
            part(this.scene, 'rock', 0.8 * s, 0.5 * s, 0.7 * s, x, -0.5, z, '#A3A6A8', { ry: rnd() * 6 });
        }
    }

    /* ---------- 牆與地板 ---------- */

    private wallTexture(theme: (typeof WALLS)[number], base: string) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d');
        if (x) {
            x.fillStyle = base;
            x.fillRect(0, 0, 64, 64);
            x.fillStyle = theme.ink;
            if (theme.pattern === 'stripe') {
                x.fillRect(0, 0, 26, 64);
            } else if (theme.pattern === 'dot') {
                x.beginPath();
                x.arc(32, 32, 8, 0, Math.PI * 2);
                x.fill();
            } else if (theme.pattern === 'star') {
                x.beginPath();
                x.arc(16, 20, 4, 0, Math.PI * 2);
                x.fill();
                x.fillStyle = 'rgba(255,255,255,.85)';
                x.beginPath();
                x.arc(48, 50, 3, 0, Math.PI * 2);
                x.fill();
            }
        }
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        return t;
    }

    private buildShell(n: number, wallIdx: number, floorIdx: number) {
        const g = this.shell;
        const ts = GRID / n;
        const s = ts; // 擴建後牆也跟著縮（和 SVG 版一樣）
        const H = vpx(WALL_H) * s;
        const T = 0.24;
        const theme = WALLS[wallIdx] ?? WALLS[0];
        const style = FLOORS[floorIdx] ?? FLOORS[0];
        const dark = theme.pattern === 'star';

        // 地基石座
        box(g, GRID + 0.02, 0.42, GRID + 0.02, 0, -0.42, 0, '#8B8884');
        // 地板：灰色溝槽底板＋微凸的方塊
        box(g, GRID, 0.04, GRID, 0, -0.04, 0, '#727A82', { shadow: false });
        for (let x = 0; x < n; x++) {
            for (let y = 0; y < n; y++) {
                const c =
                    style.style === 'check' ? ((x + y) % 2 ? style.b : style.a) : style.style === 'plank' ? (y % 2 ? style.b : style.a) : (x + y) % 2 ? style.b : style.a;
                box(g, ts * 0.86, 0.06, ts * 0.86, -HALF + (x + 0.5) * ts, -0.04, -HALF + (y + 0.5) * ts, c, { shadow: false });
            }
        }

        // 兩面厚牆：左牆在 x = -HALF（沿 +z），右牆在 z = -HALF（沿 +x）。
        // 左牆在靠前方留出門洞，位置依房間格數縮放，避免擴建後偏離門前格。
        const mk = (color: string, len: number) => {
            const tex = this.wallTexture(theme, color);
            tex.repeat.set(len / 0.75, H / 0.6);
            const m = new THREE.MeshLambertMaterial({ map: tex });
            m.userData.own = true;
            return m;
        };
        const white = mat('#F4F7FC');
        const door = roomDoorTile(n);
        const doorCenterZ = -HALF + (door.z + 0.5) * ts;
        const doorWidth = 0.82 * ts;
        const doorHeight = Math.min(H - 0.14, 2.25 * ts);
        const zStart = -HALF - T / 2;
        const zEnd = HALF + T / 2;
        const addWallSegment = (z0: number, z1: number, y0: number, y1: number) => {
            if (z1 <= z0 || y1 <= y0) return;
            const wall = new THREE.Mesh(new THREE.BoxGeometry(T, y1 - y0, z1 - z0), [mk(theme.left, z1 - z0), white, white, white, white, white]);
            wall.position.set(-HALF - T / 2, (y0 + y1) / 2, (z0 + z1) / 2);
            wall.castShadow = wall.receiveShadow = true;
            g.add(wall);
        };
        const doorStart = doorCenterZ - doorWidth / 2;
        const doorEnd = doorCenterZ + doorWidth / 2;
        addWallSegment(zStart, doorStart, 0, H);
        addWallSegment(doorEnd, zEnd, 0, H);
        addWallSegment(doorStart, doorEnd, doorHeight, H);
        const right = new THREE.Mesh(new THREE.BoxGeometry(GRID + T, H, T), [white, white, white, white, mk(dark ? theme.right : theme.right, GRID), white]);
        right.position.set(-T / 2, H / 2, -HALF - T / 2);
        right.castShadow = right.receiveShadow = true;
        g.add(right);
        this.buildDoor(doorCenterZ, doorWidth, doorHeight, T);
        // 牆頂蓋板與踢腳板
        box(g, T + 0.08, 0.14, GRID + T + 0.08, -HALF - T / 2, H, -T / 2, '#FFFFFF');
        box(g, GRID + T + 0.08, 0.14, T + 0.08, -T / 2, H, -HALF - T / 2, '#FFFFFF');
        box(g, 0.05, vpx(9) * s, GRID, -HALF + 0.025, 0, 0, '#E9EDF5', { shadow: false });
        box(g, GRID, vpx(9) * s, 0.05, 0, 0, -HALF + 0.025, '#E9EDF5', { shadow: false });

        // 右牆的窗戶（t：沿著牆幾格，h：離地幾個舊像素）
        const onRight = (t0: number, t1: number, h0: number, h1: number, d: number, c: string | THREE.Material) =>
            box(g, (t1 - t0) * ts, vpx(h1 - h0) * s, d, -HALF + ((t0 + t1) / 2) * ts, vpx(h0) * s, -HALF + d / 2, c, { shadow: false });
        onRight(2.55, 4.65, 50, 114, 0.04, '#C7D0E0');
        onRight(2.62, 4.58, 52, 112, 0.06, '#EEF2F8');
        onRight(2.75, 4.45, 58, 106, 0.08, dark ? '#1B1A47' : '#8FD4FA');
        onRight(3.57, 3.63, 58, 106, 0.1, '#DCE3EE');
        onRight(2.75, 4.45, 80, 84, 0.1, '#DCE3EE');
        onRight(2.48, 4.72, 47, 54, 0.2, '#F5F7FB');
        if (dark) part(g, 'ball', 0.24 * s, 0.24 * s, 0.04, -HALF + 4 * ts, vpx(92) * s, -HALF + 0.1, glow('#FFE58A', 0.8), { shadow: false });

        // 左牆的風景畫
        const onLeft = (t0: number, t1: number, h0: number, h1: number, d: number, c: string) =>
            box(g, d, vpx(h1 - h0) * s, (t1 - t0) * ts, -HALF + d / 2, vpx(h0) * s, -HALF + ((t0 + t1) / 2) * ts, c, { shadow: false });
        onLeft(2.56, 4.24, 58, 102, 0.06, '#9C6B3B');
        onLeft(2.62, 4.18, 60, 100, 0.08, '#C8935F');
        onLeft(2.75, 4.05, 64, 96, 0.1, '#FFF8E8');
        part(g, 'cone', 0.04, vpx(20) * s, 0.7 * ts, -HALF + 0.12, vpx(66) * s, -HALF + 3.1 * ts, '#6CC56E', { shadow: false });
        part(g, 'cone', 0.04, vpx(15) * s, 0.5 * ts, -HALF + 0.13, vpx(66) * s, -HALF + 3.7 * ts, '#52A854', { shadow: false });
        part(g, 'ball', 0.04, 0.16 * s, 0.16 * s, -HALF + 0.13, vpx(86) * s, -HALF + 3.05 * ts, '#FFB547', { shadow: false });
    }

    private buildDoor(centerZ: number, width: number, height: number, wallThickness: number) {
        const door = new THREE.Group();
        door.userData.yardDoor = true;
        const x = -HALF + wallThickness * 0.6;
        box(door, 0.14, height + 0.16, width + 0.16, x, 0, centerZ, '#6D432B');
        box(door, 0.1, height, width, x + 0.09, 0, centerZ, '#A8683D');
        box(door, 0.06, height * 0.34, width * 0.62, x + 0.15, height * 0.1, centerZ, '#C48752');
        box(door, 0.06, height * 0.34, width * 0.62, x + 0.15, height * 0.53, centerZ, '#C48752');
        part(door, 'ball', 0.11, 0.11, 0.11, x + 0.2, height * 0.48, centerZ - width * 0.3, '#F7D675', { center: true, shadow: false });
        this.shell.add(door);
    }

    /** 左牆角落的魔王獎盃架：兩層，每層三個世界 */
    private buildShelf(n: number, beaten: string[]) {
        const g = this.shelf;
        const ts = GRID / n;
        const worlds = Object.keys(WORLD_BOSSES);
        const done = new Set(beaten);
        const rows: [number, string[]][] = [
            [104, worlds.slice(0, 3)],
            [72, worlds.slice(3, 6)],
        ];
        for (const [h, row] of rows) {
            const y = vpx(h) * ts;
            box(g, 0.3 * ts, 0.07 * ts, 2 * ts, -HALF + 0.15 * ts, y - 0.07 * ts, -HALF + 3.35 * ts, '#8A5A36');
            row.forEach((w, i) => {
                const won = done.has(w);
                const z = -HALF + (2.35 + (i + 0.5) * (2 / 3)) * ts;
                const x = -HALF + 0.16 * ts;
                if (!won) {
                    const ghost = new THREE.MeshBasicMaterial({ color: '#2E2A40', transparent: true, opacity: 0.16, depthWrite: false });
                    ghost.userData.own = true;
                    part(g, 'pot', 0.22 * ts, 0.32 * ts, 0.22 * ts, x, y, z, ghost, { rx: Math.PI, shadow: false });
                    return;
                }
                const c = TROPHY_COLORS[w] ?? '#E0A82E';
                box(g, 0.2 * ts, 0.06 * ts, 0.2 * ts, x, y, z, '#7A4E30');
                part(g, 'cyl', 0.05 * ts, 0.1 * ts, 0.05 * ts, x, y + 0.06 * ts, z, '#E0A82E');
                part(g, 'pot', 0.24 * ts, 0.2 * ts, 0.24 * ts, x, y + 0.16 * ts, z, c, { rx: Math.PI, ry: Math.PI / 4 });
                for (const a of [-1, 1]) part(g, 'ball', 0.04 * ts, 0.1 * ts, 0.04 * ts, x, y + 0.2 * ts, z + a * 0.14 * ts, c);
            });
        }
    }

    /* ---------- 家具、怪獸、自己 ---------- */

    /** 圖片貼圖（怪獸）或自己畫的貼圖（頭像）；自己畫的先給一張空白畫布，畫好再更新（尺寸不能變） */
    private texture(url: string, draw?: (c: HTMLCanvasElement) => Promise<void>) {
        let t = this.textures.get(url);
        if (t) return t;
        if (draw) {
            const c = document.createElement('canvas');
            c.width = c.height = 320;
            const ct = new THREE.CanvasTexture(c);
            t = ct;
            draw(c)
                .then(() => {
                    if (!this.disposed) ct.needsUpdate = true;
                })
                .catch(() => undefined);
        } else {
            t = this.loader.load(url);
        }
        t.colorSpace = THREE.SRGBColorSpace;
        this.textures.set(url, t);
        return t;
    }

    private blobShadow(r: number) {
        const m = new THREE.MeshBasicMaterial({ color: '#1F3A12', transparent: true, opacity: 0.28, depthWrite: false });
        m.userData.own = true;
        const s = new THREE.Mesh(new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2), m);
        s.position.y = 0.03;
        return s;
    }

    private makeSlot(key: string, ref: ItemRef, k: string, ts: number, flip: boolean): Slot | null {
        const p = this.props;
        if (!p) return null;
        const root = new THREE.Group();
        root.userData.ref = ref;
        let body: THREE.Object3D;
        let bob: number | undefined;
        if (ref === 'me') {
            const url = `avatar:${JSON.stringify(p.avatar)}:${p.avatarEmoji ?? ''}`;
            body = billboard(this.texture(url, (c) => drawAvatar(c, p.avatar, p.avatarEmoji)), 80 * K * ts, (80 * K * ts) / COS_EL);
            root.add(this.blobShadow(0.36 * ts));
        } else if (isMonsterKey(k)) {
            const mon = p.monsters.get(k);
            if (!mon) return null;
            const big = k.startsWith('wq:boss_');
            const px = big ? 86 : 64;
            body = billboard(this.texture(mon.img), px * K * ts, (px * K * ts) / COS_EL);
            root.add(this.blobShadow((big ? 0.42 : 0.32) * ts));
            bob = (typeof ref === 'number' ? ref % 5 : 0) * 0.9;
        } else {
            body = buildFurniture(k);
            body.scale.setScalar(ts);
            if (flip) body.rotation.y = Math.PI / 2;
        }
        const holder = new THREE.Group();
        holder.add(body);
        root.add(holder);
        this.items.add(root);
        return { key, ref, root, body: holder, bob };
    }

    private anchorOf(k: string, x: number, y: number, ts: number): [number, number] {
        const o = isFlat(k) ? 1 : 0.5;
        return [-HALF + (x + o) * ts, -HALF + (y + o) * ts];
    }

    private syncItems() {
        const p = this.props;
        if (!p) return;
        const ts = GRID / sizeOf(p.room);
        const want = new Set<string>();
        const place = (key: string, ref: ItemRef, k: string, x: number, y: number, flip: boolean) => {
            want.add(key);
            let s = this.slots.get(key);
            if (!s) {
                const made = this.makeSlot(key, ref, k, ts, flip);
                if (!made) return;
                s = made;
                this.slots.set(key, s);
            }
            s.ref = ref;
            s.root.userData.ref = ref;
            if (this.drag?.moved && this.drag.ref === ref) return;
            const [ax, az] = this.anchorOf(k, x, y, ts);
            s.root.position.x = ax;
            s.root.position.z = az;
        };
        p.room.items.forEach((it, i) => place(`${ts}|${i}|${it.k}|${it.f ?? 0}`, i, it.k, it.x, it.y, it.f === 1));
        place(`${ts}|me|${JSON.stringify(p.avatar)}|${p.avatarEmoji ?? ''}`, 'me', 'me', p.room.me[0], p.room.me[1], false);
        for (const [key, s] of this.slots) {
            if (want.has(key)) continue;
            this.items.remove(s.root);
            disposeTree(s.root);
            this.slots.delete(key);
        }
        this.updateHint();
    }

    private slotOf(ref: ItemRef) {
        for (const s of this.slots.values()) if (s.ref === ref) return s;
        return undefined;
    }

    /* ---------- 落點提示 ---------- */

    private keyOf(ref: ItemRef) {
        return ref === 'me' ? 'me' : (this.props?.room.items[ref]?.k ?? '');
    }
    private posOf(ref: ItemRef): [number, number] {
        const r = this.props!.room;
        return ref === 'me' ? r.me : [r.items[ref].x, r.items[ref].y];
    }
    /** 拖到 (ax, az) 時會落在哪一格（地毯回傳 2×2 的左上角） */
    private dropTile(ref: ItemRef, ax: number, az: number): [number, number] {
        const ts = GRID / sizeOf(this.props!.room);
        if (isFlat(this.keyOf(ref))) return [Math.round((ax + HALF) / ts - 1), Math.round((az + HALF) / ts - 1)];
        return [Math.floor((ax + HALF) / ts), Math.floor((az + HALF) / ts)];
    }

    private updateHint() {
        const p = this.props;
        this.hint.visible = this.hintEdge.visible = false;
        if (!p?.editable) return;
        const target = this.drag?.moved ? this.drag.ref : p.selected;
        if (target === null || target === undefined || (target !== 'me' && !p.room.items[target])) return;
        const k = this.keyOf(target);
        const size = isFlat(k) ? 2 : 1;
        const n = sizeOf(p.room);
        const ts = GRID / n;
        const [tx, ty] = this.drag?.moved ? this.dropTile(target, ...this.drag.at) : this.posOf(target);
        if (tx < 0 || ty < 0 || tx + size > n || ty + size > n) return;
        const ok = this.drag?.moved ? canPlace(p.room, k, tx, ty, target) : true;
        const cx = -HALF + (tx + size / 2) * ts;
        const cz = -HALF + (ty + size / 2) * ts;
        this.hint.scale.set(size * ts, 1, size * ts);
        this.hint.position.set(cx, 0.05, cz);
        this.hint.material.color.set(ok ? '#6CC56E' : '#E2504A');
        this.hint.material.opacity = ok ? 0.45 : 0.4;
        this.hint.visible = true;
        if (!this.drag?.moved) {
            this.hintEdge.scale.set(size * ts * 0.96, 1, size * ts * 0.96);
            this.hintEdge.position.set(cx, 0.07, cz);
            this.hintEdge.computeLineDistances();
            this.hintEdge.visible = true;
        }
    }

    /** 幫「我自己」的無障礙標記對位，讓測試和讀屏工具找得到 */
    private placeMarker() {
        const el = this.meMarker;
        const s = this.slotOf('me');
        if (!el || !s) return;
        const ts = GRID / sizeOf(this.props!.room);
        const rect = this.canvas.getBoundingClientRect();
        const parent = el.offsetParent?.getBoundingClientRect() ?? rect;
        const foot = s.root.position.clone().project(this.camera);
        const head = s.root.position.clone().add(new THREE.Vector3(0, (80 * K * ts) / COS_EL, 0)).project(this.camera);
        const fx = rect.left + ((foot.x + 1) / 2) * rect.width - parent.left;
        const fy = rect.top + ((1 - foot.y) / 2) * rect.height - parent.top;
        const hy = rect.top + ((1 - head.y) / 2) * rect.height - parent.top;
        const h = Math.max(1, fy - hy);
        el.style.left = `${fx - h * 0.3}px`;
        el.style.top = `${hy}px`;
        el.style.width = `${h * 0.6}px`;
        el.style.height = `${h}px`;
    }

    private placeDoorMarker() {
        const el = this.doorMarker;
        const p = this.props;
        if (!el || !p) return;
        const n = sizeOf(p.room);
        const ts = GRID / n;
        const door = roomDoorTile(n);
        const height = Math.min(vpx(WALL_H) * ts - 0.14, 2.25 * ts);
        const world = new THREE.Vector3(-HALF + 0.15, height * 0.55, -HALF + (door.z + 0.5) * ts).project(this.camera);
        const rect = this.canvas.getBoundingClientRect();
        const parent = el.offsetParent?.getBoundingClientRect() ?? rect;
        el.style.left = `${rect.left + ((world.x + 1) / 2) * rect.width - parent.left}px`;
        el.style.top = `${rect.top + ((1 - world.y) / 2) * rect.height - parent.top}px`;
    }

    /* ---------- 觸控 ---------- */

    private aim(cx: number, cy: number) {
        const r = this.canvas.getBoundingClientRect();
        this.ndc.set(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
    }
    private floorAt(cx: number, cy: number): [number, number] | null {
        this.aim(cx, cy);
        const p = this.ray.ray.intersectPlane(this.floorPlane, new THREE.Vector3());
        return p ? [p.x, p.z] : null;
    }
    private pick(cx: number, cy: number): ItemRef | null {
        this.aim(cx, cy);
        for (const h of this.ray.intersectObject(this.items, true)) {
            // 圖片（怪獸、自己）透明的地方不算點到
            const map = (h.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material?.map;
            if (map && h.uv && alphaAt(map, h.uv) < 0.3) continue;
            let o: THREE.Object3D | null = h.object;
            while (o && o.userData.ref === undefined) o = o.parent;
            if (o) return o.userData.ref as ItemRef;
        }
        return null;
    }
    private pickDoor(cx: number, cy: number) {
        this.aim(cx, cy);
        for (const hit of this.ray.intersectObject(this.shell, true)) {
            let object: THREE.Object3D | null = hit.object;
            while (object && !object.userData.yardDoor) object = object.parent;
            if (object) return true;
        }
        return false;
    }
    private twoFingers() {
        const pts = [...this.pointers.values()];
        if (pts.length < 2) return null;
        const [a, b] = pts;
        return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number], dist: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
    }

    private onDown = (e: PointerEvent) => {
        this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
        const rect = this.canvas.getBoundingClientRect();
        const two = this.twoFingers();
        if (two) {
            this.drag = null;
            this.gesture = { kind: 'pinch', start: this.cam, startMid: two.mid, startDist: two.dist, rect };
            this.updateHint();
            return;
        }
        try {
            this.canvas.setPointerCapture(e.pointerId);
        } catch {
            /* 測試環境沒有 pointer capture */
        }
        const p = this.props;
        const ref = p?.editable ? this.pick(e.clientX, e.clientY) : null;
        if (p && ref !== null) {
            const at = this.floorAt(e.clientX, e.clientY) ?? [0, 0];
            const [x, y] = this.posOf(ref);
            const [ax, az] = this.anchorOf(this.keyOf(ref), x, y, GRID / sizeOf(p.room));
            this.drag = { ref, id: e.pointerId, off: [ax - at[0], az - at[1]], sx: e.clientX, sy: e.clientY, at: [ax, az], moved: false };
            this.canvas.style.cursor = 'grabbing';
            return;
        }
        this.gesture = { kind: 'pan', start: this.cam, startMid: [e.clientX, e.clientY], moved: false, rect };
    };

    private onMoveEvt = (e: PointerEvent) => {
        if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
        const g = this.gesture;
        if (g?.kind === 'pinch') {
            const two = this.twoFingers();
            if (two) this.setCam(gestureCamera(g.start, this.base, g.rect, g.startMid, two.mid, two.dist / g.startDist));
            return;
        }
        if (g?.kind === 'pan') {
            if (!g.moved && Math.hypot(e.clientX - g.startMid[0], e.clientY - g.startMid[1]) > SLOP) g.moved = true;
            if (g.moved) this.setCam(gestureCamera(g.start, this.base, g.rect, g.startMid, [e.clientX, e.clientY], 1));
            return;
        }
        const d = this.drag;
        if (!d || e.pointerId !== d.id) return;
        const at = this.floorAt(e.clientX, e.clientY);
        if (!at) return;
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > SLOP) d.moved = true;
        d.at = [at[0] + d.off[0], at[1] + d.off[1]];
        if (d.moved) {
            const s = this.slotOf(d.ref);
            if (s) {
                s.root.position.x = d.at[0];
                s.root.position.z = d.at[1];
            }
        }
        this.updateHint();
    };

    private onUp = (e: PointerEvent) => {
        this.pointers.delete(e.pointerId);
        this.canvas.style.cursor = '';
        const g = this.gesture;
        if (g?.kind === 'pinch') {
            if (this.pointers.size === 0) this.gesture = null;
            return;
        }
        if (g?.kind === 'pan') {
            this.gesture = null;
            if (g.moved) return;
        }
        const p = this.props;
        if (!p) return;
        const d = this.drag;
        if (d && e.pointerId === d.id) {
            this.drag = null;
            if (d.moved) {
                const [tx, ty] = this.dropTile(d.ref, ...d.at);
                if (canPlace(p.room, this.keyOf(d.ref), tx, ty, d.ref)) {
                    this.cb.onMove?.(d.ref, tx, ty);
                    const door = roomDoorTile(sizeOf(p.room));
                    if (d.ref === 'me' && tx === door.x && ty === door.z) this.cb.onEnterYard?.();
                }
                else this.syncItems();
                this.cb.onSelect?.(d.ref);
            } else {
                this.cb.onSelect?.(p.selected === d.ref ? null : d.ref);
            }
            this.updateHint();
            return;
        }
        if (this.cb.onEnterYard && this.pickDoor(e.clientX, e.clientY)) {
            this.cb.onEnterYard();
            return;
        }
        if (!p.editable) return;
        // 點到空地：有選東西就搬過去，沒有就取消選取
        const at = this.floorAt(e.clientX, e.clientY);
        if (at && p.selected !== null && p.selected !== undefined) {
            const ts = GRID / sizeOf(p.room);
            const tx = Math.floor((at[0] + HALF) / ts);
            const ty = Math.floor((at[1] + HALF) / ts);
            if (canPlace(p.room, this.keyOf(p.selected), tx, ty, p.selected)) {
                this.cb.onMove?.(p.selected, tx, ty);
                const door = roomDoorTile(sizeOf(p.room));
                if (p.selected === 'me' && tx === door.x && ty === door.z) this.cb.onEnterYard?.();
                return;
            }
        }
        this.cb.onSelect?.(null);
    };

    private onCancel = (e: PointerEvent) => {
        this.pointers.delete(e.pointerId);
        if (this.pointers.size === 0) this.gesture = null;
        this.drag = null;
        this.syncItems();
    };

    private onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025));
        const [px, py] = clientToView(this.cam, this.base, rect, e.clientX, e.clientY);
        this.setCam(zoomAt(this.cam, factor, px, py, this.base));
    };

    private clear(g: THREE.Group) {
        for (const c of [...g.children]) {
            g.remove(c);
            disposeTree(c);
        }
    }
}

/** 這台裝置能不能開 WebGL（測試環境和很舊的瀏覽器不行，畫面會退回簡單版） */
export function canUseWebGL() {
    try {
        const c = document.createElement('canvas');
        const context = c.getContext('webgl2') || c.getContext('webgl');
        context?.getExtension('WEBGL_lose_context')?.loseContext();
        return !!context;
    } catch {
        return false;
    }
}
