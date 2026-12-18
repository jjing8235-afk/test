import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../index.js',import.meta.url),'utf8');
const start = source.indexOf('let inputMaterialReadable =');
const end = source.indexOf('function surfaceBlur(',start);
assert(start>0 && end>start);
for (const ttMobile of [true,false]) {
    const listeners = {}, frames = [], paints = [], bar = {};
    const target = {id:'send_textarea',value:''};
    let shown = false;
    const document = {
        getElementById(id) { return id===target.id ? target : bar; },
        addEventListener(type,fn) {listeners[type]=fn;},
    };
    const S = {enabled:true,composerLayout:'split'};
    vm.runInNewContext(source.slice(start,end),{
        S,document,ttMobile,items:new Set([bar]),scheduleAdapt(){},
        root:{classList:{contains:()=>shown,toggle:(_,v)=>{shown=v;}}},
        requestAnimationFrame:fn=>frames.push(fn),paint:()=>paints.push(shown),
    });
    const fire=(type,data)=>listeners[type]({target,data});
    const flush=()=>{assert(frames.length<=1);frames.splice(0).forEach(fn=>fn());};
    fire('compositionstart');fire('compositionupdate','ni');flush();
    assert(shown);
    fire('compositionend');target.value='你';fire('input');
    if(ttMobile)assert.deepEqual(paints,[true]);
    flush();assert(shown);
    for(const value of ['你好','你','', '换行\n','风']){target.value=value;fire('input');}
    flush();
    if(ttMobile)assert.deepEqual(paints,[true]);
    target.value=' \n';fire('input');flush();assert(!shown);
    if(ttMobile){
        assert.deepEqual(paints,[true,false]);
        fire('compositionupdate','x');fire('focusout');flush();assert(!shown);
        target.value='新草稿';fire('input');S.enabled=false;flush();
        assert.deepEqual(paints,[true,false]);
    }
}
console.log('Composer composition, replacement, deletion and disable passed');