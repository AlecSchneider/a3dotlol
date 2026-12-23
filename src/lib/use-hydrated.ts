import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

// False in server HTML and until React can handle events on the page.
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
