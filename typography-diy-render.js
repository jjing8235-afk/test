import { DIY_LETTER_FIELDS, diyFontFamily } from './typography-diy-model.js';

const ordinary = '.mes:not(.smallSysMes):not([is_system="true"],[data-nvwa-style="author"]) > .mes_block';
const system = ':is(.mes.smallSysMes,.mes[is_system="true"]):not([data-nvwa-style="author"])';
const messageText = '> .mes_text:not([style],[data-nvwa-style="author"])';
const liveStatus = '#typing_indicator_container > :is(.typing_indicator,span,p,[role="status"]), #toast-container :is(.toast-message,.toast-title)';
export const DIY_TARGETS = {
    body: '#chat > ' + ordinary + ' ' + messageText + ' > .ilg-type-prose',
    character: '#chat > ' + ordinary.replace(' > .mes_block', ':not([is_user="true"]) > .mes_block') + ' > .ch_name .name_text',
    user: '#chat > ' + ordinary.replace(' > .mes_block', '[is_user="true"] > .mes_block') + ' > .ch_name .name_text',
    time: '#chat > ' + ordinary + ' > .ch_name .timestamp',
    system: '#chat > ' + system + ' :is(.mes_text:not([style]):not(:has(*)),.mes_text:not([style]) > .ilg-type-prose)',
    input: '#send_textarea',
    status: ':is(#chat > .mes > .mes_block > .mes_reasoning_details .mes_reasoning_header_title, ' + liveStatus + ')',
};

const svgNS = 'http://www.w3.org/2000/svg';
const glyphSelector = '[data-ilg-diy-glyph]';
const protectedText = 'a,code,pre,kbd,samp,button,input,textarea,select,svg,math,iframe,[id],[style],[contenteditable],[data-nvwa-style]';
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', {granularity: 'grapheme'}) : null;
const lengthLimit = 112;
const rowLimit = 36;
const fmt = n => Math.round(n * 1000) / 1000;
const activeLetters = style => style?.enabled && DIY_LETTER_FIELDS.some(key => style[key]);
export const supportsDIYFilter = () => typeof SVGFECompositeElement !== 'undefined' && CSS.supports('filter', 'url("#ilg-diy-filter")');

function svgNode(doc, name, attrs, ...children) {
    const element = doc.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    element.append(...children);
    return element;
}

function textFilter(doc, id, {inner = 0, grain = 0}) {
    const filter = svgNode(doc, 'filter', {id, x: '-25%', y: '-60%', width: '150%', height: '220%', 'color-interpolation-filters': 'sRGB'});
    let source = 'SourceGraphic';
    const add = (tag, attrs) => filter.append(svgNode(doc, tag, attrs));
    if (inner) {
        const distance = fmt(.45 + inner / 25);
        add('feGaussianBlur', {in: 'SourceAlpha', stdDeviation: fmt(distance / 1.5), result: 'blurred'});
        add('feOffset', {in: 'blurred', dx: fmt(distance * .6), dy: distance, result: 'shifted'});
        add('feComposite', {in: 'SourceAlpha', in2: 'shifted', operator: 'out', result: 'innerAlpha'});
        add('feFlood', {'flood-color': '#101820', 'flood-opacity': fmt(.18 + inner / 135), result: 'dark'});
        add('feComposite', {in: 'dark', in2: 'innerAlpha', operator: 'in', result: 'inner'});
        add('feComposite', {in: 'inner', in2: source, operator: 'over', result: 'shaded'});
        source = 'shaded';
    }
    if (grain) {
        add('feTurbulence', {type: 'fractalNoise', baseFrequency: '.78', numOctaves: '2', seed: '32', result: 'noise'});
        add('feColorMatrix', {in: 'noise', type: 'matrix', values: '0 0 0 0 .12  0 0 0 0 .12  0 0 0 0 .12  0 0 0 ' + fmt(grain / 88) + ' -.12', result: 'dust'});
        add('feComposite', {in: 'dust', in2: 'SourceAlpha', operator: 'in', result: 'inkDust'});
        add('feBlend', {in: 'inkDust', in2: source, mode: 'multiply'});
    }
    return filter;
}

