import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

export type UrlPatch = Record<string, string | string[] | null | undefined | boolean | number>;

/**
 * Filters, search and sort live in the URL query string (spec 4.3), so views are shareable and survive refresh.
 * Updates use `replace` so typing in search does not flood browser history.
 */
export function useUrlState() {
  const [params, setParams] = useSearchParams();

  const get = useCallback((key: string) => params.get(key) ?? undefined, [params]);
  const getAll = useCallback((key: string) => params.getAll(key), [params]);
  const getBool = useCallback((key: string) => params.get(key) === "1", [params]);

  const set = useCallback(
    (patch: UrlPatch) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            next.delete(k);
            if (v == null || v === "" || v === false) continue;
            if (Array.isArray(v)) v.filter(Boolean).forEach((x) => next.append(k, x));
            else next.set(k, v === true ? "1" : String(v));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const clear = useCallback(
    (keys: string[]) => set(Object.fromEntries(keys.map((k) => [k, null]))),
    [set],
  );

  return useMemo(() => ({ params, get, getAll, getBool, set, clear }), [params, get, getAll, getBool, set, clear]);
}
