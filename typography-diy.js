import {
    DIY_REGIONS, DIY_FACES, DIY_FIELDS, DIY_GROUPS, DIY_LETTER_FIELDS, DIY_PRESETS, DIY_PROFILE_LIMIT,
    normalizeDIYConfig, normalizeDIYProfiles, diyFontNames, validDIYName,
} from './typography-diy-model.js';
import { createDIYRenderer, renderDIYPreview, supportsDIYFilter } from './typography-diy-render.js';

const DIY_JSON = 'NVWA-type-diy';
const sample = '雾从檐角落下。\n“归来时，给我留一盏灯。”\n繁體・鬱・𠮷　Room 07B';
const inputLimited = new Set(['height','lean','rotation','inner','hollow','softness','grain',...DIY_LETTER_FIELDS]);
const button = (action, label) => `<button type="button" data-diy-action="${action}">${label}</button>`;

function fieldMarkup(key, rule) {
    const id = 'ilg-diy-' + key;
    const label = `<label for="${id}">${rule.label}</label>`;
    if (rule.choices) return `<div class="ilg-diy-line">${label}<select id="${id}" data-diy-value="${key}">${Object.entries(rule.choices).map(([value, name])=>`<option value="${value}">${name}</option>`).join('')}</select></div>`;
    if (rule.color) return `<div class="ilg-diy-line ilg-diy-color">${label}<input id="${id}" data-diy-value="${key}" type="color"></div>`;
    return `<div class="ilg-diy-line ilg-diy-range">${label}<output for="${id}"></output><input id="${id}" type="range" min="${rule.min}" max="${rule.max}" step="${rule.step}" data-diy-value="${key}"></div>`;
}