function shadows(style, light, shade) {
    const result = [];
    if (style.glow) result.push('0 0 ' + fmt(.035 + style.glow / 270) + 'em ' + light, '0 0 ' + fmt(style.glow / 155) + 'em ' + light);
    if (style.relief) {
        const y = fmt(.012 + style.relief / 1500);
        result.push('0 -' + y + 'em ' + light, '0 ' + y + 'em ' + shade);
    }
    if (style.outline === 'double') {
        const d = fmt(.019 + (style.edge ?? 28) / 1080);
        for (const [x, y] of [[1,0],[-1,0],[0,1],[0,-1],[.71,.71],[.71,-.71],[-.71,.71],[-.71,-.71]]) {
            result.push(fmt(x*d) + 'em ' + fmt(y*d) + 'em .008em ' + shade);
        }
    }
    for (const [amount, count, limit, x] of [[style.depth, 3, 700, .48], [style.long, 8, 250, .76]]) {
        if (!amount) continue;
        for (let i = 1; i <= count; i++) {
            const y = amount * i / (count * limit);
            result.push(fmt(y * x) + 'em ' + fmt(y) + 'em ' + shade);
        }
    }
    if (style.bleed) {
        const d = fmt(.014 + style.bleed / 950);
        const blur = fmt(.012 + style.bleed / 465);
        result.push(d + 'em 0 ' + blur + 'em ' + shade, '-' + d + 'em .02em ' + blur + 'em ' + shade);
    }
    return result.join(',');
}

function gradient(style, ink, light, shade) {
    if (style.fill === 'gradient') return 'linear-gradient(142deg,' + ink + ',' + light + ')';
    if (style.fill === 'multi') return 'linear-gradient(132deg,' + ink + ',' + light + ' 48%,' + shade + ')';
    if (style.fill === 'metal') return 'linear-gradient(170deg,' + shade + ',' + light + ' 28%,' + ink + ' 46%,' + shade + ' 50%,' + light + ' 62%,' + ink + ' 82%,' + shade + ')';
    return '';
}

export function diyPresentation(style, fonts, {nativeInput = false, filterId = '', allowFilter = false} = {}) {
    if (!style?.enabled) return {css: '', filter: false};
    const props = [];
    const write = (key, value) => props.push(key + ':' + value + '!important');
    const variable = (key, value) => props.push('--ilg-diy-' + key + ':' + value);
    const face = diyFontFamily(style.face, fonts);
    if (face) { variable('face', face); write('font-family', 'var(--ilg-diy-face)'); }
    for (const [field, property, scale, unit] of [['weight','font-weight',1,''], ['tracking','letter-spacing',100,'em'], ['leading','line-height',100,'']]) {
        if (style[field] === undefined) continue;
        variable(field, (style[field] / scale) + unit);
        write(property, 'var(--ilg-diy-' + field + ')');
    }
    const ink = style.ink ?? '#927146', light = style.light ?? '#f2d496', shade = style.shade ?? '#4a3027';
    const width = (style.width ?? 100) / 100, height = (style.height ?? 100) / 100;
    if (nativeInput && width !== 1) write('font-stretch', width * 100 + '%');
    if (!nativeInput && (width !== 1 || height !== 1 || style.lean || style.rotation)) {
        variable('transform', 'rotate(' + (style.rotation ?? 0) + 'deg) skewX(' + (style.lean ?? 0) + 'deg) scale(' + width + ',' + height + ')');
        write('transform', 'var(--ilg-diy-transform)');
        write('transform-origin', 'left center');
    }
    let paint = style.ink ?? 'currentColor';
    if (style.opacity !== undefined) {
        if (nativeInput && style.opacity !== 100) paint = 'color-mix(in srgb,' + paint + ' ' + style.opacity + '%,transparent)';
        else write('opacity', style.opacity / 100);
    }
    const fill = gradient(style, ink, light, shade);
    if (nativeInput && fill && !style.ink) paint = ink;
    const hollow = !nativeInput ? style.hollow ?? 0 : 0;
    // Tune the alpha of the gradient separately so the two outlines stay visible.
    if (!nativeInput && fill && hollow < 100) {
        const stop = c => hollow ? 'color-mix(in srgb,' + c + ' ' + (100-hollow) + '%,transparent)' : c;
        variable('fill', gradient(style, stop(ink), stop(light), stop(shade)));
        write('background-image', 'var(--ilg-diy-fill)');
        write('-webkit-background-clip', 'text');
        write('background-clip', 'text');
        write('-webkit-text-fill-color', 'transparent');
        variable('text-fill', 'transparent');
    } else if (hollow || style.ink || nativeInput && (fill || style.opacity !== undefined)) {
        if (hollow) paint = 'color-mix(in srgb,' + paint + ' ' + (100 - hollow) + '%,transparent)';
        variable('ink', paint);
        write('color', 'var(--ilg-diy-ink)');
        if (hollow) {
            write('-webkit-text-fill-color', 'var(--ilg-diy-ink)');
            variable('text-fill', 'var(--ilg-diy-ink)');
        }
    }
    if (hollow || style.outline && style.outline !== 'none') {
        variable('edge', fmt(.012 + (style.edge ?? 28) / 1850) + 'em ' + (style.light ?? 'currentColor'));
        write('-webkit-text-stroke', 'var(--ilg-diy-edge)');
        write('paint-order', 'stroke fill');
    }
    const shadow = shadows(style, light, shade);
    if (shadow) { variable('shadow', shadow); write('text-shadow', 'var(--ilg-diy-shadow)'); }
    const filter = !nativeInput && allowFilter && Boolean(style.inner || style.grain);
    if (!nativeInput && (filter || style.softness)) {
        write('filter', [filter ? 'url("#' + filterId + '")' : '', style.softness ? 'blur(' + fmt(style.softness / 31) + 'px)' : ''].filter(Boolean).join(' '));
    }
    if (!nativeInput && activeLetters(style)) {
        for (const key of DIY_LETTER_FIELDS) if (style[key]) variable(key, style[key] / 100);
    }
    return {css: props.join(';'), filter};
}

