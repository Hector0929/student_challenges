import * as THREE from 'three';
import { renderAvatarSvg, type AvatarConfig } from '../avatar/avatarParts';

/** 把圖像做成帶透明度、能接收 alpha 遮罩陰影的直立立牌。 */
export function billboard(tex: THREE.Texture, width: number, height: number) {
    const geo = new THREE.PlaneGeometry(width, height);
    geo.translate(0, height / 2 - height * 0.04, 0);
    const material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    material.userData.own = true;
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.y = Math.PI / 4;
    mesh.castShadow = true;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 });
    mesh.customDepthMaterial.userData.own = true;
    return mesh;
}

/** 將自訂頭像（或尚未捏臉時的 emoji）畫進固定大小的貼圖畫布。 */
export function drawAvatar(canvas: HTMLCanvasElement, avatar: AvatarConfig | null, emoji?: string): Promise<void> {
    const context = canvas.getContext('2d');
    if (!context) return Promise.resolve();
    if (!avatar) {
        context.font = '150px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'alphabetic';
        context.fillText(emoji || '🙂', 160, 300);
        return Promise.resolve();
    }

    const svg = renderAvatarSvg(avatar, { background: false, frame: { x: 0, y: 0, size: 320 } });
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
            context.drawImage(image, 0, 0, 320, 320);
            resolve();
        };
        image.onerror = reject;
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
}

const alphaCache = new WeakMap<object, CanvasRenderingContext2D | null>();

/** 讀取貼圖附近像素的不透明度，透明區域不會擋住點選。 */
export function alphaAt(texture: THREE.Texture, uv: THREE.Vector2) {
    const image = texture.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    if (!image || !image.width) return 1;
    let context = alphaCache.get(image);
    if (context === undefined) {
        context = null;
        try {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 64;
            context = canvas.getContext('2d', { willReadFrequently: true });
            context?.drawImage(image, 0, 0, 64, 64);
        } catch {
            context = null;
        }
        if (!(image instanceof HTMLCanvasElement)) alphaCache.set(image, context);
    }
    if (!context) return 1;
    try {
        const x = Math.min(57, Math.max(0, Math.floor(uv.x * 64) - 3));
        const y = Math.min(57, Math.max(0, Math.floor((1 - uv.y) * 64) - 3));
        const data = context.getImageData(x, y, 7, 7).data;
        let opacity = 0;
        for (let i = 3; i < data.length; i += 4) opacity = Math.max(opacity, data[i]);
        return opacity / 255;
    } catch {
        return 1;
    }
}
