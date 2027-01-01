// Composer layouts preserve the host's input and action nodes.
export const COMPOSER_LAYOUTS = Object.freeze([
    ['island', '灵动岛', '轻点展开，再点输入'],
    ['classic', '经典原版', '聊天、扩展、快捷各有入口'],
    ['unified', '一体三合一', '一个＋号，收进同一枚胶囊'],
    ['split', '分体三合一', '独立玻璃圆钮，留出呼吸间隙'],
]);
export const normalizeComposerLayout = value => COMPOSER_LAYOUTS.some(([key]) => key === value) ? value : 'split';
export function composerLayoutPicker() {
    const plus = x => '<path d="M'+(x-4)+' 27h8m-4-4v8"/>';
    const picture = key => {
        if (key === 'island') return '<svg viewBox="0 0 144 54" aria-hidden="true"><rect class="ilg-composer-preview-glass" x="30" y="14" width="84" height="26" rx="13"/><path d="M51 27h42M21 23l-4 4 4 4M123 23l4 4-4 4" stroke="currentColor" fill="none"/></svg>';
        const pill = key === 'split' ? '<rect x="36" y="14" width="105" height="26" rx="13"/><circle cx="16" cy="27" r="13"/>' : '<rect x="3" y="14" width="138" height="26" rx="13"/>';
        const marks = key === 'classic' ? plus(15)+'<path d="m28 31 7-8m-8-1 3 1m4 6 3 1"/><circle cx="46" cy="27" r="2"/><circle cx="52" cy="27" r="2"/><path d="M64 27h35"/>' : plus(key === 'split' ? 16 : 18)+'<path d="M'+(key === 'split' ? 48 : 35)+' 27h54"/>';
        return '<svg viewBox="0 0 144 54" aria-hidden="true" fill="none"><g class="ilg-composer-preview-glass">'+pill+'</g><g stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+marks+'<circle class="ilg-composer-preview-send" cx="125" cy="27" r="8"/><path class="ilg-composer-preview-send-arrow" d="m121 29 4-4 4 4m-4-4v8"/></g></svg>';
    };
    return '<fieldset class="ilg-composer-choice"><legend class="ilg-sr-only">输入框样式</legend>'+COMPOSER_LAYOUTS.map(([key,label,detail]) => '<label><input type="radio" name="ilg-composer-layout" value="'+key+'"><span>'+picture(key)+'<strong>'+label+'</strong><small>'+detail+'</small></span></label>').join('')+'</fieldset>';
}
// The first tap targets the collapsed shell. Leave subsequent edits to the
// native textarea so its selection, IME and keyboard behavior stay intact.
let islandHost;
let islandEvents;
function bindIsland(host) {
    if (host === islandHost) return;
    islandEvents?.abort();
    islandHost?.removeAttribute('data-ilg-expanded');
    islandHost = host;
    if (!host) return;
    const doc = host.ownerDocument;
    islandEvents = new AbortController();
    const signal = islandEvents.signal;
    const clear = () => host.removeAttribute('data-ilg-expanded');
    host.addEventListener('click', event => {
        if (event.target !== host || !getComputedStyle(host).getPropertyValue('--ilg-collapsed').trim()) return;
        host.setAttribute('data-ilg-expanded', '');
    }, {signal});
    host.addEventListener('focusin', clear, {signal});
    doc.addEventListener('pointerdown', event => {
        if (!host.contains(event.target)) clear();
        // An action tap blurs the empty textarea before click. Keep the
        // launcher in place until its native click has opened the sheet.
        else if (doc.activeElement?.id === 'send_textarea' && event.target.closest?.('#leftSendForm,#rightSendForm')) {
            host.setAttribute('data-ilg-expanded', '');
        }
    }, {capture:true, signal});
    doc.addEventListener('keydown', event => {
        if (event.key === 'Escape') clear();
    }, {signal});
}

export function syncComposerLayout({root, enabled, layout, release}) {
    const mode = normalizeComposerLayout(layout), host = root.ownerDocument.getElementById('nonQRFormItems');
    root.classList.toggle('ilg-composer-split', enabled && mode === 'split');
    root.classList.toggle('ilg-composer-unified', enabled && (mode === 'unified' || mode === 'island'));
    if (enabled) root.dataset.ilgComposerLayout = mode; else delete root.dataset.ilgComposerLayout;
    bindIsland(enabled && mode === 'island' ? host : null);
    if (!host) return;
    if (enabled && mode === 'split') {
        release(host);
        for (const [id,kind] of [['ilg-composer-plus-glass','plus'],['ilg-composer-input-glass','input']]) {
            if (root.ownerDocument.getElementById(id)) continue;
            const plane = root.ownerDocument.createElement('div');
            plane.id = id; plane.className = 'ilg-composer-glass ilg-composer-'+kind+'-glass';
            plane.setAttribute('aria-hidden','true'); host.prepend(plane);
        }
    } else for (const plane of host.querySelectorAll(':scope > .ilg-composer-glass')) { release(plane); plane.remove(); }
}