const noise = index => fmt((Math.sin(index * 53.372 + 2.41) * 17431.438) % 1);
function decorateText(container, budget = lengthLimit) {
    const doc = container.ownerDocument;
    const walker = doc.createTreeWalker(container, 4);
    const nodes = [];
    let total = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const blocked = node.parentElement.closest(protectedText + ',' + glyphSelector);
        if (blocked && blocked !== container && container.contains(blocked)) continue;
        if (!node.data.trim()) continue;
        const parts = Array.from(segmenter.segment(node.data), item => item.segment);
        total += parts.length;
        if (total > budget || total > lengthLimit) return 0;
        nodes.push([node, parts]);
    }
    if (!total) return 0;
    let index = 0;
    for (const [node, parts] of nodes) {
        const run = doc.createElement('span');
        run.dataset.ilgDiyRun = '';
        for (const character of parts) {
            const position = (index + .5) / total - .5;
            index++;
            if (/^\s+$/u.test(character)) {
                run.append(character);
                continue;
            }
            const span = doc.createElement('span');
            // A generated highlight carries the transforms; inline source text
            // keeps CJK line breaking, selection, and cross-glyph browser search.
            span.dataset.ilgDiyGlyph = character;
            span.style.cssText = [
                '--ilg-diy-sin:' + fmt(Math.sin(index * .68)),
                '--ilg-diy-curve:' + fmt(position ** 2 * 3.8 - .29),
                '--ilg-diy-slope:' + fmt(position * 2),
                '--ilg-diy-noise-a:' + noise(index),
                '--ilg-diy-noise-b:' + noise(index + 81),
            ].join(';');
            span.textContent = character;
            run.append(span);
        }
        node.replaceWith(run);
    }
    return total;
}

function unwrap(container) {
    const runs = [...container.querySelectorAll('[data-ilg-diy-run]')];
    if (!runs.length) return;
    for (const run of runs) run.replaceWith(run.textContent);
}

export function renderDIYPreview(container, style, fonts, id, previous, nativeInput = false) {
    const canFilter = supportsDIYFilter();
    const paint = diyPresentation(style, fonts, {filterId: id, allowFilter: canFilter, nativeInput});
    const {css, filter} = paint;
    const signature = css + '|' + (filter ? `${style.inner ?? 0}/${style.grain ?? 0}` : '');
    if (signature !== previous) {
        container.style.cssText = css;
        const defs = container.parentElement.querySelector('defs');
        defs.replaceChildren(...(filter ? [textFilter(container.ownerDocument, id, style)] : []));
    }
    const needLetters = !nativeInput && segmenter && activeLetters(style);
    const hasLetters = Boolean(container.querySelector(glyphSelector));
    if (needLetters && !hasLetters) decorateText(container);
    else if (!needLetters && hasLetters) unwrap(container);
    return signature;
}

