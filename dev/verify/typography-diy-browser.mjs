import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';

const hash = data => createHash('sha256').update(data).digest('hex');
const proofText = '雨落在舊書上\n鬱與𠮷 07B';

export async function verifyDIY({page, open, out, root}) {
    const $ = selector => page.locator(selector);
    const css = (selector, property) => $(selector).evaluate((element, key)=>getComputedStyle(element)[key], property);
    const frames = () => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const button = id => $(`[data-diy-action="${id}"]`);
    const region = key => $('[data-diy-region]').selectOption(key);
    const tab = key => $(`[data-diy-tab="${key}"]`).click();
    const setRange = async (key, value) => {
        await $(`#ilg-diy-${key}`).evaluate((input, next)=>{
            input.value=next;
            input.dispatchEvent(new Event('input',{bubbles:true}));
        },String(value));
        await frames();
    };
    await page.setViewportSize({width:1280,height:900});
    const proof = '[data-diy-proof]';
    const runtime = await page.evaluate(()=>{
        const chat = document.querySelector('#chat');
        const template = document.createElement('template');
        template.innerHTML = `
        <div class="mes" is_user="false" mesid="0"><div class="mes_block">
          <div class="ch_name"><span class="name_text">清和</span><small class="timestamp">23:47</small></div>
          <div class="mes_text">
            <p data-diy-test="plain">雨落在舊書上。<em>𠮷與鬱</em>，<a href="#locked">原始链接</a>。</p>
            <blockquote data-diy-test="quote">引用段落</blockquote>
            <ul><li data-diy-test="list">列表内容</li></ul>
            <p data-diy-test="code"><code>const x = 1;</code> code</p>
            <table><tbody><tr><td style="color:rgb(23,99,61)" data-diy-test="table">表格单元格</td></tr></tbody></table>
            <p style="font:17px serif;color:rgb(21,80,42)" data-diy-test="own">自绘内容</p>
            <iframe title="Separate" srcdoc="<p>独立页面</p>"></iframe>
          </div>
          <details class="mes_reasoning_details"><summary><span class="mes_reasoning_header_title">思考状态</span></summary></details>
        </div></div>
        <div class="mes last_mes" is_user="true" mesid="1"><div class="mes_block"><div class="ch_name"><span class="name_text">旅客</span></div><div class="mes_text"><p>我回来了。</p></div></div></div>
        <div class="mes smallSysMes" is_system="true" mesid="2"><div class="mes_block"><div class="mes_text"><p data-diy-test="system">系统消息保留换行。</p></div></div></div>`;
        chat.replaceChildren(template.content);
        document.querySelector('#typing_indicator_container').append(Object.assign(document.createElement('span'), {textContent:'等待回复'}));
        return document.querySelector('[data-diy-test="plain"]').textContent;
    });
    const plain = '[data-diy-test="plain"]';
    await page.waitForSelector(plain+'.ilg-type-prose',{state:'attached'});
    const protectedNodes = ['[data-diy-test="code"] code','[data-diy-test="table"]','[data-diy-test="own"]'];
    const styles = () => Promise.all(protectedNodes.map(node=>Promise.all(['fontFamily','color','transform','filter'].map(key=>css(node,key)))));
    const before = await styles();
    const initialBody = await css(plain,'fontFamily');
    await $('.ilg-diy > summary').click();
    await $('[data-diy-copy]').fill(proofText);
    const builtins = $('[data-diy-builtins]');
    assert.equal(await builtins.locator('option').count(),11);
    for (let i=0;i<10;i++) {
        await builtins.selectOption(String(i));
        await frames();
        assert.match(await css(proof,'fontFamily'),/NVWA |Noto Sans SC Variable/);
    }
    const fontAssets = await page.evaluate(async()=>Promise.all(['NVWA Noto Serif SC','NVWA Ma Shan Zheng','NVWA Long Cang'].map(async family=>{
        const faces = await document.fonts.load('400 24px "'+family+'"','中文雨落');
        return faces.some(face=>face.status==='loaded');
    })));
    assert.deepEqual(fontAssets,[true,true,true]);
    const getProofPixels = async () => hash(await $(proof).screenshot({animations:'disabled'}));
    for (const [section, params] of [
        ['basics',{weight:800,width:82,height:122,tracking:19,leading:225,lean:16,rotation:-12,opacity:27}],
        ['visual',{glow:58,inner:50,depth:68,long:50,relief:68,hollow:66,softness:52,grain:68}],
        ['creative',{wave:72,offset:76,jitter:75,heights:74,arc:76,bleed:71,hand:72}],
    ]) {
        await tab(section);
        for (const [key,value] of Object.entries(params)) {
            await button('reset').click();
            await frames();
            const clean = await getProofPixels();
            await setRange(key,value);
            assert.notEqual(await getProofPixels(),clean,key+' actually changes rendered pixels');
        }
    }
    for (const [selector, values] of [['#ilg-diy-outline',['none','single','double']], ['#ilg-diy-fill',['solid','gradient','multi','metal']]]) {
        await button('reset').click();
        await tab('visual');
        const images = new Set();
        for (const value of values) {
            await $(selector).selectOption(value);
            await frames();
            images.add(await getProofPixels());
        }
        assert.equal(images.size,values.length,selector);
    }
    await builtins.selectOption('5');
    await frames();
    assert.match(await $('#ilg-diy-wave').evaluate(el=>el.style.getPropertyValue('--ilg-fill')),/calc\(0\.0000 \*/);
    assert.match(await css(proof,'backgroundImage'),/linear-gradient/);
    assert.match(await css(proof,'filter'),/ilg-diy-proof-filter/);
    assert.equal(await css(plain,'fontFamily'),initialBody);
    await tab('visual');
    await setRange('grain',70);
    assert.equal(await $('.ilg-diy-paper defs feTurbulence').count(),1);
    const proofFilter = $('#ilg-diy-proof-filter');
    assert.equal(await proofFilter.locator('feOffset').count(),1);
    await setRange('inner',0);
    assert.equal(await proofFilter.locator('feOffset').count(),0);
    await setRange('inner',55);
    const grainImage = await getProofPixels();
    await setRange('grain',0);
    assert.notEqual(await getProofPixels(),grainImage,'texture actually changes rendered pixels');
    const shadowImage = await getProofPixels();
    await setRange('inner',0);
    assert.notEqual(await getProofPixels(),shadowImage,'inner shadow actually changes rendered pixels');
    await setRange('inner',32);
    await setRange('hollow',100);
    assert.match(await css(proof,'webkitTextFillColor'),/\/ 0\)|, 0\)|transparent/);
    assert.notEqual(await css(proof,'webkitTextStrokeWidth'),'0px');
    await setRange('hollow',0);
    await tab('basics');
    await setRange('width',115);
    await setRange('height',112);
    await setRange('lean',9);
    await setRange('rotation',4);
    await setRange('tracking',8);
    assert.notEqual(await css(proof,'transform'),'none');
    await tab('creative');
    await setRange('arc',53);
    await setRange('wave',35);
    await setRange('jitter',30);
    assert((await $(proof+' [data-ilg-diy-glyph]').count())>8);
    assert.equal(await $(proof).textContent(),proofText);
    assert.match(await $(proof+' [data-ilg-diy-glyph]').nth(4).evaluate(el=>getComputedStyle(el,'::after').backgroundImage),/linear-gradient/);
    if (out) {
        await $('.ilg-diy').evaluate(el=>el.scrollIntoView({block:'start'}));
        await page.screenshot({path:path.join(out,'字体DIY-真实酒馆.png')});
    }
    await button('apply').click();
    for (const [key,index,selector,fontName] of [
        ['character',0,'#chat .mes[mesid="0"][is_user="false"] .name_text:text-is("清和")','NVWA Noto Serif SC'],
        ['user',1,'#chat .mes[mesid="1"][is_user="true"] .name_text:text-is("旅客")','NVWA Ma Shan Zheng'],
        ['time',3,'#chat .timestamp:text-is("23:47")','Noto Sans SC Variable'],
        ['system',2,'[data-diy-test="system"]','NVWA Long Cang'],
        ['input',0,'#send_textarea','NVWA Noto Serif SC'],
        ['status',2,'#typing_indicator_container > span','NVWA Long Cang'],
    ]) {
        await region(key);
        await builtins.selectOption(String(index));
        if (key==='input') assert(await $('#ilg-diy-arc').isDisabled());
        await button('apply').click();
        const actual = await css(selector,'fontFamily');
        assert(actual.includes(fontName),key + ': expected ' + fontName + ', got ' + actual);
    }
    await region('body');
    await page.evaluate(()=>document.querySelector('#ilg-studio').close());
    await page.waitForSelector(plain+' [data-ilg-diy-glyph]',{state:'attached'});
    assert.notEqual(await css(plain,'transform'),'none');
    assert.match(await css(plain,'filter'),/ilg-diy-filter-body/);
    assert.equal(await $(plain).textContent(),runtime);
    assert.equal(await $(plain+' a').getAttribute('href'),'#locked');
    assert.deepEqual(await styles(),before);
    assert(!(await $(plain+' a [data-ilg-diy-glyph]').count()));
    assert.equal(await $(plain).evaluate(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
        const result=selection.toString();selection.removeAllRanges();return result;
    }),runtime);
    assert(await page.evaluate(()=>{
        const selection=getSelection();
        selection.removeAllRanges();
        const found=window.find('雨落在舊書上',false,false,true);
        selection.removeAllRanges();
        return found;
    }));
    const editor=$('#send_textarea');
    await editor.fill('输入保持原样：中文 𠮷');
    assert.equal(await editor.inputValue(),'输入保持原样：中文 𠮷');
    await editor.fill('');
    await page.evaluate(()=>{
        document.body.dataset.generating='true';
        const row=document.createElement('div');
        row.className='mes last_mes';
        row.setAttribute('mesid','3');
        row.innerHTML='<div class="mes_block"><div class="mes_text"><p data-diy-test="stream">正在生成的文字。</p></div></div>';
        document.querySelector('#chat').append(row);
        row.scrollIntoView();
    });
    const streaming = '[data-diy-test="stream"]';
    await page.waitForSelector(streaming,{state:'attached'});
    await frames();
    assert.equal(await $(streaming+' [data-ilg-diy-glyph]').count(),0);
    await page.evaluate(()=>{document.body.dataset.generating='false';});
    await page.waitForSelector(streaming+' [data-ilg-diy-glyph]',{state:'attached'});

    await open();
    if (!await $('.ilg-diy').evaluate(el=>el.open)) await $('.ilg-diy > summary').click();
    await button('library').click();
    const asset = 'noto-sans-sc-latin-wght-normal.woff2';
    const asset2 = 'noto-sans-sc-latin-ext-wght-normal.woff2';
    await $('#ilg-type-upload').setInputFiles([asset,asset2].map(file=>path.join(root,'fonts',file)));
    await page.waitForFunction(([a,b])=>[...document.querySelector('[data-diy-face]').options].some(option=>option.value==='file:'+a)
        && [...document.querySelector('[data-diy-face]').options].some(option=>option.value==='file:'+b),[asset,asset2]);
    await $('[data-diy-face]').selectOption('file:'+asset);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-diy-proof]')).fontFamily.includes('NVWAUserFont'));
    await button('apply').click();
    await $('[data-diy-reference]').selectOption('file:'+asset2);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-diy-proof-reference]')).fontFamily.includes('NVWAUserFont'));
    await $('.ilg-diy-shelf > summary').click();
    await $('[data-diy-name]').fill('金属试样');
    await button('save').click();
    await button('copy').click();
    assert.equal(await $('[data-diy-profiles] option').count(),3);
    await $('[data-diy-name]').fill('金属试样副本');
    await button('update').click();
    const download = page.waitForEvent('download');
    await button('export').click();
    const payload = await (await download).path();
    await button('delete').click();
    assert.equal(await $('[data-diy-profiles] option').count(),2);
    await button('reset').click();
    await $('[data-diy-import]').setInputFiles(payload);
    await page.waitForFunction(()=>document.querySelector('[data-diy-feedback]').textContent.includes('已导入试排'));
    await page.getByRole('button',{name:'移除字体 '+asset,exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-diy-state]').textContent.includes('回退'));
    await region('body');
    await $('[data-diy-enabled]').uncheck();
    await button('apply').click();
    await page.waitForFunction(()=>!document.querySelector('[data-diy-test="plain"] [data-ilg-diy-glyph]'));
    assert.equal(await $(plain).textContent(),runtime);
    assert.equal(await css(plain,'transform'),'none');
    await region('user');
    await button('reset').click();
    const saving = page.waitForResponse(response=>response.ok() && new URL(response.url()).pathname === '/api/settings/save');
    await button('apply').click();
    await page.waitForFunction(()=>!getComputedStyle(document.querySelector('#chat .mes[is_user="true"] .name_text')).fontFamily.includes('NVWA Ma Shan Zheng'));
    const state = await page.evaluate(()=>SillyTavern.getContext().extensionSettings.iosLiquidGlass?.typeDiy);
    assert.equal(state.body.enabled,false);
    assert.ok(!Object.hasOwn(state,'user'));
    for (const width of [360, 600, 1000]) {
        await page.setViewportSize({width,height:844});
        const [client, scroll] = await $('#ilg-studio .ilg-studio-body').evaluate(el=>[el.clientWidth,el.scrollWidth]);
        assert(scroll<=client+1,`DIY workbench has horizontal overflow at ${width}: ${scroll}/${client}`);
    }
    await saving;
    await page.reload();
    await page.waitForSelector('#ilg-studio .ilg-diy',{state:'attached'});
    const persisted = await page.evaluate(()=>SillyTavern.getContext().extensionSettings.iosLiquidGlass);
    assert.equal(persisted.typeDiy.body.enabled,false);
    assert.equal(persisted.typeDiy.character.face,'serif');
    assert.equal(persisted.typeDiyProfiles[0].name,'金属试样');
    console.log('DIY real host: ten presets, seven regions, CSS and SVG pixels, full text selection, protected markup, input, multi-font import and fallback, profiles and JSON, reset and responsive workbench.');
}
