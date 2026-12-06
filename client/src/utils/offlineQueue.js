const DB_NAME = 'nordex_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_incidents';

function openQueueDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, {
                    keyPath: 'id',
                    autoIncrement: true,
                });
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export async function enqueueIncident(payload) {
    const db = await openQueueDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const record = {
            ...payload,
            queuedAt: new Date().toISOString(),
        };
        const req = store.add(record);
        req.onsuccess = () => resolve({ ...record, id: req.result });
        req.onerror = () => reject(req.error);
    });
}

export async function getQueuedIncidents() {
    const db = await openQueueDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}

export async function removeQueuedIncident(id) {
    const db = await openQueueDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

export async function flushIncidentQueue(uploadFn) {
    if (!navigator.onLine) {
        return { synced: 0, remaining: (await getQueuedIncidents()).length };
    }

    const items = await getQueuedIncidents();
    let synced = 0;

    for (const item of items) {
        try {
            const formData = new FormData();
            formData.append('title', item.title);
            formData.append('description', item.description);
            formData.append('category', item.category);
            formData.append('longitude', String(item.longitude));
            formData.append('latitude', String(item.latitude));
            if (item.addressText) {
                formData.append('addressText', item.addressText);
            }
            if (item.fileBlob) {
                formData.append('image', item.fileBlob, item.fileName || 'flood-report.jpg');
            }

            await uploadFn(formData);
            await removeQueuedIncident(item.id);
            synced += 1;
        } catch {
            break;
        }
    }

    const remaining = (await getQueuedIncidents()).length;
    return { synced, remaining };
}
