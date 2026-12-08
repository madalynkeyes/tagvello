import { useCallback, useEffect, useState } from "react";

// Load data with loading / error / reload states.
export default function useLoad(loader, deps) {
  const [state, setState] = useState({ status: "loading", data: null, error: "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(loader, deps);

  const reload = useCallback(() => {
    setState((s) => ({ ...s, status: s.data ? "refreshing" : "loading", error: "" }));
    return load()
      .then((data) => setState({ status: "done", data, error: "" }))
      .catch((e) => setState((s) => ({ ...s, status: "error", error: e.message })));
  }, [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { ...state, reload, setData: (fn) => setState((s) => ({ ...s, data: fn(s.data) })) };
}
