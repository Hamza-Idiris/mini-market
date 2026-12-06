// IndexedDB - kaydka maxalliga ah (katalog, iibab, meta).
type Store = 'catalog' | 'sales' | 'meta';
let dbp: Promise<IDBDatabase> | null = null;

function open() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('smart-shop-pos', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('catalog', { keyPath: 'id' });
        d.createObjectStore('sales', { keyPath: 'id' });
        d.createObjectStore('meta', { keyPath: 'key' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

async function run<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise<T>((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res((req ? req.result : undefined) as T);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}

export const getAll = <T>(s: Store) => run<T[]>(s, 'readonly', (st) => st.getAll());
export const put = (s: Store, v: unknown) => run<void>(s, 'readwrite', (st) => st.put(v));
export const putMany = (s: Store, vs: unknown[]) => run<void>(s, 'readwrite', (st) => { vs.forEach((v) => st.put(v)); });
export const clearStore = (s: Store) => run<void>(s, 'readwrite', (st) => st.clear());
export async function getMeta<T>(key: string): Promise<T | undefined> {
  const r = await run<{ key: string; value: T } | undefined>('meta', 'readonly', (st) => st.get(key));
  return r?.value;
}
export const setMeta = (key: string, value: unknown) => put('meta', { key, value });
