import type { BrandRecord } from '@/modules/admin/brands/types';

const database = 'commerce-admin-demo-brands';
const storeName = 'brands';
const collectionKey = 'collection';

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
          const result = read(current);
          value = result.value;
          if (result.records) store.put(result.records, collectionKey);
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
