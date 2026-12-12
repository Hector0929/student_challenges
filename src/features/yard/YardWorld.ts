import * as THREE from 'three';
import { box, disposeTree, part, seeded } from '../world3d/kit';
import { billboard, drawAvatar } from '../world3d/avatarBillboard';
import { buildCabin, cabinSignature } from '../world3d/cabin3d';
import { buildYardGrass, type YardGrass } from '../world3d/yardGrass';
import {
    buildFence,
    buildHill,
    buildPath,
    pathSignature,
    buildPond,
    buildProp,
    buildWaterfall,
    fenceSignature,
    hillSignature,
    LEVEL_HEIGHT,
    NIGHT_GLOW,
    pondSignature,
    propSignature,
    waterfallSignature,
} from '../world3d/yardProps3d';
import type { AvatarConfig } from '../avatar/avatarParts';
import type { SeasonId } from '../cosmetics/cosmetics';
import {
    baseHeight,
    cabinDoorFront,
    cabinDoorPosition,
    envOf,
    fallsIntoPond,
    fenceLinks,
    findPath,
    sunDirection,
    tileLinks,
    hidingTargets,
    hillsHiding,
    playerTargets,
    YARD_VIEW,
    HOUSE_CENTER,
    HOUSE_DEPTH,
    HOUSE_WIDTH,
    isResizable,
    itemProblem,
    itemRect,
    moveItem,
    nodeHeights,
    nodeToWorld,
    settle,
    waterfallDrop,
    withItem,
    worldToNode,
    yardBlocked,
    yardDoorPosition,
    yardGridSize,
    yardHomeNode,
    yardPointKey,
    YARD_SIZE,
    type CabinItem,
    type ItemProblem,
    type YardItem,
    type YardPoint,
    type YardSeason,
} from './yardModel';

const GROUND_Y = -0.22;
/** 不能放的時候整個東西變成這個顏色 */
/** 草地的亮綠（和房間外的草地同一組顏色的深淺兩端） */
const LAWN_LIGHT = new THREE.Color('#8CCB52');
const LAWN_DARK = new THREE.Color('#68AA36');

/**
 * 草地上色：一大片一大片深淺漸變（像有起伏），每個三角形再帶一點點亂數，保留低多邊形的切面感。
 * geometry 要先 toNonIndexed（每三個點是一個三角形）。
 */
function paintLawn(geometry: THREE.BufferGeometry, random: () => number) {
    const positions = geometry.attributes.position;
    const colors: number[] = [];
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i += 3) {
        const x = (positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2)) / 3;
        const z = (positions.getZ(i) + positions.getZ(i + 1) + positions.getZ(i + 2)) / 3;
        const wave = (Math.sin(x * 0.31 + 0.7) + Math.sin(z * 0.27 + 2.1) + Math.sin((x + z) * 0.17)) / 6 + 0.5;
        color.copy(LAWN_DARK).lerp(LAWN_LIGHT, THREE.MathUtils.clamp(wave + (random() - 0.5) * 0.22, 0, 1));
        for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}
/** 擋住東西的高地換成半透明（依原本的材質各做一份，共用） */
const FADED = new Map<THREE.Material, THREE.Material>();
function fadedOf(material: THREE.Material) {
    let faded = FADED.get(material);
    if (!faded) {
        faded = material.clone();
        Object.assign(faded, { transparent: true, opacity: 0.3, depthWrite: false });
        faded.userData = {};
        FADED.set(material, faded);
    }
    return faded;
}
const BAD_MATERIAL = new THREE.MeshLambertMaterial({ color: '#E2574C', transparent: true, opacity: 0.78, flatShading: true });

export interface YardWorldCallbacks {
    onReturn?: () => void;
    onError?: (message: string) => void;
    /** 走到小木屋門口了 */
    onEnterCabin?: (uid: string) => void;
    /** 點了走不到的地方：higher = 那裡比較高（要階梯才上得去） */
    onUnreachable?: (higher: boolean) => void;
    /** 佈置模式點了某個東西（null = 點到空地） */
    onSelect?: (uid: string | null) => void;
    /** 佈置模式拖東西：拖的途中（problem 是目前位置不能放的原因） */
    onItemDrag?: (item: YardItem, problem: ItemProblem | null) => void;
    /** 佈置模式拖東西：放手（不能放就回到拖之前的位置，reverted 會是 true） */
    onItemDrop?: (item: YardItem, reverted: boolean) => void;
}

export interface YardMarkers {
    door?: HTMLElement;
    player?: HTMLElement;
    widthHandle?: HTMLElement;
    depthHandle?: HTMLElement;
    /** 每個東西一顆看不見的按鈕（鍵盤用）：佈置時在東西上面，平常只有小木屋的門口有 */
    items?: ReadonlyMap<string, HTMLElement>;
}

