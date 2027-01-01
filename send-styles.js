const styles = {
    moon:'月白珠光', pearl:'珠光玻璃', eclipse:'月蚀',
    drop:'水滴凝聚', ice:'冰晶棱镜', silver:'液态水银',
    orbit:'星环', glow:'浮光', split:'液态分离',
    classic:'经典黑白', legacy:'旧版月白',
};
const tones = { auto:'自动', light:'白色', dark:'黑色' };
export const sendOptions = { sendStyle:Object.keys(styles), sendTone:Object.keys(tones) };

// The settings swatches and the two native actions share the same optical layers.
function sendOrb(style) {
    const orb = document.createElement('span');
    orb.className = 'nv-orb';
    orb.dataset.finish = style;
    orb.setAttribute('aria-hidden', 'true');
    orb.innerHTML = '<span class="nv-face"></span><span class="nv-extra"></span><span class="nv-shine"></span><span class="nv-flash"></span>';
    return orb;
}

export function syncSendStyle(root, settings) {
    if (!sendOptions.sendStyle.includes(settings.sendStyle)) settings.sendStyle = 'legacy';
    if (!sendOptions.sendTone.includes(settings.sendTone)) settings.sendTone = 'auto';
    const finish = settings.enabled && !['legacy','classic'].includes(settings.sendStyle) ? settings.sendStyle : null;
    for (const action of root.querySelectorAll('#rightSendForm > :is(#send_but,#mes_stop)')) {
        const orb = action.querySelector(':scope > .nv-orb');
        if (!finish) orb?.remove();
        else if (!orb) action.append(sendOrb(finish));
        else if (orb.dataset.finish !== finish) orb.dataset.finish = finish;
    }
    if (settings.enabled && settings.sendStyle !== 'legacy') {
        root.dataset.nvSend = settings.sendStyle;
        root.dataset.nvTint = settings.sendTone;
    } else {
        delete root.dataset.nvSend;
        delete root.dataset.nvTint;
    }
}

export function createSendPicker(settings, save, dialog) {
    const element = document.createElement('div');
    element.className = 'nv-send-picker';
    const choices = (items, key) => Object.entries(items).map(([value, label]) =>
        '<button type="button" data-key="'+key+'" value="'+value+'">'+
        (key === 'sendStyle' ? '<span aria-hidden="true" class="nv-sample" data-nv-send="'+value+'"></span>' : '')+
        label+'</button>').join('');
    element.innerHTML =
        '<div class="nv-tints" role="group" aria-label="发送键配色">'+choices(tones,'sendTone')+'</div>'+
        '<div class="nv-materials" role="group" aria-label="发送键材质">'+choices(styles,'sendStyle')+
        '<button type="button" class="nv-play" aria-pressed="false">预览动效</button></div>'+
        '<div class="nv-send-note"></div>';
    for (const sample of element.querySelectorAll('.nv-sample')) {
        const style = sample.dataset.nvSend;
        if (style !== 'classic') sample.append(sendOrb(style === 'legacy' ? 'moon' : style));
    }
    const play = element.querySelector('.nv-play');
    const note = element.querySelector('.nv-send-note');
    function preview(active) {
        play.setAttribute('aria-pressed', String(active));
        play.textContent = active ? '停止预览' : '预览动效';
        element.classList.toggle('nv-playing', active);
    }
    function sync() {
        const legacy = settings.sendStyle === 'legacy';
        const action = document.querySelector('#rightSendForm > :is(#send_but,#mes_stop)[data-ilg-input-tone]');
        element.dataset.auto = action?.dataset.ilgInputTone || (document.documentElement.classList.contains('ilg-light') ? 'dark' : 'light');
        element.dataset.nvTint = settings.sendTone;
        for (const btn of element.querySelectorAll('[data-key]')) {
            const tone = btn.dataset.key === 'sendTone';
            btn.disabled = tone && legacy;
            btn.setAttribute('aria-pressed', String(!btn.disabled && settings[btn.dataset.key] === btn.value));
        }
        note.textContent = legacy ? '旧版月白沿用原配色。选择其他款式可切换黑白。' :
            settings.sendTone === 'auto' ? '自动随输入框背景明暗切换。预览不会发送消息。' : '仅改变发送键配色。预览不会发送消息。';
    }
    element.addEventListener('click', event => {
        const btn = event.target.closest('button');
        if (!btn || btn.disabled) return;
        if (btn === play) {
            preview(!element.classList.contains('nv-playing'));
            return;
        }
        settings[btn.dataset.key] = btn.value;
        save();
        sync();
    });
    dialog.addEventListener('close', () => preview(false));
    sync();
    return {element, sync};
}
