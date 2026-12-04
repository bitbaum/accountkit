export const FX_URL = "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CHF,USD";
export function memoryFxStore() {
    let v;
    return { get: () => v, set: (x) => void (v = x) };
}
const shared = memoryFxStore();
const utcDay = (d) => d.toISOString().slice(0, 10);
const pub = ({ rate, date, source }) => ({
    rate,
    date,
    source,
});
export async function usdChf(opts) {
    const store = opts.store ?? shared;
    const planning = opts.planning ?? 0.85;
    const today = utcDay((opts.now ?? (() => new Date()))());
    const cached = await store.get();
    if (cached && (cached.day ?? cached.date) === today)
        return pub(cached);
    let out = {
        rate: planning,
        date: today,
        source: "planning",
        day: today,
    };
    try {
        const res = await opts.fetch(FX_URL);
        if (res.ok) {
            const body = (await res.json());
            const chfPerEur = body.rates?.CHF;
            const usdPerEur = body.rates?.USD;
            if (typeof chfPerEur === "number" &&
                typeof usdPerEur === "number" &&
                usdPerEur > 0) {
                // USD/CHF = EUR/CHF ÷ EUR/USD
                const rate = Math.round((chfPerEur / usdPerEur) * 10_000) / 10_000;
                const date = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
                    ? body.date
                    : today;
                if (Number.isFinite(rate) && rate >= 0.5 && rate <= 1.5)
                    out = { rate, date, source: "ecb", day: today };
            }
        }
    }
    catch {
        // fall through to the planning rate
    }
    await store.set(out);
    return pub(out);
}
export function fxHeader(fx) {
    return `${fx.rate}; date=${fx.date}; source=${fx.source}`;
}
//# sourceMappingURL=fx.js.map