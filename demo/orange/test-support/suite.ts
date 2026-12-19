import { seedStore, type Store } from "./seed";

/** Seeds a fresh store before the file's tests run and returns a getter for it. */
export function useStore(seed = 1): () => Store {
  let store: Store | undefined;
  beforeAll(() => {
    store = seedStore(seed);
  });
  return () => {
    if (!store) throw new Error("store used before beforeAll ran");
    return store;
  };
}
