/** 後台共用的樣式 */
export const inputClass = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none';
export const buttonClass = 'rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50';
export const dangerButtonClass = 'rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50';
export const secondaryButtonClass = 'rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50';

export const formatDateTime = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) : '—';

export const formatMB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
