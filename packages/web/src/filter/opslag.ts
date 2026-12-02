// Kleine sleutel-waardeopslag in IndexedDB. Blijft in deze browser op deze computer.
const DB = "privacyfilter";
const STORE = "kv";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fout) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fout(req.error);
  });
}

async function doe<T>(modus: IDBTransactionMode, actie: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, fout) => {
    const tx = db.transaction(STORE, modus);
    const req = actie(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      ok(req.result as T);
    };
    tx.onerror = () => fout(tx.error);
  });
}

export const lees = <T>(sleutel: string) => doe<T | undefined>("readonly", (s) => s.get(sleutel));
export const schrijf = (sleutel: string, waarde: unknown) => doe<void>("readwrite", (s) => s.put(waarde, sleutel));
export const verwijder = (sleutel: string) => doe<void>("readwrite", (s) => s.delete(sleutel));
