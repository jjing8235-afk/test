import { validFontFile } from './typography-fonts.js';

export const DIY_REGIONS = {
    body: '聊天正文',
    character: '角色名称',
    user: '用户名称',
    time: '消息时间',
    system: '系统提示',
    input: '输入框',
    status: '提示与状态',
};

export const DIY_FACES = {
    sans: ['思源黑体', '"Noto Sans SC Variable", "PingFang SC", "Microsoft YaHei"'],
    serif: ['思源宋体', '"NVWA Noto Serif SC", "Songti SC", SimSun'],
    brush: ['马善政楷书', '"NVWA Ma Shan Zheng", "Kaiti SC", KaiTi'],
    pen: ['龙藏手写体', '"NVWA Long Cang", "Kaiti SC", KaiTi'],
    mono: ['系统等宽', 'ui-monospace, Consolas, "Noto Sans SC Variable"'],
};

const range = (label, min, max, idle, unit = '%', step = 1) => ({label, min, max, idle, unit, step});
const select = (label, choices, idle) => ({label, choices, idle});
const color = (label, idle) => ({label, color: true, idle});

export const DIY_GROUPS = {
    basics: ['字形与间距', {
        weight: range('字重', 100, 900, 400, '', 50),
        width: range('字身宽度', 60, 140, 100),
        height: range('字身高度', 65, 140, 100),
        tracking: range('字距', -12, 35, 0, '% em'),
        leading: range('行距', 95, 300, 170, '%'),
        lean: range('倾斜', -28, 28, 0, '°'),
        rotation: range('整体旋转', -24, 24, 0, '°'),
        opacity: range('文字透明度', 0, 100, 100),
    }],
    visual: ['字面与轮廓', {
        outline: select('描边', {none: '无描边', single: '单层描边', double: '双层描边'}, 'none'),
        edge: range('描边厚度', 1, 100, 28),
        glow: range('外发光', 0, 100, 0),
        inner: range('内阴影', 0, 100, 0),
        depth: range('立体阴影', 0, 100, 0),
        long: range('长阴影', 0, 100, 0),
        fill: select('字面填充', {solid: '实色', gradient: '双色渐变', multi: '多色渐变', metal: '金属质感'}, 'solid'),
        ink: color('起点色', '#927146'),
        light: color('亮部色', '#f2d496'),
        shade: color('收尾与暗边', '#4a3027'),
        relief: range('浮雕', 0, 100, 0),
        hollow: range('镂空', 0, 100, 0),
        softness: range('模糊柔化', 0, 100, 0),
        grain: range('颗粒与做旧', 0, 100, 0),
    }],
    creative: ['逐字变形', {
        wave: range('波浪', 0, 100, 0),
        offset: range('字符错位', 0, 100, 0),
        jitter: range('轻微随机旋转', 0, 100, 0),
        heights: range('字符高度变化', 0, 100, 0),
        arc: range('弧形排布', -100, 100, 0),
        bleed: range('墨迹扩散', 0, 100, 0),
        hand: range('手写视觉模拟', 0, 100, 0),
    }],
};

export const DIY_FIELDS = Object.assign({}, ...Object.values(DIY_GROUPS).map(([, fields]) => fields));
export const DIY_LETTER_FIELDS = ['wave', 'offset', 'jitter', 'heights', 'arc', 'hand'];

export const DIY_PRESETS = [
    ['优雅宋韵', 'serif', {weight: 500, tracking: 8, leading: 188}],
    ['毛笔书法', 'brush', {weight: 400, tracking: 10, ink: '#925045', bleed: 27}],
    ['钢笔手写', 'pen', {tracking: 6, lean: 5, ink: '#326391', hand: 19}],
    ['极简细体', 'sans', {weight: 300, tracking: 9}],
    ['复古印刷', 'serif', {weight: 700, outline: 'single', edge: 16, ink: '#8f413d', shade: '#542f34', grain: 45}],
    ['金属浮雕', 'sans', {weight: 800, fill: 'metal', outline: 'double', edge: 27, depth: 25, inner: 30, relief: 60}],
    ['赛博霓虹', 'sans', {weight: 700, fill: 'multi', ink: '#5472ba', light: '#a9f9fa', shade: '#9861ad', glow: 54, outline: 'single', edge: 12}],
    ['优雅衬线', 'serif', {weight: 550, tracking: 4, lean: 5, leading: 184}],
    ['现代几何', 'sans', {weight: 700, width: 89, height: 113, tracking: 3}],
    ['复古做旧', 'brush', {weight: 400, ink: '#886044', shade: '#604130', grain: 71, offset: 16, bleed: 21}],
];

const plain = value => value && typeof value === 'object' && !Array.isArray(value);
const system = /^[\p{L}\p{M}\p{N} ._-]{1,64}$/u;
export const validDIYName = value => typeof value === 'string' && value.length <= 36
    && value.length > 0 && value === value.trim() && !/\p{C}/u.test(value);

export function normalizeDIYConfig(value) {
    if (!plain(value)) return null;
    const config = {};
    for (const [region, values] of Object.entries(value)) {
        if (!Object.hasOwn(DIY_REGIONS, region) || !plain(values) || typeof values.enabled !== 'boolean') return null;
        const style = {enabled: values.enabled};
        for (const [key, setting] of Object.entries(values)) {
            if (key === 'enabled') continue;
            if (key === 'face') {
                if (typeof setting !== 'string' || !(Object.hasOwn(DIY_FACES, setting)
                    || setting.startsWith('system:') && system.test(setting.slice(7))
                    || setting.startsWith('file:') && validFontFile(setting.slice(5)))) return null;
                style.face = setting;
                continue;
            }
            const field = Object.hasOwn(DIY_FIELDS, key) && DIY_FIELDS[key];
            if (!field) return null;
            if (field.choices ? typeof setting !== 'string' || !Object.hasOwn(field.choices, setting)
                : field.color ? typeof setting !== 'string' || !/^#[\da-f]{6}$/i.test(setting)
                    : typeof setting !== 'number' || !Number.isFinite(setting) || setting < field.min || setting > field.max) return null;
            style[key] = field.color ? setting.toLowerCase() : setting;
        }
        config[region] = style;
    }
    return config;
}

export const DIY_PROFILE_LIMIT = 24;
export const normalizeDIYProfiles = value => Array.isArray(value) ? value.slice(0, DIY_PROFILE_LIMIT).flatMap(entry => {
    const config = entry && validDIYName(entry.name) && normalizeDIYConfig(entry.config);
    return config ? [{name: entry.name, config}] : [];
}) : [];

export function diyFontNames(config) {
    return Object.values(config ?? {}).flatMap(style => style.enabled && style.face?.startsWith('file:') ? [style.face.slice(5)] : []);
}

export function diyFontFamily(face, fonts) {
    if (!face) return '';
    let family = '';
    if (Object.hasOwn(DIY_FACES, face)) family = DIY_FACES[face][1];
    else if (face.startsWith('system:')) family = '"' + face.slice(7) + '"';
    else if (face.startsWith('file:') && fonts.loaded(face.slice(5))) family = '"' + fonts.familyOf(face.slice(5)) + '"';
    return family ? family + ', "Noto Sans SC Variable", "PingFang SC", "Microsoft YaHei", sans-serif' : '';
}
