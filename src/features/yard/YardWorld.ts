import * as THREE from 'three';
import { box, disposeTree, part, seeded } from '../world3d/kit';
import { billboard, drawAvatar } from '../world3d/avatarBillboard';
import type { AvatarConfig } from '../avatar/avatarParts';
import type { SeasonId } from '../cosmetics/cosmetics';
import { findPath, HOUSE_CENTER, HOUSE_DEPTH, HOUSE_WIDTH, yardDoorPosition, YARD_GRID_SIZE, YARD_SIZE, type YardPoint, type YardSeason } from './yardModel';

const HALF = YARD_SIZE / 2;
const NODE_OFFSET = (YARD_SIZE - 0.5) / 2;
const STEP = 0.5;
const TREES: readonly [number, number, number][] = [
    [-9, -8, 1.1], [-8.5, -4.5, 0.85], [-10, 4.5, 1.05], [-7.8, 9.2, 0.9],
    [-4.6, 8.8, 0.82], [4.1, -9.3, 0.92], [8.2, -8.4, 1.1], [10, -3.2, 0.92],
    [9.5, 7.6, 1.15], [5.8, 9.8, 0.95], [-10.2, -0.5, 0.8], [10.5, 1.2, 0.86],
];

export interface YardWorldCallbacks {
    onReturn?: () => void;
    onError?: (message: string) => void;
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
    private readonly blocked = new Set<string>();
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
    private readonly home: YardPoint;
    private readonly doorPosition: YardPoint;
    private readonly doorMarker?: HTMLElement;
    private readonly playerMarker?: HTMLElement;
    private readonly houseDoor = new THREE.Group();
    private playerPosition = new THREE.Vector3();
    private panX = 0;
    private panY = 0;
    private pointerStart: { id: number; x: number; y: number } | null = null;
    private gestureStart: { x: number; y: number; distance: number; zoom: number; panX: number; panY: number } | null = null;
    private moved = false;
    private returnAtDoor = false;
    private walking = false;
    private time = 0;
    private last = performance.now();
    private disposed = false;

    constructor(container: HTMLElement, callbacks: YardWorldCallbacks, options: { reducedMotion?: boolean; avatar: AvatarConfig | null; avatarEmoji?: string; roomSize: number; doorMarker?: HTMLElement; playerMarker?: HTMLElement }) {
        this.callbacks = callbacks;
        this.reducedMotion = !!options.reducedMotion;
        this.doorMarker = options.doorMarker;
        this.playerMarker = options.playerMarker;
        this.doorPosition = yardDoorPosition(options.roomSize);
        this.home = this.worldToNode(this.doorPosition.x + 0.95, this.doorPosition.z);
        const [homeX, homeZ] = this.nodeToWorld(this.home);
        this.playerPosition.set(homeX, -0.22, homeZ);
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
        Object.assign(this.sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 55 });
        this.scene.add(this.hemi, this.sun, this.sun.target);

        const geometry = new THREE.PlaneGeometry(YARD_SIZE, YARD_SIZE, 18, 18).rotateX(-Math.PI / 2).toNonIndexed();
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
        const tint = { spring: '#F3FFEA', summer: '#FFFFFF', autumn: '#F2E2B5', winter: '#DDE8DB' }[season];
        this.groundMaterial.color.set(festival === 'halloween' ? '#F0DCB4' : tint);
        if (season !== this.treeSeason) {
            this.treeSeason = season;
            for (const tree of [...this.trees.children]) {
                this.trees.remove(tree);
                disposeTree(tree);
            }
            this.buildTrees(season);
        }
        this.sun.intensity = phase === 'night' ? 0.18 : phase === 'day' ? 2 : 1;
        this.hemi.intensity = phase === 'night' ? 0.42 : phase === 'day' ? 1.45 : 0.9;
        this.sun.color.set(phase === 'night' ? '#9BB8FF' : phase === 'dusk' || phase === 'dawn' ? '#FFBC8A' : '#FFF1D2');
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

    private fit() {
        const container = this.canvas.parentElement;
        if (!container) return;
        const width = Math.max(1, container.clientWidth);
        const height = Math.max(1, container.clientHeight);
        const aspect = width / height;
        const viewWidth = Math.max(36, 27 * aspect);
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
        pond.position.set(-6.3, -0.2, 1.6);
        part(pond, 'cyl', 6.2, 0.18, 5.1, 0, 0, 0, '#9C8D65', { center: true });
        part(pond, 'cyl', 5.5, 0.12, 4.45, 0, 0.08, 0, '#4D9A56', { center: true });
        part(pond, 'cyl', 4.9, 0.1, 3.9, 0, 0.16, 0, '#3C91C0', { center: true });
        part(pond, 'cyl', 3.8, 0.04, 2.9, -0.2, 0.23, -0.16, '#55A9D4', { center: true, shadow: false });
        this.scene.add(pond);
        this.markEllipse(-6.3, 1.6, 2.8, 2.25);
    }

    private buildPaddy() {
        const x = 6.2;
        const z = 4;
        box(this.scene, 4.2, 0.18, 3.6, x, -0.18, z, '#8D7245');
        box(this.scene, 3.7, 0.1, 3.1, x, -0.06, z, '#5CA8B1');
        for (let row = 0; row < 5; row++) {
            for (let col = 0; col < 6; col++) {
                part(this.scene, 'cone', 0.16, 0.62, 0.16, x - 1.45 + col * 0.58, -0.02, z - 1.15 + row * 0.56, row % 2 ? '#83A949' : '#9BAE4E', { ry: (row + col) * 0.2 });
            }
        }
        this.markRect(x, z, 2.25, 1.95);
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
        this.markRect(HOUSE_CENTER.x, HOUSE_CENTER.z, 2.5, 2.25);
    }

