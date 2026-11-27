import { useCallback, useEffect, useRef } from 'react';

/**
 * Manages an abortable in-flight request controller that automatically cancels
 * superseded requests and aborts cleanly on component unmount.
 */
export function useAbortableRequest() {
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const start = useCallback((): AbortController => {
    controllerRef.current?.abort();
    const next = new AbortController();
    controllerRef.current = next;
    return next;
  }, []);

  const finish = useCallback((controller: AbortController): boolean => {
    if (controllerRef.current !== controller) {
      return false;
    }
    controllerRef.current = null;
    return true;
  }, []);

  return { start, finish };
}
