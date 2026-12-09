import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { undoToast } from "@/components/shared/UndoToast";

interface CachePatch {
  queryKey: QueryKey;
  update: (old: unknown) => unknown;
}

interface OptimisticOptions<V> {
  mutationFn: (vars: V) => Promise<unknown>;
  /** Cache entries to update immediately. */
  patches: (vars: V) => CachePatch[];
  /** Keys to invalidate after the server answers (keep this narrow, spec 4.1). */
  invalidate?: (vars: V) => QueryKey[];
  /** Toast text after success, e.g. "Status set to Visa received". */
  message: (vars: V) => string;
  /** Variables that restore the previous value. Omit to show no Undo. */
  undo?: (vars: V) => V | undefined;
}

/**
 * Optimistic mutation with Undo toast (spec 2.1 "Forgiving", 4.1):
 * the UI changes immediately, rolls back on error, and Undo sends the inverse change.
 */
export function useOptimisticMutation<V>(opts: OptimisticOptions<V>) {
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: opts.mutationFn,
    onMutate: async (vars: V) => {
      const patches = opts.patches(vars);
      await Promise.all(patches.map((p) => qc.cancelQueries({ queryKey: p.queryKey })));
      const snapshots = patches.map((p) => [p.queryKey, qc.getQueryData(p.queryKey)] as const);
      patches.forEach((p) => qc.setQueryData(p.queryKey, (old: unknown) => (old === undefined ? old : p.update(old))));
      return { snapshots };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSuccess: (_data, vars) => {
      const undoVars = opts.undo?.(vars);
      undoToast(opts.message(vars), undoVars ? () => mutation.mutate(undoVars) : undefined);
    },
    onSettled: (_d, _e, vars) => {
      opts.invalidate?.(vars).forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
    },
  });

  return mutation;
}
