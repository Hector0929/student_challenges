/**
 * 家具選單和裝扮小舖的小圖：用房間裡同一份 3D 模型算出來，選單和房間長得一模一樣。
 * 全部共用一個離屏 renderer，算好的圖會快取；不能開 WebGL 時退回原本的 SVG 小圖。
 */
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { FurnitureThumb } from '../roomArt';
import { buildFurniture } from './furniture3d';
import { disposeTree } from '../../world3d/kit';
import { canUseWebGL } from './RoomWorld';

const SIZE = 192;
const cache = new Map<string, string>();
let shared: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.OrthographicCamera } | null | undefined;

function stage() {
    if (shared !== undefined) return shared;
    if (!canUseWebGL()) return (shared = null);
    try {
        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.setSize(SIZE, SIZE, false);
        r.setClearColor(0x000000, 0);
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight('#ffffff', '#8a8a8a', 2.1));
        const sun = new THREE.DirectionalLight('#fff4e0', 1.9);
        sun.position.set(6, 9, 4);
        scene.add(sun);
        return (shared = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50) });
    } catch {
        return (shared = null);
    }
}

/** 算出一件家具的小圖（data URL）；不能算時回傳 null */
function furnitureThumbUrl(id: string): string | null {
    const hit = cache.get(id);
    if (hit) return hit;
    const s = stage();
    if (!s) return null;
    const obj = buildFurniture(id);
    s.scene.add(obj);
    const bb = new THREE.Box3().setFromObject(obj);
    const c = bb.getCenter(new THREE.Vector3());
    const r = bb.getSize(new THREE.Vector3()).length() * 0.52;
    Object.assign(s.cam, { left: -r, right: r, top: r, bottom: -r });
    const el = Math.PI / 6;
    s.cam.position.set(c.x + (Math.cos(el) / Math.SQRT2) * 10, c.y + Math.sin(el) * 10, c.z + (Math.cos(el) / Math.SQRT2) * 10);
    s.cam.lookAt(c);
    s.cam.updateProjectionMatrix();
    s.r.render(s.scene, s.cam);
    const url = s.r.domElement.toDataURL('image/png');
    s.scene.remove(obj);
    disposeTree(obj);
    cache.set(id, url);
    return url;
}

export const FurnitureThumb3D: React.FC<{ id: string; flat?: boolean }> = ({ id, flat }) => {
    const url = useMemo(() => furnitureThumbUrl(id), [id]);
    if (!url) return <FurnitureThumb id={id} flat={flat} />;
    return <img src={url} alt="" className="w-full h-full object-contain" draggable={false} aria-hidden="true" />;
};
