'use strict';

// One metadata record and individual photo blobs. A write reads the latest
// record inside its transaction, including edits made in another open tab.
const diaryStore = (() => {
    const urls = new Map();
    const ids = new Map();
    let database;
    function open() {
        if (!database) database = new Promise((resolve,reject) => {
            const req = indexedDB.open('campus-food-mobile',1);
            req.onupgradeneeded = () => {
                req.result.createObjectStore('diary');
                req.result.createObjectStore('photos');
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        return database;
    }

    async function transact(write, action) {
        const db = await open();
        return new Promise((resolve,reject) => {
            const tx = db.transaction(['diary','photos'], write ? 'readwrite' : 'readonly');
            const diary = tx.objectStore('diary');
            const photos = tx.objectStore('photos');
            const deleted = [];
            let result;
            const req = diary.get('current');
            req.onsuccess = () => {
                try {
                    const data = req.result ?? {next:1, meals:[], dishes:[], merchants:[], budgets:{}};
                    result = action(data,{
                        add(file) {
                            const id = data.next++;
                            photos.put(file,id);
                            return id;
                        },
                        remove(id) {
                            photos.delete(id);
                            deleted.push(id);
                        },
                        all:() => [photos.getAllKeys(),photos.getAll()],
                        put:(id,file) => photos.put(file,id),
                        reset() {
                            photos.clear();
                            deleted.push(...urls.keys());
                        },
                    });
                    if (write) diary.put(data,'current');
                } catch (error) {
                    reject(error);
                    tx.abort();
                }
            };
            tx.onabort = () => reject(tx.error || new Error('本机存储失败，请检查可用空间。'));
            tx.oncomplete = () => {
                for (const id of deleted) {
                    if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
                    ids.delete(urls.get(id));
                    urls.delete(id);
                }
                resolve(result);
            };
        });
    }

    async function photoUrl(id) {
        if (urls.has(id)) return urls.get(id);
        const db = await open();
        const file = await new Promise((resolve,reject) => {
            const req = db.transaction('photos').objectStore('photos').get(id);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        if (!file) return '';
        if (!urls.has(id)) {
            const url = URL.createObjectURL(file);
            urls.set(id,url);
            ids.set(url,id);
        }
        return urls.get(id);
    }

    function encode(file) {
        return new Promise((resolve,reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
        });
    }

    async function backup() {
        const {data,requests} = await transact(false,(data,photos) => ({data,requests:photos.all()}));
        const [keys,files] = requests.map(req => req.result);
        const photos = {};
        for (const [i,id] of keys.entries()) photos[id] = await encode(files[i]);
        return new Blob([JSON.stringify({format:'campus-food-v1',data,photos})],{type:'application/json'});
    }
    return {transact, photoUrl, photoId:url => ids.get(url), backup};
})();
