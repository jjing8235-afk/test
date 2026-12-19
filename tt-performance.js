// TT / 安卓输入性能协调。它只安排扩展自己的低优先级工作，不修改宿主调度器或输入事件。
const hostReady = () => globalThis.__TAURITAVERN__?.ready ?? globalThis.__TAURITAVERN_MAIN_READY__;
const now = () => globalThis.performance?.now?.() ?? Date.now();

export function createTTPerformanceEngine({ isBusy = () => false } = {}) {
    let busyUntil = 0, hostLayout = false, unsubscribe = null;
    let idleQueued = 0, idleStarted = 0, idleSkipped = 0, inputBursts = 0, lastLayout = null;
    const inputDelay = () => Math.max(0, busyUntil - now());
    const backgroundAllowed = () => !document.hidden && !inputDelay() && !isBusy();
    const markInputActivity = (duration = 180) => {
        busyUntil = Math.max(busyUntil, now() + Math.max(60, Number(duration) || 180));
        inputBursts++;
    };
    const requestBackground = (work, { timeout = 900 } = {}) => {
        if (typeof work !== 'function') return 0;
        const run = deadline => {
            idleQueued = Math.max(0, idleQueued - 1);
            if (!backgroundAllowed()) {
                idleSkipped++;
                idleQueued++;
                setTimeout(() => requestBackground(work, { timeout }), 120);
                return;
            }
            idleStarted++;
            work(deadline);
        };
        idleQueued++;
        if (typeof requestIdleCallback === 'function') return requestIdleCallback(run, { timeout });
        return setTimeout(() => run({ timeRemaining: () => 8, didTimeout: true }), 120);
    };
    // TT 的公开 layout API 只提供宿主已经消费过安全区的视口快照。
    const connectLayout = async () => {
        try {
            const ready = hostReady();
            if (ready && typeof ready.then === 'function') await Promise.race([ready, new Promise(resolve => setTimeout(resolve, 900))]);
            const api = globalThis.__TAURITAVERN__?.api?.layout;
            if (!api || typeof api.subscribe !== 'function') return false;
            const result = await api.subscribe(snapshot => {
                lastLayout = snapshot?.viewport ? {
                    width: Number(snapshot.viewport.width) || 0,
                    height: Number(snapshot.viewport.height) || 0,
                    keyboardOffset: Number(snapshot.ime?.keyboardOffset) || 0,
                } : null;
            });
            unsubscribe = typeof result === 'function' ? result : null;
            hostLayout = true;
            return true;
        } catch { return false; }
    };
    void connectLayout();
    return {
        markInputActivity,
        inputDelay,
        canRunBackgroundWork: backgroundAllowed,
        requestBackground,
        status: () => ({ hostLayout, inputBusy: Math.round(inputDelay()), inputBursts, idleQueued, idleStarted, idleSkipped, layout: lastLayout }),
        destroy() { try { unsubscribe?.(); } catch {} unsubscribe = null; busyUntil = 0; },
    };
}
