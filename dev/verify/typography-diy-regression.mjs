import assert from 'node:assert/strict';
import { createAppearanceBookmark } from '../../appearance-bookmark.js';
import {
    DIY_FIELDS, DIY_PRESETS, DIY_REGIONS, DIY_PROFILE_LIMIT, normalizeDIYConfig, normalizeDIYProfiles, diyFontNames, diyFontFamily,
} from '../../typography-diy-model.js';
import { DIY_TARGETS, diyPresentation } from '../../typography-diy-render.js';

const fonts = {loaded:name=>name==='local.woff2', familyOf:()=> 'NVWALocal'};
assert.deepEqual(Object.keys(DIY_TARGETS), Object.keys(DIY_REGIONS));
for (const [, face, style] of DIY_PRESETS) {
    const preset = {body:{enabled:true,face,...style}};
    assert.deepEqual(normalizeDIYConfig(preset),preset);
    assert.match(diyPresentation(preset.body,fonts).css,/font-family:var/);
}
const all = Object.fromEntries(Object.entries(DIY_FIELDS).map(([key,field])=>[key,field.idle]));
const config = {body:{enabled:true,face:'file:local.woff2',...all,fill:'metal',outline:'double',grain:73,hollow:12},
    character:{enabled:true,face:'serif',edge:50}, user:{enabled:false,face:'file:snoozed.ttf'}};
assert.deepEqual(normalizeDIYConfig(config),config);
assert.deepEqual(diyFontNames(config),['local.woff2']);
assert.match(diyFontFamily('file:local.woff2',fonts), /"NVWALocal".*sans-serif$/);
assert.equal(diyFontFamily('file:missing.woff2',fonts),'');
assert.match(diyFontFamily('system:Microsoft YaHei',fonts), /"Microsoft YaHei"/);
for (const bad of [
    null, [], {head:{enabled:true}}, {body:{enabled:'true'}}, {body:{enabled:true,weight:Infinity}},
    {body:{enabled:true,width:155}}, {status:{enabled:true,opacity:-1}}, {input:{enabled:true,outline:'url(http://x)'}},
    {body:{enabled:true,face:'system:x"; color:red'}}, {user:{enabled:true,face:'file:../test.ttf'}},
    {body:{enabled:true,ink:'#aabbc'}}, {body:{enabled:true,ink:'color(srgb 0 0 0)'}}, {body:{enabled:true,glow:101}},
    {body:{enabled:true,grain:-1}}, {body:{enabled:true,tracking:'5'}}, JSON.parse('{"__proto__":{"enabled":true}}'),
    JSON.parse('{"body":{"enabled":true,"constructor":123}}'),
]) assert.equal(normalizeDIYConfig(bad),null);

const paint = diyPresentation(config.body,fonts,{allowFilter:true,filterId:'test-only'});
assert(paint.filter);
assert.match(paint.css,/url\("#test-only"\)/);
assert.match(paint.css,/linear-gradient/);
assert.match(paint.css,/text-shadow/);
assert.match(paint.css,/-webkit-text-stroke/);
const native = diyPresentation({...config.body,rotation:15,width:110,opacity:40,grain:90},fonts,{nativeInput:true,allowFilter:true,filterId:'unused'});
assert(!native.filter);
assert(!/filter:|transform:|background-image:/.test(native.css));
assert.match(native.css,/font-stretch:110/);
assert.match(native.css,/color-mix/);
assert.deepEqual(diyPresentation(config.user,fonts),{css:'',filter:false});
assert.equal(normalizeDIYProfiles(Array.from({length:40},(_,i)=>({name:'方案'+i,config}))).length, DIY_PROFILE_LIMIT);
assert.deepEqual(normalizeDIYProfiles([{name:' ',config},{name:'bad',config:{constructor:{enabled:true}}}]),[]);
const bookmark = createAppearanceBookmark({typeDiy:{},typography:null,readingStyle:'warm'});
const snapshot = bookmark.capture({typeDiy:config,typography:null,readingStyle:'moon'});
assert.deepEqual(bookmark.read(snapshot).typeDiy,config);
assert(bookmark.same({typeDiy:config},{typeDiy:structuredClone(config)}));
assert.deepEqual(bookmark.read({version:1,savedAt:new Date().toISOString(),values:{readingStyle:'moon'}}),{readingStyle:'moon',typography:null});
console.log('Seven region schema, ten presets, font fallback, rejected injection, native input, profile limit, and saved appearance passed.');