    private buildTrees(season: YardSeason) {
        const random = seeded(167);
        for (const [x, z, scale] of TREES) {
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
            this.markEllipse(x, z, 0.72 * scale, 0.72 * scale);
        }
    }

    private buildFlowers(random: () => number) {
        const flowers = ['#F3CC67', '#F28E87', '#EBDDF7'];
        for (let i = 0; i < 32; i++) {
            const x = -10.5 + random() * 21;
            const z = -10.5 + random() * 21;
            if (Math.hypot(x + 6.3, z - 1.6) < 3.7 || (Math.abs(x - 6.2) < 2.5 && Math.abs(z - 4) < 2.2) || (Math.abs(x) < 2.7 && Math.abs(z + 7) < 2.5)) continue;
            part(this.scene, 'ball', 0.16, 0.14, 0.16, x, -0.14, z, flowers[i % flowers.length], { center: true, shadow: false });
        }
    }

    private buildRocks() {
        const rocks: [number, number, number][] = [[-9.2, 3.9, 0.65], [-4.5, 4.3, 0.7], [8, -5.2, 0.8], [5.1, 8.6, 0.6]];
        rocks.forEach(([x, z, scale], index) => {
            part(this.scene, 'rock', scale, scale * 0.62, scale * 0.75, x, -0.22, z, index % 2 ? '#A3A6A8' : '#BCB8A5', { ry: index * 0.9 });
            this.markEllipse(x, z, scale * 0.55, scale * 0.55);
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
        this.placeDoorMarker();
        this.placePlayerMarker();
        this.renderer.render(this.scene, this.camera);
    };

    private stepPlayer(delta: number) {
        if (!this.path.length) {
            this.walking = false;
            if (this.returnAtDoor) {
                this.returnAtDoor = false;
                this.callbacks.onReturn?.();
            }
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

    private placeDoorMarker() {
        const el = this.doorMarker;
        if (!el) return;
        const projected = new THREE.Vector3(this.doorPosition.x + 0.12, 0.9, this.doorPosition.z).project(this.camera);
        const rect = this.canvas.getBoundingClientRect();
        const parent = el.offsetParent?.getBoundingClientRect() ?? rect;
        el.style.left = `${rect.left + ((projected.x + 1) / 2) * rect.width - parent.left}px`;
        el.style.top = `${rect.top + ((1 - projected.y) / 2) * rect.height - parent.top}px`;
        el.style.visibility = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 ? 'visible' : 'hidden';
    }

    private placePlayerMarker() {
        const el = this.playerMarker;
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
        this.walkTo(this.home, true);
    }

    private walkTo(target: YardPoint, returnHome = false) {
        const start = this.worldToNode(this.playerPosition.x, this.playerPosition.z);
        const path = findPath(start, target, this.blocked);
        if (!path) return;
        this.path.splice(0, this.path.length, ...path.slice(1).map((point) => {
            const [x, z] = this.nodeToWorld(point);
            return new THREE.Vector3(x, -0.22, z);
        }));
        this.returnAtDoor = returnHome;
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
        if (this.pointers.size) {
            this.beginGesture();
            return;
        }
        this.gestureStart = null;
        if (!start || this.moved || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
        const rect = this.canvas.getBoundingClientRect();
        this.ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
        if (this.ray.intersectObject(this.houseDoor, true).length) {
            this.walkHome();
            return;
        }
        const target = this.nodeAt(event.clientX, event.clientY);
        if (!target) return;
        this.walkTo(target, Math.hypot(target.x - this.home.x, target.z - this.home.z) <= 1);
    };

    private onPointerCancel = (event: PointerEvent) => {
        this.pointers.delete(event.pointerId);
        this.pointerStart = null;
        this.gestureStart = null;
    };

    private onWheel = (event: WheelEvent) => {
        event.preventDefault();
        this.zoomBy(Math.exp(-event.deltaY * 0.001));
    };

    private nodeAt(clientX: number, clientY: number): YardPoint | null {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
        this.ray.setFromCamera(this.ndc, this.camera);
        const position = this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
        if (!position || Math.abs(position.x) > HALF || Math.abs(position.z) > HALF) return null;
        const point = this.worldToNode(position.x, position.z);
        return point.x >= 0 && point.z >= 0 && point.x < YARD_GRID_SIZE && point.z < YARD_GRID_SIZE ? point : null;
    }

    private worldToNode(x: number, z: number): YardPoint {
        return { x: Math.round((x + NODE_OFFSET) / STEP), z: Math.round((z + NODE_OFFSET) / STEP) };
    }

    private nodeToWorld(point: YardPoint): [number, number] {
        return [point.x * STEP - NODE_OFFSET, point.z * STEP - NODE_OFFSET];
    }

    private markEllipse(centerX: number, centerZ: number, radiusX: number, radiusZ: number) {
        for (let x = 0; x < YARD_GRID_SIZE; x++) {
            for (let z = 0; z < YARD_GRID_SIZE; z++) {
                const [wx, wz] = this.nodeToWorld({ x, z });
                if (((wx - centerX) / radiusX) ** 2 + ((wz - centerZ) / radiusZ) ** 2 <= 1) this.blocked.add(`${x},${z}`);
            }
        }
    }

    private markRect(centerX: number, centerZ: number, radiusX: number, radiusZ: number) {
        for (let x = 0; x < YARD_GRID_SIZE; x++) {
            for (let z = 0; z < YARD_GRID_SIZE; z++) {
                const [wx, wz] = this.nodeToWorld({ x, z });
                if (Math.abs(wx - centerX) <= radiusX && Math.abs(wz - centerZ) <= radiusZ) this.blocked.add(`${x},${z}`);
            }
        }
    }
}
