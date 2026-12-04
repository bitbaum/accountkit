/**
 * USD→CHF for converting provider cost. One ECB rate per UTC day (through
 * frankfurter.dev), cached in an injected store; the planning rate when the
 * lookup fails or looks wrong.
 */
export interface FxRate {
    rate: number;
    date: string;
    source: "ecb" | "planning";
}
interface Stored extends FxRate {
    /** The UTC day this was fetched, so a failed day is not retried all day. */
    day?: string;
}
export interface FxStore {
    get(): Promise<Stored | undefined | null> | Stored | undefined | null;
    set(value: Stored): Promise<void> | void;
}
export interface UsdChfOptions {
    fetch: (url: string) => Promise<{
        ok: boolean;
        json(): Promise<unknown>;
    }>;
    store?: FxStore;
    now?: () => Date;
    /** Used when the ECB rate cannot be had. */
    planning?: number;
}
export declare const FX_URL = "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CHF,USD";
export declare function memoryFxStore(): FxStore;
export declare function usdChf(opts: UsdChfOptions): Promise<FxRate>;
export declare function fxHeader(fx: FxRate): string;
export {};
//# sourceMappingURL=fx.d.ts.map