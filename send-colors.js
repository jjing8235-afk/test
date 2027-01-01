import { attachPalette } from './palette.js';
const designs = {
    folded:['折翼纸机','#ffffff','#18253c'], sky:['晴蓝纸机','#1977fa','#1063cf'],
    diagonal:['一体斜切','#d9e7ff','#23487a'], compass:['断环罗盘','#ffe0ad','#81441b'],
    mail:['线描信封','#ffffff','#192941'], rush:['连箭胶囊','#f6d8ee','#67345d'],
    plain:['实心上箭头','#ffffff','#142034'], letter:['发送胶囊','#ffffff','#18243a'],
    apricot:['杏橙方块','#ffb591','#973f1b'], rim:['薄边玻璃','#ffffff','#15263b'],
    soft:['柔光玻璃','#f4f5fa','#191c25'],
};
export const newStyles = Object.fromEntries(Object.entries(designs).map(([id,[name]])=>[id,name]));
const slots = {light:'白天', dark:'夜晚', custom:'自定义壁纸'};
const modes = {auto:'自动', light:'白色', dark:'黑色', custom:'自定义'};
const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
function palette(data,id) {
    const entry = data?.[id], [,night,day] = designs[id];
    const result = {mode:Object.hasOwn(modes,entry?.mode) ? entry.mode : 'auto',light:day,dark:night,custom:night};
    for (const k of Object.keys(slots)) if (hex(entry?.[k])) result[k] = entry[k];
    return result;
}
export function cleanColors(data) {
    const out = {};
    for (const id of Object.keys(designs)) if (data?.[id]) out[id]=palette(data,id);
    return out;
}
const up='M12 20V4M5 11l7-7 7 7',diag='M5 19 19 5M6 5h13v13';
const paths = {
    diagonal:'M3 12h17m-7-7 7 7-7 7',compass:diag,soft:diag,
    mail:'M3 8l9-5 9 5v12H3zM3 8l9 6 9-6M3 20l7-7m11 7-7-7',
    rush:'M0 12h.1M4 9l3 3-3 3m6-8 5 5-5 5m7-12 7 7-7 7',
    letter:'M21 3L3 10l7 4 4 7zM10 14L21 3',
};
const planes = {
    folded:'<g fill="currentColor" stroke="none"><path d="M1 10 22 2 9 13ZM10 14 22 2 18 22Z"/><path opacity=".6" d="M9 13 22 2 10 20Z"/></g>',
    sky:'<path fill="currentColor" stroke="none" d="M22 2 15 21 10 14 18 6 8 13 2 10Z"/>',
};
export function makeKey(id) {
    const key=document.createElement('span');
    key.className='nv-key';
    key.dataset.kind=id;
    key.setAttribute('aria-hidden','true');
    key.innerHTML='<svg viewBox="0 0 24 24">'+(planes[id]||'<path d="'+(paths[id]||up)+'"/>')+'</svg>'+(id==='letter'?'<span>发送</span>':'');
    return key;
}
function ink(color) {
    const rgb=color.slice(1).match(/../g).map(h=>parseInt(h,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.18?'#101b30':'#ffffff';
}
export function paintKey(key,settings,scene) {
    const id=key.dataset.kind, p=palette(settings.sendColors,id);
    const fixed = p.mode==='custom' ? p[scene] : p.mode==='light' ? '#ffffff' : p.mode==='dark' ? '#11141b' : null;
    for (const [tone,index] of [['light',1],['dark',2]]) {
        const color=fixed||designs[id][index];
        key.style.setProperty('--face-'+tone,color);
        key.style.setProperty('--ink-'+tone,!fixed && id==="sky" ? "#ffffff" : ink(color));
    }
}
export function createColors(element,settings,save) {
    const box=document.createElement('div');
    box.className='nv-colors';
    attachPalette(box);
    box.innerHTML='<div class="nv-modes">'+Object.entries(modes).map(([k,label])=>'<button type="button" data-mode="'+k+'">'+label+'</button>').join('')+'</div><div class="nv-wells">'+
        Object.entries(slots).map(([k,label])=>'<label>'+label+'<input aria-label="'+label+'" type="color" data-slot="'+k+'"></label>').join('')+'</div>';
    element.querySelector('.nv-tints').after(box);
    function update() {
        const id=settings.sendStyle;
        const active=Object.hasOwn(designs,id);
        box.hidden=!active;
        element.querySelector('.nv-tints').hidden=active;
        for (const key of element.querySelectorAll('.nv-key')) paintKey(key,settings,document.documentElement.dataset.nvScene||'custom');
        if (!active) return '';
        const p=palette(settings.sendColors,id);
        for (const btn of box.querySelectorAll('button')) btn.setAttribute('aria-pressed',String(btn.dataset.mode===p.mode));
        box.querySelector('.nv-wells').hidden=p.mode!=='custom';
        for (const input of box.querySelectorAll('input')) input.value=p[input.dataset.slot];
        return p.mode==='auto'?'随输入框明暗自动配色。':'配色只应用于当前款式。';
    }
    function change(k,v) {
        const id=settings.sendStyle;
        settings.sendColors={...cleanColors(settings.sendColors),[id]:{...palette(settings.sendColors,id),[k]:v}};
        save();
    }
    box.addEventListener('click',ev=>{
        ev.stopPropagation();
        const mode=ev.target.closest('button')?.dataset.mode;
        if (mode) { change('mode',mode); element.querySelector('.nv-send-note').textContent=update(); }
    });
    box.addEventListener('input',ev=>{
        if (hex(ev.target.value)) {change(ev.target.dataset.slot,ev.target.value);update();}
    });
    return update;
}
