import type { FxRate } from "./fx.js";
import type { AdminMetricsV1 } from "./schema.js";
/**
 * The thin per-app /admin page: plain accessible cards and tables over one
 * export. No data fetching here: the page loads it server-side and passes it.
 */
export declare function AdminMetricsPanel(props: {
    data: AdminMetricsV1;
    fx?: FxRate | null;
}): import("react").JSX.Element;
//# sourceMappingURL=react.d.ts.map