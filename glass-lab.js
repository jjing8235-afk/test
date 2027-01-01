import { getMaps, physicalFilter } from './glass2.js';
import { getWebMap } from './web-map-cache.js';
import { webPresetOf } from './web-presets.js';

const materials = [
    ['original','映卿','清透弧面'],
    ['liquid-web','漾卿','柔润折射'],
    ['blur','澄卿','轻盈磨砂'],
];

function optics(mode, s, w, h, radius) {
    if (mode === 'blur') return '<feGaussianBlur stdDeviation="7" edgeMode="duplicate"/>';
    if (mode === 'liquid-web') {
        const map = getWebMap(w,h,s.webPreset);
        const preset = webPresetOf(s.webPreset);
        return `<feImage href="${map.url}" width="${w}" height="${h}" result="map"/>
            <feGaussianBlur in="SourceGraphic" stdDeviation="${preset.blur}" edgeMode="duplicate" result="base"/>
            <feDisplacementMap in="base" in2="map" scale="${map.scale}" xChannelSelector="R" yChannelSelector="G"/>`;
    }
    const o = {
        profile:s.profile, bezel:s.pBezel, thickness:s.pThickness, ior:s.pIor, magnify:s.pMagnify,
        strength:s.pStrength, aberration:s.pAberration, blur:s.barBlur, saturate:s.pSaturate,
        brightness:s.pBrightness, contrast:s.pContrast, specular:0, edgeShade:0
    };
    return physicalFilter(getMaps(w,h,radius,o),o,w,h,s.pLight);
}

export function createGlassLab(dialog, settings, choose, wallpaper) {
    const lab = document.createElement('div');
    lab.className = 'nv-lab';
    lab.innerHTML = `<div class="nv-scene">
        <div class="nv-chat"><i>月</i><span>今晚的风，把月亮吹近了。</span></div>
        <div class="nv-compose">写点什么… <b>↑</b></div>
        <button type="button" class="nv-lens" aria-label="拖动玻璃，或用方向键移动"><i></i><span>⠿</span></button>
        <svg width="0" height="0" aria-hidden="true"><defs></defs></svg>
    </div>
    <div class="nv-caption"><span>拖动玻璃，看看边缘的变化</span><button type="button">按住看聊天</button></div>
    <div class="nv-materials" role="group" aria-label="材质">${materials.map(([id,name,note])=>
        `<button type="button" data-glass="${id}"><i><em><b></b></em></i><strong>${name}</strong><small>${note}</small></button>`).join('')}</div>`;
    const scene = lab.querySelector('.nv-scene'), lens = lab.querySelector('.nv-lens');
    const crop=document.createElement('span');
    crop.className='nv-crop';
    crop.setAttribute('aria-hidden','true');
    crop.append(scene.querySelector('.nv-chat').cloneNode(true),scene.querySelector('.nv-compose').cloneNode(true));
    lens.firstElementChild.append(crop);
    const samples = [...lab.querySelectorAll('[data-glass]')];
    const clamp = n => Math.max(0, Math.min(1,n));
    let x=.68, y=.51, dx=0, dy=0, frame, lastKey, lastWall;
    function position() {
        const left = Math.round(x*(scene.clientWidth-lens.offsetWidth));
        const top = Math.round(y*(scene.clientHeight-lens.offsetHeight));
        lens.style.transform = `translate(${left}px,${top}px)`;
        lens.style.setProperty('--crop', `translate(${-left}px,${-top}px)`);
    }
    lens.onpointerdown = e => {
        if (!e.isPrimary || e.button !== 0) return;
        const rect=lens.getBoundingClientRect();
        dx=e.clientX-rect.left; dy=e.clientY-rect.top;
        lens.setPointerCapture(e.pointerId);
    };
    lens.onpointermove = e => {
        if (!lens.hasPointerCapture(e.pointerId)) return;
        const rect=scene.getBoundingClientRect();
        x=clamp((e.clientX-rect.left-dx)/(scene.clientWidth-lens.offsetWidth));
        y=clamp((e.clientY-rect.top-dy)/(scene.clientHeight-lens.offsetHeight));
        position();
    };
    lens.onkeydown = e => {
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        x=clamp(x+.06*((e.key==='ArrowRight')-(e.key==='ArrowLeft')));
        y=clamp(y+.1*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
        position();
    };
    const peek=lab.querySelector('.nv-caption button');
    const restore=()=>dialog.classList.remove('nv-peek');
    peek.onpointerdown=e=>{
        if (e.button!==0) return;
        peek.setPointerCapture(e.pointerId);
        dialog.classList.add('nv-peek');
    };
    peek.onkeydown=e=>{if(e.key===' '||e.key==='Enter')dialog.classList.add('nv-peek');};
    peek.onkeyup=peek.onblur=peek.onlostpointercapture=peek.onpointercancel=peek.onpointerup=restore;
    peek.oncontextmenu=e=>e.preventDefault();
    window.addEventListener('blur',restore);
    dialog.addEventListener('close',restore);
    samples.forEach(b=>b.onclick=()=>{choose(b.dataset.glass); refresh();});

    const filters=[];
    function paint() {
        if (!dialog.open || !scene.clientWidth) return;
        const s=settings, mode=s.compatibilityMode==='blur'?'blur':s.glassStyle;
        const wall=wallpaper();
        if (wall!==lastWall) {
            lastWall=wall;
            if (wall) lab.style.setProperty('--nv-image','url('+JSON.stringify(wall)+')');
            else lab.style.removeProperty('--nv-image');
        }
        samples.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.glass===mode)));
        lab.dataset.mode=mode;
        lab.style.setProperty('--nv-radius',Math.max(0,Math.min(40,s.radius ?? 22))+'px');
        lab.style.setProperty('--nv-tint',String(Math.min(.85,.2+(s.mesTint ?? .12))));
        lab.style.setProperty('--nv-blur',(s.mesBlur ?? .5)+'px');
        const w=scene.clientWidth,h=scene.clientHeight;
        lens.style.setProperty('--scene-width',w+'px');
        lens.style.setProperty('--scene-height',h+'px');
        position();
        const key=[mode,w,h,s.profile,s.pBezel,s.pThickness,s.pIor,s.pMagnify,s.pStrength,
            s.pAberration,s.pSaturate,s.pBrightness,s.pContrast,s.barBlur,s.webPreset].join('|');
        if (lastKey===key) return;
        lastKey=key;
        const targets=[lens,...samples.map(b=>b.querySelector('b'))];
        const defs=scene.querySelector('defs');
        try {
            targets.forEach((el,i)=>{
                const width=el.offsetWidth,height=el.offsetHeight;
                const kind=i?samples[i-1].dataset.glass:mode;
                const signature=[width,height,kind,kind==='original'?key:kind==='blur'?'':s.webPreset].join('|');
                if (filters[i]===signature) return;
                const node=defs.children[i] || document.createElementNS('http://www.w3.org/2000/svg','filter');
                node.id='nv-optics-'+i;
                for (const [attr,value] of Object.entries({filterUnits:'userSpaceOnUse',x:0,y:0,width,height,'color-interpolation-filters':'sRGB'})) node.setAttribute(attr,value);
                node.innerHTML=optics(kind,s,width,height,height/2);
                if (!node.parentNode) defs.append(node);
                filters[i]=signature;
            });
            targets.forEach((el,i)=>(i?el:el.firstElementChild).style.filter='url(#nv-optics-'+i+')');
        } catch (error) {
            targets.forEach((el,i)=>(i?el:el.firstElementChild).style.filter='blur(3px)');
            lab.querySelector('.nv-caption span').textContent='当前设备使用模糊预览';
            console.warn('NVWA preview',error);
        }
    }
    function refresh() {
        cancelAnimationFrame(frame);
        if (dialog.open) frame=requestAnimationFrame(paint);
    }
    new ResizeObserver(refresh).observe(scene);
    dialog.addEventListener('input',refresh);
    return { lab,refresh };
}

