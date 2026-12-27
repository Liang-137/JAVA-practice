async function get(path) {
    const response = await apiFetch(path, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
}

async function getPages(path) {
    const size = 100;
    const url = path + (path.includes('?') ? '&' : '?') + 'size=' + size;
    const first = await get(url);
    const items = [...first.items];
    for (let page = 2; (page - 1) * size < first.total; page++) {
        items.push(...(await get(`${url}&page=${page}`)).items);
    }
    return items;
}

let profile;
const accountEvents = location.protocol !== 'file:' && typeof BroadcastChannel === 'function'
    ? new BroadcastChannel('food-account') : null;
if (accountEvents) accountEvents.onmessage = () => location.reload();
window.addEventListener('pageshow', event => {
    if (event.persisted && accountEvents) location.reload();
});

async function apiFetch(path, options = {}) {
    if (mobile) return mobile.request(path, options);
    const headers = new Headers(options.headers);
    if (profile) headers.set('X-Account-Id', profile.id);
    const response = await fetch(path, { ...options, headers });
    if (response.status === 401 && profile) location.reload();
    return response;
}

async function writeApi(path, method, data) {
    const response = await apiFetch('/api/' + path, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    if (!response.ok) {
        const problem = await response.json().catch(() => ({}));
        throw new Error(problem.message || '保存失败，请重试。');
    }
    if (response.status !== 204) return response.json();
}
