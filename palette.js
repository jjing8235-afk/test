const valid = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const channels = hex => hex.slice(1).match(/../g).map(n=>parseInt(n,16));
const toHex = rgb => '#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
function hsv(hex) {
    const [r,g,b]=channels(hex).map(n=>n/255);
    const max=Math.max(r,g,b), d=max-Math.min(r,g,b);
    const h=!d ? 0 : max===r ? (g-b)/d : max===g ? (b-r)/d+2 : (r-g)/d+4;
    return [(h*60+360)%360,max?d/max:0,max];
}
function color(h,s,v) {
    return toHex([5,3,1].map(n=>{
        const k=(n+h/60)%6;
        return 255*v*(1-s*Math.max(0,Math.min(k,4-k,1)));
    }));
}
function luminance(hex) {
    const [r,g,b]=channels(hex).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
}
const presets=['#ffffff','#161923','#8b95a6','#a1674b','#efaa72','#ffdb95','#83d9c0','#5692db','#a999ef','#df92b0'];
const storageKey='iosLiquidGlass.colorShelf.1';
let shelf={recent:[],stars:[]};
try {
    const saved=JSON.parse(localStorage.getItem(storageKey));
    for (const key of Object.keys(shelf)) if (Array.isArray(saved?.[key])) shelf[key]=saved[key].filter(valid).slice(0,10);
} catch { /* Private browsing may only support session colors. */ }
function remember() {
    try { localStorage.setItem(storageKey,JSON.stringify(shelf)); }
    catch { /* The in-memory shelf remains usable. */ }
}
export function attachPalette(container) {
    container.addEventListener('click',event=>{
        const input=event.target.closest('input[type=color][data-slot],input[type=color][data-type-swatch]');
        if (!input || input.disabled || !window.HTMLDialogElement?.prototype.showModal) return;
        event.preventDefault();
        openPalette(input);
    },true);
}
function openPalette(input) {
    const dialog=document.createElement('dialog'), original=input.value.toLowerCase();
    const fontKey=input.dataset.typeSwatch;
    const text=fontKey && input.parentElement.querySelector('input[type=text]');
    const studio=input.closest('#ilg-studio');
    dialog.className='nv-palette';
    dialog.dataset.tone=studio?.dataset.tone || 'light';
    dialog.setAttribute('aria-label','调色盘');
    dialog.innerHTML=`
    <header><strong></strong><button type="button" data-cancel>取消</button></header>
    <div class="nv-proof"><div><span></span><small></small></div><div><span></span><small></small></div></div>
    <div class="nv-sv" tabindex="0" role="group" aria-label="左右调整饱和度，上下调整明度"><i></i></div>
    <input type="range" min="0" max="360" step="1" aria-label="色相" class="nv-hue">
    <div class="nv-values"><label>HEX<input aria-label="HEX" maxlength="7" spellcheck="false" autocomplete="off"></label>
    ${['R','G','B'].map(k=>'<label>'+k+'<input aria-label="'+k+'" type="number" min="0" max="255" step="1" inputmode="numeric"></label>').join('')}</div>
    <div class="nv-shelf"><nav><button data-list="base">推荐</button><button data-list="recent">最近</button><button data-list="stars">收藏</button><button data-star></button></nav><div class="nv-chips"></div></div>
    <footer><button data-reset>原色</button><button data-auto>自动</button><button data-ok>使用此色</button></footer>`;
    const get=s=>dialog.querySelector(s);
    const sv=get('.nv-sv'), hue=get('.nv-hue'), [hex,...rgb]=dialog.querySelectorAll('.nv-values input');
    const ok=get('[data-ok]'), star=get('[data-star]');
    const title=(input.getAttribute('aria-label')||'').replace(/^选择/,'');
    const role=studio?.querySelector('#ilg-type-role')?.selectedOptions[0]?.textContent;
    get('strong').textContent=fontKey ? [role,title].filter(Boolean).join(' · ') : '发送键 · '+title;
    get('[data-auto]').hidden=!fontKey;
    get('[data-reset]').style.setProperty('--original',original);
    const sample=studio?.querySelector('.nv-send-picker [data-key=sendStyle][aria-pressed=true] .nv-key');
    const proofs=[...dialog.querySelectorAll('.nv-proof > div')];
    for (const proof of proofs) {
        if (fontKey) {
            const page=studio?.querySelector('.ilg-type-page');
            if(page)proof.querySelector('span').style.fontFamily=getComputedStyle(page).fontFamily;
        }
        if (!fontKey && sample) proof.querySelector('span').append(sample.cloneNode(true));
        else proof.querySelector('span').textContent='月色 Aa';
    }
    let value=original,[h,s,v]=hsv(value),list='base';
    function chips() {
        const colors=list==='base'?presets:shelf[list];
        const host=get('.nv-chips');
        host.replaceChildren();
        for (const c of colors) {
            const b=document.createElement('button');
            b.dataset.pick=c;
            b.setAttribute('aria-label',c);
            b.style.background=c;
            host.append(b);
        }
        if (!colors.length) host.textContent=list==='stars'?'点右侧星标收藏颜色':'使用过的颜色会留在这里';
        for (const b of dialog.querySelectorAll('[data-list]')) b.setAttribute('aria-pressed',String(b.dataset.list===list));
    }
    function invalid(flag) {
        ok.disabled=star.disabled=flag;
        ok.textContent=flag?'请检查色值':'使用此色';
    }
    function render(source) {
        invalid(false);
        const light=luminance(value);
        if (source!==hex) hex.value=value.toUpperCase();
        channels(value).forEach((n,i)=>{if(source!==rgb[i])rgb[i].value=n;});
        hue.value=h;
        sv.style.backgroundColor='hsl('+h+' 100% 50%)';
        sv.firstElementChild.style.left=s*100+'%';
        sv.firstElementChild.style.top=(1-v)*100+'%';
        sv.setAttribute('aria-label','饱和度 '+Math.round(s*100)+'%，明度 '+Math.round(v*100)+'%，用方向键调节');
        star.textContent=shelf.stars.includes(value)?'★ 已收藏':'☆ 收藏';
        proofs.forEach((proof,i)=>{
            const bg=i?'#192234':'#faf9f6', other=luminance(bg);
            const ratio=(Math.max(light,other)+.05)/(Math.min(light,other)+.05);
            const span=proof.querySelector('span'), key=span.firstElementChild;
            if (key) {
                key.style.setProperty('--face',value);
                key.style.setProperty('--ink',light>.18?'#101b30':'#fff');
            } else if (fontKey.endsWith('-edge')) span.style.webkitTextStroke='1px '+value;
            else if (fontKey.endsWith('-shade')) span.style.textShadow='1px 2px 2px '+value+',0 0 6px '+value;
            else span.style.color=value;
            proof.querySelector('small').textContent=(i?'深底':'浅底')+(fontKey && /-(day|night)$/.test(fontKey)?' · '+ratio.toFixed(1)+':1':'');
        });
    }
    function pick(c,source) {value=c.toLowerCase();[h,s,v]=hsv(value);render(source);}
    function adjust() {value=color(h,s,v);render();}
    function position(e) {
        const r=sv.getBoundingClientRect();
        s=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
        v=Math.min(1,Math.max(0,1-(e.clientY-r.top)/r.height));
        adjust();
    }
    sv.onpointerdown=e=>{sv.setPointerCapture(e.pointerId);position(e);};
    sv.onpointermove=e=>{if (sv.hasPointerCapture(e.pointerId)) position(e);};
    sv.onkeydown=e=>{
        const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
        if (!move) return;
        e.preventDefault();
        const step=e.shiftKey ? .1 : .01;
        s=Math.min(1,Math.max(0,s+move[0]*step));v=Math.min(1,Math.max(0,v+move[1]*step));adjust();
    };
    hue.oninput=()=>{h=+hue.value;adjust();};
    hex.oninput=()=>{
        const c='#'+hex.value.trim().replace(/^#/,'');
        if(valid(c)) pick(c,hex); else invalid(true);
    };
    for (const el of rgb) el.oninput=()=>{
        if(rgb.every(field=>field.value!=='' && field.validity.valid)) pick(toHex(rgb.map(field=>+field.value)),el);
        else invalid(true);
    };
    function commit(auto=false) {
        if (!auto) {
            shelf.recent=[value,...shelf.recent.filter(c=>c!==value)].slice(0,10);
            remember();
        }
        const target=auto?text:input;
        target.value=auto?'':value;
        if(auto)input.value='#777777';
        target.dispatchEvent(new Event('input',{bubbles:true}));
        dialog.close();
    }
    dialog.onclick=e=>{
        const b=e.target.closest('button');
        if (!b) return;
        if (b.dataset.pick) pick(b.dataset.pick);
        if (b.dataset.list) {list=b.dataset.list;chips();}
        if (b===star) {
            shelf.stars=shelf.stars.includes(value)?shelf.stars.filter(c=>c!==value):[value,...shelf.stars].slice(0,10);
            remember();chips();render();
        }
        if(b.hasAttribute('data-cancel'))dialog.close();
        if(b.hasAttribute('data-reset'))pick(original);
        if(b.hasAttribute('data-auto'))commit(true);
        if(b===ok)commit();
    };
    dialog.addEventListener('keydown',e=>{
        e.stopPropagation();
        if(e.key==='Enter' && e.target.matches('.nv-values input') && !ok.disabled)commit();
    });
    const dismiss=()=>dialog.close();
    studio?.addEventListener('close',dismiss);
    dialog.onclose=()=>{studio?.removeEventListener('close',dismiss);dialog.remove();};
    chips();render();document.body.append(dialog);dialog.showModal();
}
