/**
 * 房間的「鏡頭」：放大、縮小、拖動畫面。
 * 用 SVG 的 viewBox 實作；全部是純函式，方便測試。座標都是 viewBox 單位，client 是螢幕像素。
 */

export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface Camera {
    /** 放大倍數，1 = 看到整個場景 */
    z: number;
    /** 畫面中心（viewBox 座標） */
    cx: number;
    cy: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 1.4;

export const fullCamera = (base: Box): Camera => ({ z: 1, cx: base.x + base.w / 2, cy: base.y + base.h / 2 });

/** 倍數夾在 1～3 之間，而且畫面不能拖到場景外面 */
export function clampCamera(cam: Camera, base: Box): Camera {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(cam.z) ? cam.z : 1));
    const w = base.w / z;
    const h = base.h / z;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    return { z, cx: clamp(cam.cx, base.x + w / 2, base.x + base.w - w / 2), cy: clamp(cam.cy, base.y + h / 2, base.y + base.h - h / 2) };
}

export function viewBoxOf(cam: Camera, base: Box): Box {
    const w = base.w / cam.z;
    const h = base.h / cam.z;
    return { x: cam.cx - w / 2, y: cam.cy - h / 2, w, h };
}

/** 以 (px, py) 為中心縮放（滑鼠滾輪、按鈕）：那一點在畫面上的位置不動 */
export function zoomAt(cam: Camera, factor: number, px: number, py: number, base: Box): Camera {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.z * factor));
    const r = cam.z / z;
    return clampCamera({ z, cx: px - (px - cam.cx) * r, cy: py - (py - cam.cy) * r }, base);
}

/** 螢幕上的一點對到 viewBox 的哪裡（rect 是 SVG 在螢幕上的位置和大小） */
export function clientToView(cam: Camera, base: Box, rect: { left: number; top: number; width: number; height: number }, x: number, y: number): [number, number] {
    const vb = viewBoxOf(cam, base);
    return [vb.x + ((x - rect.left) / rect.width) * vb.w, vb.y + ((y - rect.top) / rect.height) * vb.h];
}

/**
 * 兩指縮放＋拖動：開始時兩指中點底下的那一點，要一直跟著現在的兩指中點；倍數照兩指距離變化。
 * 一指拖動畫面也用這個（scale = 1）。
 */
export function gestureCamera(
    start: Camera,
    base: Box,
    rect: { left: number; top: number; width: number; height: number },
    startMid: [number, number],
    mid: [number, number],
    scale: number,
): Camera {
    const [px, py] = clientToView(start, base, rect, startMid[0], startMid[1]);
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, start.z * scale));
    const w = base.w / z;
    const h = base.h / z;
    // 讓 (px, py) 出現在螢幕的 mid
    const x = px - ((mid[0] - rect.left) / rect.width) * w;
    const y = py - ((mid[1] - rect.top) / rect.height) * h;
    return clampCamera({ z, cx: x + w / 2, cy: y + h / 2 }, base);
}
