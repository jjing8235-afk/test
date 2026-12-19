import assert from 'node:assert/strict';

globalThis.document = { hidden: false, body: { dataset: {} } };
globalThis.performance = { now: () => 100 };
const queued = [];
globalThis.requestIdleCallback = (fn) => { queued.push(fn); return queued.length; };
globalThis.cancelIdleCallback = () => {};
const { createTTPerformanceEngine } = await import('../../tt-performance.js');

const engine = createTTPerformanceEngine();
let ran = 0;
engine.markInputActivity(180);
assert.equal(engine.inputDelay(), 180);
engine.requestBackground(() => ran++);
queued.shift()({ timeRemaining: () => 50 });
assert.equal(ran, 0, 'Input activity must pause background work');
assert(engine.status().idleSkipped >= 1);

globalThis.performance.now = () => 400;
assert.equal(engine.inputDelay(), 0);
engine.requestBackground(() => ran++);
queued.shift()({ timeRemaining: () => 50 });
assert.equal(ran, 1, 'Background work resumes after input quiets');
assert.equal(engine.status().inputBursts, 1);
engine.destroy();
console.log(JSON.stringify({ passed: true, inputPriority: true, idleResume: true }));
