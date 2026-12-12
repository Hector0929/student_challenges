import * as THREE from 'three';
import { box, disposeTree, part, seeded } from '../world3d/kit';
import { billboard, drawAvatar } from '../world3d/avatarBillboard';
import { buildCabin, cabinSignature } from '../world3d/cabin3d';
import type { AvatarConfig } from '../avatar/avatarParts';
import type { SeasonId } from '../cosmetics/cosmetics';
import {
    cabinDoorFront,
    cabinDoorPosition,
    cabinProblem,
    envOf,
    findPath,
    HOUSE_CENTER,
    HOUSE_DEPTH,
    HOUSE_WIDTH,
    moveCabin,
    nodeToWorld,
    PADDY,
    POND,
    worldToNode,
    yardBlocked,
    yardDoorPosition,
    yardGridSize,
    yardHomeNode,
    yardPointKey,
    yardRocks,
    yardTrees,
    YARD_SIZE,
    type Cabin,
    type CabinProblem,
    type YardPoint,
    type YardSeason,
} from './yardModel';

const GROUND_Y = -0.22;
/** 不能蓋的時候整棟小木屋變成這個顏色 */
const BAD_MATERIAL = new THREE.MeshLambertMaterial({ color: '#E2574C', transparent: true, opacity: 0.78, flatShading: true });

export interface YardWorldCallbacks {
    onReturn?: () => void;
    onError?: (message: string) => void;
    /** 走到小木屋門口了 */
    onEnterCabin?: () => void;
    /** 建造模式拖小木屋：拖的途中（problem 是目前位置不能蓋的原因） */
    onCabinDrag?: (cabin: Cabin, problem: CabinProblem | null) => void;
    /** 建造模式拖小木屋：放手（不能蓋就回到拖之前的位置，reverted 會是 true） */
    onCabinDrop?: (cabin: Cabin, reverted: boolean) => void;
}

export interface YardMarkers {
    door?: HTMLElement;
    player?: HTMLElement;
    cabinDoor?: HTMLElement;
    cabinBody?: HTMLElement;
    widthHandle?: HTMLElement;
    depthHandle?: HTMLElement;
}

