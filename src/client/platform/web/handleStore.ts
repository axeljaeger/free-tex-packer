/**
 * Keeps file system handles between visits. Handles can't go into
 * localStorage, but IndexedDB stores them as they are; the browser asks for
 * permission again before the page may use one after a reload.
 */
const DB_NAME = 'free-tex-packer';
const STORE = 'handles';

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
    });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb();
    try {
        return await new Promise<T>((resolve, reject) => {
            const request = action(db.transaction(STORE, mode).objectStore(STORE));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
        });
    } finally {
        db.close();
    }
}

/** The handle saved under `key`, or null when there is none or IndexedDB is unavailable. */
export async function loadHandle<T extends FileSystemHandle>(key: string, kind: T['kind']): Promise<T | null> {
    try {
        const value: unknown = await run('readonly', (store) => store.get(key));
        return value instanceof FileSystemHandle && value.kind === kind ? (value as T) : null;
    } catch {
        return null;
    }
}

export async function saveHandle(key: string, handle: FileSystemHandle): Promise<void> {
    await run('readwrite', (store) => store.put(handle, key));
}

export async function deleteHandle(key: string): Promise<void> {
    try {
        await run('readwrite', (store) => store.delete(key));
    } catch {
        // Nothing saved, nothing to delete.
    }
}
