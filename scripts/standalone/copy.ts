import { t } from '../../src/client/lib/i18n.js';

/** Demo-specific translations stay outside the published browser bundle. */
const catalog = {
    title: { zh: '海报档案', en: 'Poster archive' },
    preview: { zh: '预览提示词', en: 'Preview prompt' },
    hint: { zh: '按住 {key} 点击元素，写下修改想法', en: 'Hold {key} and click an element to describe a change' },
    fileHint: { zh: '本地 HTML · 按住 {key} 点击元素，选择 Agent', en: 'Local HTML · {key}-click to choose an agent' },
    touch: { zh: '轻点右下角选取元素', en: 'Tap the floating button to pick' },
    all: { zh: '全部作品', en: 'All prints' },
    saved: { zh: '已收藏', en: 'Favorites' },
    save: { zh: '收藏', en: 'Save' },
    remove: { zh: '取消收藏', en: 'Unsave' },
    reverse: { zh: '反向排列', en: 'Reverse order' },
    empty: { zh: '还没有收藏，点作品旁的爱心试试。', en: 'Tap the heart next to a print to save it.' },
    view: { zh: '放大', en: 'Enlarge' },
    close: { zh: '关闭', en: 'Close' },
    again: { zh: '继续选取', en: 'Pick again' },
    only: { zh: '仅在本页预览，未发送给 AI。', en: 'Local preview only. Nothing was sent to an AI.' },
    sunset: { zh: '日落航线', en: 'Sunset Route' },
    tide: { zh: '蓝色潮汐', en: 'Blue Tide' },
    bloom: { zh: '野花', en: 'Wild Bloom' },
    rhythm: { zh: '节奏练习', en: 'Rhythm Study' },
    grove: { zh: '林间', en: 'In the Grove' },
    orbit: { zh: '引力场', en: 'Gravity' },
    loading: { zh: '正在加载作品…', en: 'Loading gallery…' },
    retry: { zh: '重新加载', en: 'Try again' },
    cdnFailure: { zh: 'Vue 加载失败，请检查网络或打开离线版 Forma.offline.html。', en: 'Could not load Vue. Check your connection or open Forma.offline.html.' },
    ready: { zh: '本地 HTML 预览', en: 'Local HTML preview' },
    failure: { zh: '无法加载本地示例，请检查 index.html。', en: 'Cannot load the local demo. Check index.html.' },
};

/**
 * Resolve labels once per preview process. The page and preview destination share the same copy.
 * @param key Platform modifier name. A missing value would leave the shortcut unclear.
 * @returns Localized strings for the trusted demo document and shell.
 */
export function demoCopy(key: string) {
    return Object.fromEntries(Object.keys(catalog).map(id => [id, t(id, { key }, catalog)]));
}
