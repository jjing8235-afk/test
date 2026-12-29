// One launcher for native chat, extension and quick-reply menus. Host action nodes stay in place.
export function createComposerTools({root, attachCells, messageCount, attachLens, detachLens, moveLens}) {
    const doc=root.ownerDocument, win=doc.defaultView, bars=new Map(), ownedRows=new Set(), ownedGroups=new Set();
    const panes=['chat','tools','quick'], labels={chat:'聊天',tools:'扩展',quick:'快捷'};
    let enabled=false,classic=false,pane='chat',routing=false,plus=null,wand=null,saved=[],focusFrame=0,rowsFrame=0;
    let quickTrigger=null;
    let tabSlide=null, liveLens=null, gesture=null;
    const reduceMotion=win.matchMedia('(prefers-reduced-motion: reduce)');
    const menu=kind=>doc.getElementById(kind==='chat'?'options':kind==='tools'?'extensionsMenu':'qr--bar');
    const content=kind=>kind==='chat'?doc.querySelector('#options .options-content'):menu(kind);
    const trigger=kind=>kind==='chat'?plus:kind==='tools'?wand:doc.getElementById('ilg-qr-toggle');
    const visible=kind=>kind==='quick'?root.classList.contains('ilg-qr-open')&&!!menu(kind):!!menu(kind)&&menu(kind).style.display!=='none'&&!menu(kind).hidden;
    const available=kind=>!!menu(kind)&&!!trigger(kind)&&(kind!=='quick'||root.classList.contains('ilg-qrfold'));
    // Host positioning changes inline styles repeatedly, and typing changes
    // root classes. Only pane visibility and availability affect the tabs.
    let menuState;
    function currentState() {
        return panes.map(kind => ({panel:menu(kind), open:visible(kind), enabled:available(kind)}));
    }
    const observer = new MutationObserver(() => {
        const next = currentState();
        if (next.some(({panel,open,enabled}, i) => panel !== menuState[i].panel
            || open !== menuState[i].open || enabled !== menuState[i].enabled)) refresh(next);
    });
    const toolObserver=new MutationObserver(records=>{
        if (records.every(r => (r.type === 'attributes' && r.attributeName === 'style' && (r.target === menu('tools') || movingRows.includes(r.target)))
            || r.target.closest?.('.ilg-cell-lens,.ilg-composer-tabs') || lensMutation(r))) return;
        if(!rowsFrame)rowsFrame=win.requestAnimationFrame(()=>{rowsFrame=0;if(enabled&&visible('tools')){classifyTools();syncCells(menu('tools'));}});});
    function lensMutation(record) {
        return record.type === 'childList' && [...record.addedNodes,...record.removedNodes].every(n=>n.matches?.('.ilg-cell-lens,.ilg-cell-veil'));
    }
    const author=el=>!!el.closest('[data-nvwa-style="author"],#catgod-oracle-qrbar');
    const simpleRow=el=>el.matches('.list-group-item')&&!author(el)&&!el.querySelector('input,select,textarea,button,iframe,details,svg,img,video,canvas,[contenteditable="true"],[role="dialog"],[data-nvwa-style="author"]')&&!/background|font|color|border|padding|position|filter/i.test(el.getAttribute('style')||'');
    function clearToolLayout(){for(const el of ownedRows)el.classList.remove('ilg-tool-row','ilg-tool-wide');for(const el of ownedGroups)el.classList.remove('ilg-tool-group');ownedRows.clear();ownedGroups.clear();}
    // Each visible cell has an empty optical plane. Keep filters off the scrollport and labels.
    const cells = new Map();
    // Return same-size lenses directly to the next pane. No hidden glass survives close.
    const sizes = new WeakMap();
    const entranceDelay = new WeakMap();
    const sizeKey = r => Math.round(r.width)+'x'+Math.round(r.height);
    const pendingGlass = new Set();
    function flushGlass() {
        if (!pendingGlass.size) return;
        const planes = [...pendingGlass].filter(el => el.isConnected);
        pendingGlass.clear();
        if (planes.length) attachCells?.(planes);
    }
    function mountCells(nodes, reuse) {
        const planes = [];
        for (const target of nodes) {
            if (cells.get(target) !== null) continue;
            const key = sizes.get(target);
            const cached = reuse?.get(key)?.pop();
            if (cached) {
                cells.set(target,cached);
                target.append(cached);
                continue;
            }
            const plane = doc.createElement('span');
            plane.className = 'ilg-cell-lens';
            plane.setAttribute('aria-hidden', 'true');
            cells.set(target, plane);
            target.append(plane);
            planes.push(plane);
        }
        if (motionAllowed() && (starting || movingPanel?.classList.contains('ilg-travelling'))) {
            for (const plane of planes) pendingGlass.add(plane);
        } else if (planes.length) attachCells?.(planes);
    }
    // Ancestor clipping during page travel is temporary. Recheck those rows at rest.
    const deferredRows = new Set();
    function resumeRows() {
        for (const row of deferredRows) {
            if (!cells.has(row)) continue;
            intersection.unobserve(row);
            intersection.observe(row);
        }
        deferredRows.clear();
    }
    const intersection = new IntersectionObserver(entries => {
        const entering = [];
        for (const {target, isIntersecting, boundingClientRect} of entries) {
            if (!cells.has(target)) continue;
            const lens = cells.get(target);
            if (isIntersecting) {
                sizes.set(target,sizeKey(boundingClientRect));
                if (!lens) entering.push(target);
            }
            else if (lens && (slide || swipe?.active)) deferredRows.add(target);
            else if (lens) {
                clearBlend(lens);
                pendingGlass.delete(lens);
                detachLens?.(lens);
                lens.remove();
                cells.set(target, null);
            }
        }
        mountCells(entering);
    });
    function syncCells(panel) {
        const next = new Set();
        if (panel && !author(panel)) {
            const selector = panel === content('chat') ? ':scope > a'
                : panel === menu('tools') ? '.ilg-tool-row'
                : '.qr--button, .ilg-quick-search';
            for (const node of panel.querySelectorAll(selector)) if (!author(node)) next.add(node);
            for (const node of panel.querySelectorAll(':scope > .ilg-composer-tabs > button')) next.add(node);
        }
        const reuse = new Map();
        for (const [node,lens] of cells) {
            if (next.has(node)) continue;
            intersection.unobserve(node);
            if (lens) {
                clearBlend(lens);
                const key = sizes.get(node);
                if (!reuse.has(key)) reuse.set(key,[]);
                reuse.get(key).push(lens);
            }
            cells.delete(node);
        }
        const added = [];
        for (const node of next) if (!cells.has(node)) {
            added.push(node);
            cells.set(node,null);
            intersection.observe(node);
        }
        // IntersectionObserver runs after the first paint. Prepare the initial viewport
        // in a single read/write batch, then let the observer handle scrolling.
        if (added.length) {
            const bounds = panel.getBoundingClientRect();
            mountCells(added.filter(node => {
                const r = node.getBoundingClientRect();
                sizes.set(node,sizeKey(r));
                if (starting) entranceDelay.set(node, Math.min(54, Math.max(0, (bounds.bottom-r.bottom)*.15)));
                return r.width && r.height && r.bottom > bounds.top && r.top < bounds.bottom;
            }),reuse);
        }
        for (const list of reuse.values()) for (const plane of list) {
            pendingGlass.delete(plane);
            detachLens?.(plane);
            plane.remove();
        }
    }
    function classifyTools(){
        const host=menu('tools');if(!host)return;
        const rows=new Set(),groups=new Set();
        for(const child of host.children){
            if(simpleRow(child))rows.add(child);
            else if(child.matches('.extension_container')&&!author(child)){
                const children=[...child.children];
                if(children.length&&children.every(simpleRow)){groups.add(child);for(const el of children)rows.add(el);}
            }
        }
        for(const el of ownedRows)if(!rows.has(el))el.classList.remove('ilg-tool-row','ilg-tool-wide');
        for(const el of ownedGroups)if(!groups.has(el))el.classList.remove('ilg-tool-group');
        ownedRows.clear();ownedGroups.clear();
        for(const el of groups){el.classList.toggle('ilg-tool-group',true);ownedGroups.add(el);}
        for(const el of rows){el.classList.toggle('ilg-tool-row',true);const length=[...(el.textContent||'').trim()].reduce((n,c)=>n+(/[⺀-鿿]/u.test(c)?1:.55),0);el.classList.toggle('ilg-tool-wide',length>13);ownedRows.add(el);}
    }
    function finishAnimations(){const jq=win.jQuery;if(typeof jq==='function')for(const kind of ['chat','tools'])jq(menu(kind)).stop?.(true,true);}
    function nativeClick(kind){const button=trigger(kind);if(!button)return;routing=true;try{button.click();}finally{routing=false;}}
    function focusLauncher(){(classic ? trigger(pane) : plus)?.focus({preventScroll:true});}
    function updateBar(el, bar) {
        const active = el.id === 'extensionsMenu' ? 'tools' : el.id === 'qr--bar' ? 'quick' : 'chat';
        for (const button of bar.querySelectorAll('[role="tab"]')) {
            const kind = button.dataset.pane;
            const selected = kind === active, disabled = !available(kind);
            const index = selected ? 0 : -1;
            const title = disabled ? '当前没有可用的' + labels[kind] + '入口' : '';
            if (button.getAttribute('aria-selected') !== String(selected)) button.setAttribute('aria-selected', String(selected));
            if (button.tabIndex !== index) button.tabIndex = index;
            if (button.disabled !== disabled) button.disabled = disabled;
            if (button.title !== title) button.title = title;
        }
    }
    const motionAllowed = () => !reduceMotion.matches && !doc.body.classList.contains('reduced-motion');
    // Popper owns transform. Only animate independent properties on the scrollport.
    let swipe = null, slide = null, blockedTap = null, preview = null, closing = false;
    let starting = false, movingPanel = null, movingRows = [], rowAnimations = [];
    // Sample a damped oscillator once per release. The browser interpolates
    // the same curve for both pages, without a JS loop during settling.
    const sampledEasing = win.CSS.supports('animation-timing-function','linear(0,1)');
    function spring(initial) {
        if (!sampledEasing) return 'cubic-bezier(.18,.76,.22,1)';
        const v = Math.max(-1.5,Math.min(6,initial));
        const samples = Array.from({length:33}, (_,i) => {
            const t = i/32;
            if (i === 32) return 1;
            return (1-Math.exp(-6.6*t)*(Math.cos(4.3*t)+(6.6-v)/4.3*Math.sin(4.3*t))).toFixed(5);
        });
        return 'linear('+samples.join(',')+')';
    }
    const rise = spring(3.4);
    function beginTravel(panel, paging = true) {
        if (movingPanel === panel) return;
        endTravel();
        for (const plane of blends.keys()) clearBlend(plane);
        movingPanel = panel;
        panel.classList.add('ilg-travelling');
        if (!paging) return;
        const bounds = panel.getBoundingClientRect();
        movingRows = [...panel.children].flatMap(el => el.classList.contains('ilg-tool-group')
            ? [...el.children] : [el]).filter(el => {
                if (el === bars.get(panel) || el.style.translate || el.style.scale) return false;
                const r = el.getBoundingClientRect();
                return r.width && r.bottom > bounds.top && r.top < bounds.bottom;
            });
    }
    // Give the lightweight first frame a chance to paint. Crossfade only
    // the optical planes: opacity on the scrollport would isolate the backdrop.
    let glassFrame = 0;
    const blends = new Map();
    function clearBlend(plane) {
        const blend = blends.get(plane);
        if (!blend) return;
        blends.delete(plane);
        blend.fadeIn.cancel();
        blend.fadeOut.cancel();
        blend.veil.remove();
    }
    function blendGlass(panel, duration) {
        glassFrame = win.requestAnimationFrame(() => {
            glassFrame = win.requestAnimationFrame(() => {
                glassFrame = 0;
                flushGlass();
                const planes = [...cells.values()].filter(p => p?.classList.contains('ilg-phys'));
                if (planes.length && motionAllowed() && !doc.body.classList.contains('no-blur')) {
                    const timing = {duration:Math.min(145, duration * .62), easing:'ease-in-out'};
                    for (const plane of planes) {
                        const veil = doc.createElement('span');
                        veil.className = 'ilg-cell-veil';
                        veil.setAttribute('aria-hidden','true');
                        plane.before(veil);
                        const fadeOut = veil.animate([{opacity:1},{opacity:0}],{...timing,fill:'forwards'});
                        const fadeIn = plane.animate([{opacity:0},{opacity:1}],timing);
                        blends.set(plane,{veil,fadeIn,fadeOut});
                        fadeIn.onfinish = () => {
                            if (blends.get(plane)?.fadeIn === fadeIn) clearBlend(plane);
                        };
                    }
                }
                panel.classList.remove('ilg-travelling');
            });
        });
    }
    function endTravel() {
        win.cancelAnimationFrame(glassFrame);
        glassFrame = 0;
        for (const animation of rowAnimations) animation.cancel();
        rowAnimations = [];
        for (const row of movingRows) {
            row.style.removeProperty('translate');
            row.style.removeProperty('scale');
        }
        movingPanel?.classList.remove('ilg-travelling');
        movingPanel = null;
        movingRows = [];
    }
    function travelOffset() {
        return movingRows.length && rowAnimations.length ? parseFloat(win.getComputedStyle(rowAnimations[0].effect.target).translate) || 0 : 0;
    }
    function clearPreview() {
        if (!preview) return;
        const {host, panel, inert, animation, search} = preview;
        preview = null;
        animation?.cancel();
        search?.release();
        panel.style.removeProperty('translate');
        host.classList.remove('ilg-page-preview');
        host.inert = inert;
        root.classList.remove('ilg-qr-preview');
    }
    // The adjacent menu is visual only. Do not fire its launcher or clone action nodes.
    function showPreview(kind, anchor) {
        if (preview?.kind === kind) return preview;
        clearPreview();
        const host = menu(kind), panel = content(kind);
        if (!panel || !host || visible(kind) || author(panel) || host.inert) return;
        preview = {kind, host, panel, inert:host.inert};
        host.inert = true;
        host.classList.add('ilg-page-preview');
        if (kind === 'tools') classifyTools();
        if (kind === 'quick') {
            root.classList.add('ilg-qr-preview');
            decorate(panel);
            preview.search = createQuickSearch(panel);
            preview.search.refreshEntries(bars.get(panel));
        }
        const rect = panel.getBoundingClientRect();
        preview.x = anchor.left - rect.left;
        preview.y = anchor.top - rect.top;
        return preview;
    }
    function stopSlide() {
        slide?.cancel();
        endTravel();
        slide = null;
        resumeRows();
        closing = false;
        clearPreview();
    }
    function expandPanel(el, hide, done) {
        // Animated opacity makes the scrollport a backdrop root, cutting its
        // children off from the wallpaper. Keep all glass live from frame one.
        beginTravel(el,false);
        const duration = hide ? 155 : 280;
        const end = {scale:'1', translate:'0 0'};
        const animation = el.animate(hide ? [end,{scale:'.86',translate:'0 32px'}] : [
            {scale:'.865',translate:'0 31px'}, end
        ], {duration, fill:hide ? 'forwards' : 'none', easing:hide ? 'cubic-bezier(.4,0,.7,.35)' : rise});
        if (!hide) {
            const bar = bars.get(el);
            const lift = [{translate:'0 10px'}, {translate:'0 0'}];
            for (const [node,plane] of cells) {
                if (!plane || bar?.contains(node) || node.style.translate) continue;
                rowAnimations.push(node.animate(lift,{duration:218,delay:entranceDelay.get(node) || 0,
                    fill:'backwards',easing:rise}));
            }
            if (bar) rowAnimations.push(bar.animate(lift,{duration:224,delay:52,fill:'backwards',easing:rise}));
        }
        if (!hide) blendGlass(el,duration);
        closing = hide;
        slide = animation;
        animation.onfinish = () => {
            if (slide !== animation) return;
            slide = null;
            if (!closing) flushGlass();
            endTravel();
            resumeRows();
            closing = false;
            done?.();
            if (hide) animation.cancel();
        };
    }
    function settle(el, x, dir, velocity = 0, y = 0) {
        const distance = Math.abs(x);
        const toward = -Math.sign(x)*velocity;
        const duration = Math.max(175, Math.min(315, 210 + distance*.28 - Math.max(0,toward)*24));
        const timing = {duration, easing:spring(velocity ? toward*duration/Math.max(24,distance) : 1.6)};
        beginTravel(el);
        const depth = 1 - .015*Math.min(1,distance/Math.max(1,el.clientWidth));
        for (const row of movingRows) {
            row.style.removeProperty('translate');
            row.style.removeProperty('scale');
            rowAnimations.push(row.animate([{translate:x+'px 0',scale:String(depth)}, {translate:'0 0',scale:'1'}],timing));
        }
        // Vertical alignment may differ when the host repositions a native popup.
        const animation = el.animate([{translate:'0 '+y+'px'}, {translate:'0 0'}],timing);
        slide = animation;
        blendGlass(el,duration);
        if (preview) {
            const p = preview;
            const end = p.x - dir*(el.clientWidth+12);
            p.animation = p.panel.animate([{translate:(end+x)+'px '+(p.y+y)+'px'},
                {translate:end+'px '+p.y+'px'}],timing);
        }
        animation.onfinish = () => {
            if (slide !== animation) return;
            slide = null;
            if (!closing) flushGlass();
            endTravel();
            resumeRows();
            clearPreview();
        };
    }
    function beginSwipe(event) {
        blockedTap = null;
        if (!event.isPrimary) { cancelSwipe(); return; }
        if (closing || event.button || gesture || swipe || event.pointerType === 'mouse') return;
        const target = event.target;
        if (!target.closest?.('#options .options-content,#extensionsMenu,#qr--bar')) return;
        if (target.closest('.ilg-composer-tabs,.ilg-quick-search,.qr--button-expander,input,textarea,select,button,[contenteditable=true],[role=slider],iframe') || author(target)) return;
        const kind = panes.find(k => visible(k) && content(k)?.contains(target));
        if (!kind) return;
        const panel = content(kind);
        if (kind === 'tools' && target !== panel && !target.closest('.ilg-tool-row')) return;
        const choices = panes.filter(available);
        if (choices.length < 2) return;
        // Hold the current presentation under the finger until the axis is known.
        const held = slide && movingRows.length && motionAllowed()
            ? [slide,...rowAnimations,preview?.animation,tabSlide?.animation].filter(a=>a?.playState==='running') : [];
        for (const animation of held) animation.pause();
        swipe = {panel, kind, choices, held, id:event.pointerId, x:event.clientX, y:event.clientY,
            last:event.clientX, time:event.timeStamp, velocity:0, offset:0, frame:0, active:false};
    }
    function dragSwipe(event) {
        const g = swipe;
        if (!g || g.id !== event.pointerId) return;
        const dx = event.clientX - g.x, dy = event.clientY - g.y;
        if (!g.active) {
            if (Math.max(Math.abs(dx),Math.abs(dy)) < 9) return;
            if (Math.abs(dx) < Math.abs(dy)*1.35) { cancelSwipe(); return; }
            g.active = true;
            g.width = g.panel.clientWidth;
            g.startOffset = travelOffset();
            g.held.length = 0;
            stopSlide();
            g.anchor = g.panel.getBoundingClientRect();
            if (motionAllowed()) {
                beginTravel(g.panel);
                cancelTabSlide();
                g.tab = tabLensGeometry(g.kind);
            }
            g.panel.setPointerCapture(g.id);
        }
        const dt = event.timeStamp - g.time;
        if (dt > 0) g.velocity = .4*g.velocity + .6*(event.clientX-g.last)/dt;
        g.last = event.clientX;
        g.time = event.timeStamp;
        const raw = g.startOffset + dx;
        const next = g.choices[g.choices.indexOf(g.kind)-Math.sign(raw)];
        g.offset = next ? Math.max(-g.width, Math.min(g.width,raw)) : 38*Math.tanh(raw/38);
        if (!g.frame && motionAllowed()) g.frame = win.requestAnimationFrame(() => {
            g.frame = 0;
            const direction = -Math.sign(g.offset);
            const adjacent = g.choices[g.choices.indexOf(g.kind)+direction];
            if (!direction || !adjacent) clearPreview();
            else {
                const p = showPreview(adjacent,g.anchor);
                if (p) p.panel.style.translate = (p.x+g.offset+direction*(g.width+12))+'px '+p.y+'px';
            }
            const depth = String(1-.015*Math.abs(g.offset)/g.width);
            for (const row of movingRows) {
                row.style.translate = g.offset+'px 0';
                row.style.scale = depth;
            }
            if (g.tab) {
                const step = (g.tab.track.width+10)/3;
                const delta = adjacent ? panes.indexOf(adjacent)-panes.indexOf(g.kind) : 0;
                leanLens(g.tab.lens,delta);
                g.tab.lens.style.translate = (delta*step*Math.abs(g.offset)/g.width)+'px 0';
            }
        });
    }
    function cancelSwipe(keepPreview = false) {
        const g = swipe;
        swipe = null;
        if (!g?.active) {
            for (const animation of g?.held || []) if (animation.playState==='paused') animation.play();
            return;
        }
        if (!keepPreview) { if (visible(g.kind)) flushGlass(); endTravel(); clearPreview(); resumeRows(); }
        win.cancelAnimationFrame(g.frame);
        if (g.tab) leanLens(g.tab.lens,0);
        g.tab?.lens.style.removeProperty('translate');
        if (g.panel.hasPointerCapture(g.id)) g.panel.releasePointerCapture(g.id);
    }
    function finishSwipe(event) {
        const g = swipe;
        if (!g || event.pointerId !== g.id) return;
        // The original button loses implicit touch capture when the panel takes over.
        if (event.type === 'lostpointercapture' && event.target !== g.panel) return;
        const from = g.tab && tabLensGeometry(g.kind);
        cancelSwipe(true);
        if (!g.active) return;
        const dx = event.clientX-g.x;
        const dir = -Math.sign(dx);
        const next = g.choices[g.choices.indexOf(g.kind)+dir];
        const velocity = event.type==='pointerup' && event.timeStamp-g.time < 90
            ? Math.max(-3,Math.min(3,g.velocity)) : 0;
        const flick = velocity*dir < -.42 && Math.abs(dx)>23;
        if (event.type === 'pointerup') blockedTap = {id:g.id,until:win.performance.now()+400};
        const reverse = velocity*dir > .45;
        if (event.type === 'pointerup' && next && available(next) && !reverse &&
            (flick || Math.abs(dx)>Math.min(88,g.width*.23))) {
            select(next, {offset:g.offset, velocity,dragFrom:from});
        } else if (motionAllowed()) {
            settle(g.panel,g.offset,Math.sign(g.offset),velocity);
            if (from) animateTabSlide(from,g.kind);
        } else stopSlide();
    }
    function swallowSwipeClick(event) {
        if (!blockedTap || !event.detail || win.performance.now()>blockedTap.until) return;
        if (event.pointerId > 0 && event.pointerId !== blockedTap.id) return;
        blockedTap = null;
        event.preventDefault();
        event.stopImmediatePropagation();
    }
    function listenForSwipes(on) {
        const method = on ? 'addEventListener' : 'removeEventListener';
        for (const [type,handler] of [['pointerdown',beginSwipe],['pointermove',dragSwipe],
            ['pointerup',finishSwipe],['pointercancel',finishSwipe],['lostpointercapture',finishSwipe],
            ['click',swallowSwipeClick]]) doc[method](type,handler,true);
    }
    // Change the rim only on direction changes, never repaint it per pixel.
    function leanLens(lens, direction) {
        const side = direction > 0 ? 'right' : 'left';
        if (!direction) lens.removeAttribute('data-ilg-lean');
        else if (lens.dataset.ilgLean !== side) lens.dataset.ilgLean = side;
    }
    function cancelTabSlide(){
        if (tabSlide) leanLens(tabSlide.animation.effect.target,0);
        tabSlide?.animation.cancel();
        tabSlide=null;
    }
    function tabLensGeometry(kind){
        const bar=bars.get(content(kind));
        const lens=bar?.querySelector('.ilg-composer-tab-lens');
        if(!lens)return null;
        const track=bar.getBoundingClientRect(),rect=lens.getBoundingClientRect();
        return track.width&&rect.width ? {lens,track,rect} : null;
    }
    function animateTabSlide(from,kind){
        const target=tabLensGeometry(kind);
        if(!from||!target||!target.lens.animate)return;
        // Menus remain native. Carry the painted lens position across their separate tracks.
        // Sampling the animated rect lets a rapid reversal continue where the lens is now.
        const ratio=target.track.width/from.track.width;
        const center=target.track.left+(from.rect.left+from.rect.width/2-from.track.left)*ratio;
        const distance=center-(target.rect.left+target.rect.width/2);
        const scale=from.rect.width*ratio/target.rect.width;
        if(Math.abs(distance)<.5 && Math.abs(scale-1)<.005)return;
        const stretch = Math.min(.065,Math.abs(distance)*.00065);
        cancelTabSlide();
        const animation=target.lens.animate([
            {transform:`translateX(${distance}px) scaleX(${scale})`},
            {transform:`translateX(${distance*.56}px) scaleX(${1+stretch})`,offset:.44},
            {transform:'translateX(0px) scaleX(1)'},
        ],{duration:Math.min(315,205+Math.abs(distance)*.55),easing:rise});
        leanLens(target.lens,-distance);
        tabSlide={animation,kind};moveLens?.();
        animation.onfinish=()=>{
            if (tabSlide?.animation!==animation) return;
            leanLens(target.lens,0);
            tabSlide=null;
        };
    }
    function setLiveLens(next) {
        if(next===liveLens)return;
        const old=liveLens; liveLens=next;
        if(old)detachLens?.(old);
        if(next)attachLens?.(next);
    }
    function endDrag() {
        if(!gesture)return;
        const g=gesture;
        gesture=null;
        win.cancelAnimationFrame(g.frame);
        leanLens(g.lens,0);
        g.lens.style.removeProperty('translate');
        g.bar.classList.remove('ilg-tab-drag');
        g.preview?.classList.remove('ilg-tab-preview');
        if(g.capture.hasPointerCapture(g.id))g.capture.releasePointerCapture(g.id);
        if(g.moved)moveLens?.();
    }
    function paintDrag(g) {
        g.frame=0;
        const x=Math.max(g.stops[0].x,Math.min(g.stops.at(-1).x,g.origin+g.dx));
        const preview=g.stops.reduce((a,b)=>Math.abs(a.x-x)<=Math.abs(b.x-x)?a:b).button;
        if(preview!==g.preview){
            g.preview?.classList.remove('ilg-tab-preview');
            preview.classList.add('ilg-tab-preview');
            g.preview=preview;
        }
        leanLens(g.lens,x-g.home);
        g.lens.style.translate=`${x-g.home}px 0`;
        moveLens?.();
    }
    function wireDrag(bar,lens) {
        let suppressClick=false;
        bar.addEventListener('pointerdown',event=>{
            if(!event.isPrimary||event.button!==0||gesture)return;
            suppressClick=false;
            const capture=event.target.closest('[role="tab"]');
            const active=bar.querySelector('[aria-selected="true"]');
            if(!capture||capture.disabled||!active)return;
            // The moving lens can be over another tab during a rapid reversal.
            if(capture!==active){
                if(!tabSlide)return;
                const r=lens.getBoundingClientRect();
                if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)return;
            }
            capture.setPointerCapture(event.pointerId);
            gesture={bar,lens,capture,id:event.pointerId,x:event.clientX,y:event.clientY,frame:0,moved:false};
        });
        bar.addEventListener('pointermove',event=>{
            const g=gesture;
            if(!g||g.bar!==bar||g.id!==event.pointerId)return;
            if(event.pointerType==='mouse'&&!event.buttons){endDrag();return;}
            g.dx=event.clientX-g.x;
            if(!g.moved){
                const dy=event.clientY-g.y;
                if(Math.abs(dy)>6&&Math.abs(dy)>Math.abs(g.dx)){endDrag();return;}
                if(Math.abs(g.dx)<4)return;
                const stops=[...bar.querySelectorAll('[role="tab"]:not(:disabled)')].map(button=>{
                    const r=button.getBoundingClientRect();
                    return {button,x:r.left+r.width/2};
                }).sort((a,b)=>a.x-b.x);
                const home=stops.find(stop=>stop.button.getAttribute('aria-selected')==='true');
                if(!home||stops.length<2){endDrag();return;}
                const painted=lens.getBoundingClientRect();
                cancelTabSlide();
                g.origin=painted.width ? painted.left+painted.width/2 : home.x;
                g.stops=stops;
                g.home=home.x;
                g.moved=true;
                bar.classList.add('ilg-tab-drag');
                paintDrag(g);
            }else if(!g.frame){
                g.frame=win.requestAnimationFrame(()=>paintDrag(g));
            }
        });
        bar.addEventListener('pointerup',event=>{
            const g=gesture;
            if(!g||g.bar!==bar||g.id!==event.pointerId)return;
            if(!g.moved){endDrag();return;}
            win.cancelAnimationFrame(g.frame);
            g.dx=event.clientX-g.x;
            paintDrag(g);
            const active=bar.querySelector('[aria-selected="true"]').dataset.pane;
            const from=tabLensGeometry(active);
            const next=g.preview.dataset.pane;
            endDrag();
            suppressClick=true;
            select(next,{focus:true,dragFrom:from});
        });
        for(const type of ['pointercancel','lostpointercapture'])bar.addEventListener(type,event=>{
            const g=gesture;
            if(!g||g.bar!==bar||g.id!==event.pointerId)return;
            if(type==='lostpointercapture'&&event.target!==g.capture)return;
            const active=bar.querySelector('[aria-selected="true"]').dataset.pane;
            const from=g.moved && motionAllowed() ? tabLensGeometry(active) : null;
            endDrag();
            if(from)animateTabSlide(from,active);
        });
        bar.addEventListener('click',event=>{
            if(!suppressClick||!event.detail)return;
            suppressClick=false;
            event.preventDefault();
            event.stopImmediatePropagation();
        },true);
    }
    // Keep the host's groups and event targets intact. Only the search UI and
    // the filter marker belong to NVWA; never change a reply's hidden/display.
    let quickSearch = null;
    const normalize = text => text.normalize('NFKC').toLowerCase().trim();
    function createQuickSearch(panel) {
        const row = doc.createElement('div');
        row.className = 'ilg-quick-search';
        row.setAttribute('role', 'search');
        const input = doc.createElement('input');
        input.type = 'search';
        input.placeholder = '搜索快捷项';
        input.setAttribute('aria-label', input.placeholder);
        input.autocomplete = 'off';
        input.enterKeyHint = 'search';
        input.spellcheck = false;
        const count = doc.createElement('span');
        count.setAttribute('role', 'status');
        const clear = doc.createElement('button');
        clear.type = 'button';
        clear.setAttribute('aria-label', '清空搜索');
        const empty = doc.createElement('div');
        empty.className = 'ilg-quick-empty';
        row.append(input, count, clear);
        let entries = [];
        function filter() {
            const words = normalize(input.value).split(/\s+/);
            const groups = new Map();
            let matches = 0;
            for (const {button, name} of entries) {
                const show = words.every(word => name.includes(word));
                button.classList.toggle('ilg-quick-miss', !show);
                if (show) {
                    matches++;
                    const group = button.closest('#qr--bar > .qr--buttons');
                    if (group) {
                        const previous = groups.get(group);
                        groups.set(group, previous ? null : button);
                    }
                }
            }
            const tails = new Set(groups.values());
            for (const {button} of entries) button.classList.toggle('ilg-quick-last', tails.has(button));
            const total = entries.length;
            const searching = !!input.value;
            const label = searching ? `${matches} / ${total}` : `${total} 项`;
            if (count.textContent !== label) count.textContent = label;
            clear.hidden = !searching;
            row.hidden = total < 10 && !searching && doc.activeElement !== input;
            panel.classList.toggle('ilg-quick-many', !row.hidden);
            empty.hidden = matches > 0 || !!panel.querySelector('#catgod-oracle-qrbar, [data-nvwa-style="author"]');
            const message = searching ? '没有匹配的快捷项' : '暂无快捷项';
            if (empty.textContent !== message) empty.textContent = message;
        }
        function reset() {
            input.value = '';
            filter();
            panel.scrollTop = 0;
        }
        input.addEventListener('input', event => {
            // Local search, not a composer edit. Avoid the host's delegated form
            // and slider handlers without intercepting any native reply events.
            event.stopPropagation();
            filter(); panel.scrollTop = 0;
        });
        input.addEventListener('keydown', event => {
            // This field lives in the native send form, not a separate form.
            event.stopPropagation();
            if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
                event.preventDefault();
                input.blur();
            }
        });
        clear.addEventListener('click', () => { input.focus({preventScroll:true}); reset(); });
        function refreshEntries(tabs) {
            if (row.parentElement !== panel || empty.parentElement !== panel) tabs.after(row, empty);
            const buttons = [...panel.querySelectorAll('.qr--button')].filter(button =>
                !author(button) && !button.closest('[hidden], .displayNone, .qr--hidden'));
            const current = new Set(buttons);
            for (const {button} of entries) if (!current.has(button)) button.classList.remove('ilg-quick-miss','ilg-quick-last','ilg-quick-long');
            for (const button of buttons) {
                const text = (button.querySelector('.qr--button-label') || button).textContent.trim();
                const width = Array.from(text).reduce((n,c) => n + (c.charCodeAt(0) < 128 ? .6 : 1), 0);
                button.classList.toggle('ilg-quick-long', width > 7);
            }
            entries = buttons.map(button => ({button, name:normalize(
                (button.querySelector('.qr--button-label') || button).textContent
            )}));
            filter();
        }
        function release() {
            for (const {button} of entries) button.classList.remove('ilg-quick-miss','ilg-quick-last','ilg-quick-long');
            panel.classList.remove('ilg-quick-many');
            row.remove(); empty.remove();
            if (input.value) panel.scrollTop = 0;
        }
        return {panel, input, reset, refreshEntries, release};
    }
    function refresh(state = currentState()) {
        if (quickSearch && (!visible('quick') || quickSearch.panel !== menu('quick'))) {
            quickSearch.release(); quickSearch = null;
        }
        if(!enabled||!plus)return;
        menuState = state;
        if (visible('chat')) {
            const tile = content('chat')?.querySelector('#option_select_chat');
            const count = messageCount?.();
            if (tile && Number.isSafeInteger(count) && count >= 0) tile.dataset.ilgCount = '当前 ' + count + ' 条消息';
            else tile?.removeAttribute('data-ilg-count');
        }
        if(tabSlide&&!visible(tabSlide.kind))cancelTabSlide();
        for(const kind of panes)menu(kind)?.classList.toggle('ilg-composer-open',visible(kind));
        if (classic) {
            for (const kind of ['chat','tools']) {
                const button = trigger(kind), expanded = String(visible(kind));
                if (button.getAttribute('aria-expanded') !== expanded) button.setAttribute('aria-expanded', expanded);
            }
        } else {
            const expanded = String(panes.some(visible));
            if (plus.getAttribute('aria-expanded') !== expanded) plus.setAttribute('aria-expanded', expanded);
        }
        for(const [el,bar]of bars)updateBar(el,bar);
        const open=panes.find(visible),bar=open&&bars.get(content(open));
        toolObserver.disconnect();
        if (visible('tools')) classifyTools();
        syncCells(open ? content(open) : null);
        if (swipe && !visible(swipe.kind)) cancelSwipe();
        if (!open || (slide && slide.effect?.target !== content(open))) stopSlide();
        if(gesture&&gesture.bar!==bar)endDrag();
        setLiveLens(bar?.querySelector('.ilg-composer-lens-glass')||null);
        if(visible('tools')){toolObserver.observe(menu('tools'),{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-nvwa-style','style']});}
    }
    function select(kind,{toggle=false,focus=false,dragFrom=null,offset=null,velocity=0}={}){
        if(!enabled||!available(kind))return;
        cancelAnimationFrame(focusFrame);focusFrame=0;finishAnimations();
        if (toggle && closing && visible(kind) && slide?.effect?.target === content(kind)) {
            const animation = slide;
            closing = false;
            animation.onfinish = () => { if (slide === animation) { flushGlass(); stopSlide(); } };
            blendGlass(content(kind),animation.effect.getTiming().duration);
            animation.reverse();
            return;
        }
        const carry = travelOffset();
        stopSlide();
        const animate = motionAllowed() && !!content(kind)?.animate;
        if (toggle && visible(kind)) {
            const close = () => {
                if (!enabled || !visible(kind)) return;
                nativeClick(kind);finishAnimations();focusLauncher();refresh();
            };
            if (animate) expandPanel(content(kind),true,close);
            else close();
            return;
        }
        const previous=panes.find(visible);
        const switching=previous&&previous!==kind;
        const from=motionAllowed() ? dragFrom||(switching?tabLensGeometry(previous):null) : null;
        const anchor = switching && animate ? content(previous).getBoundingClientRect() : null;
        if(switching)cancelTabSlide();
        for(const other of panes)if(other!==kind&&visible(other)){nativeClick(other);finishAnimations();}
        starting = animate && (!previous || switching);
        pane=kind;focusLauncher();if(!visible(kind))nativeClick(kind);finishAnimations();
        const el=content(kind);
        // Opening a QR pane already synchronizes the live button index via setQrOpen.
        if (el && (bars.get(el)?.parentElement !== el || (kind === 'quick' && quickSearch?.panel !== el))) decorate(el);
        refresh();
        starting = false;
        if (animate && visible(kind)) {
            if (!previous) expandPanel(el,false);
            else if (switching) {
                const dir = Math.sign(panes.indexOf(kind)-panes.indexOf(previous));
                const rect = el.getBoundingClientRect();
                showPreview(previous,rect);
                const start = dir*(el.clientWidth+12) + (offset ?? carry) + anchor.left-rect.left;
                settle(el,start,dir,velocity,anchor.top-rect.top);
            }
        }
        if (!slide) flushGlass();
        if(from&&visible(kind))animateTabSlide(from,kind);
        if(focus)focusFrame=win.requestAnimationFrame(()=>{focusFrame=0;bars.get(content(kind))?.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});});
    }
    function launcherClick(event){if(routing||!enabled)return;event.preventDefault();event.stopImmediatePropagation();select(!classic&&available(pane)?pane:'chat',{toggle:true});}
    function toolsClick(event){if(routing||!enabled)return;event.preventDefault();event.stopImmediatePropagation();select('tools',{toggle:true});}
    function syncQuickTrigger() {
        const next = enabled && classic ? trigger('quick') : null;
        if (next === quickTrigger) return;
        quickTrigger?.removeEventListener('click',quickClick,true);
        quickTrigger=next;
        quickTrigger?.addEventListener('click',quickClick,true);
    }
    function quickClick(event){if(routing||!enabled)return;event.preventDefault();event.stopImmediatePropagation();select('quick',{toggle:true});}
    function keydown(event){
        if(event.key!=='Escape'||event.isComposing||event.keyCode===229||!enabled||!panes.some(visible))return;
        const target=event.target;
        if (quickSearch && target === quickSearch.input && target.value) {
            event.preventDefault(); event.stopPropagation(); quickSearch.reset(); return;
        }
        if(!panes.some(kind=>visible(kind)&&(menu(kind)?.contains(target)||trigger(kind)?.contains(target)||plus?.contains(target))))return;
        if(target.closest?.('dialog,[role="dialog"],[role="alertdialog"],[data-nvwa-style="author"],.ctx-menu,.select2-container'))return;
        event.preventDefault();event.stopPropagation();cancelAnimationFrame(focusFrame);focusFrame=0;finishAnimations();
        for(const kind of panes)if(visible(kind))nativeClick(kind);finishAnimations();focusLauncher();refresh();
    }
    function updateTrackScroll(event){
        const panel=event.currentTarget;
        bars.get(panel)?.classList.toggle('ilg-composer-tabs-scrolled',panel.scrollTop>1);
    }
    function decorate(el){
        if(!enabled||!el.matches('#options .options-content,#extensionsMenu,#qr--bar')||author(el))return;
        let bar=bars.get(el);
        if(!bar){
            bar=doc.createElement('div');bar.className='ilg-composer-tabs';bar.setAttribute('role','tablist');bar.setAttribute('aria-label','输入工具');
            const lens=doc.createElement('span');lens.className='ilg-composer-tab-lens';lens.setAttribute('aria-hidden','true');bar.append(lens);
            const glass=doc.createElement('span');glass.className='ilg-composer-lens-glass';lens.append(glass);wireDrag(bar,lens);
            for(const kind of panes){const b=doc.createElement('button');b.type='button';b.dataset.pane=kind;b.textContent=labels[kind];b.setAttribute('role','tab');b.id='ilg-composer-tab-'+(el.id==='extensionsMenu'?'tools':el.id==='qr--bar'?'quick':'chat')+'-'+kind;b.setAttribute('aria-controls',kind==='chat'?'options':kind==='tools'?'extensionsMenu':'qr--bar');b.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();select(kind,{focus:true});});bar.append(b);}
            bar.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const choices=panes.filter(available),active=el.id==='extensionsMenu'?'tools':el.id==='qr--bar'?'quick':'chat',i=choices.indexOf(active);select(event.key==='Home'?choices[0]:event.key==='End'?choices.at(-1):choices[(i+(event.key==='ArrowLeft'?-1:1)+choices.length)%choices.length],{focus:true});});bars.set(el,bar);
            el.addEventListener('scroll',updateTrackScroll,{passive:true});
        }
        bar.classList.toggle('ilg-composer-tabs-scrolled',el.scrollTop>1);
        updateBar(el,bar);if(bar.parentElement!==el)el.prepend(bar);
        if (el.id === 'qr--bar' && visible('quick')) {
            if (quickSearch?.panel !== el) {
                quickSearch?.release(); quickSearch = createQuickSearch(el);
            }
            quickSearch.refreshEntries(bar);
            syncCells(el);
        }
    }
    function release(el){
        el.querySelector('#option_select_chat')?.removeAttribute('data-ilg-count');
        if (quickSearch?.panel === el) { quickSearch.release(); quickSearch = null; }
        const bar=bars.get(el);
        if(bar&&gesture?.bar===bar)endDrag();
        if(bar&&liveLens&&bar.contains(liveLens))setLiveLens(null);
        el.removeEventListener('scroll',updateTrackScroll);
        bar?.remove(); bars.delete(el);
        if(el===menu('tools')){toolObserver.disconnect();clearToolLayout();}
    }
    function ownAttribute(el,name,value){saved.push({el,name,before:el.getAttribute(name),value});el.setAttribute(name,value);}
    function setEnabled(value, separate=false){
        if(enabled && value && classic!==separate)setEnabled(false);
        if(value===enabled){if(value){syncQuickTrigger();refresh();}return;}
        if(!value){
            endDrag();setLiveLens(null);cancelTabSlide();
            listenForSwipes(false);cancelSwipe();stopSlide();blockedTap=null;
            syncCells(null);
            observer.disconnect();toolObserver.disconnect();cancelAnimationFrame(focusFrame);cancelAnimationFrame(rowsFrame);focusFrame=rowsFrame=0;
            quickTrigger?.removeEventListener('click',quickClick,true);quickTrigger=null;
            plus?.removeEventListener('click',launcherClick,true);wand?.removeEventListener('click',toolsClick,true);doc.removeEventListener('keydown',keydown,true);
            finishAnimations();for(const kind of panes)if(visible(kind))nativeClick(kind);finishAnimations();enabled=false;root.classList.remove('ilg-merged-tools','ilg-tool-panels');
            for(const el of [...bars.keys()])release(el);for(const kind of panes)menu(kind)?.classList.remove('ilg-composer-open');clearToolLayout();
            for(const item of saved)if(item.el.getAttribute(item.name)===item.value||item.name==='aria-expanded'){if(item.before===null)item.el.removeAttribute(item.name);else item.el.setAttribute(item.name,item.before);}saved=[];plus=null;wand=null;return;
        }
        plus=doc.getElementById('options_button');wand=doc.getElementById('extensionsMenuButton');
        if(!plus||!wand||!menu('chat')||!menu('tools'))return;
        enabled=true;classic=separate;
        listenForSwipes(true);
        root.classList.add('ilg-tool-panels');
        root.classList.toggle('ilg-merged-tools',!classic);
        if(classic){
            pane='chat';
            ownAttribute(plus,'aria-expanded','false');
            ownAttribute(wand,'aria-expanded','false');
            syncQuickTrigger();
        }else{
            ownAttribute(plus,'title','聊天、扩展与快捷工具');ownAttribute(plus,'aria-label','聊天、扩展与快捷工具');ownAttribute(plus,'aria-haspopup','true');ownAttribute(plus,'aria-expanded','false');ownAttribute(wand,'aria-hidden','true');ownAttribute(wand,'tabindex','-1');
        }
        plus.addEventListener('click',launcherClick,true);wand.addEventListener('click',toolsClick,true);doc.addEventListener('keydown',keydown,true);
        for(const kind of ['chat','tools']){ownAttribute(menu(kind),'role','tabpanel');ownAttribute(menu(kind),'aria-labelledby','ilg-composer-tab-'+kind+'-'+kind);observer.observe(menu(kind),{attributes:true,attributeFilter:['style','hidden']});decorate(content(kind));}
        observer.observe(root,{attributes:true,attributeFilter:['class']});refresh();
    }
    return {setEnabled,decorate,release,refresh,focusLauncher};
}
