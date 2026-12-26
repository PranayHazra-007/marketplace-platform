import { artPrefix, resolveArt } from './product-art';

const databaseName = 'commerce-admin-product-media';
const storeName = 'images';
const prefix = 'product-media:';

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Product image storage is unavailable.'));
    request.onblocked = () => reject(new Error('Product image storage is blocked by another tab.'));
  });
}

export async function persistProductImage(dataUrl: string) {
  return persistProductBlob(await fetch(dataUrl).then((response) => response.blob()));
}
/** Stores any picture or video in the browser media storage and returns its reference. */
export async function persistProductBlob(image: Blob) {
  const id = prefix + crypto.randomUUID();
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(image, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Product image could not be stored.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Product image storage was interrupted.'));
    });
  } finally {
    db.close();
  }
  return id;
}

export async function resolveProductImage(reference: string) {
  if (reference.startsWith(artPrefix)) return resolveArt(reference);
  if (!reference.startsWith(prefix)) return reference;
  const db = await openDatabase();
  try {
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(reference);
      request.onsuccess = () => resolve(request.result as Blob | undefined);
      request.onerror = () =>
        reject(request.error ?? new Error('Product image could not be loaded.'));
    });
    return blob ? URL.createObjectURL(blob) : '';
  } finally {
    db.close();
  }
}

/** Removes a stored file. A catalogue path or an art reference is not stored here, so it is left alone. */
export async function removeProductImage(reference: string) {
  if (!reference.startsWith(prefix)) return;
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).delete(reference);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('The file could not be removed.'));
    });
  } finally {
    db.close();
  }
}
