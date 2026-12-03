/** 家庭資料下載的檔名，用台灣日期：questmon-家庭資料-2026-12-03.json */
export const exportFileName = (date = new Date()) =>
    `questmon-家庭資料-${date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' })}.json`;