// A single map serves every thumb. The moving strip below it mirrors the track,
// so dragging changes only the sample offset, never the displacement map.
export function installGlassRanges(root) {
    const dialog=root.closest('dialog');
    if (!dialog.querySelector('#nv-thumb-map')) {
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('width','0');
        svg.setAttribute('height','0');
        svg.style.position='absolute';
        svg.setAttribute('aria-hidden','true');
        try {
            const lens={profile:'lens',strength:1.15,magnify:3.6,bezel:10,thickness:12,ior:1.5,aberration:0,blur:0,saturate:1.15,brightness:1.08,contrast:1,specular:0,edgeShade:0};
            const map=getMaps(34,24,12,lens);
            svg.innerHTML=`<defs><filter id="nv-thumb-map" filterUnits="userSpaceOnUse" x="0" y="0" width="34" height="24" color-interpolation-filters="sRGB">${physicalFilter(map,lens,34,24,135)}</filter></defs>`;
            dialog.append(svg);
        } catch (error) {
            console.warn('NVWA slider optics unavailable',error);
            return;
        }
    }
    for (const input of root.querySelectorAll('input[type=range]')) {
        if (input.parentElement.classList.contains('nv-slider')) continue;
        const shell=document.createElement('span');
        shell.className='nv-slider';
        shell.innerHTML='<span class="nv-rail" aria-hidden="true"></span><span class="nv-drop" aria-hidden="true"><span><i></i></span></span>';
        input.before(shell);
        shell.prepend(input);
        input.addEventListener('input',()=>syncGlassRange(input));
        syncGlassRange(input);
    }
}

export function syncGlassRange(el) {
    const parent=el.parentElement;
    if (!parent?.classList.contains('nv-slider')) return;
    const min=Number(el.min||0), span=Number(el.max||100)-min;
    const ratio=span>0?Math.min(1,Math.max(0,(Number(el.value)-min)/span)):0;
    const value=ratio.toFixed(5);
    if (parent.style.getPropertyValue('--nv-pos')!==value) parent.style.setProperty('--nv-pos',value);
}