export function createTypographyDIY({ root, chat, settings, fonts, save, refreshFonts, openLibrary, onApply, paintRange }) {
    settings.typeDiy = normalizeDIYConfig(settings.typeDiy) ?? {};
    settings.typeDiyProfiles = normalizeDIYProfiles(settings.typeDiyProfiles);
    const details = document.createElement('details');
    details.className = 'ilg-diy';
    details.innerHTML = `<summary><strong>中文字体 DIY</strong><span>字形、材质与逐字效果</span></summary>
        <div class="ilg-diy-work">
          <div class="ilg-diy-head">
            <label>编辑区域<select data-diy-region>${Object.entries(DIY_REGIONS).map(([key, label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
            <label class="ilg-diy-enable"><input type="checkbox" data-diy-enabled>应用后启用该区域</label>
            ${button('library','打开本机字库')}
          </div>
          <div class="ilg-diy-bench">
            <section class="ilg-diy-preview" aria-label="实时字体试排">
              <div class="ilg-diy-proof-head"><strong>实时试排</strong><span data-diy-state></span></div>
              <div class="ilg-diy-paper"><svg aria-hidden="true" width="0" height="0"><defs></defs></svg><p data-diy-proof></p></div>
              <label class="ilg-diy-custom">试排文字<textarea rows="2" maxlength="420" data-diy-copy>${sample}</textarea></label>
              <div class="ilg-diy-compare">
                <label>对照字体<select data-diy-reference></select></label>
                <label class="ilg-diy-enable"><input type="checkbox" data-diy-same-effects>用同样的效果对照</label>
                <div class="ilg-diy-paper ilg-diy-secondary"><svg aria-hidden="true" width="0" height="0"><defs></defs></svg><p data-diy-proof-reference></p></div>
              </div>
            </section>
            <section class="ilg-diy-controls" aria-label="效果参数">
              <div class="ilg-diy-pickers"><label>使用字体<select data-diy-face></select></label><label>内置预设<select data-diy-builtins><option value="">选择预设</option>${DIY_PRESETS.map(([label], i)=>`<option value="${i}">${label}</option>`).join('')}</select></label></div>
              <label class="ilg-diy-system" hidden>系统字体名称<input type="text" maxlength="64" data-diy-system placeholder="如 Microsoft YaHei"></label>
              <p class="ilg-diy-note" data-diy-mode></p>
              <div class="ilg-diy-tabs" role="group" aria-label="效果分类">${Object.entries(DIY_GROUPS).map(([key, [name]])=>`<button type="button" data-diy-tab="${key}" aria-pressed="${key==='basics'}">${name}</button>`).join('')}</div>
              ${Object.entries(DIY_GROUPS).map(([key,[,fields]])=>`<div class="ilg-diy-fields" data-diy-fields="${key}" ${key==='basics'?'':'hidden'}>${Object.entries(fields).map(([id, field])=>fieldMarkup(id, field)).join('')}</div>`).join('')}
            </section>
          </div>
          <div class="ilg-diy-apply">${button('apply','应用到聊天')}${button('name','保存方案')}${button('revert','撤回试排')}${button('reset','恢复区域默认')}</div>
          <details class="ilg-diy-shelf"><summary>我的 DIY 方案</summary>
            <div class="ilg-diy-pickers"><label>已存方案<select data-diy-profiles></select></label><label>方案名称<input type="text" data-diy-name maxlength="36"></label></div>
            <div class="ilg-diy-actions">${button('save','另存为方案')}${button('load','载入')}${button('update','更新所选')}${button('copy','复制')}${button('delete','删除')}${button('export','导出 JSON')}
            <label class="ilg-diy-import">导入 JSON<input type="file" accept="application/json,.json" data-diy-import></label></div>
          </details>
          <p class="ilg-diy-feedback" data-diy-feedback role="status"></p>
        </div>`;
    const get = selector => details.querySelector(selector);
    const regionSelect = get('[data-diy-region]');
    const faceSelect = get('[data-diy-face]'), reference = get('[data-diy-reference]');
    const proof = get('[data-diy-proof]'), comparison = get('[data-diy-proof-reference]');
    const fields = [...details.querySelectorAll('[data-diy-value]')];
    const shelf = get('[data-diy-profiles]'), name = get('[data-diy-name]');
    const renderer = createDIYRenderer(root, chat, fonts);
    let draft = structuredClone(settings.typeDiy), signatureA = '', signatureB = '', pending = 0, shown = '';
    const region = () => regionSelect.value;
    const style = () => draft[region()] ?? {enabled: false};
    const action = key => get(`[data-diy-action="${key}"]`);
    const note = message => { get('[data-diy-feedback]').textContent = message; };
    const saved = () => shelf.value === '' ? null : settings.typeDiyProfiles[Number(shelf.value)];
    const same = () => JSON.stringify(draft) === JSON.stringify(settings.typeDiy);

    function syncFonts(select, face, allowSystem = true) {
        const selected = face ?? '';
        const missing = selected.startsWith('file:') && !fonts.names().includes(selected.slice(5));
        const names = [...fonts.names(), ...(missing ? [selected.slice(5)] : [])];
        const choices = [['','继承当前字体'], ...Object.entries(DIY_FACES).map(([id,[label]])=>[id,label]),
            ...names.map(file=>['file:'+file, file + (file === selected.slice(5) && missing ? '（未导入）' : '')])];
        if (allowSystem) choices.push(['system:', '输入系统字体名…']);
        const key = JSON.stringify(choices);
        if (select.dataset.options !== key) {
            select.replaceChildren(...choices.map(([value,label])=>new Option(label,value)));
            select.dataset.options = key;
        }
        select.value = selected.startsWith('system:') ? 'system:' : selected;
    }
    function syncControls() {
        const current = style();
        const input = region() === 'input';
        get('[data-diy-enabled]').checked = current.enabled;
        syncFonts(faceSelect, current.face);
        if (!reference.options.length) syncFonts(reference, 'serif', false);
        const local = get('[data-diy-system]');
        local.parentElement.hidden = !current.face?.startsWith('system:');
        local.value = current.face?.startsWith('system:') ? current.face.slice(7) : '';
        local.removeAttribute('aria-invalid');
        get('[data-diy-mode]').textContent = input
            ? '输入框沿用原生编辑。宽窄随字体能力，渐变使用实色，逐字效果与滤镜仅用于显示区域。'
            : '逐字变形使用原有字形。手写模拟只调整单字姿态，长段优先使用普通文字效果。'
                + (supportsDIYFilter() ? '' : ' 当前浏览器不支持内阴影和颗粒滤镜。');
        for (const el of fields) {
            const key = el.dataset.diyValue, rule = DIY_FIELDS[key];
            el.value = current[key] ?? rule.idle;
            el.disabled = input && inputLimited.has(key) || ['inner','grain'].includes(key) && !supportsDIYFilter();
            if (el.type === 'range') {
                el.parentElement.querySelector('output').value = current[key] === undefined && ['weight','leading','tracking'].includes(key)
                    ? '继承' : el.value + rule.unit;
                if (details.open) paintRange?.(el);
            }
        }
    }
    function syncShelf(selected = shelf.value) {
        shelf.replaceChildren(new Option('选择方案',''), ...settings.typeDiyProfiles.map(({name}, i)=>new Option(name, String(i))));
        shelf.value = [...shelf.options].some(o=>o.value===selected) ? selected : '';
        for (const key of ['load','update','copy','delete']) action(key).disabled = !saved();
    }
    function queuePreview() {
        if (!details.open || pending) return;
        pending = requestAnimationFrame(() => {
            pending = 0;
            if (!details.open) return;
            const text = get('[data-diy-copy]').value || sample;
            if (shown !== text) { proof.textContent = comparison.textContent = shown = text; }
            const current = {...style(), enabled: true};
            const useEffects = get('[data-diy-same-effects]').checked;
            signatureA = renderDIYPreview(proof, current, fonts, 'ilg-diy-proof-filter', signatureA, region() === 'input');
            signatureB = renderDIYPreview(comparison, {...(useEffects ? current : {}), enabled: true, face: reference.value},
                fonts, 'ilg-diy-reference-filter', signatureB, useEffects && region() === 'input');
            const chosen = style().face;
            const missing = chosen?.startsWith('file:') && fonts.unavailable(chosen.slice(5));
            get('[data-diy-state]').textContent = missing ? '字体缺失，正在用回退' : same() ? (style().enabled ? '已应用' : '未启用') : '试排未应用';
            action('apply').disabled = same();
            action('revert').disabled = same();
        });
    }
    function updateStyle(patch) {
        const candidate = {...draft, [region()]: {...style(), ...patch}};
        const normalized = normalizeDIYConfig(candidate);
        if (!normalized) return false;
        draft = normalized;
        queuePreview();
        return true;
    }
    function syncRuntime() {
        renderer.sync(settings.enabled ? settings.typeDiy : null);
        if (!details.open) return;
        const ref = reference.value;
        syncFonts(reference, ref, false);
        const local = get('[data-diy-system]');
        if (document.activeElement !== local && (local.parentElement.hidden || faceSelect.value !== 'system:' || style().face?.startsWith('system:'))) syncFonts(faceSelect, style().face);
        queuePreview();
    }
    function references() {
        const ref = reference.value;
        return [...(settings.enabled ? diyFontNames(settings.typeDiy) : []),
            ...(details.open ? [...diyFontNames({current: {...style(), enabled: true}}), ...(ref.startsWith('file:') ? [ref.slice(5)] : [])] : [])];
    }
    function refresh() { refreshFonts(); queuePreview(); }
    function commit() {
        if (get('[data-diy-system]').getAttribute('aria-invalid') === 'true') return;
        settings.typeDiy = structuredClone(draft);
        refresh(); syncRuntime(); save(); onApply();
        note(settings.enabled ? '已应用七个区域的当前设置。' : '已保存，启用扩展后生效。');
    }
    function saveProfile(mode) {
        const profiles = settings.typeDiyProfiles;
        const slot = Number(shelf.value), selected = saved();
        let title = name.value.trim();
        if (mode === 'copy' && selected) {
            const base = selected.name.slice(0, 28);
            title = base + ' 副本';
            for (let i = 2; profiles.some(item=>item.name===title); i++) title = base + ' 副本 ' + i;
        }
        if (mode === 'update' && selected && !title) title = selected.name;
        if (!validDIYName(title) || profiles.some((item,i)=>item.name===title && !(mode==='update' && slot===i))) {
            note('请输入一个有效且未被使用的方案名称。'); return;
        }
        if (mode !== 'update' && profiles.length >= DIY_PROFILE_LIMIT) { note('方案已满，请先删除一份。'); return; }
        const record = {name:title, config: structuredClone(mode==='copy' ? selected.config : draft)};
        if (mode === 'update') settings.typeDiyProfiles = profiles.map((item,i)=>i===slot ? record : item);
        else settings.typeDiyProfiles = [...profiles, record];
        syncShelf(String(mode === 'update' ? slot : profiles.length));
        name.value = record.name;
        save();
        note('已保存「'+record.name+'」。');
    }
    function exportDraft() {
        const payload = {format: DIY_JSON, version: 1, name: validDIYName(name.value.trim()) ? name.value.trim() : '我的字体 DIY', config: draft};
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'}));
        const link = document.createElement('a');
        link.href = url; link.download = 'NVWA-字体DIY.json'; link.click();
        setTimeout(()=>URL.revokeObjectURL(url), 1000);
        note('已导出七个区域的配置。导入的字体文件保存在本机字库。');
    }
    details.addEventListener('input', event => {
        const el = event.target;
        const key = el.dataset.diyValue;
        if (key && updateStyle({[key]:el.type==='range' ? Number(el.value) : el.value}) && el.type==='range') {
            el.parentElement.querySelector('output').value = el.value + DIY_FIELDS[key].unit;
        }
        if (el.matches('[data-diy-copy]')) queuePreview();
        if (el.matches('[data-diy-system]')) {
            if (updateStyle({face:'system:'+el.value.trim(), enabled:true})) {
                el.removeAttribute('aria-invalid');
                get('[data-diy-enabled]').checked = true;
            }
            else el.setAttribute('aria-invalid','true');
        }
    });
    details.addEventListener('change', async event => {
        const el = event.target;
        if (el === regionSelect) { get('[data-diy-builtins]').value=''; syncControls(); refresh(); }
        if (el === shelf) { syncShelf(); name.value = saved()?.name ?? ''; }
        if (el === reference || el.matches('[data-diy-same-effects]')) refresh();
        if (el.matches('[data-diy-enabled]')) updateStyle({enabled:el.checked});
        if (el === faceSelect) {
            if (el.value === 'system:') {
                const local = get('[data-diy-system]');
                local.parentElement.hidden = false; local.focus();
            } else {
                const next = {...style(), enabled:true};
                if (el.value) next.face = el.value; else delete next.face;
                draft = {...draft,[region()]:next};
                syncControls(); refresh();
            }
        }
        if (el.matches('[data-diy-builtins]') && el.value !== '') {
            const [,face,values] = DIY_PRESETS[Number(el.value)];
            draft = {...draft, [region()]:{...values, face, enabled:true}};
            syncControls(); refresh();
        }
        if (el.matches('[data-diy-import]') && el.files.length) {
            const [file] = el.files; el.value = '';
            try {
                if (file.size > 32768) throw Error();
                const payload = JSON.parse(await file.text());
                const next = payload?.format === DIY_JSON && payload.version === 1 && normalizeDIYConfig(payload.config);
                if (!next) throw Error();
                draft = next;
                if (validDIYName(payload.name)) name.value = payload.name;
                syncControls(); refresh();
                note('已导入试排。点「应用到聊天」后生效。');
            } catch { note('文件不是有效的 NVWA 字体 DIY 方案，试排保持原样。'); }
        }
    });
    details.addEventListener('click', event => {
        const tab = event.target.closest('[data-diy-tab]');
        if (tab) {
            for (const el of details.querySelectorAll('[data-diy-tab]')) el.setAttribute('aria-pressed', String(el===tab));
            for (const el of details.querySelectorAll('[data-diy-fields]')) el.hidden = el.dataset.diyFields !== tab.dataset.diyTab;
        }
        const key = event.target.closest('[data-diy-action]')?.dataset.diyAction;
        if (key==='library') openLibrary();
        if (key==='apply') commit();
        if (key==='name') { get('.ilg-diy-shelf').open = true; name.focus(); }
        if (key==='revert' || key==='reset') {
            if (key==='revert') draft = structuredClone(settings.typeDiy);
            else { const next = {...draft}; delete next[region()]; draft = next; }
            get('[data-diy-builtins]').value = '';
            syncControls(); refresh();
        }
        if (key==='save' || ((key==='copy'||key==='update') && saved())) saveProfile(key);
        if (key==='load' && saved()) {
            draft = structuredClone(saved().config); syncControls(); refresh();
            note('已载入试排，聊天尚未应用。');
        }
        if (key==='delete' && saved()) {
            const slot = Number(shelf.value);
            settings.typeDiyProfiles = settings.typeDiyProfiles.filter((_,i)=>i!==slot);
            syncShelf(''); name.value=''; save(); note('已删除选中的方案。');
        }
        if (key==='export') exportDraft();
    });
    details.addEventListener('toggle', () => { if (details.open) syncControls(); refresh(); });
    syncControls(); syncShelf();
    return {
        ui: details, references, syncRuntime,
        sync(reset) {
            if (reset) {
                settings.typeDiy = normalizeDIYConfig(settings.typeDiy) ?? {};
                draft = structuredClone(settings.typeDiy);
                syncControls(); syncShelf();
            }
            syncRuntime();
        },
    };
}
