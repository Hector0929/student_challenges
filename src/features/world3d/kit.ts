/**
 * 積木風 3D 的共用工具：單位幾何、依顏色快取的材質、擺積木的 helper。
 * 房間、之後的院子和小木屋都用這一套，畫風才會一致。
 */
import * as THREE from 'three';

export const GEO = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
    cone: new THREE.ConeGeometry(0.5, 1, 7),
    ball: new THREE.IcosahedronGeometry(0.5, 1),
    rock: new THREE.DodecahedronGeometry(0.5, 0),
    pot: new THREE.CylinderGeometry(0.35, 0.5, 1, 4),
    pyramid: new THREE.CylinderGeometry(0, 0.72, 1, 4),
    /** 三角柱：底邊在 z 方向 [-0.5, 0.5]，尖端在 y = 1，沿 x 方向擠出 [-0.5, 0.5] */
    prism: (() => {
        const s = new THREE.Shape();
        s.moveTo(-0.5, 0);
        s.lineTo(0.5, 0);
        s.lineTo(0, 1);
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
        g.translate(0, 0, -0.5);
        g.rotateY(Math.PI / 2);
        return g;
    })(),
};
export type GeoName = keyof typeof GEO;

const flat = new Map<string, THREE.MeshLambertMaterial>();
/** 平面著色的單色材質（同顏色共用一份） */
export function mat(color: string): THREE.MeshLambertMaterial {
    let m = flat.get(color);
    if (!m) {
        m = new THREE.MeshLambertMaterial({ color, flatShading: true });
        flat.set(color, m);
    }
    return m;
}
const glows = new Map<string, THREE.MeshLambertMaterial>();
/** 會發光的材質（燈罩、火、燈籠） */
export function glow(color: string, strength = 0.55): THREE.MeshLambertMaterial {
    const key = `${color}/${strength}`;
    let m = glows.get(key);
    if (!m) {
        m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: strength, flatShading: true });
        glows.set(key, m);
    }
    return m;
}
/** 晚上才打開的光暈、窗光（名字給院子引擎找，依時間打開或關掉） */
export const NIGHT_GLOW = 'night-glow';

const glass = new THREE.MeshLambertMaterial({ color: '#9fd8f5', transparent: true, opacity: 0.45, depthWrite: false });
export const GLASS = glass;

export interface PartOpts {
    rx?: number;
    ry?: number;
    rz?: number;
    /** true：y 是中心點；預設 y 是底部 */
    center?: boolean;
    shadow?: boolean;
}

/**
 * 擺一塊積木：寬 w、高 h、深 d，(x, y, z) 是底部中心（center 時是中心）。
 * 顏色字串會轉成共用材質，也可以直接傳材質。
 */
export function part(g: THREE.Object3D, geo: GeoName, w: number, h: number, d: number, x: number, y: number, z: number, color: string | THREE.Material, o: PartOpts = {}) {
    const m = new THREE.Mesh(GEO[geo], typeof color === 'string' ? mat(color) : color);
    m.scale.set(w, h, d);
    m.position.set(x, o.center ? y : y + h / 2, z);
    m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ');
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    g.add(m);
    return m;
}
export const box = (g: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, c: string | THREE.Material, o?: PartOpts) => part(g, 'box', w, h, d, x, y, z, c, o);

/** 固定種子的亂數：同一件家具每次長得一樣 */
export function seeded(seed: number) {
    let s = Math.max(1, Math.floor(seed) % 2147483646);
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** 把字串變成種子 */
export const hashSeed = (str: string) => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7);

/** 釋放一棵物件樹裡「不是共用」的幾何與貼圖（共用的 GEO 和材質留著） */
export function disposeTree(root: THREE.Object3D) {
    const shared = new Set<THREE.BufferGeometry>(Object.values(GEO));
    root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (!shared.has(mesh.geometry)) mesh.geometry.dispose();
        const ms = Array.isArray(mesh.material) ? [...mesh.material] : [mesh.material];
        if (mesh.customDepthMaterial) ms.push(mesh.customDepthMaterial);
        for (const m of ms) {
            if (m.userData.own) {
                (m as THREE.MeshBasicMaterial).map?.dispose();
                m.dispose();
            }
        }
    });
}