export class YardWorld {
    readonly canvas: HTMLCanvasElement;
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 260);
    private readonly ray = new THREE.Raycaster();
    private readonly ndc = new THREE.Vector2();
    private readonly floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.22);
    private readonly resize: ResizeObserver;
    private readonly pointers = new Map<number, [number, number]>();
    private blocked: Set<string>;
    /** 每一格的高度（高地、階梯）：小人走路和尋路用 */
    private heights = new Map<string, number>();
    private readonly path: THREE.Vector3[] = [];
    private readonly callbacks: YardWorldCallbacks;
    private readonly reducedMotion: boolean;
    private readonly groundMaterial = new THREE.MeshLambertMaterial({ color: '#FFFFFF', flatShading: true });
    private readonly ground: THREE.Mesh;
    private readonly hemi: THREE.HemisphereLight;
    private readonly sun: THREE.DirectionalLight;
    private readonly player = new THREE.Group();
    private season: YardSeason = 'summer';
    /** 晚上：燈籠和小木屋的窗戶有光暈 */
    private night = false;
    /** 草地上的小草和野花 */
    private grass!: YardGrass;
    /** 現在半透明的高地（擋住小人；佈置時擋住任何東西） */
    private faded = new Set<string>();
    /** null：東西變了，下一格畫面一定要重算 */
    private fadedKey: string | null = null;
    /** 佈置時要看得到的點（東西變了才重算） */
    private viewTargets: ReturnType<typeof hidingTargets> = [];
    private readonly outerTrees = new THREE.Group();
    private outerHalf = 0;
    private readonly home: YardPoint;
    private readonly roomSize: number;
    /** 院子的邊長（24、28、32） */
    private readonly size: number;
    private readonly doorPosition: YardPoint;
    private readonly markers: YardMarkers;
    private readonly houseDoor = new THREE.Group();
    private readonly itemHolder = new THREE.Group();
    private readonly models = new Map<string, THREE.Group>();
    /** 選到的東西底下的黃框 */
    private readonly selectionMaterial = new THREE.MeshBasicMaterial({ color: '#FFE58A', transparent: true, opacity: 0.55, depthWrite: false });
    private readonly selection = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.selectionMaterial);
    /** 存起來的東西（擋路、走進去都用這個） */
    private items: YardItem[] = [];
    /** 畫面上的東西（拖拉途中可能還沒存） */
    private view: YardItem[] = [];
    private badUid: string | null = null;
    private selected: string | null = null;
    private building = false;
    private drag: { uid: string; dx: number; dz: number; origin: YardItem; problem: ItemProblem | null; moved: boolean } | null = null;
    private playerPosition = new THREE.Vector3();
    private panX = 0;
    private panY = 0;
    private pointerStart: { id: number; x: number; y: number } | null = null;
    private gestureStart: { x: number; y: number; distance: number; zoom: number; panX: number; panY: number } | null = null;
    private moved = false;
    private arrival: { to: 'home' } | { to: 'cabin'; uid: string } | null = null;
    private walking = false;
    private time = 0;
    private last = performance.now();
    private disposed = false;

    constructor(
        container: HTMLElement,
        callbacks: YardWorldCallbacks,
        options: { reducedMotion?: boolean; avatar: AvatarConfig | null; avatarEmoji?: string; roomSize: number; yardSize?: number; items?: YardItem[]; markers?: YardMarkers },
    ) {
        this.callbacks = callbacks;
        this.reducedMotion = !!options.reducedMotion;
        this.markers = options.markers ?? {};
        this.roomSize = options.roomSize;
        this.size = options.yardSize ?? YARD_SIZE;
        this.doorPosition = yardDoorPosition(options.roomSize);
        this.home = yardHomeNode(options.roomSize, this.size);
        this.blocked = yardBlocked([], this.size);
        const [homeX, homeZ] = nodeToWorld(this.home, this.size);
        this.playerPosition.set(homeX, GROUND_Y, homeZ);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.canvas = this.renderer.domElement;
        Object.assign(this.canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
        container.appendChild(this.canvas);

        // 燈光和房間（RoomWorld 室外）一樣
        this.hemi = new THREE.HemisphereLight('#ffffff', '#6b8f4a', 1.55);
        this.sun = new THREE.DirectionalLight('#fff4e0', 2.3);
        this.sun.position.set(13, 18, 8);
        this.sun.castShadow = true;
        this.sun.shadow.bias = -0.0008;
        this.sun.shadow.normalBias = 0.03;
        // 陰影邊緣柔一點
        this.sun.shadow.radius = 3;
        this.sun.shadow.mapSize.set(1024, 1024);
        const reach = this.size * 0.75;
        if (this.size > YARD_SIZE) this.sun.shadow.mapSize.set(2048, 2048);
        Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 55 + this.size });
        this.scene.add(this.hemi, this.sun, this.sun.target);

        const geometry = new THREE.PlaneGeometry(this.size, this.size, Math.round(this.size * 0.75), Math.round(this.size * 0.75)).rotateX(-Math.PI / 2).toNonIndexed();
        paintLawn(geometry, seeded(3105));
        geometry.computeVertexNormals();
        this.groundMaterial.vertexColors = true;
        this.ground = new THREE.Mesh(geometry, this.groundMaterial);
        this.ground.position.y = -0.23;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);
        this.buildEdge();
        this.grass = buildYardGrass(this.size, -0.23, -0.72);
        this.scene.add(this.grass.group);

        this.buildHouse();
        this.selection.visible = false;
        this.selection.renderOrder = 1;
        this.scene.add(this.itemHolder, this.selection);
        this.setItems(options.items ?? []);
        this.buildPlayer(options.avatar, options.avatarEmoji);
        this.player.position.copy(this.playerPosition);
        this.scene.add(this.player);
        this.setEnvironment('summer', null, 12 * 60);

        this.camera.position.set(YARD_VIEW.x, YARD_VIEW.y, YARD_VIEW.z);
        this.camera.lookAt(0, 0, 0);
        this.ray.camera = this.camera;
        this.canvas.addEventListener('pointerdown', this.onPointerDown);
        this.canvas.addEventListener('pointermove', this.onPointerMove);
        this.canvas.addEventListener('pointerup', this.onPointerUp);
        this.canvas.addEventListener('pointercancel', this.onPointerCancel);
        this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
        this.resize = new ResizeObserver(() => this.fit());
        this.resize.observe(container);
        this.fit();
        this.renderer.setAnimationLoop(this.frame);
    }

    setEnvironment(season: YardSeason, festival: SeasonId | null, minute: number) {
        const phase = minute < 360 || minute >= 19 * 60 ? 'night' : minute < 420 ? 'dawn' : minute < 17 * 60 ? 'day' : 'dusk';
        // 和房間一樣明亮：晚上只是天色變成淡藍紫、光弱一點，燈籠和窗戶亮起來
        const sky = { night: '#A9B9E6', dawn: '#F6D2AE', day: '#BDE6F7', dusk: '#F4C7A1' }[phase];
        this.scene.background = new THREE.Color(sky);
        const tint = { spring: '#F7FFF0', summer: '#FFFFFF', autumn: '#FBF2D9', winter: '#F2F8F3' }[season];
        this.groundMaterial.color.set(festival === 'halloween' ? '#F0DCB4' : tint);
        if (season !== this.season || !this.outerTrees.children.length) {
            this.season = season;
            this.renderItems();
            this.plantOuterTrees();
            this.grass.setSeason(season);
        }
        if ((phase === 'night') !== this.night) {
            this.night = phase === 'night';
            this.showNightGlow(this.itemHolder);
        }
        // 太陽跟著時間從東邊移到西邊，影子方向跟著變
        const sun = sunDirection(minute);
        this.sun.position.set(sun.x * 30, sun.y * 30, sun.z * 30);
        this.sun.intensity = phase === 'night' ? 1.5 : phase === 'day' ? 2.3 : 2;
        this.hemi.intensity = phase === 'night' ? 1.2 : phase === 'day' ? 1.55 : 1.4;
        this.sun.color.set(phase === 'night' ? '#D2DCFF' : phase === 'dusk' || phase === 'dawn' ? '#FFD9B0' : '#FFF4E0');
    }

    /** 存好的東西：重算擋路的格子；小人剛好被東西壓到就移回房子門口 */
    setItems(items: YardItem[]) {
        this.items = items;
        this.view = items;
        this.badUid = null;
        this.blocked = yardBlocked(items, this.size);
        this.heights = nodeHeights(items, this.size);
        this.renderItems();
        let here = worldToNode(this.playerPosition.x, this.playerPosition.z, this.size);
        if (this.blocked.has(yardPointKey(here.x, here.z))) {
            here = this.home;
            const [x, z] = nodeToWorld(this.home, this.size);
            this.playerPosition.x = x;
            this.playerPosition.z = z;
        }
        // 腳下多了或少了高地：站到新的高度上
        this.playerPosition.y = this.nodeY(here);
        this.player.position.x = this.playerPosition.x;
        this.player.position.z = this.playerPosition.z;
        if (this.path.length) {
            this.path.length = 0;
            this.arrival = null;
        }
    }

    /** 只改畫面上的一個東西（拉把手途中），不改擋路、不算存好 */
    previewItem(item: YardItem) {
        this.view = withItem(this.items, item);
        this.badUid = null;
        this.renderItems();
    }

    /** 佈置模式選到的東西（底下有黃框、有改大小的把手） */
    setSelected(uid: string | null) {
        this.selected = uid;
    }

    /** 佈置模式：拖東西搬家；點地面不會走路 */
    setBuildMode(on: boolean) {
        this.building = on;
        this.drag = null;
        if (on) {
            this.path.length = 0;
            this.arrival = null;
        }
    }

    /**
     * 螢幕上的一點對到的地面（世界座標）：先看有沒有點到高地或階梯（頂面），沒有才算平地。
     * exclude：拖高地時不要點到自己。
     */
    pickFloor(clientX: number, clientY: number, exclude?: string): { x: number; z: number } | null {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
        // 佈置時半透明的高地點得穿過去（才選得到後面的東西）
        const terrain = [...this.models.values()].filter(
            (m) => (m.name === 'hill' || m.name === 'stairs') && m.userData.uid !== exclude && !(this.building && this.faded.has(m.userData.uid as string)),
        );
        // 只算朝上的面（高地頂面、階梯踏面）：點到懸崖側面就穿過去，才點得到高地後面的草地
        const normal = new THREE.Vector3();
        const hit = (terrain.length ? this.ray.intersectObjects(terrain, true) : []).find(
            (h) => h.object.name !== NIGHT_GLOW && !!h.face && normal.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.5,
        );
        if (hit) return { x: hit.point.x, z: hit.point.z };
        const position = this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
        return position ? { x: position.x, z: position.z } : null;
    }

    /** 這一格小人腳底的高度（世界座標） */
    private nodeY(point: YardPoint) {
        return GROUND_Y + (this.heights.get(yardPointKey(point.x, point.z)) ?? 0) * LEVEL_HEIGHT;
    }

    walkToCabin(uid: string) {
        const cabin = this.items.find((i): i is CabinItem => i.uid === uid && i.kind === 'cabin');
        if (!cabin || this.building) return;
        this.walkTo(cabinDoorFront(cabin, this.size), { to: 'cabin', uid });
    }

    walkHome() {
        if (this.building) return;
        this.walkTo(this.home, { to: 'home' });
    }

    zoomBy(factor: number) {
        this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom * factor, 1, 2.4);
        this.applyCamera();
    }

    resetCamera() {
        this.camera.zoom = 1;
        this.panX = this.panY = 0;
        this.applyCamera();
    }

    dispose() {
        this.disposed = true;
        this.renderer.setAnimationLoop(null);
        this.resize.disconnect();
        this.canvas.removeEventListener('pointerdown', this.onPointerDown);
        this.canvas.removeEventListener('pointermove', this.onPointerMove);
        this.canvas.removeEventListener('pointerup', this.onPointerUp);
        this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
        this.canvas.removeEventListener('wheel', this.onWheel);
        disposeTree(this.scene);
        this.groundMaterial.dispose();
        this.selectionMaterial.dispose();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.canvas.remove();
    }

    /** 依 view 重蓋或搬動每個東西的模型（模型只在樣子變了才重蓋） */
    private renderItems() {
        const seen = new Set<string>();
        for (const item of this.view) {
            seen.add(item.uid);
            const signature = this.signatureOf(item);
            let model = this.models.get(item.uid);
            if (model?.userData.signature !== signature) {
                if (model) {
                    this.itemHolder.remove(model);
                    disposeTree(model);
                }
                model = this.buildModel(item);
                model.userData.uid = item.uid;
                this.showNightGlow(model);
                this.models.set(item.uid, model);
                this.itemHolder.add(model);
            }
            model.position.set(item.x, GROUND_Y + baseHeight(this.view, item) * LEVEL_HEIGHT, item.z);
            this.paint(model);
        }
        this.viewTargets = hidingTargets(this.view);
        this.grass?.setItems(this.view);
        this.fadedKey = null;
        for (const [uid, model] of this.models) {
            if (seen.has(uid)) continue;
            this.itemHolder.remove(model);
            disposeTree(model);
            this.models.delete(uid);
        }
    }

    /** 換材質：不能放的是紅色，擋住東西的高地半透明，其他用原本的材質 */
    private paint(model: THREE.Object3D) {
        const uid = model.userData.uid as string;
        const bad = this.badUid === uid;
        const faded = !bad && this.faded.has(uid);
        model.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh || o.name === NIGHT_GLOW) return;
            const original = (mesh.userData.original as THREE.Material | undefined) ?? (mesh.material as THREE.Material);
            if (bad || faded) {
                mesh.userData.original = original;
                mesh.material = bad ? BAD_MATERIAL : fadedOf(original);
            } else if (mesh.userData.original) {
                mesh.material = original;
                delete mesh.userData.original;
            }
        });
    }

    /** 重算哪些高地擋住了小人（佈置時還有每個東西），變了才換材質 */
    private updateFading() {
        const me = playerTargets(this.playerPosition.x, (this.playerPosition.y - GROUND_Y) / LEVEL_HEIGHT, this.playerPosition.z);
        const faded = hillsHiding(this.view, this.building ? [...me, ...this.viewTargets] : me);
        const key = [...faded].sort().join(' ');
        if (key === this.fadedKey) return;
        this.fadedKey = key;
        // 給測試看：現在哪些高地是半透明的
        this.canvas.dataset.faded = key;
        const changed = new Set([...faded, ...this.faded]);
        this.faded = faded;
        for (const uid of changed) {
            const model = this.models.get(uid);
            if (model) this.paint(model);
        }
    }

    private signatureOf(item: YardItem) {
        if (item.kind === 'cabin') return cabinSignature(item, envOf(item, this.view), this.season);
        if (item.kind === 'pond') return pondSignature(item, this.season);
        if (item.kind === 'hill') return hillSignature(item, this.season);
        if (item.kind === 'waterfall') return waterfallSignature(this.waterfallShape(item), this.season);
        if (item.kind === 'fence') return fenceSignature({ ...item, links: fenceLinks(this.view, item) }, this.season);
        if (item.kind === 'path') return pathSignature({ uid: item.uid, links: tileLinks(this.view, item) }, this.season);
        return propSignature({ ...item, kind: item.kind }, this.season);
    }

    private buildModel(item: YardItem): THREE.Group {
        if (item.kind === 'cabin') return buildCabin(item, envOf(item, this.view), this.season);
        if (item.kind === 'pond') return buildPond(item, this.season);
        if (item.kind === 'hill') return buildHill(item, this.season);
        if (item.kind === 'waterfall') return buildWaterfall(this.waterfallShape(item), this.season);
        if (item.kind === 'fence') return buildFence({ ...item, links: fenceLinks(this.view, item) }, this.season);
        if (item.kind === 'path') return buildPath({ uid: item.uid, links: tileLinks(this.view, item) }, this.season);
        return buildProp({ ...item, kind: item.kind }, this.season);
    }

    private waterfallShape(item: YardItem & { rot: number }) {
        return { uid: item.uid, rot: item.rot, drop: waterfallDrop(this.view, item), intoPond: fallsIntoPond(this.view, item) };
    }

    /** 晚上打開光暈，白天關掉 */
    private showNightGlow(root: THREE.Object3D) {
        root.traverse((o) => {
            if (o.name === NIGHT_GLOW) o.visible = this.night;
        });
    }

    /** 東西在 p 這一點的高度順序（不在上面就是 -1）：高地是它的層數，放在上面的東西再高半層 */
    private itemTop(item: YardItem, p: { x: number; z: number }) {
        const r = itemRect(item);
        if (p.x < r.x0 - 0.2 || p.x > r.x1 + 0.2 || p.z < r.z0 - 0.2 || p.z > r.z1 + 0.2) return -1;
        return item.kind === 'hill' ? item.level : baseHeight(this.view, item) + 0.5;
    }

    /** 點到哪個東西：先看地面上的範圍（小的優先），再看模型本身（樹冠、屋頂） */
    private hitItem(clientX: number, clientY: number): YardItem | null {
        const p = this.pickFloor(clientX, clientY);
        if (p) {
            // 高地上面的東西優先（站在高地頂面的那一層），再來才是高地本身
            const top = Math.max(...this.view.map((i) => this.itemTop(i, p)));
            const under = this.view
                .filter((item) => this.itemTop(item, p) === top)
                .filter((item) => {
                    const r = itemRect(item);
                    return p.x >= r.x0 - 0.2 && p.x <= r.x1 + 0.2 && p.z >= r.z0 - 0.2 && p.z <= r.z1 + 0.2;
                })
                .sort((a, b) => {
                    const ra = itemRect(a);
                    const rb = itemRect(b);
                    return (ra.x1 - ra.x0) * (ra.z1 - ra.z0) - (rb.x1 - rb.x0) * (rb.z1 - rb.z0);
                });
            if (under[0]) return under[0];
        }
        const uidOf = (object: THREE.Object3D) => {
            let o: THREE.Object3D | null = object;
            while (o && o.userData.uid === undefined) o = o.parent;
            return o?.userData.uid as string | undefined;
        };
        const hits = this.ray.intersectObject(this.itemHolder, true).filter((h) => h.object.name !== NIGHT_GLOW);
        // 半透明的高地排後面：先選被它擋住的東西
        const hit = hits.find((h) => !this.faded.has(uidOf(h.object) ?? '')) ?? hits[0];
        let o: THREE.Object3D | null = hit?.object ?? null;
        while (o && o.userData.uid === undefined) o = o.parent;
        const uid = o?.userData.uid as string | undefined;
        return uid ? this.view.find((i) => i.uid === uid) ?? null : null;
    }

    private fit() {
        const container = this.canvas.parentElement;
        if (!container) return;
        const width = Math.max(1, container.clientWidth);
        const height = Math.max(1, container.clientHeight);
        const aspect = width / height;
        const scale = this.size / YARD_SIZE;
        const viewWidth = Math.max(36, 27 * aspect) * scale;
        const viewHeight = viewWidth / aspect;
        this.camera.left = -viewWidth / 2;
        this.camera.right = viewWidth / 2;
        this.camera.top = viewHeight / 2;
        this.camera.bottom = -viewHeight / 2;
        this.applyCamera();
        this.renderer.setSize(width, height, false);
    }

    private applyCamera() {
        const maxX = ((this.camera.right - this.camera.left) / 2) * (1 - 1 / this.camera.zoom);
        const maxY = ((this.camera.top - this.camera.bottom) / 2) * (1 - 1 / this.camera.zoom);
        this.panX = THREE.MathUtils.clamp(this.panX, -maxX, maxX);
        this.panY = THREE.MathUtils.clamp(this.panY, -maxY, maxY);
        const offset = new THREE.Vector3(this.panX, this.panY, 0).applyQuaternion(this.camera.quaternion);
        this.camera.position.set(YARD_VIEW.x, YARD_VIEW.y, YARD_VIEW.z).add(offset);
        this.camera.updateProjectionMatrix();
        this.camera.updateMatrixWorld();
    }

    /** 院子邊緣的一圈土（看得出院子到哪裡為止） */
    private buildEdge() {
        const half = this.size / 2;
        const edge = new THREE.Group();
        for (const [w, d, x, z] of [[this.size + 0.4, 0.2, 0, half + 0.1], [this.size + 0.4, 0.2, 0, -half - 0.1], [0.2, this.size, half + 0.1, 0], [0.2, this.size, -half - 0.1, 0]] as const) {
            box(edge, w, 0.5, d, x, -0.7, z, '#8A6A45', { shadow: false });
        }
        this.scene.add(edge);
        this.buildSurroundings(half);
    }

    /** 院子外面的草地和松樹（和房間外圍一樣的亮綠；樹只種在後面兩邊，不擋住院子） */
    private buildSurroundings(half: number) {
        const span = this.size * 7;
        const geometry = new THREE.PlaneGeometry(span, span, 80, 80).rotateX(-Math.PI / 2).toNonIndexed();
        paintLawn(geometry, seeded(777));
        geometry.computeVertexNormals();
        const lawn = new THREE.Mesh(geometry, this.groundMaterial);
        lawn.position.y = -0.72;
        lawn.receiveShadow = true;
        this.scene.add(lawn);
        this.scene.add(this.outerTrees);
        this.outerHalf = half;
    }

    /** 院子外圍的松樹（季節變了要重種） */
    private plantOuterTrees() {
        for (const tree of [...this.outerTrees.children]) {
            this.outerTrees.remove(tree);
            disposeTree(tree);
        }
        const half = this.outerHalf;
        const random = seeded(911);
        const count = Math.round(this.size * 0.9);
        for (let i = 0; i < count; i++) {
            const along = (random() - 0.5) * (this.size + 6);
            const out = half + 1.6 + random() * 4.5;
            // 一半種在後面（-z），一半種在左邊（-x）
            const [x, z] = i % 2 ? [along, -out] : [-out, along];
            const tree = buildProp({ uid: `outer${i}`, kind: random() > 0.25 ? 'pine' : 'oak', rot: 0 }, this.season);
            tree.scale.setScalar(0.85 + random() * 0.45);
            tree.position.set(x, -0.72, z);
            this.outerTrees.add(tree);
        }
    }

    private buildHouse() {
        const house = new THREE.Group();
        house.position.set(HOUSE_CENTER.x, -0.2, HOUSE_CENTER.z);
        box(house, 5.3, 0.34, 4.7, 0, 0, 0, '#796244');
        box(house, HOUSE_WIDTH, 2.5, HOUSE_DEPTH, 0, 0.34, 0, '#E7C893');
        box(house, 4.78, 0.24, 4.26, 0, 2.15, 0, '#7A4A2C');
        const doorZ = this.doorPosition.z - HOUSE_CENTER.z;
        this.houseDoor.position.set(HOUSE_WIDTH / 2, 0, doorZ);
        box(this.houseDoor, 0.14, 1.82, 0.92, 0, 0.34, 0, '#7C492E');
        box(this.houseDoor, 0.08, 1.4, 0.65, 0.09, 0.48, 0, '#A9693D');
        part(this.houseDoor, 'ball', 0.12, 0.12, 0.12, 0.15, 1.15, 0.28, '#F1D074', { center: true, shadow: false });
        house.add(this.houseDoor);
        for (const x of [-1.45, 1.45]) {
            box(house, 0.78, 0.72, 0.1, x, 1.22, 2.12, '#5A9CAF');
            box(house, 0.1, 0.82, 0.16, x, 1.22, 2.2, '#F8E7C3');
            box(house, 0.84, 0.1, 0.16, x, 1.22, 2.2, '#F8E7C3');
        }
        box(house, 2.6, 0.34, 5.1, -0.95, 2.62, 0, '#A94D3D', { rz: -0.52 });
        box(house, 2.6, 0.34, 5.1, 0.95, 2.62, 0, '#A94D3D', { rz: 0.52 });
        box(house, 0.3, 0.9, 0.34, -1.65, 3.25, -1.35, '#9B573A');
        box(house, 1.1, 0.18, 1.3, HOUSE_WIDTH / 2 + 0.48, 0.12, doorZ, '#B58650');
        for (let step = 0; step < 3; step++) box(house, 0.34, 0.12, 1.4 - step * 0.18, HOUSE_WIDTH / 2 + 0.9 + step * 0.36, -0.03 + step * 0.12, doorZ, '#A89374');
        this.scene.add(house);
    }

    private buildPlayer(avatar: AvatarConfig | null, emoji?: string) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 320;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        drawAvatar(canvas, avatar, emoji).then(() => {
            if (!this.disposed) texture.needsUpdate = true;
        }).catch((error: unknown) => {
            console.error('院子頭像載入失敗', error);
            if (!this.disposed) this.callbacks.onError?.('院子頭像載入失敗，請重新開啟院子。');
        });
        this.player.add(billboard(texture, 1.75, 2));
    }

    private frame = (now: number) => {
        if (this.disposed) return;
        const delta = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        this.time += delta;
        this.stepPlayer(delta);
        this.updateFading();
        if (!this.reducedMotion) {
            for (const model of this.models.values()) (model.userData.animate as ((t: number) => void) | undefined)?.(this.time);
        }
        this.player.position.y = this.playerPosition.y + (this.walking && !this.reducedMotion ? Math.abs(Math.sin(this.time * 12)) * 0.05 : 0);
        this.placeSelection();
        this.placeMarkers();
        this.placePlayerMarker();
        this.renderer.render(this.scene, this.camera);
    };

    private stepPlayer(delta: number) {
        if (!this.path.length) {
            this.walking = false;
            const arrival = this.arrival;
            this.arrival = null;
            if (arrival?.to === 'home') this.callbacks.onReturn?.();
            if (arrival?.to === 'cabin') this.callbacks.onEnterCabin?.(arrival.uid);
            return;
        }
        this.walking = true;
        const target = this.path[0];
        const offset = target.clone().sub(this.playerPosition);
        const distance = offset.length();
        const step = delta * 2.6;
        if (distance <= step) {
            this.playerPosition.copy(target);
            this.path.shift();
        } else {
            this.playerPosition.addScaledVector(offset, step / distance);
        }
        this.player.position.x = this.playerPosition.x;
        this.player.position.z = this.playerPosition.z;
    }

    private placeSelection() {
        const item = this.building && this.selected ? this.view.find((i) => i.uid === this.selected) : undefined;
        this.selection.visible = !!item;
        if (!item) return;
        const r = itemRect(item);
        this.selection.scale.set(r.x1 - r.x0 + 0.35, 1, r.z1 - r.z0 + 0.35);
        this.selection.position.set(item.x, -0.2 + (item.kind === 'hill' ? item.level : baseHeight(this.view, item)) * LEVEL_HEIGHT + 0.01, item.z);
    }

    /** 把 HTML 按鈕放到 3D 位置上（看不到就藏起來，鍵盤也不會停在上面） */
    private placeMarker(el: HTMLElement | undefined, x: number, y: number, z: number, show: boolean) {
        if (!el) return;
        const projected = new THREE.Vector3(x, y, z).project(this.camera);
        const rect = this.canvas.getBoundingClientRect();
        const parent = el.offsetParent?.getBoundingClientRect() ?? rect;
        el.style.left = `${rect.left + ((projected.x + 1) / 2) * rect.width - parent.left}px`;
        el.style.top = `${rect.top + ((1 - projected.y) / 2) * rect.height - parent.top}px`;
        el.style.visibility = show && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 ? 'visible' : 'hidden';
    }

    private placeMarkers() {
        this.placeMarker(this.markers.door, this.doorPosition.x + 0.12, 0.9, this.doorPosition.z, !this.building);
        for (const [uid, el] of this.markers.items ?? []) {
            const item = this.view.find((i) => i.uid === uid);
            if (!item) this.placeMarker(el, 0, 0, 0, false);
            else if (this.building) this.placeMarker(el, item.x, 0.8 + this.topOf(item), item.z, true);
            else if (item.kind === 'cabin') {
                const door = cabinDoorPosition(item);
                this.placeMarker(el, door.x + door.nx * 0.1, 0.8 + this.topOf(item), door.z + door.nz * 0.1, true);
            } else this.placeMarker(el, 0, 0, 0, false);
        }
        const selected = this.building && this.selected ? this.view.find((i) => i.uid === this.selected) : undefined;
        const resizable = !!selected && isResizable(selected) && !this.drag;
        const w = selected && isResizable(selected) ? selected.w : 0;
        const d = selected && isResizable(selected) ? selected.d : 0;
        const y = 0.15 + (selected ? this.topOf(selected) : 0);
        this.placeMarker(this.markers.widthHandle, (selected?.x ?? 0) + w / 2 + 0.55, y, selected?.z ?? 0, resizable);
        this.placeMarker(this.markers.depthHandle, selected?.x ?? 0, y, (selected?.z ?? 0) + d / 2 + 0.55, resizable);
    }

    /** 東西底部離地多高（高地算頂面，按鈕才會在高地上面） */
    private topOf(item: YardItem) {
        return (item.kind === 'hill' ? item.level : baseHeight(this.view, item)) * LEVEL_HEIGHT;
    }

    private placePlayerMarker() {
        const el = this.markers.player;
        if (!el) return;
        const foot = this.player.position.clone().project(this.camera);
        const head = this.player.position.clone().add(new THREE.Vector3(0, 2, 0)).project(this.camera);
        const rect = this.canvas.getBoundingClientRect();
        const parent = el.offsetParent?.getBoundingClientRect() ?? rect;
        const height = Math.max(1, ((head.y - foot.y) / 2) * rect.height);
        el.style.left = `${rect.left + ((foot.x + 1) / 2) * rect.width - parent.left - height * 0.4}px`;
        el.style.top = `${rect.top + ((1 - head.y) / 2) * rect.height - parent.top}px`;
        el.style.width = `${height * 0.8}px`;
        el.style.height = `${height}px`;
    }

    /** 走到 target；走不到回傳 false */
    private walkTo(target: YardPoint, arrival: YardWorld['arrival'] = null) {
        const start = worldToNode(this.playerPosition.x, this.playerPosition.z, this.size);
        const path = findPath(start, target, this.blocked, yardGridSize(this.size), this.heights);
        if (!path) return false;
        this.path.splice(0, this.path.length, ...path.slice(1).map((point) => {
            const [x, z] = nodeToWorld(point, this.size);
            return new THREE.Vector3(x, this.nodeY(point), z);
        }));
        this.arrival = arrival;
        return true;
    }

    private beginGesture() {
        const points = [...this.pointers.values()];
        const a = points[0];
        const b = points[1];
        if (!a) return;
        this.gestureStart = {
            x: b ? (a[0] + b[0]) / 2 : a[0],
            y: b ? (a[1] + b[1]) / 2 : a[1],
            distance: b ? Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) : 1,
            zoom: this.camera.zoom,
            panX: this.panX,
            panY: this.panY,
        };
    }

    private onPointerDown = (event: PointerEvent) => {
        this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
        if (this.pointers.size === 2 && this.drag) this.endDrag();
        const hit = this.pointers.size === 1 && this.building ? this.hitItem(event.clientX, event.clientY) : null;
        const p = hit && this.pickFloor(event.clientX, event.clientY, hit.uid);
        if (hit && p) {
            this.selected = hit.uid;
            this.callbacks.onSelect?.(hit.uid);
            this.drag = { uid: hit.uid, dx: hit.x - p.x, dz: hit.z - p.z, origin: hit, problem: null, moved: false };
            this.pointerStart = null;
            this.gestureStart = null;
            try {
                this.canvas.setPointerCapture(event.pointerId);
            } catch {
                // 測試環境可能沒有 pointer capture。
            }
            return;
        }
        if (this.pointers.size === 1) {
            this.pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
            this.moved = false;
        }
        if (this.pointers.size === 2) {
            this.pointerStart = null;
            this.moved = true;
        }
        this.beginGesture();
        try {
            this.canvas.setPointerCapture(event.pointerId);
        } catch {
            // 測試環境可能沒有 pointer capture。
        }
    };

    private onPointerMove = (event: PointerEvent) => {
        if (!this.pointers.has(event.pointerId)) return;
        this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
        const drag = this.drag;
        if (drag) {
            const p = this.pickFloor(event.clientX, event.clientY, drag.uid);
            const current = this.view.find((i) => i.uid === drag.uid);
            if (!p || !current) return;
            const next = settle(this.items, moveItem(current, p.x + drag.dx, p.z + drag.dz));
            if (next.x === current.x && next.z === current.z) return;
            drag.moved = true;
            drag.problem = itemProblem(this.items, next, this.roomSize, this.size);
            this.view = withItem(this.items, next);
            this.badUid = drag.problem ? next.uid : null;
            this.renderItems();
            this.callbacks.onItemDrag?.(next, drag.problem);
            return;
        }
        const gesture = this.gestureStart;
        if (!gesture) return;
        const [a, b] = [...this.pointers.values()];
        const x = b ? (a[0] + b[0]) / 2 : a[0];
        const y = b ? (a[1] + b[1]) / 2 : a[1];
        const distance = b ? Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) : 1;
        if (Math.hypot(x - gesture.x, y - gesture.y) > 8) this.moved = true;
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        this.camera.zoom = THREE.MathUtils.clamp(gesture.zoom * (distance / gesture.distance), 1, 2.4);
        this.panX = gesture.panX - ((x - gesture.x) / rect.width) * (this.camera.right - this.camera.left) / this.camera.zoom;
        this.panY = gesture.panY + ((y - gesture.y) / rect.height) * (this.camera.top - this.camera.bottom) / this.camera.zoom;
        this.applyCamera();
    };

    private onPointerUp = (event: PointerEvent) => {
        const start = this.pointerStart;
        this.pointers.delete(event.pointerId);
        if (this.drag) {
            this.endDrag();
            return;
        }
        if (this.pointers.size) {
            this.beginGesture();
            return;
        }
        this.gestureStart = null;
        if (!start || this.moved || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
        if (this.building) {
            // 佈置時點到空地：取消選取
            this.selected = null;
            this.callbacks.onSelect?.(null);
            return;
        }
        const rect = this.canvas.getBoundingClientRect();
        this.ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
        if (this.ray.intersectObject(this.houseDoor, true).length) {
            this.walkHome();
            return;
        }
        const hit = this.hitItem(event.clientX, event.clientY);
        if (hit?.kind === 'cabin') {
            this.walkToCabin(hit.uid);
            return;
        }
        const target = this.nodeAt(event.clientX, event.clientY);
        if (!target) return;
        if (!this.walkTo(target, Math.hypot(target.x - this.home.x, target.z - this.home.z) <= 1 ? { to: 'home' } : null)) {
            const here = worldToNode(this.playerPosition.x, this.playerPosition.z, this.size);
            const height = (p: YardPoint) => this.heights.get(yardPointKey(p.x, p.z)) ?? 0;
            if (!this.blocked.has(yardPointKey(target.x, target.z))) this.callbacks.onUnreachable?.(height(target) !== height(here));
        }
    };

    /** 放手：能放就留在新位置，不能放就回到拖之前的位置 */
    private endDrag() {
        const drag = this.drag;
        this.drag = null;
        if (!drag || !drag.moved) return;
        const reverted = !!drag.problem;
        const final = reverted ? drag.origin : this.view.find((i) => i.uid === drag.uid) ?? drag.origin;
        this.setItems(withItem(this.items, final));
        this.callbacks.onItemDrop?.(final, reverted);
    }

    private onPointerCancel = (event: PointerEvent) => {
        this.pointers.delete(event.pointerId);
        if (this.drag) this.endDrag();
        this.pointerStart = null;
        this.gestureStart = null;
    };

    private onWheel = (event: WheelEvent) => {
        event.preventDefault();
        this.zoomBy(Math.exp(-event.deltaY * 0.001));
    };

    private nodeAt(clientX: number, clientY: number): YardPoint | null {
        const position = this.pickFloor(clientX, clientY);
        const half = this.size / 2;
        if (!position || Math.abs(position.x) > half || Math.abs(position.z) > half) return null;
        const point = worldToNode(position.x, position.z, this.size);
        const grid = yardGridSize(this.size);
        return point.x >= 0 && point.z >= 0 && point.x < grid && point.z < grid ? point : null;
    }
}
