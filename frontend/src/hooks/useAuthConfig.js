import { useEffect, useState } from 'react';
import { authApi } from '../services/endpoints';
import { getErrorMessage } from '../services/api';

let cached = null; // one request shared by the login and register pages

// Asks the server whether Turnstile is on, and for its (public) site key, so the browser never needs its own copy of the key.
export default function useAuthConfig() {
  const [state, setState] = useState({ loading: true, error: null, turnstile: null });

  useEffect(() => {
    let alive = true;
    if (!cached) {
      cached = authApi.config().then((r) => r.data).catch((err) => {
        cached = null;
        throw err;
      });
    }
    cached
      .then((data) => alive && setState({ loading: false, error: null, turnstile: data.turnstile }))
      .catch((err) => alive && setState({ loading: false, error: getErrorMessage(err), turnstile: null }));
    return () => { alive = false; };
  }, []);

  return state;
}
