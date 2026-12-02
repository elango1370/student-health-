import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../services/api';

// Runs an axios-returning function and tracks loading / error / data.
// `fetcher` must resolve to an object with a `data` property (an axios response).
export default function useFetch(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await fetcher();
      setState({ data: res.data, loading: false, error: null });
    } catch (err) {
      setState({ data: null, loading: false, error: { message: getErrorMessage(err), status: err.response?.status ?? null } });
    }
  }, deps);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}
