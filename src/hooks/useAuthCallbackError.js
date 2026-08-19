import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Surfaces OAuth/callback errors from the URL and then strips them.
 */
export function useAuthCallbackError(onError) {
  const [searchParams, setSearchParams] = useSearchParams();
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const fromQuery =
      searchParams.get("error_description") || searchParams.get("error");

    const hashParams = new URLSearchParams(
      window.location.hash.startsWith("#")
        ? window.location.hash.slice(1)
        : window.location.hash,
    );
    const fromHash =
      hashParams.get("error_description") || hashParams.get("error");

    const message = fromQuery || fromHash;
    if (!message) {
      return;
    }

    onErrorRef.current(decodeURIComponent(message.replace(/\+/g, " ")));

    const next = new URLSearchParams(searchParams);
    next.delete("error");
    next.delete("error_description");
    next.delete("error_code");
    setSearchParams(next, { replace: true });

    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
    // Run once on mount so a returning OAuth redirect is shown exactly once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