export function createDIYRenderer(root, chat, fonts) {
    const doc = root.ownerDocument;
    const sheet = doc.createElement('style');
    sheet.id = 'ilg-diy-chat-rules';
    doc.head.append(sheet);
    const defs = svgNode(doc, 'defs', {});
    const svg = svgNode(doc, 'svg', {class: 'ilg-diy-definitions', 'aria-hidden': 'true', width: '0', height: '0'}, defs);
    doc.body.append(svg);
    let active = {}, identity = '', lettersKey = '', pendingFrame = 0, watching = false;
    const decorated = new Set(), nearby = new Set(), pending = new Set(), observed = new Set();
    const queue = element => {
        if (!element?.matches('.mes') || pending.has(element)) return;
        pending.add(element);
        if (!pendingFrame) pendingFrame = requestAnimationFrame(flush);
    };
    const visibility = new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
            if (isIntersecting) { nearby.add(target); queue(target); }
            else nearby.delete(target);
        }
    }, {root: chat, rootMargin: '180px 0px'});
    const observeRow = row => {
        if (!observed.has(row)) { observed.add(row); visibility.observe(row); }
    };
    const edits = new MutationObserver(records => {
        for (const record of records) {
            const element = record.target.nodeType === 1 ? record.target : record.target.parentElement;
            const row = element?.closest('.mes');
            if (row && doc.body.dataset.generating === 'true') continue;
            if (row && nearby.has(row)) queue(row);
            for (const node of record.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.matches('.mes')) observeRow(node);
                else if (!row) node.querySelectorAll('.mes').forEach(observeRow);
            }
            for (const node of record.removedNodes) {
                if (node.nodeType !== 1 || row) continue;
                const cleanup = old => {
                    if (old.isConnected) return;
                    visibility.unobserve(old); nearby.delete(old); decorated.delete(old); observed.delete(old);
                };
                if (node.matches('.mes')) cleanup(node);
                node.querySelectorAll('.mes').forEach(cleanup);
            }
        }
    });
    const activity = new MutationObserver(() => {
        if (doc.body.dataset.generating !== 'true') nearby.forEach(queue);
    });
    let statusFrame = 0;
    const statusEdits = new MutationObserver(() => {
        if (!statusFrame) statusFrame = requestAnimationFrame(wrapStatus);
    });
    const statusMount = new MutationObserver(() => connectStatus());
    const statusContainers = new Set();
    function wrapStatus() {
        statusFrame = 0;
        const selection = doc.getSelection();
        for (const el of doc.querySelectorAll(liveStatus)) {
            if (!el.querySelector(glyphSelector) && (selection?.isCollapsed || !selection?.containsNode(el, true))) decorateText(el);
        }
        statusEdits.takeRecords();
    }
    function connectStatus() {
        statusEdits.disconnect();
        statusContainers.clear();
        for (const id of ['typing_indicator_container','toast-container']) {
            const node = doc.getElementById(id);
            if (node) {
                statusContainers.add(node);
                statusEdits.observe(node,{subtree:true,childList:true,characterData:true});
            }
        }
        wrapStatus();
    }
    function flush() {
        pendingFrame = 0;
        if (doc.body.dataset.generating === 'true') { pending.clear(); return; }
        const selection = doc.getSelection();
        for (const row of [...pending].slice(0, 2)) {
            pending.delete(row);
            if (!row.isConnected || !nearby.has(row) || !selection?.isCollapsed && selection?.containsNode(row, true)) continue;
            let budget = 320 - row.querySelectorAll(glyphSelector).length;
            for (const [region, style] of Object.entries(active)) {
                if (!activeLetters(style) || !['body','character','user','time','system','status'].includes(region)) continue;
                for (const element of row.querySelectorAll(DIY_TARGETS[region])) {
                    if (budget <= 0) break;
                    if (element.querySelector(glyphSelector) || element.closest('[contenteditable="true"]')) continue;
                    if (element.matches('ul,ol')) {
                        for (const item of element.querySelectorAll(':scope > li:not(:has(ul,ol,code,pre,table,[style],[class]))')) {
                            if (budget <= 0) break;
                            budget -= decorateText(item, budget);
                        }
                    } else budget -= decorateText(element, budget);
                }
            }
            if (row.querySelector(glyphSelector)) decorated.add(row);
        }
        if (decorated.size > rowLimit) for (const row of decorated) {
            if (nearby.has(row) || !selection?.isCollapsed && selection?.containsNode(row, true)) continue;
            unwrap(row); decorated.delete(row);
            if (decorated.size <= rowLimit) break;
        }
        edits.takeRecords();
        if (pending.size) pendingFrame = requestAnimationFrame(flush);
    }
    function sync(config) {
        active = config ?? {};
        const useSVG = supportsDIYFilter();
        const filters = [], rules = [];
        for (const [region, style] of Object.entries(active)) {
            const id = 'ilg-diy-filter-' + region;
            const input = region === 'input';
            const {css, filter} = diyPresentation(style, fonts, {nativeInput: input, allowFilter: useSVG, filterId: id});
            if (css) rules.push('html.ilg body ' + DIY_TARGETS[region] + '{' + css + '}');
            if (style.enabled && ['body','system'].includes(region) && style.width > 100) {
                rules.push('html.ilg body ' + DIY_TARGETS[region] + '{max-inline-size:min(var(--ilg-type-measure,100%),' + fmt(10000/style.width) + '%)!important}');
            }
            if (style.enabled && !input && (style.fill && style.fill!=='solid' || style.hollow)) {
                rules.push('html.ilg body ' + DIY_TARGETS[region] + '::selection{-webkit-text-fill-color:HighlightText;color:HighlightText;background:Highlight}');
            }
            if (!input && style.enabled && (style.rotation || style.width && style.width !== 100 || style.height && style.height !== 100 || style.lean)
                && ['character', 'user', 'time', 'status'].includes(region)) rules.push('html.ilg body ' + DIY_TARGETS[region] + '{display:inline-block}');
            if (filter) filters.push([region, id, style.inner ?? 0, style.grain ?? 0]);
        }
        const next = JSON.stringify([rules, filters]);
        if (next !== identity) {
            identity = next;
            sheet.textContent = rules.join('\n');
            defs.replaceChildren(...filters.map(([, id, inner, grain]) => textFilter(doc, id, {inner, grain})));
        }
        const modes = Object.keys(active).filter(region => region !== 'input' && activeLetters(active[region])).sort().join('|');
        const layout = JSON.stringify(Object.entries(active).filter(([region, style])=>region!=='input' && style.enabled).map(([region, style])=>
            [region,diyFontFamily(style.face, fonts),style.weight,style.tracking,style.leading,style.width,style.height]));
        const layoutKey = layout === '[]' ? '' : layout + modes;
        if ((root.dataset.ilgDiyLayout ?? '') !== layoutKey) {
            if (layoutKey) root.dataset.ilgDiyLayout = layoutKey;
            else root.removeAttribute('data-ilg-diy-layout');
        }
        if (modes === lettersKey) return;
        if (activeLetters(active.status) && segmenter) {
            statusMount.observe(doc.body,{childList:true});
            connectStatus();
        } else if (lettersKey.split('|').includes('status')) {
            statusMount.disconnect(); statusEdits.disconnect();
            if (statusFrame) cancelAnimationFrame(statusFrame);
            statusFrame = 0;
            for (const node of statusContainers) unwrap(node);
            statusContainers.clear();
        }
        lettersKey = modes;
        for (const row of decorated) unwrap(row);
        decorated.clear();
        edits.takeRecords();
        if (modes && segmenter) {
            if (!watching) {
                watching = true;
                edits.observe(chat, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class']});
                activity.observe(doc.body, {attributes: true, attributeFilter: ['data-generating']});
                chat.querySelectorAll(':scope > .mes').forEach(observeRow);
            }
            nearby.forEach(queue);
        } else if (watching) {
            watching = false;
            edits.disconnect(); activity.disconnect(); visibility.disconnect();
            nearby.clear(); pending.clear(); observed.clear();
            if (pendingFrame) cancelAnimationFrame(pendingFrame);
            pendingFrame = 0;
        }
    }
    return {sync};
}
