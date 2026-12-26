import type { BrandRecord } from '@/modules/admin/brands/types';

const database = 'commerce-admin-demo-brands';
const storeName = 'brands';
const collectionKey = 'collection';
const snapshotKey = 'commerce-admin-brands-snapshot-v1';

export function readBrandSnapshot(): BrandRecord[] | null {
  try {
    const value = localStorage.getItem(snapshotKey);
    return value ? (JSON.parse(value) as BrandRecord[]) : null;
  } catch {
    return null;
  }
}

function writeSnapshot(records: BrandRecord[]) {
  try {
    localStorage.setItem(snapshotKey, JSON.stringify(records));
  } catch {
    // IndexedDB remains authoritative if this convenience snapshot cannot be stored.
  }
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Browser brand storage is blocked by another tab.'));
  });
}

export async function accessBrandRecords<T>(
  seed: () => BrandRecord[],
  read: (records: BrandRecord[]) => { value: T; records?: BrandRecord[] },
  mode: IDBTransactionMode = 'readonly',
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = store.get(collectionKey);
      let value: T;
      let failure: unknown;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () =>
        reject(
          failure ?? transaction.error ?? new Error('Brand storage operation was interrupted.'),
        );
      request.onsuccess = () => {
        try {
          const current: BrandRecord[] = request.result ?? seed();
          writeSnapshot(current);
          const result = read(current);
          value = result.value;
          if (result.records) {
            store.put(result.records, collectionKey);
            writeSnapshot(result.records);
          }
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}