export class YardWorld {
    readonly canvas: HTMLCanvasElement;
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    private readonly ray = new THREE.Raycaster();
    private readonly ndc = new THREE.Vector2();
    private readonly floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.22);
    private readonly resize: ResizeObserver;
    private readonly pointers = new Map<number, [number, number]>();
    private blocked: Set<string>;
    private readonly path: THREE.Vector3[] = [];
    private readonly callbacks: YardWorldCallbacks;
    private readonly reducedMotion: boolean;
    private readonly groundMaterial = new THREE.MeshLambertMaterial({ color: '#FFFFFF', flatShading: true });
    private readonly ground: THREE.Mesh;
    private readonly hemi: THREE.HemisphereLight;
    private readonly sun: THREE.DirectionalLight;
    private readonly player = new THREE.Group();
    private readonly trees = new THREE.Group();
    private treeSeason: YardSeason | null = null;
    private season: YardSeason = 'summer';
    private readonly home: YardPoint;
    private readonly roomSize: number;
    /** 院子的邊長（24、28、32） */
    private readonly size: number;
    private readonly doorPosition: YardPoint;
    private readonly markers: YardMarkers;
    private readonly houseDoor = new THREE.Group();
    private readonly cabinHolder = new THREE.Group();
    private cabinModel: THREE.Group | null = null;
    /** 存起來的小木屋（擋路、走進去都用這個） */
    private cabin: Cabin | null = null;
    /** 畫面上的小木屋（拖拉途中可能還沒存） */
    private cabinView: Cabin | null = null;
    private cabinBad = false;
    private building = false;
    private cabinDrag: { dx: number; dz: number; origin: Cabin; problem: CabinProblem | null; moved: boolean } | null = null;
    private playerPosition = new THREE.Vector3();
    private panX = 0;
    private panY = 0;
    private pointerStart: { id: number; x: number; y: number } | null = null;
    private gestureStart: { x: number; y: number; distance: number; zoom: number; panX: number; panY: number } | null = null;
    private moved = false;
    private arrival: 'home' | 'cabin' | null = null;
    private walking = false;
    private time = 0;
    private last = performance.now();
    private disposed = false;

    constructor(
        container: HTMLElement,
        callbacks: YardWorldCallbacks,
        options: { reducedMotion?: boolean; avatar: AvatarConfig | null; avatarEmoji?: string; roomSize: number; yardSize?: number; cabin?: Cabin | null; markers?: YardMarkers },
    ) {
        this.callbacks = callbacks;
        this.reducedMotion = !!options.reducedMotion;
        this.markers = options.markers ?? {};
        this.roomSize = options.roomSize;
        this.size = options.yardSize ?? YARD_SIZE;
        this.doorPosition = yardDoorPosition(options.roomSize);
        this.home = yardHomeNode(options.roomSize, this.size);
        this.blocked = yardBlocked(null, this.size);
        const [homeX, homeZ] = nodeToWorld(this.home, this.size);
        this.playerPosition.set(homeX, GROUND_Y, homeZ);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.canvas = this.renderer.domElement;
        Object.assign(this.canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
        container.appendChild(this.canvas);

        this.hemi = new THREE.HemisphereLight('#ffffff', '#678345', 1.45);
        this.sun = new THREE.DirectionalLight('#fff1d2', 2);
        this.sun.position.set(13, 18, 8);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(1024, 1024);
        const reach = this.size * 0.75;
        if (this.size > YARD_SIZE) this.sun.shadow.mapSize.set(2048, 2048);
        Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 55 + this.size });
        this.scene.add(this.hemi, this.sun, this.sun.target);

        const geometry = new THREE.PlaneGeometry(this.size, this.size, Math.round(this.size * 0.75), Math.round(this.size * 0.75)).rotateX(-Math.PI / 2).toNonIndexed();
        const positions = geometry.attributes.position;
        const random = seeded(3105);
        const greens = ['#76B843', '#6FAF3C', '#83C24A', '#72B13D', '#8AC651'].map((color) => new THREE.Color(color));
        const colors: number[] = [];
        for (let i = 0; i < positions.count; i += 3) {
            const color = greens[Math.floor(random() * greens.length)];
            for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geometry.computeVertexNormals();
        this.groundMaterial.vertexColors = true;
        this.ground = new THREE.Mesh(geometry, this.groundMaterial);
        this.ground.position.y = -0.23;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);

        this.buildPond();
        this.buildPaddy();
        this.buildHouse();
        this.scene.add(this.trees);
        this.buildRocks();
        this.buildFlowers(random);
        this.scene.add(this.cabinHolder);
        this.setCabin(options.cabin ?? null);
        this.buildPlayer(options.avatar, options.avatarEmoji);
        this.player.position.copy(this.playerPosition);
        this.scene.add(this.player);
        this.setEnvironment('summer', null, 12 * 60);

        this.camera.position.set(38, 31, 38);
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
        const sky = { night: '#17283D', dawn: '#E8A36F', day: '#A8D9F0', dusk: '#E58B64' }[phase];
        this.scene.background = new THREE.Color(sky);
        this.season = season;
        const tint = { spring: '#F3FFEA', summer: '#FFFFFF', autumn: '#F2E2B5', winter: '#DDE8DB' }[season];
        this.groundMaterial.color.set(festival === 'halloween' ? '#F0DCB4' : tint);
        if (season !== this.treeSeason) {
            this.treeSeason = season;
            for (const tree of [...this.trees.children]) {
                this.trees.remove(tree);
                disposeTree(tree);
            }
            this.buildTrees(season);
            this.renderCabin();
        }
        this.sun.intensity = phase === 'night' ? 0.18 : phase === 'day' ? 2 : 1;
        this.hemi.intensity = phase === 'night' ? 0.42 : phase === 'day' ? 1.45 : 0.9;
        this.sun.color.set(phase === 'night' ? '#9BB8FF' : phase === 'dusk' || phase === 'dawn' ? '#FFBC8A' : '#FFF1D2');
    }

    /** 存好的小木屋（null = 還沒蓋）：重算擋路的格子；小人剛好站在屋子裡就移到門口 */
    setCabin(cabin: Cabin | null) {
        this.cabin = cabin;
        this.cabinView = cabin;
        this.cabinBad = false;
        this.blocked = yardBlocked(cabin, this.size);
        this.renderCabin();
        const here = worldToNode(this.playerPosition.x, this.playerPosition.z, this.size);
        if (this.blocked.has(yardPointKey(here.x, here.z))) {
            const spot = cabin ? cabinDoorFront(cabin, this.size) : this.home;
            const [x, z] = nodeToWorld(spot, this.size);
            this.playerPosition.set(x, GROUND_Y, z);
            this.player.position.x = x;
            this.player.position.z = z;
        }
        if (this.path.length) {
            this.path.length = 0;
            this.arrival = null;
        }
    }

    /** 只改畫面上的小木屋（拉把手途中），不改擋路、不算存好 */
    previewCabin(cabin: Cabin) {
        this.cabinView = cabin;
        this.cabinBad = false;
        this.renderCabin();
    }

    /** 建造模式：拖小木屋搬家；點地面不會走路 */
    setBuildMode(on: boolean) {
        this.building = on;
        this.cabinDrag = null;
        if (on) {
            this.path.length = 0;
            this.arrival = null;
        }
    }

    /** 螢幕上的一點對到的地面（世界座標）；點到院子外面就回傳 null */
    pickFloor(clientX: number, clientY: number): { x: number; z: number } | null {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
        const position = this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
        return position ? { x: position.x, z: position.z } : null;
    }

    walkToCabin() {
        if (!this.cabin || this.building) return;
        this.walkTo(cabinDoorFront(this.cabin, this.size), 'cabin');
    }

    /** 依 cabinView 重蓋或搬動小木屋模型（模型只在樣子變了才重蓋） */
    private renderCabin() {
        const view = this.cabinView;
        if (!view) {
            if (this.cabinModel) {
                this.cabinHolder.remove(this.cabinModel);
                disposeTree(this.cabinModel);
                this.cabinModel = null;
            }
            return;
        }
        const env = envOf(view, this.size);
        const signature = cabinSignature(view, env, this.season);
        if (this.cabinModel?.userData.signature !== signature) {
            if (this.cabinModel) {
                this.cabinHolder.remove(this.cabinModel);
                disposeTree(this.cabinModel);
            }
            this.cabinModel = buildCabin(view, env, this.season);
            this.cabinHolder.add(this.cabinModel);
        }
        this.cabinHolder.position.set(view.x, GROUND_Y, view.z);
        this.cabinModel.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            if (this.cabinBad) {
                if (!mesh.userData.original) mesh.userData.original = mesh.material;
                mesh.material = BAD_MATERIAL;
            } else if (mesh.userData.original) {
                mesh.material = mesh.userData.original;
                delete mesh.userData.original;
            }
        });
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
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.canvas.remove();
    }

    private hitsCabin(clientX: number, clientY: number) {
        const view = this.cabinView;
        if (!view) return false;
        const p = this.pickFloor(clientX, clientY);
        if (p && Math.abs(p.x - view.x) <= view.w / 2 + 0.3 && Math.abs(p.z - view.z) <= view.d / 2 + 0.3) return true;
        return !!this.cabinModel && this.ray.intersectObject(this.cabinModel, true).length > 0;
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
        this.camera.position.set(38, 31, 38).add(offset);
        this.camera.updateProjectionMatrix();
        this.camera.updateMatrixWorld();
    }

    private buildPond() {
        const pond = new THREE.Group();
        pond.position.set(POND.x, -0.2, POND.z);
        part(pond, 'cyl', 6.2, 0.18, 5.1, 0, 0, 0, '#9C8D65', { center: true });
        part(pond, 'cyl', 5.5, 0.12, 4.45, 0, 0.08, 0, '#4D9A56', { center: true });
        part(pond, 'cyl', 4.9, 0.1, 3.9, 0, 0.16, 0, '#3C91C0', { center: true });
        part(pond, 'cyl', 3.8, 0.04, 2.9, -0.2, 0.23, -0.16, '#55A9D4', { center: true, shadow: false });
        this.scene.add(pond);
    }

    private buildPaddy() {
        const { x, z } = PADDY;
        box(this.scene, 4.2, 0.18, 3.6, x, -0.18, z, '#8D7245');
        box(this.scene, 3.7, 0.1, 3.1, x, -0.06, z, '#5CA8B1');
        for (let row = 0; row < 5; row++) {
            for (let col = 0; col < 6; col++) {
                part(this.scene, 'cone', 0.16, 0.62, 0.16, x - 1.45 + col * 0.58, -0.02, z - 1.15 + row * 0.56, row % 2 ? '#83A949' : '#9BAE4E', { ry: (row + col) * 0.2 });
            }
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

    private buildTrees(season: YardSeason) {
        const random = seeded(167);
        for (const [x, z, scale] of yardTrees(this.size)) {
            const tree = new THREE.Group();
            part(tree, 'cyl', 0.38 * scale, 0.9 * scale, 0.38 * scale, 0, 0, 0, '#76502F');
            const alternate = random() > 0.5;
            const lower = season === 'autumn' ? (alternate ? '#C28238' : '#BD993F') : alternate ? '#3E8D3A' : '#5AA241';
            const upper = season === 'spring' && alternate ? '#E8A6A8' : season === 'autumn' ? '#D8A74C' : '#67AD43';
            part(tree, 'cone', 1.7 * scale, 2.4 * scale, 1.7 * scale, 0, 0.55 * scale, 0, lower, { ry: random() * Math.PI });
            part(tree, 'cone', 1.18 * scale, 1.75 * scale, 1.18 * scale, 0, 1.2 * scale, 0, upper, { ry: random() * Math.PI });
            if (season === 'winter') part(tree, 'cone', 0.85 * scale, 1.15 * scale, 0.85 * scale, 0, 1.83 * scale, 0, '#E8F1EB');
            tree.position.set(x, -0.2, z);
            this.trees.add(tree);
        }
    }

    private buildFlowers(random: () => number) {
        const flowers = ['#F3CC67', '#F28E87', '#EBDDF7'];
        const spread = this.size / 2 - 1.5;
        const count = Math.round(32 * (this.size / YARD_SIZE) ** 2);
        for (let i = 0; i < count; i++) {
            const x = -spread + random() * spread * 2;
            const z = -spread + random() * spread * 2;
            if (Math.hypot(x - POND.x, z - POND.z) < 3.7 || (Math.abs(x - PADDY.x) < 2.5 && Math.abs(z - PADDY.z) < 2.2) || (Math.abs(x) < 2.7 && Math.abs(z + 7) < 2.5)) continue;
            part(this.scene, 'ball', 0.16, 0.14, 0.16, x, -0.14, z, flowers[i % flowers.length], { center: true, shadow: false });
        }
    }

    private buildRocks() {
        yardRocks(this.size).forEach(([x, z, scale], index) => {
            part(this.scene, 'rock', scale, scale * 0.62, scale * 0.75, x, -0.22, z, index % 2 ? '#A3A6A8' : '#BCB8A5', { ry: index * 0.9 });
        });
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
        this.player.position.y = -0.22 + (this.walking && !this.reducedMotion ? Math.abs(Math.sin(this.time * 12)) * 0.05 : 0);
        this.placeMarkers();
        this.placePlayerMarker();
        this.renderer.render(this.scene, this.camera);
    };

    private stepPlayer(delta: number) {
        if (!this.path.length) {
            this.walking = false;
            const arrival = this.arrival;
            this.arrival = null;
            if (arrival === 'home') this.callbacks.onReturn?.();
            if (arrival === 'cabin') this.callbacks.onEnterCabin?.();
            return;
        }
        this.walking = true;
        const target = this.path[0];
        const dx = target.x - this.playerPosition.x;
        const dz = target.z - this.playerPosition.z;
        const distance = Math.hypot(dx, dz);
        const step = delta * 2.6;
        if (distance <= step) {
            this.playerPosition.x = target.x;
            this.playerPosition.z = target.z;
            this.path.shift();
        } else {
            this.playerPosition.x += (dx / distance) * step;
            this.playerPosition.z += (dz / distance) * step;
        }
        this.player.position.x = this.playerPosition.x;
        this.player.position.z = this.playerPosition.z;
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
        const view = this.cabinView;
        const saved = this.cabin;
        if (saved) {
            const door = cabinDoorPosition(saved);
            this.placeMarker(this.markers.cabinDoor, door.x + door.nx * 0.1, 0.8, door.z + door.nz * 0.1, !this.building);
        } else this.placeMarker(this.markers.cabinDoor, 0, 0, 0, false);
        const editing = this.building && !!view;
        this.placeMarker(this.markers.cabinBody, view?.x ?? 0, 1.2, view?.z ?? 0, editing);
        this.placeMarker(this.markers.widthHandle, (view?.x ?? 0) + (view?.w ?? 0) / 2 + 0.55, 0.15, view?.z ?? 0, editing && !this.cabinDrag);
        this.placeMarker(this.markers.depthHandle, view?.x ?? 0, 0.15, (view?.z ?? 0) + (view?.d ?? 0) / 2 + 0.55, editing && !this.cabinDrag);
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

    walkHome() {
        if (this.building) return;
        this.walkTo(this.home, 'home');
    }

    private walkTo(target: YardPoint, arrival: 'home' | 'cabin' | null = null) {
        const start = worldToNode(this.playerPosition.x, this.playerPosition.z, this.size);
        const path = findPath(start, target, this.blocked, yardGridSize(this.size));
        if (!path) return;
        this.path.splice(0, this.path.length, ...path.slice(1).map((point) => {
            const [x, z] = nodeToWorld(point, this.size);
            return new THREE.Vector3(x, GROUND_Y, z);
        }));
        this.arrival = arrival;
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
        if (this.pointers.size === 2 && this.cabinDrag) this.endCabinDrag();
        if (this.pointers.size === 1 && this.building && this.cabinView && this.hitsCabin(event.clientX, event.clientY)) {
            const p = this.pickFloor(event.clientX, event.clientY);
            if (p) {
                this.cabinDrag = { dx: this.cabinView.x - p.x, dz: this.cabinView.z - p.z, origin: this.cabinView, problem: null, moved: false };
                this.pointerStart = null;
                this.gestureStart = null;
                try {
                    this.canvas.setPointerCapture(event.pointerId);
                } catch {
                    // 測試環境可能沒有 pointer capture。
                }
                return;
            }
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
        const drag = this.cabinDrag;
        if (drag && this.cabinView) {
            const p = this.pickFloor(event.clientX, event.clientY);
            if (!p) return;
            const next = moveCabin(this.cabinView, p.x + drag.dx, p.z + drag.dz);
            if (next.x === this.cabinView.x && next.z === this.cabinView.z) return;
            drag.moved = true;
            drag.problem = cabinProblem(next, this.roomSize, this.size);
            this.cabinView = next;
            this.cabinBad = !!drag.problem;
            this.renderCabin();
            this.callbacks.onCabinDrag?.(next, drag.problem);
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
        if (this.cabinDrag) {
            this.endCabinDrag();
            return;
        }
        if (this.pointers.size) {
            this.beginGesture();
            return;
        }
        this.gestureStart = null;
        if (!start || this.moved || this.building || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
        const rect = this.canvas.getBoundingClientRect();
        this.ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
        if (this.ray.intersectObject(this.houseDoor, true).length) {
            this.walkHome();
            return;
        }
        if (this.cabinModel && this.ray.intersectObject(this.cabinModel, true).length) {
            this.walkToCabin();
            return;
        }
        const target = this.nodeAt(event.clientX, event.clientY);
        if (!target) return;
        this.walkTo(target, Math.hypot(target.x - this.home.x, target.z - this.home.z) <= 1 ? 'home' : null);
    };

    /** 放手：能蓋就留在新位置，不能蓋就回到拖之前的位置 */
    private endCabinDrag() {
        const drag = this.cabinDrag;
        this.cabinDrag = null;
        if (!drag || !drag.moved) return;
        const reverted = !!drag.problem;
        const final = reverted ? drag.origin : this.cabinView ?? drag.origin;
        this.setCabin(final);
        this.callbacks.onCabinDrop?.(final, reverted);
    }

    private onPointerCancel = (event: PointerEvent) => {
        this.pointers.delete(event.pointerId);
        if (this.cabinDrag) this.endCabinDrag();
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
