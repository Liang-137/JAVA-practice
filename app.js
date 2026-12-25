document.querySelector('#rice-logo').innerHTML = sprite('logo');
const main = document.querySelector('#main');
const mobile = window.mobileDiary;
const dialog = document.querySelector('#dialog');

const notification = document.querySelector('#notification');

const mealTypes = { BREAKFAST: '早餐', LUNCH: '午餐', DINNER: '晚餐', SNACK: '加餐' };
const ratingFields = { taste: '味道', valueScore: '性价比', portion: '分量', recommendation: '推荐程度' };
const icons = {
    journal: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18m3-12h5m-5 4h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    store: '<path d="M4 10v11h16V10M2 9l2-6h16l2 6a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0ZM9 21v-7h6v7"/>',
    bag: '<path d="M4 7h16l1 14H3L4 7Zm4 3V6a4 4 0 0 1 8 0v4"/>',
    sliders: '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chart: '<path d="M4 20v-7h4v7zm6 0V4h4v16zm6 0V9h4v11z"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    home: '<path d="m3 10 9-7 9 7M5 9v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/>',
    recipe: '<path d="M5 5a2 2 0 0 1 2-2h13v17H7a2 2 0 0 1-2-2V5Zm0 13a2 2 0 0 1 2-2h13M9 7h7M9 11h5"/>',

    plus: '<path d="M12 5v14M5 12h14"/>',

    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" stroke-width="3"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
    heart: '<path d="M20.8 8.9c0 4.1-8.8 9.1-8.8 9.1S3.2 13 3.2 8.9a4.5 4.5 0 0 1 8.8-1.5 4.5 4.5 0 0 1 8.8 1.5Z"/>',
    star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1.1 6.1-5.5-2.9-5.5 2.9 1.1-6.1-4.4-4.3 6.1-.9Z"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

const emptyFilters = { keyword: '', origin: '', maxPrice: '', category: '', mark: '' };
const modes = { PERSONALIZED: '懂我口味', RANDOM: '随便吃吃', CHEAP: '今天省钱', NEW: '只看没吃过', RATED: '好评优先', VARIETY: '换换口味' };
const state = {
    mode: 'PERSONALIZED', excludeDays: 0,
    metric: 'OVERALL', diarySource: '', rankSource: '',
    canteens: [], stalls: [], merchants: [], dishes: [], meals: [], online: false,
    ...emptyFilters,
    month: campusDate().slice(0, 7),
};
let notificationTimer;
let dialogTrigger;

function icon(name) {
    return `<span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg></span>`;
}

function escape(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

function campusDate() {
    const date = new Date();
    return new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short',
    }).format(date).replace(' ', 'T');
}

function money(value) {
    return `¥${Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

function offlineDirectory() {
    const canteens = [];
    const stalls = [];
    for (const group of campusFloors) {
        let canteen = canteens.find(item => item.name === group.canteen);
        if (!canteen) {
            canteen = { id: canteens.length + 1, name: group.canteen, location: group.campus };
            canteens.push(canteen);
        }
        for (const name of group.stalls) {
            stalls.push({ id: stalls.length + 1, canteenId: canteen.id, name, floor: group.floor });
        }
    }
    return { canteens, stalls, dishes: [], meals: [] };
}

function directory() {
    const canteens = state.canteens.filter(item => item.active !== false);
    return `<section class="directory" aria-label="食堂目录">
        <h2>食堂目录</h2>
        ${canteens.map(canteen => {
            const stalls = state.stalls.filter(stall => stall.canteenId === canteen.id && stall.active !== false);
            const floors = new Map();
            for (const stall of stalls) {
                const floor = stall.floor || '其他档口';
                if (!floors.has(floor)) floors.set(floor, []);
                floors.get(floor).push(stall);
            }
            return `<details name="canteen" class="canteen">
                <summary>${escape(canteen.name)} <small>${escape(canteen.location)} · ${stalls.length} 个档口</small></summary>
                ${[...floors].map(([floor, entries]) => `<details name="floor-${canteen.id}" class="floor">
                    <summary>${escape(floor)} <small>${entries.length} 个档口</small></summary>
                    <div class="stalls">${entries.map(stall => `<button type="button" class="button"
                        data-action="stall" data-id="${stall.id}">${escape(stall.name)}</button>`).join('')}</div>
                </details>`).join('') || '<p>暂无档口</p>'}
            </details>`;
        }).join('')}
    </section>`;
}

function showMenu(place, delivery, trigger) {
    const key = delivery ? 'merchantId' : 'stallId';
    const dishes = state.dishes.filter(d => d[key] === place.id);
    const canteen = state.canteens.find(c => c.id === place.canteenId);
    const path = delivery ? '外卖商家' : [canteen.name, place.floor].filter(Boolean).join(' · ');
    openDialog(place.name, `<p class="muted">${escape(path)}</p>
        <div class="dishes">${dishes.map(card).join('') || '<p>暂无菜品</p>'}</div>
        <div class="dialog-actions">
            <button type="button" class="button button--accent" data-action="add-dish" data-origin="${key}" data-id="${place.id}">添加菜品并记餐</button>
            ${state.online ? `<button class="button" data-action="create-dish" data-origin="${key}" data-id="${place.id}">只添加菜品</button>` : ''}
            ${delivery && place.editable ? `<button class="button" data-action="merchant-name" data-id="${place.id}">修改店名</button>` : ''}
        </div>`, trigger);
}

function editMerchant(trigger, merchant) {
    editForm(merchant ? '修改店名' : '添加外卖商家',
        `<label class="field">商家名称<input name="merchant" value="${escape(merchant?.name)}" maxlength="80" required></label>`,
        '保存商家', trigger, async form => {
            const saved = await writeApi(merchant ? 'merchants/' + merchant.id : 'merchants',
                merchant ? 'PUT' : 'POST', { name: form.elements.merchant.value.trim() });
            if (merchant) {
                Object.assign(merchant, saved);
                state.dishes.filter(d => d.merchantId === merchant.id).forEach(d => d.merchantName = saved.name);
            } else {
                state.merchants.push(saved);
            }
            showMenu(saved, true, trigger);
        });
}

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

function showAuth(register = false) {
    openDialog(register ? '注册账号' : '登录校园食记', `<form class="record-form account-form">
        <label class="field">用户名<input name="username" autocomplete="username" minlength="2" maxlength="32" required placeholder="中文、字母、数字、下划线或短横线"></label>
        <label class="field">密码<input name="password" type="password" minlength="8" maxlength="128" required
            autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="至少 8 位"></label>
        ${register ? '<label class="field">确认密码<input type="password" name="confirm" autocomplete="new-password" required></label>' : ''}
        <p class="form-error" role="alert"></p>
        <button type="submit" class="button button--accent">${register ? '注册并登录' : '登录'}</button>
        <button type="button" class="text-button" id="switch-auth">${register ? '已有账号，去登录' : '没有账号？立即注册'}</button>
    </form>`, document.activeElement);
    const form = dialog.querySelector('form');
    form.querySelector('#switch-auth').onclick = () => showAuth(!register);
    form.onsubmit = async event => {
        event.preventDefault();
        const submit = form.querySelector('[type=submit]');
        const error = form.querySelector('.form-error');
        const username = form.elements.username.value.trim();
        const password = form.elements.password.value;
        if (register && form.elements.confirm.value !== password) {
            error.textContent = '两次输入的密码不一致。';
            return;
        }
        submit.disabled = true;
        try {
            await writeApi(register ? 'auth/register' : 'auth/login', 'POST', { username, password });
            accountEvents?.postMessage('changed');
            location.reload();
        } catch (problem) {
            error.textContent = problem.message;
            submit.disabled = false;
        }
    };
}

async function logout(button) {
    button.disabled = true;
    try {
        await writeApi('auth/logout', 'POST');
        history.replaceState(null, '', location.pathname);
        accountEvents?.postMessage('changed');
        location.reload();
    } catch {
        announce('退出失败，请检查连接后重试。');
        button.disabled = false;
    }
}

async function load() {
    if (location.protocol === 'file:') {
        Object.assign(state, offlineDirectory());
    } else {
        try {
            const response = await apiFetch('/api/me', { signal: AbortSignal.timeout(12000) });
            if (response.status !== 401) {
                if (!response.ok) throw new Error();
                profile = await response.json();
                const [canteens, stalls, merchants, dishes, meals] = await Promise.all([
                    get('/api/canteens'), get('/api/stalls'), get('/api/merchants'),
                    getPages('/api/dishes'), get('/api/meals?size=3'),
                ]);
                Object.assign(state, { canteens, stalls, merchants, dishes, meals: meals.items, online: true });
            }
        } catch {
            main.innerHTML = mobile
                ? '<p class="loading">无法打开本机食记。请允许浏览器存储数据，检查剩余空间后刷新。</p>'
                : '<p class="loading">连接失败，请检查本地服务后刷新页面。</p>';
            return;
        }
    }
    state.dishes.sort((a, b) => a.id - b.id);
    document.querySelector('#source').textContent = location.protocol === 'file:' ? '离线目录' : '';
    main.removeAttribute('aria-busy');
    render();
}

function view() {
    const hash = location.hash.slice(1);
    if (hash === 'explore') return 'mine';
    if (hash === 'categories') return 'catalog';
    return Object.hasOwn(pages, hash) ? hash : 'home';
}

function dayLabel(date) {
    const [month, day] = date.slice(5, 10).split('-').map(Number);
    return `${month}月${day}日`;
}

function place(dish) {
    if (dish.merchantId) return '外卖 · ' + dish.merchantName;
    const canteen = state.canteens.find(entry => entry.id === dish.canteenId);
    const stall = state.stalls.find(entry => entry.id === dish.stallId);
    return [canteen?.name, stall?.floor, stall?.name].filter(Boolean).join(' · ');
}

function photo(dish, { decorate = false } = {}) {
    if (!dish.photoUrl) return `<div class="photo pixel-food">${dishSprite(dish)}</div>`;
    return `<div class="photo"><img src="${escape(dish.photoUrl)}" alt="${decorate ? '' : escape(dish.name)}" loading="lazy"></div>`;
}

function filteredDishes() {
    const keyword = state.keyword.trim().toLocaleLowerCase();
    const category = state.category;
    return state.dishes.filter(dish =>
        (!keyword || `${dish.name} ${place(dish)} ${dish.category} ${dish.flavors.join(" ")}`.toLocaleLowerCase().includes(keyword)) &&
        (!state.origin || dish.source === state.origin || state.origin === 'c' + dish.canteenId || state.origin === 'm' + dish.merchantId) &&
        (!state.maxPrice || Number(dish.price) <= Number(state.maxPrice)) &&
        (!category || dish.category === category) &&
        (!state.mark || dish[state.mark]));
}

function option(value, label, selected) {
    return `<option value="${escape(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escape(label)}</option>`;
}

function filters() {
    return `<div class="filters">
        <label class="search">${icon('search')}<input type="search" aria-label="搜索菜名、口味或店名" maxlength="80" data-filter="keyword" placeholder="搜菜名、口味或店名" value="${escape(state.keyword)}"></label>
        <select data-filter="origin" aria-label="按来源筛选">
            ${sourceOptions(state.origin)}
            <optgroup label="食堂">${state.canteens.map(c => option('c' + c.id, c.name, state.origin)).join('')}</optgroup>
            ${state.merchants.length ? `<optgroup label="外卖商家">${state.merchants.map(m => option('m' + m.id, m.name, state.origin)).join('')}</optgroup>` : ''}
        </select>
        <select data-filter="maxPrice" aria-label="按预算筛选">${option('', '不限预算', state.maxPrice)}${[10, 15, 20, 30].map(price => option(price, `${price} 元以内`, state.maxPrice)).join('')}</select>
        <select data-filter="mark" aria-label="按收藏或踩雷筛选">${option('', '全部标记', state.mark)}${option('favorite', '已收藏', state.mark)}${option('avoided', '已踩雷', state.mark)}</select>
    </div>`;
}

function categoryFilter() {
    const counts = new Map();
    for (const { category } of state.dishes) {
        if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return `<fieldset class="category-filter"><legend>分类</legend>
        <div class="chip-row">${[['', state.dishes.length], ...counts].map(([category, count]) =>
            `<button class="chip" type="button" data-category="${escape(category)}" aria-pressed="${category === state.category}">${escape(category || '全部')} <span class="chip-count">${count}</span></button>`).join('')}</div>
    </fieldset>`;
}

function score(value) {
    return value == null ? '<span class="muted">待评分</span>' : `<span class="score" aria-label="评分 ${Number(value).toFixed(2)}">${icon('star')}${Number(value).toFixed(2)}</span>`;
}

function card(dish) {
    return `<article class="dish">
        ${photo(dish, { decorate: true })}
        <div class="dish-body">
            <div class="dish-title"><h3>${escape(dish.name)}</h3><span class="price">${money(dish.price)}</span></div>
            <p>${escape(place(dish))}</p>
            <div class="tags">${dish.flavors.map(flavor => `<span class="tag">${escape(flavor)}</span>`).join('')}${dish.avoided ? '<span class="tag">已踩雷</span>' : ''}</div>
            <div class="dish-actions">
                <span class="dish-action-label">${score(dish.score)}</span>
                <div class="dish-action-label">
                    <button class="text-button" type="button" data-action="detail" data-id="${dish.id}" aria-label="查看 ${escape(dish.name)}">查看 ${icon('arrow')}</button>
                    <button class="icon-button" type="button" data-action="favorite" data-id="${dish.id}" aria-pressed="${dish.favorite}" aria-label="收藏 ${escape(dish.name)}">${icon('heart')}</button>
                </div>
            </div>
        </div>
    </article>`;
}

function empty(title, detail) {
    return `<div class="empty"><strong>${title}</strong><p>${detail}</p></div>`;
}

function results() {
    return `<p class="filter-note" id="match-count" role="status"></p><div id="results" class="dishes dishes--list"></div>`;
}

function renderResults() {
    const destination = document.querySelector('#results');
    if (!destination) return;
    const dishes = filteredDishes();
    document.querySelector('#match-count').textContent = `${dishes.length} 道菜`;
    destination.innerHTML = dishes.length ? dishes.map(card).join('') :
        empty('没有找到符合条件的菜', '试试更换关键词或放宽筛选条件。');
}

function recommendationControls(label) {
    return `<div class="recommend-controls">
        <label class="field">推荐模式<select id="mode">${Object.entries(modes).map(([k,v]) => option(k,v,state.mode)).join('')}</select></label>
        <label class="field">避开近期吃过的菜<select id="excludeDays">
            ${[[0,'不限'],[1,'排除今天'],[3,'近三天不重复'],[7,'一周不重样']].map(([k,v]) => option(k,v,state.excludeDays)).join('')}
        </select></label>
        <button class="button button--accent" type="button" data-action="recommend" ${state.dishes.length ? '' : 'disabled'}>${icon('dice')}${label}</button>
    </div>`;
}

function incrementButton(id, item) {
    return `<button type="button" class="button repeat" data-action="increment" data-meal="${id}" data-id="${item.dishId}"
        aria-label="${escape(item.dishName)}本餐加一份" ${item.quantity >= 100 ? 'disabled' : ''}>本餐加一份</button>`;
}

function repeatButton(id) {
    return `<button type="button" class="button new-meal" data-action="repeat" data-meal="${id}">再吃一次 · 新增一餐</button>`;
}

function heading(title, parent, extra = '') {
    return `<header>${parent ? `<a href="#${parent}" aria-label="返回">${icon('back')}</a>` : ''}
        <h1>${title}</h1>${extra}</header>`;
}

function entry(symbol, title, detail, target) {
    const link = target.startsWith('#');
    const tag = link ? 'a' : 'button';
    return `<${tag} class="entry" ${link ? `href="${target}"` : `type="button" data-action="${target}"`}>
        ${icon(symbol)}<span><strong>${escape(title)}</strong><small>${escape(detail)}</small></span>${icon('chevron')}
    </${tag}>`;
}

function destinations() {
    return `<section><h2>用餐地点</h2>
        ${entry('store', '校内食堂', '按食堂、楼层和档口找菜', '#canteens')}
        ${entry('bag', '外卖商家', '查看商家和外卖菜品', '#delivery')}
    </section>`;
}

function homePage() {
    return `${heading('今天吃什么？')}
        <section class="hero"><h2>今日推荐</h2><div id="pick" aria-live="polite">${sprite('noodles')}
            <strong>${state.dishes.length ? '挑选中…' : '今天的第一道菜'}</strong>
            <a class="button button--accent" href="#canteens">去选档口</a></div></section>
        ${destinations()}
        <section><h2>帮我选</h2>
            ${entry('sliders', '按条件推荐', '按预算、口味和用餐记录挑选', '#recommend')}
            ${entry('dice', '随机选一道', '随机抽取，自动排除踩雷菜品', 'random')}
        </section>
        <section><h2>我的食记</h2>
            ${entry('heart', '我的收藏', '查看收藏的菜品', 'browse-favorites')}
            ${entry('clock', '最近吃过', '回顾最近三餐，或再吃一次', 'recent')}
        </section>`;
}

async function loadPick() {
    const panel = document.querySelector('#pick');
    if (!panel || !state.online || !state.dishes.length) return;
    try {
        const choices = await get('/api/recommendations/personalized?mode=PERSONALIZED');
        if (!choices.length) {
            panel.querySelector('strong').textContent = '暂时没有可推荐的菜';
            return;
        }
        function draw(index) {
            const dish = choices[index].dish;
            panel.innerHTML = `<button class="feature-food" type="button" title="查看推荐理由">
                ${dishSprite(dish)}<strong>${escape(dish.name)}</strong>
                <small>${escape(place(dish))} · ${money(dish.price)}</small></button>
                <div class="pick-buttons"><button type="button" class="button button--accent" id="swap">换一道</button>
                <button type="button" class="button" data-action="record" data-id="${dish.id}">记一餐</button></div>`;
            const detail = panel.querySelector('.feature-food');
            detail.onclick = () => showDish(dish, detail, {choices, index, mode:'PERSONALIZED'});
            panel.querySelector('#swap').onclick = () => choices.length > 1
                ? draw((index + 1) % choices.length) : announce('目前只有一道可推荐的菜');
        }
        draw(0);
    } catch {
        panel.querySelector('strong').textContent = '暂时无法读取推荐';
    }
}

function showRecent(trigger) {
    const recent = state.meals.map(meal => `<section class="recent-meal">${meal.items.map(item => `<div class="recent-row"><div>
        <strong>${escape(item.dishName)} × ${item.quantity}</strong>
        <small>${dayLabel(meal.eatenAt)} · ${mealTypes[meal.mealType]} · ${money(item.paidAmount)}</small></div>
        ${incrementButton(meal.id,item)}</div>`).join('')}${repeatButton(meal.id)}</section>`).join('');
    openDialog('最近吃过', `${recent || '<p>还没有用餐记录。</p>'}<a class="button" href="#diary">查看全部食记</a>`, trigger);
}

function deliveryPage() {
    const add = state.online ? '<button class="button" data-action="merchant-name">＋ 添加商家</button>' : '';
    return `${heading('外卖商家', 'catalog', add)}
        ${state.merchants.map(m => `<button class="entry" data-action="merchant" data-id="${m.id}">
            ${icon('bag')}<span><strong>${escape(m.name)}</strong>
            <small>${state.dishes.filter(d => d.merchantId === m.id).length} 道菜</small></span>${icon('chevron')}</button>`).join('') ||
            empty('暂无外卖商家', state.online ? '点击「添加商家」录入店名。' : '连接本地服务后可以查看和添加外卖商家。')}`;
}

function catalogPage() {
    const picking = view() === 'recommend';
    const title = picking ? heading('按条件推荐', 'home') : heading('菜谱');
    if (!state.dishes.length) {
        const message = state.online ? empty('还没有菜品', '选择食堂档口或外卖商家，添加第一道菜。') :
            '<p class="muted">离线时只提供食堂目录。</p>';
        return title + destinations() + message;
    }
    return `${title}${picking ? '' : destinations()}
        <section><div class="panel-title"><h2>筛选菜品</h2>
            <button type="button" class="text-button" data-action="reset">清除筛选</button></div>
            ${filters()}${categoryFilter()}
            ${picking ? recommendationControls('帮我选一道') : '<a class="button" href="#recommend">按当前条件推荐</a>'}
        </section>
        <section aria-label="菜品列表">${results()}</section>`;
}

function minePage() {
    const favorites = state.dishes.filter(d => d.favorite).length;
    const avoided = state.dishes.filter(d => d.avoided).length;
    return `<header class="profile">
        <div class="portrait">${sprite('logo')}</div>
        <div><span>我的食记</span><h1>${escape(profile?.displayName || '离线浏览')}</h1></div>
        ${mobile ? '<button class="button" data-action="device">备份与恢复</button>' :
            profile ? '<button class="button" data-action="logout">退出登录</button>' : ''}
    </header>
    ${mobile ? mobile.deviceInfo() : ''}
    <section class="marks"><h2>菜品标记</h2>
        ${entry('heart', '我的收藏', favorites + ' 道菜', 'browse-favorites')}
        ${entry('close', '踩雷记录', avoided + ' 道菜', 'browse-avoided')}
    </section>
    <section class="analysis"><h2>统计与分析</h2>
        ${entry('journal', '月度账单', '消费明细与每月预算', '#report')}
        ${entry('chart', '个人口味榜', '按评分查看历史榜单', '#rank')}
    </section>
    <section class="mine-explore"><h2>食堂探索</h2>
        <div id="diary-contents" aria-live="polite"></div>
    </section>`;
}

function sourceOptions(selected) {
    return option('', '全部来源', selected) + option('CANTEEN','食堂',selected) + option('DELIVERY','外卖',selected);
}

function diaryPage() {
    const page = view();
    const titles = {diary: '食记', report: '月度账单', rank: '个人口味榜'};
    const metrics = {OVERALL:'综合评分', TASTE:'味道', VALUE:'性价比', PORTION:'分量', RECOMMENDATION:'推荐程度'};
    const month = `<input aria-label="选择月份" type="month" id="month" value="${escape(state.month)}">`;
    const source = page === 'rank' ? 'rankSource' : 'diarySource';
    const select = `<select aria-label="筛选来源" id="${source}">${sourceOptions(state[source])}</select>`;
    const controls = {
        diary: month + select,
        report: month,
        rank: `<select aria-label="评分维度" id="metric">${Object.entries(metrics).map(([k,v]) => option(k,v,state.metric)).join('')}</select>` + select,
    };
    return `${heading(titles[page], page === 'diary' ? '' : 'mine', page === 'diary' ? '<a href="#report">月度账单</a>' : '')}
        <div class="fields">${controls[page]}</div><div id="diary-contents" aria-live="polite"></div>`;
}

function bars(entries, labels = {}) {
    const max = Math.max(0.01, ...entries.map(entry => entry.amount));
    return entries.map(({label, amount}) => `<div class="bar-row">
        <span>${escape(Object.hasOwn(labels, label) ? labels[label] : label)}</span>
        <progress max="${max}" value="${amount}" aria-label="${escape(label)}"></progress>
        <strong>${money(amount)}</strong></div>`).join('');
}

function spendingTrend({trend, previousTotal, changeAmount, changePercent}) {
    const peak = Math.max(...trend.map(point => point.totalAmount), 0.01);
    const delta = changeAmount === 0 ? '与上月持平' :
        `比上月${changeAmount > 0 ? '多' : '少'}花 ${money(Math.abs(changeAmount))}`;
    const rate = changePercent == null ? '上月为零，不计算环比' :
        `环比 ${changePercent > 0 ? '+' : ''}${changePercent}%`;
    return `<section class="insight spending-trend">
        <h2>近六个月消费</h2>
        <p class="month-change"><strong>${delta}</strong><span>${rate}</span></p>
        <small>上月实付 ${money(previousTotal)}</small>
        <ol>${trend.map(({month, totalAmount}) => `<li>
            <time datetime="${month}">${month}</time>
            <div aria-hidden="true"><i style="width:${totalAmount / peak * 100}%"></i></div>
            <b>${money(totalAmount)}</b></li>`).join('')}</ol>
    </section>`;
}

function spendingBreakdown({summary, sources}) {
    const groups = ['CANTEEN', 'DELIVERY'].map(source => sources.find(group => group.source === source));
    const names = ['食堂', '外卖'];
    const total = summary.totalAmount;
    return `<section class="insight spending-share">
        <h2>食堂与外卖</h2>
        ${total ? `<div class="share-ring" aria-hidden="true" style="--campus:${groups[0].sharePercent}%">
            <strong>实付<br>${money(total)}</strong></div>` :
            '<p>本月实付为零，暂无消费占比。</p>'}
        ${groups.map(({amount, sharePercent}, i) => `<div class="share-label source-${i}">
            <strong>${names[i]}</strong><b>${money(amount)}</b><span>${total ? sharePercent + '%' : '—'}</span>
        </div>`).join('')}
    </section>`;
}

function spendingPlaces({sources, summary}) {
    if (!summary.mealCount) return '';
    return `<section class="insight spending-places"><h2>档口与商家明细</h2>
        <small>按实付从高到低排列，百分比为占本月总餐费的比例。</small>
        <div class="place-columns">${sources.map(group => {
            const campus = group.source === 'CANTEEN';
            return `<div class="source-${campus ? 0 : 1}">
                <h3>${campus ? '食堂档口' : '外卖商家'} · ${money(group.amount)}</h3>
                ${group.children.length ? `<ol>${group.children.map(place => `<li>
                    <div><strong>${escape(place.name)}</strong>
                    ${campus ? `<small>${escape([place.canteenName, place.floor].filter(Boolean).join(' · '))}</small>` : ''}</div>
                    <div><b>${money(place.amount)}</b><small>${summary.totalAmount ? place.sharePercent + '%' : '—'}</small></div>
                    <div class="place-meter" aria-hidden="true"><i style="width:${place.sharePercent}%"></i></div>
                </li>`).join('')}</ol>` : '<p class="muted">本月暂无记录</p>'}
            </div>`;
        }).join('')}</div>
    </section>`;
}

function monthlyPanel(report, full) {
    const {expense, budget, remaining, change} = report;
    const peak = Math.max(...expense.days.map(day => day.amount));
    const days = expense.days.filter(day => day.mealCount);
    const delta = change === 0 ? '与上月持平' : `比上月${change > 0 ? '多' : '少'}花 ${money(Math.abs(change))}`;
    return `<section class="insight">
        <div class="panel-title"><h2>餐费预算</h2>
            <button type="button" class="button" data-action="budget" data-amount="${budget ?? ''}">${budget ? '修改预算' : '设置预算'}</button>
        </div>
        ${budget ? `<progress class="budget-meter" aria-label="预算使用进度" max="${budget}" value="${Math.min(budget,expense.totalAmount)}"></progress>
            <p>预算 ${money(budget)} · <strong class="${remaining < 0 ? 'over' : ''}">${remaining < 0 ? '已超支' : '剩余'} ${money(Math.abs(remaining))}</strong></p>` :
            '<p class="muted">设置这个月的餐费上限，随时了解剩余额度。</p>'}
    </section>
    ${full ? `<div class="report-charts">${spendingTrend(full)}${spendingBreakdown(full)}</div>
        ${spendingPlaces(full)}` : `<section class="insight"><p>消费趋势与来源明细暂时无法加载。</p>
            <button class="button" data-action="retry-diary">重新加载</button></section>`}
    <section class="insight"><h2>每日消费与饮食偏好</h2>
        ${days.length ? `${full ? '' : `<p>${delta}。</p>`}${report.uniqueDishes ? `<p>食堂尝过 <b>${report.uniqueDishes}</b> 道菜，其中 <b>${report.newDishes}</b> 道是第一次吃。</p>
        <p>最常去 <b>${escape(report.frequentCanteen)}</b> · 最常吃 <b>${escape(report.frequentDish)}</b></p>` : ''}
        <h3>每日消费 · 峰值 ${money(peak)}</h3>
        <div class="daily-chart">${expense.days.map(({date,amount},index) => `<div title="${date} · ${money(amount)}">
            <i style="height:${peak ? amount / peak * 100 : 0}%"></i><small>${index % 5 === 0 ? index + 1 : ''}</small></div>`).join('')}</div>
        <details class="expense"><summary>查看逐日消费</summary><ul>${days.map(({date,amount}) =>
            `<li><time datetime="${date}">${dayLabel(date)}</time><span>${money(amount)}</span></li>`).join('')}</ul></details>
        ${report.canteens.length ? `<div class="split"><div><h3>食堂消费</h3>${bars(report.canteens)}</div><div><h3>食堂各餐次消费</h3>${bars(report.mealTypes, mealTypes)}</div></div>` : ''}` :
        '<p>这个月还没有用餐记录，记下第一餐后即可查看消费图表。</p>'}
    </section>`;
}

const badgeArt = {
    初来乍到: 'noodles', 食堂常客: 'calendar', 美食探险家: 'compass', 校园美食家: 'trophy',
    忠实粉丝: 'heart', 美食评论家: 'review', 摄影达人: 'camera',
};

function progressMeter(label, count, goal) {
    const percent = Math.min(100, 100 * count / Math.max(1, goal));
    return `<div class="meter"><div role="progressbar" aria-label="${escape(label)}" aria-valuemin="0"
        aria-valuenow="${Math.min(count, goal)}" aria-valuemax="${goal}"><i style="width:${percent}%"></i></div>
        <b>${count} / ${goal}</b></div>`;
}

function badgeCard(b) {
    const tiers = ['未解锁', '铜牌', '银牌', '金牌'];
    const graded = b.thresholds.length > 1;
    const complete = b.level === b.thresholds.length;
    const status = graded ? tiers[b.level] : b.unlocked ? '已解锁' : '未解锁';
    const style = graded ? 'tier-' + b.level : b.unlocked ? 'won' : '';
    return `<article class="medal ${style}">
        <div class="badge-top">${sprite(badgeArt[b.title] || 'star')}<strong>${escape(b.title)}</strong></div>
        <small>${escape(b.rule)}</small>
        <div class="badge-progress">
            <div class="tier-line"><b>${status}</b>
                ${graded ? `<small>${complete ? '已满级' : '下一档 · ' + tiers[b.level+1]}</small>` : ''}
            </div>
            ${complete ? '' : progressMeter(b.title,b.count,b.goal)}
        </div>
    </article>`;
}

function explorationPanel({canteens, badges}) {
    const visited = canteens.reduce((sum,c) => sum + c.visited, 0);
    const total = canteens.reduce((sum,c) => sum + c.total, 0);
    const earned = badges.filter(b => b.unlocked).length;
    return `<div class="expedition">
        <div class="explore-total">${sprite('compass')}<div>已探索档口<strong>${visited} / ${total}</strong></div></div>
        <div class="routes">${canteens.map(c => `<div><strong>${escape(c.name)}</strong>
            ${progressMeter(c.name,c.visited,c.total)}</div>`).join('') || '暂无档口'}
            <small>按历史用餐记录去重，已归档档口不计入。</small></div>
        </div>
        <section class="achievements"><h2>美食成就 <span>已解锁 ${earned} / ${badges.length}</span></h2>
        <div class="medals">${badges.map(badgeCard).join('')}</div></section>`;
}

const lightbox = document.querySelector('#lightbox');
lightbox.addEventListener('click', () => lightbox.close());
lightbox.addEventListener('close', () => lightbox.querySelector('img').removeAttribute('src'));

function thumbnail(url, name) {
    return `<button type="button" class="thumbnail" data-action="zoom">
        <img loading="lazy" src="${escape(url)}" alt="放大查看${escape(name)}的用餐照片"></button>`;
}

const starLayers = `<span>${icon('star').repeat(5)}</span>`.repeat(2);

function meanScore(scores) {
    return scores.length ? scores.reduce((sum,n) => sum + n,0) / scores.length : 0;
}

function diaryDish(mealId, item) {
    const average = meanScore(Object.values(item.rating || {}));
    return `<div class="diary-dish">
        <div class="dish-title"><strong>${escape(item.dishName)} × ${item.quantity}</strong>
            ${incrementButton(mealId,item)}</div>
        <small>${item.source === 'DELIVERY' ? '外卖 · ' + escape(item.merchantName) : '食堂'} · ${money(item.paidAmount)}</small>
        ${average ? `<div class="diary-score" aria-label="评分 ${average} 星">
            <div class="star-track" style="--fill:${average*20}%">${starLayers}</div>
            ${Number(average.toFixed(2))}</div>` : '<small>未评分</small>'}
        ${item.comment ? `<div class="dish-comment">${escape(item.comment)}</div>` : ''}
        <div class="visit-images">${item.photos.map(url => thumbnail(url,item.dishName)).join('')}</div>
    </div>`;
}

let diaryRequest = 0;
async function renderDiary() {
    const destination = document.querySelector('#diary-contents');
    if (!destination) return;
    if (!state.online) {
        destination.textContent = '请连接本地服务查看食记。';
        return;
    }
    const request = ++diaryRequest;
    const month = encodeURIComponent(state.month);
    if (!destination.querySelector('.meal')) destination.textContent = '正在读取食记…';
    try {
        const source = state.diarySource ? '&source=' + state.diarySource : '';
        const page = view();
        let html;
        if (page === 'mine') {
            html = explorationPanel(await get('/api/exploration'));
        } else if (page === 'rank') {
            const ranks = await get('/api/rankings?metric=' + state.metric + (state.rankSource ? '&source=' + state.rankSource : ''));
            html = ranks.length ? `<ol>${ranks.map(rank => `<li class="rank"><span>${rank.rank}</span>
                <div><strong>${escape(rank.name)}</strong><small>${rank.ratingCount} 次评价</small></div>${score(rank.score)}</li>`).join('')}</ol>` :
                empty('还没有评分', '记餐时填写评分后即可查看榜单。');
        } else if (page === 'report') {
            const [report, full] = await Promise.all([
                get('/api/statistics/report?month=' + month),
                get('/api/statistics/monthly-report?month=' + month).catch(() => null)
            ]);
            html = metricsPanel(report.expense) + monthlyPanel(report, full);
        } else {
            const [meals, expense] = await Promise.all([getPages('/api/meals?month=' + month + source),
                get('/api/statistics/monthly?month=' + month + source)]);
            html = metricsPanel(expense) + (source ? '<small>统计只计所选来源，以下记录显示整餐。</small>' : '') +
                (meals.length ? `<ul>${meals.map(meal => `<li class="meal">
                    <div class="panel-title"><time datetime="${escape(meal.eatenAt)}">${dayLabel(meal.eatenAt)} · ${mealTypes[meal.mealType]} ${escape(meal.eatenAt.slice(11,16))}</time>
                    <strong>${money(meal.totalAmount)}</strong></div>
                    ${meal.items.map(item => diaryDish(meal.id,item)).join('')}
                    ${meal.note ? `<p>备注：${escape(meal.note)}</p>` : ''}${mealActions(meal.id)}
                </li>`).join('')}</ul>` : empty('这个月暂无符合条件的记录', '点击「记一餐」添加记录。'));
        }
        if (request === diaryRequest) destination.innerHTML = html;
    } catch {
        if (request === diaryRequest) destination.innerHTML = '<p>读取食记失败，请检查连接。</p><button class="button" data-action="retry-diary">重新加载</button>';
    }
}

function metricsPanel({totalAmount,mealCount,averagePerMeal}) {
    return `<div class="metrics">
        <div><small>本月餐费</small><strong>${money(totalAmount)}</strong></div>
        <div><small>用餐次数</small><strong>${mealCount}</strong></div>
        <div><small>平均每餐</small><strong>${money(averagePerMeal)}</strong></div>
    </div>`;
}

function editBudget(trigger) {
    const month = state.month;
    const amount = trigger.dataset.amount;
    editForm(month + ' 餐费预算', `<label class="field">预算金额（元）<input name="amount" type="number" min="0.01" max="99999999.99" step=".01"
        value="${amount}" ${amount ? '' : 'required'}></label>${amount ? '<small>清空金额并保存可取消本月预算。</small>' : ''}`,
        '保存预算', trigger, form => {
            const value = form.elements.amount.value;
            return writeApi('budgets/' + month, value ? 'PUT' : 'DELETE', value ? { amount: Number(value) } : undefined);
        });
}

const pages = {
    home: homePage, catalog: catalogPage, recommend: catalogPage, delivery: deliveryPage,
    canteens: () => heading('校内食堂', 'catalog') + directory(),
    diary: diaryPage, mine: minePage, report: diaryPage, rank: diaryPage,
};

function isGuest() {
    return !profile && location.protocol !== 'file:';
}

function render() {
    if (main.hasAttribute('aria-busy')) return;
    notification.textContent = '';
    const current = view();
    const locked = isGuest() && current !== 'home';
    const active = locked ? 'home' : current;
    const tab = {canteens:'catalog', delivery:'catalog', recommend:'catalog', report:'mine', rank:'mine'}[active] || active;
    document.querySelectorAll('#navigation [data-view]').forEach(link => {
        if (link.dataset.view === tab) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    document.querySelector('#navigation [data-action=login]').hidden = !isGuest();
    main.dataset.page = active;
    main.innerHTML = pages[active]();
    if (active === 'home') loadPick();
    renderResults();
    renderDiary();
    if (locked) showAuth();
}

function announce(message) {
    clearTimeout(notificationTimer);
    notification.textContent = message;
    notificationTimer = setTimeout(() => { notification.textContent = ''; }, 3300);
}

function openDialog(title, content, trigger) {
    notification.textContent = '';
    dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title">${escape(title)}</h2>
        <button class="icon-button" type="button" data-action="close" aria-label="关闭" autofocus>${icon('close')}</button></div>
        <div class="dialog-content">${content}</div>`;
    dialog.scrollTop = 0;
    if (dialog.querySelector('[name=category]') || dialog.querySelector('#meal-form')) {
        const categories = new Set(['米饭','面食','小吃','饮品','甜品','其他', ...state.dishes.map(d => d.category)]);
        dialog.insertAdjacentHTML('beforeend', `<datalist id="categories">${[...categories].map(c => option(c,c)).join('')}</datalist>`);
    }
    if (!dialog.open) {
        dialogTrigger = trigger;
        dialog.showModal();
    } else {
        dialog.querySelector('[autofocus]').focus();
    }
}

async function recommend(trigger) {
    trigger.disabled = true;
    try {
        const random = trigger.dataset.action === 'random';
        if (!state.dishes.length) {
            openDialog('还没有菜品', destinations(), trigger);
            return;
        }
        const ids = new Set((random ? state.dishes : filteredDishes()).map(item => item.id));
        const mode = random ? 'RANDOM' : state.mode;
        const ranked = await get(`/api/recommendations/personalized?mode=${mode}&excludeDays=${random ? 0 : state.excludeDays}`);
        if (!trigger.isConnected) return;
        const choices = ranked.filter(item => ids.has(item.dish.id));
        if (!choices.length) {
            openDialog('没有符合条件的推荐', '<p>请调整推荐模式、排除天数或筛选条件，已踩雷的菜品会自动排除。</p>', trigger);
            return;
        }
        showDish(choices[0].dish, trigger, { choices, index: 0, mode });
    } catch {
        openDialog('推荐暂时不可用', '<p>请检查本地服务连接，稍后重试。</p>', trigger);
    } finally {
        trigger.disabled = false;
    }
}

function showDish(dish, trigger, recommendation) {
    const choice = recommendation?.choices[recommendation.index];
    openDialog(recommendation ? '这次就吃这一道？' : dish.name, `
        ${photo(dish, { decorate: !recommendation })}
        ${recommendation ? `<div class="dish-title"><h3>${escape(dish.name)}</h3><span class="price">${money(dish.price)}</span></div>` : `<p class="price">${money(dish.price)}</p>`}
        <p class="muted">${escape([place(dish), dish.category, ...dish.flavors].filter(Boolean).join(' · '))}</p>
        <p>${score(dish.score)}</p>
        ${recommendation ? `<section class="recommendation">
            <strong>推荐理由 · ${recommendation.index + 1} / ${recommendation.choices.length}</strong>
            <p>${escape(choice.reason)}</p>
            ${recommendation.mode === 'PERSONALIZED' ? `<details><summary>推荐分 ${choice.points.toFixed(1)} / 100</summary>
            <p>口味匹配 35% · 历史评分 30% · 食用次数 15% · 距上次用餐时间 15% · 收藏 5%。同分时随机排序。</p></details>` : ''}
        </section>` : ''}
        <div class="dialog-actions">
            <button class="button button--accent" type="button" data-action="record" data-id="${dish.id}">${icon('plus')} 记一餐</button>
            <button class="button" data-action="favorite" data-id="${dish.id}">${dish.favorite ? '取消收藏' : '收藏'}</button>
            ${dish.editable ? `<button class="button" data-action="metadata" data-id="${dish.id}">编辑菜品</button>` : ''}
            ${recommendation ? (recommendation.choices.length > 1 ? '<button type="button" class="button" id="next-choice">换一道</button>' : '') : `<button class="button" type="button" data-action="avoided" data-id="${dish.id}">${dish.avoided ? '取消踩雷' : '标记踩雷'}</button>`}
        </div>
        <section id="visits" aria-live="polite">正在读取用餐记录…</section>`, trigger);
    const next = dialog.querySelector('#next-choice');
    if (next) next.onclick = () => {
        const { choices, index } = recommendation;
        const nextIndex = (index + 1) % choices.length;
        showDish(choices[nextIndex].dish, trigger, { choices, index: nextIndex, mode: recommendation.mode });
    };
    loadVisits(dish.id, dialog.querySelector('#visits'));
}

async function loadVisits(id, section) {
    try {
        const visits = await getPages(`/api/dishes/${id}/experiences`);
        section.innerHTML = `<h3>用餐记录 · ${visits.length} 次</h3>` + visits.map(({ mealId, eatenAt, item, photos }) => {
            const ratings = item.rating ? Object.entries(ratingFields)
                .map(([key, title]) => `<span>${title} ${item.rating[key]}/5</span>`).join('') : '未评分';
            return `<article class="visit">
                <strong>${escape(eatenAt.slice(0, 16).replace('T', ' '))}</strong> · ${item.quantity} 份 · ${money(item.paidAmount)}
                <div class="ratings">${ratings}</div>
                ${item.comment ? `<p>${escape(item.comment)}</p>` : ''}
                <div class="visit-images">${photos.map(url => `<div>${thumbnail(url,item.dishName)}
                    <button class="text-button" data-action="replace-photo" data-id="${id}" data-url="${escape(url)}">替换</button>
                    <button class="text-button" data-action="delete-photo" data-id="${id}" data-url="${escape(url)}">删除</button></div>`).join('')}</div>
                <button class="text-button" data-action="append-photo" data-meal="${mealId}" data-id="${id}">补传照片</button>
                ${incrementButton(mealId,item)}${mealActions(mealId)}
            </article>`;
        }).join('');
    } catch {
        section.textContent = '用餐记录读取失败，请重新打开菜品。';
    }
}

function managePhoto(trigger) {
    const {action, url, meal, id} = trigger.dataset;
    const deleting = action === 'delete-photo';
    const adding = action === 'append-photo';
    const title = deleting ? '删除这张照片？' : adding ? '补传照片' : '替换照片';
    const fields = (url ? `<img class="preview-photo" src="${escape(url)}" alt="原照片">` : '') +
        (deleting ? '<p>删除后无法恢复，用餐记录和评分将保留。</p>' :
            `<label class="field">选择照片（JPEG 或 PNG）<input type="file" name="upload" accept="image/jpeg,image/png" ${adding ? 'multiple' : ''} required></label>`);
    editForm(title, fields, deleting ? '删除照片' : '保存照片', trigger, async form => {
        const path = adding ? `/api/meals/${meal}/dishes/${id}/photos` : url;
        const body = deleting ? undefined : new FormData();
        if (body) for (const file of form.elements.upload.files) body.append(adding ? 'photos' : 'file', file);
        const result = await apiFetch(path, {method: deleting ? 'DELETE' : adding ? 'POST' : 'PUT', body});
        if (!result.ok) throw new Error((await result.json().catch(() => ({}))).message || '操作失败，请检查照片大小。');
        await refreshMeals();
        const dish = state.dishes.find(d => d.id === Number(id));
        if (dish) showDish(dish, trigger);
    });
}

function suggestedMealType(time) {
    const hour = Number(time.slice(0, 2));
    return hour >= 5 && hour < 10 ? 'BREAKFAST' : hour >= 10 && hour < 15 ? 'LUNCH' : 'DINNER';
}

function record(dish, trigger, origin) {
    if (!state.online) {
        openDialog('连接本地食记', `<p>请先在项目目录运行 <code>.\\build.ps1 run</code>，再打开本地网页保存记录。</p>
            <a class="button button--accent" href="http://127.0.0.1:8080/prototype/index.html#catalog">打开本地食记</a>`, trigger);
        return;
    }
    if (!origin && !dish && trigger.dataset.action === 'record') {
        const existing = state.dishes.length
            ? entry('recipe', '已有菜品', '可同时记录食堂和外卖菜品', 'existing-meal')
            : '<p>先选择用餐地点，再添加菜品。</p>';
        openDialog('记一餐', existing + destinations(), trigger);
        return;
    }
    const now = campusDate();
    const mealType = suggestedMealType(now.slice(11));
    const item = origin || { dishId: dish?.id ?? '' };
    openReceipt({ eatenAt: now, mealType, items: [item] }, trigger, origin ? '添加菜品并记一餐' : '记一餐');
}

async function repeatMeal(id, trigger) {
    trigger.disabled = true;
    try {
        const response = await apiFetch(`/api/meals/${id}/repeat`, {signal: AbortSignal.timeout(10000)});
        if (!response.ok) throw new Error((await response.json()).message || '无法复制这餐，请重新选择菜品。');
        const draft = await response.json();
        if (trigger.isConnected && (!dialog.contains(trigger) || dialog.open))
            openReceipt(draft, trigger, '再吃一次 · 新增一餐');
    } catch (error) {
        const message = error.name === 'Error' ? error.message : '读取失败，请稍后重试。';
        if (dialog.contains(trigger)) trigger.textContent = message;
        else announce(message);
    } finally {
        trigger.disabled = false;
    }
}

async function incrementMeal(id, trigger) {
    const dishId = trigger.dataset.id;
    trigger.disabled = true;
    try {
        const updated = await writeApi(`meals/${id}/dishes/${dishId}/increment`, 'POST');
        state.meals = state.meals.map(meal => meal.id === id ? updated : meal);
        if (trigger.isConnected && dialog.contains(trigger)) {
            const visits = trigger.closest('#visits');
            if (visits) await loadVisits(dishId,visits);
            else showRecent(dialogTrigger);
        }
        if (['diary','report','mine'].includes(view())) await renderDiary();
        announce('已加一份，本餐合计 ' + money(updated.totalAmount));
    } catch (error) {
        trigger.disabled = false;
        announce(error.message);
        if (dialog.contains(trigger)) trigger.textContent = error.message;
    }
}

function openReceipt(meal, trigger, title) {
    openDialog(title, `<form class="record-form" id="meal-form">
        ${meal.note !== undefined ? '<small>可调整新一餐的时间，保留原份数与实付。评分、评价和照片需重新填写，保存后原记录不变。</small>' : ''}
        ${mealFields(meal)}
        <div class="line-actions">
            <button type="button" class="button" data-add-line="existing" ${state.dishes.some(d => d.available) ? '' : 'hidden'}>＋ 已有菜品</button>
            <button type="button" class="button" data-add-line="stall">＋ 食堂新菜</button>
            <button type="button" class="button" data-add-line="delivery" ${state.merchants.length ? '' : 'hidden'}>＋ 外卖新菜</button>
        </div>
        ${state.merchants.length ? '' : '<small>如需添加外卖，请先到「外卖商家」创建商家。</small>'}
        <p class="form-error" role="alert"></p>
        <div class="dialog-actions"><button class="button button--accent" type="submit">保存用餐记录</button>
        <button class="button" type="button" data-action="close">取消</button></div>
    </form>`, trigger);
    refreshLines(dialog.querySelector('#meal-form'));
}

function refreshLines(form) {
    const rows = form.querySelectorAll('[data-item]');
    rows.forEach((row, i) => {
        row.querySelector('legend').textContent = `第 ${i + 1} 道菜`;
        row.elements.photos.setAttribute('aria-label', `第 ${i + 1} 道菜的照片`);
        const remove = row.querySelector('[data-remove-line]');
        remove.hidden = rows.length === 1;
        remove.setAttribute('aria-label', `移除第 ${i + 1} 道菜`);
    });
    form.querySelectorAll('[data-add-line]').forEach(button => button.disabled = rows.length >= 30);

    form.querySelector('.form-error').textContent = '';
    updateTotal(form);
}

dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-add-line], [data-remove-line]');
    if (!button) return;
    const form = button.form;
    const lines = form.querySelector('.lines');
    if (button.dataset.addLine) {
        if (lines.childElementCount >= 30) return;
        const items = {existing: {dishId: ''}, stall: {}, delivery: {merchantId: ''}};
        lines.insertAdjacentHTML('beforeend', lineFields(items[button.dataset.addLine]));
        lines.lastElementChild.querySelector('select').focus();
    } else {
        if (lines.childElementCount <= 1) return;
        button.closest('[data-item]').remove();
    }
    refreshLines(form);
});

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

async function setMark(dish, mark, trigger) {
    trigger.disabled = true;
    const marks = { favorite: false, avoided: false, [mark]: !dish[mark] };
    try {
        const updated = await writeApi(`dishes/${dish.id}/marks`, 'PUT', marks);
        Object.assign(dish, updated);
        Object.assign(state.dishes.find(item => item.id === dish.id), updated);
        renderResults();
        loadPick();
        renderDiary();
        if (dialog.open && dialog.contains(trigger)) showDish(dish, dialogTrigger);
        announce((dish[mark] ? '已' : '已取消') + (mark === 'favorite' ? '收藏' : '踩雷'));
    } catch (error) {
        trigger.disabled = false;
        if (dialog.contains(trigger)) trigger.insertAdjacentText('afterend', error.message);
        else announce(error.message);
    }
}

function quickDish(name = '', price) {
    return `<div class="quick-dish"><div class="dish-art">${dishSprite({name, category:''})}</div>
        <label class="field">菜名<input name="dishName" required maxlength="80" placeholder="例如牛肉面" value="${escape(name)}"></label>
        ${price === undefined ? '' : `<label class="field">单价（元）<input name="price" type="number" inputmode="decimal" required min="0" max="999999.99" step=".01" placeholder="0.00" value="${price}"></label>`}
        </div>`;
}

function metadataFields(dish) {
    return `<div class="food-types">${['米饭','面食','炒菜','小吃'].map(type =>
        `<button type="button" data-kind="${type}">${dishSprite({name:type,category:''})}${type}</button>`).join('')}</div>
        <label class="field">菜品分类<input list="categories" name="category" maxlength="30"
        value="${escape(dish?.category ?? '')}" placeholder="例如米饭、面食或小吃"></label>
        <label class="field">口味标签<input name="flavors" value="${escape(dish?.flavors.join('，') ?? '')}"
            placeholder="例如：微辣，酸甜"></label><small>用逗号分隔，最多 8 个标签，每个最多 30 字。</small>`;
}

function readMetadata(form) {
    const flavors = [...new Set(form.elements.flavors.value.split(/[,，、]/).map(value => value.trim()).filter(Boolean))];
    if (flavors.length > 8 || flavors.some(value => value.length > 30)) throw new Error('口味最多 8 个，每个最多 30 字。');
    return { category: form.elements.category.value.trim() || '未分类', flavors };
}

function editForm(title, fields, button, trigger, save) {
    openDialog(title, `<form class="record-form">${fields}
        <p class="form-error" role="alert"></p>
        <div class="dialog-actions"><button type="submit" class="button button--accent">${button}</button>
        <button type="button" class="button" data-action="close">取消</button></div></form>`, trigger);
    const form = dialog.querySelector('form');
    if (form.querySelector('.meal-total')) updateTotal(form);
    form.onsubmit = async event => {
        event.preventDefault();
        const submit = form.querySelector('[type=submit]');
        if (submit.disabled) return;
        submit.disabled = true;
        try {
            await save(form);
            if (form.isConnected) dialog.close();
            render();
            announce(button === '确认删除' ? '用餐记录已删除' : '修改已保存');
        } catch (error) {
            form.querySelector('.form-error').textContent = error.message;
            submit.disabled = false;
        }
    };
}

function editDish(trigger, dish) {
    const origin = dish ? (dish.merchantId ? {merchantId: dish.merchantId} : {stallId: dish.stallId})
        : { [trigger.dataset.origin]: Number(trigger.dataset.id) };
    const location = origin.merchantId ? state.merchants.find(m => m.id === origin.merchantId)?.name :
        place({stallId:origin.stallId, canteenId:state.stalls.find(s => s.id === origin.stallId)?.canteenId});
    const fields = `<small>${escape(location)} · ${mobile ? '本机菜谱' : '菜单共享'}</small>${quickDish(dish?.name, dish?.price ?? '')}
        <details class="optional" ${dish ? 'open' : ''}><summary>分类与口味（选填）</summary>${metadataFields(dish)}</details>`;
    editForm(dish ? '编辑菜品' : '添加菜品', fields, '保存菜品', trigger, async form => {
        const updated = await writeApi(dish ? 'dishes/' + dish.id : 'dishes', dish ? 'PUT' : 'POST',
            {...origin, name: form.elements.dishName.value.trim(), price: Number(form.elements.price.value), ...readMetadata(form)});
        if (dish) Object.assign(dish, updated);
        else state.dishes.push(updated);
        if (!state.dishes.some(item => item.category === state.category)) state.category = '';
        showDish(updated, trigger);
    });
}

function mealActions(id) {
    return `<div class="visit-actions">
        ${repeatButton(id)}
        <button type="button" class="button" data-action="edit-meal" data-meal="${id}">编辑本餐</button>
        <button type="button" class="button" data-action="delete-meal" data-meal="${id}">删除本餐</button>
    </div>`;
}

function starRow(key, title, value) {
    return `<div class="star-row">
        <span>${title}</span>
        <div class="star-track" tabindex="0" role="slider" aria-label="${title}" data-score="${key}"
             aria-valuemin="0" aria-valuemax="5" aria-valuenow="${value}" aria-valuetext="${value ? value + ' 星' : '未评分'}"
             style="--fill:${value*20}%" title="左半颗为半星，右半颗为整星">
            ${starLayers}
        </div>
        <b>${value || '选填'}</b>
    </div>`;
}

function ratingEditor(item) {
    const scores = Object.values(item.rating || {});
    const average = meanScore(scores);
    return `<div class="review">
        ${starRow('overall', '总评', average)}
        <button type="button" class="text-button" data-clear-rating ${average ? '' : 'hidden'}>清除</button>
        <details ${item.comment || new Set(scores).size > 1 ? 'open' : ''}>
            <summary>分项评分与文字评价（选填）</summary>
            ${Object.entries(ratingFields).map(([key,title]) => starRow(key,title,item.rating?.[key] || 0)).join('')}
            <label class="field">本次评价<textarea name="comment" maxlength="1000">${escape(item.comment)}</textarea></label>
        </details>
    </div>`;
}

function setStars(track, value) {
    const review = track.closest('.review');
    const set = (el, n) => {
        el.style.setProperty('--fill', n*20 + '%');
        el.setAttribute('aria-valuenow', n);
        el.setAttribute('aria-valuetext', n ? n + ' 星' : '未评分');
        el.nextElementSibling.textContent = n || '选填';
    };
    const overall = review.querySelector('[data-score=overall]');
    const parts = [...review.querySelectorAll('details .star-track')];
    if (track === overall || !value) {
        parts.forEach(el => set(el,value));
    } else {
        set(track,value);
    }
    const scores = parts.map(el => Number(el.getAttribute('aria-valuenow')));
    set(overall, scores.every(Boolean) ? meanScore(scores) : 0);
    review.querySelector('[data-clear-rating]').hidden = !scores.some(Boolean);
}

dialog.addEventListener('click', event => {
    const track = event.target.closest('.star-track');
    if (track) {
        const box = track.getBoundingClientRect();
        const half = Math.ceil((event.clientX - box.left) * 10 / box.width);
        setStars(track, Math.max(1,Math.min(10,half))/2);
    } else if (event.target.matches('[data-clear-rating]')) {
        setStars(event.target.closest('.review').querySelector('.star-track'), 0);
    } else if (event.target.matches('[data-clear-photos]')) {
        const input = event.target.closest('[data-item]').elements.photos;
        input.value = '';
        input.dispatchEvent(new Event('change',{bubbles:true}));
    }
});

dialog.addEventListener('keydown', event => {
    const track = event.target;
    if (!track.matches('.star-track')) return;
    const value = Number(track.getAttribute('aria-valuenow'));
    const next = {ArrowLeft:value-.5, ArrowDown:value-.5, ArrowRight:value+.5, ArrowUp:value+.5, Home:0, End:5}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setStars(track, Math.max(0,Math.min(5,next)));
});

function lineFields(item, editing = false) {
    const selected = state.dishes.find(d => d.id === item.dishId);
    const adding = item.dishId == null;
    let choice;
    if (editing) {
        choice = `<strong>${escape(item.dishName)}</strong>`;
    } else if (adding) {
        const merchant = state.merchants.find(m => m.id === item.merchantId);
        const location = merchant ? `<strong>外卖 · ${escape(merchant.name)}</strong><input type="hidden" name="merchantId" value="${merchant.id}">` :
            item.merchantId === '' ? `<label class="field">外卖商家<select name="merchantId" required>
                <option value="">请选择商家</option>
                ${state.merchants.map(m => option(m.id, m.name, '')).join('')}</select></label>` :
            `<label class="field">所属档口<select name="stallId" required>
                ${option('', '请选择档口', item.stallId ?? '')}
                ${state.stalls.map(s => option(s.id,place({stallId:s.id,canteenId:s.canteenId}),item.stallId)).join('')}</select></label>`;
        choice = `${item.stallId ? `<details class="optional"><summary>${escape(place({stallId:item.stallId, canteenId:state.stalls.find(s=>s.id===item.stallId)?.canteenId}))} · 更换</summary>${location}</details>` : location}
            ${quickDish()}<small>${mobile ? '菜名和参考单价将保存到本机菜谱' : '菜名和参考单价将共享'}</small>
            <details class="optional"><summary>分类与口味（选填）</summary>${metadataFields()}</details>`;
    } else {
        choice = `<label class="field">菜品<select name="dishId" required>
            ${!selected ? '<option value="">请选择菜品</option>' : ''}
            ${state.dishes.filter(d => d.available).map(d => option(d.id, d.name + ' · ' + place(d), item.dishId)).join('')}</select></label>`;
    }
    return `<fieldset data-item data-id="${item.dishId ?? ''}">
        <legend>菜品明细</legend>
        ${editing ? '' : '<button type="button" class="text-button" data-remove-line hidden>移除</button>'}
        ${choice}
        <div class="fields">
            <label class="field">份数<span class="counter"><button type="button" data-step="-1" aria-label="减一份">−</button><input name="quantity" type="number" min="1" max="100" step="1" value="${item.quantity ?? 1}" required><button type="button" data-step="1" aria-label="加一份">＋</button></span></label>
            <label class="field">实付（元）<input inputmode="decimal" placeholder="0.00" name="paidAmount" type="number" min="0" max="999999.99" step=".01" value="${item.paidAmount ?? selected?.price ?? ''}" required></label>
        </div>
        ${ratingEditor(item)}
        ${editing ? '' : `<div class="photo-picker">
            <label class="photo-add" title="选择这道菜的照片">
                <input type="file" name="photos" accept="image/jpeg,image/png" multiple>
                ${icon('plus')}
            </label>
            <div><strong>这道菜的照片（选填）</strong>
                <small>JPG / PNG，每张 ≤ 5 MB，整餐照片合计 ≤ 6 MB</small>
                <button type="button" class="text-button" data-clear-photos hidden>清空本菜照片</button>
            </div>
        </div><div class="visit-images" data-preview></div>`}
    </fieldset>`;
}

function mealFields(meal) {
    const types = Object.entries(mealTypes).map(([key, label]) => option(key, label, meal.mealType)).join('');
    const lines = `<div class="lines">${meal.items.map(item => lineFields(item, !!meal.id)).join('')}</div>`;
    const timing = meal.id ? `<details class="optional"><summary>修改用餐时间、餐次和备注</summary><div class="fields">
        <label class="field">用餐时间<input type="datetime-local" name="eatenAt" step="any" value="${escape(meal.eatenAt.slice(0,23))}" required></label>
        <label class="field">餐次<select name="mealType">${types}</select></label>
        </div><label class="field">整餐备注<textarea name="note" maxlength="1000">${escape(meal.note)}</textarea></label></details>`
        : `<div class="meal-timing">
            <label class="field">用餐日期<input type="date" name="mealDate" required min="0001-01-01"
                value="${escape(meal.eatenAt.slice(0,10))}"></label>
            <label class="field">时间<input type="time" name="mealTime" required value="${escape(meal.eatenAt.slice(11,16))}"></label>
            <label class="field">餐次<select name="mealType">${types}</select></label>
            <small>北京时间 · 可补记过去的用餐，餐次可自行调整。</small>
        </div>`;
    return (meal.id ? lines + timing : timing + lines) + '<strong class="meal-total"></strong>';
}

dialog.addEventListener('input', event => {
    const field = event.target;
    if (field.form?.id !== 'meal-form') return;
    const type = field.form.elements.mealType;
    if (field.name === 'mealType') type.dataset.manual = 'true';
    if (field.name === 'mealTime' && field.value && !type.dataset.manual)
        type.value = suggestedMealType(field.value);
});

function updateTotal(form) {
    const lines = form.querySelectorAll('[data-item]');
    const cents = [...lines].reduce((sum, row) => sum + Math.round(Number(row.elements.paidAmount.value) * 100), 0);
    form.querySelector('.meal-total').textContent = `${lines.length} 道菜 · 合计 ${money(cents / 100)}`;
}

function readMeal(form) {
    const fields = form.elements;
    const eatenAt = fields.eatenAt?.value ?? `${fields.mealDate.value}T${fields.mealTime.value}`;
    if (eatenAt.length < 16 || eatenAt.indexOf('-') !== 4 || eatenAt.startsWith('0000'))
        throw new Error('请填写完整的用餐日期和时间。');
    if (eatenAt.slice(0,16) > campusDate()) throw new Error('用餐时间不能晚于现在，请检查日期和时间。');
    const items = [...form.querySelectorAll('[data-item]')].map(row => {
        const fields = row.elements;
        const rating = Object.fromEntries([...row.querySelectorAll('.review details .star-track')].map(el =>
            [el.dataset.score, Number(el.getAttribute('aria-valuenow'))]));
        const scores = Object.values(rating);
        const rated = scores.every(Boolean);
        if (scores.some(Boolean) && !rated) throw new Error('每道菜请填完四项评分或全部留空。');
        const item = {quantity: Number(fields.quantity.value), paidAmount: Number(fields.paidAmount.value),
            comment: fields.comment.value.trim(), rating: rated ? rating : null};
        if (fields.dishName) {
            if (!fields.dishName.value.trim()) throw new Error('请填写菜名。');
            const origin = fields.merchantId ? {merchantId: Number(fields.merchantId.value)} : {stallId: Number(fields.stallId.value)};
            return {...item, ...readMetadata(row), dishName: fields.dishName.value.trim(), ...origin};
        }
        return {...item, dishId: Number(fields.dishId?.value ?? row.dataset.id)};
    });
    const ids = items.filter(item => item.dishId).map(item => item.dishId);
    if (new Set(ids).size !== ids.length) throw new Error('同一餐中菜品不能重复，请合并份数。');
    return { items, eatenAt, mealType: fields.mealType.value, note: fields.note?.value ?? '' };
}

async function refreshMeals() {
    const [dishes, recent] = await Promise.all([getPages('/api/dishes'), get('/api/meals?size=3')]);
    state.dishes = dishes.sort((a,b) => a.id - b.id);
    state.meals = recent.items;
}

async function manageMeal(id, trigger) {
    let meal;
    try {
        meal = await get('/api/meals/' + id);
    } catch {
        announce('读取本餐失败，请刷新后重试。');
        return;
    }
    const deleting = trigger.dataset.action === 'delete-meal';
    const names = meal.items.map(item => item.dishName).join('、');
    const fields = deleting
        ? `<p>${escape(meal.eatenAt.slice(0,16).replace('T',' '))} · ${escape(names)}</p>
           <p>将删除整餐的 ${meal.items.length} 道菜品记录和本次照片，删除后无法恢复。菜单中的菜品会保留。</p>`
        : mealFields(meal);
    editForm(deleting ? '删除这顿饭？' : '编辑用餐记录', fields, deleting ? '确认删除' : '保存修改', trigger, async form => {
        const path = 'meals/' + id;
        if (deleting) {
            await writeApi(path, 'DELETE');
        } else {
            const updated = await writeApi(path, 'PUT', readMeal(form));
            state.month = updated.eatenAt.slice(0, 7);
        }
        try {
            await refreshMeals();
        } catch {
            throw new Error('操作已完成，请刷新页面更新菜品封面与评分。');
        }
    });
}

document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });

window.addEventListener('hashchange', () => {
    if (dialog.open) dialog.close();
    render();
    if (!main.hasAttribute('aria-busy')) main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
});

document.addEventListener('click', event => {
    if (event.target.closest('dialog a[href^="#"]')) dialog.close();
    const control = event.target.closest('button');
    if (!control?.isConnected) return;
    if (main.hasAttribute('aria-busy')) return;
    if (isGuest() && !dialog.contains(control)) {
        showAuth();
        return;
    }
    if (control.dataset.step) {
        const quantity = control.closest('.counter').querySelector('input');
        quantity.stepUp(Number(control.dataset.step));
        quantity.dispatchEvent(new Event('input', {bubbles:true}));
        return;
    }
    if (control.dataset.kind) {
        const scope = control.closest('details');
        const category = scope.querySelector('[name=category]');
        category.value = control.dataset.kind;
        category.dispatchEvent(new Event('input', {bubbles:true}));
        return;
    }
    if ('category' in control.dataset) {
        state.category = control.dataset.category;
        main.querySelectorAll('[data-category]').forEach(chip => chip.setAttribute('aria-pressed', chip === control));
        renderResults();
        return;
    }
    const dish = state.dishes.find(entry => entry.id === Number(control.dataset.id));
    switch (control.dataset.action) {
        case 'device':
            mobile?.showDevice(control);
            break;
        case 'logout':
            logout(control);
            break;
        case 'recent':
            showRecent(control);
            break;
        case 'budget':
            editBudget(control);
            break;
        case 'retry-diary':
            renderDiary();
            break;
        case 'zoom':
            lightbox.querySelector('img').src = control.querySelector('img').src;
            lightbox.showModal();
            break;
        case 'increment':
            incrementMeal(Number(control.dataset.meal), control);
            break;
        case 'repeat':
            repeatMeal(Number(control.dataset.meal), control);
            break;
        case 'append-photo':
        case 'delete-photo':
        case 'replace-photo':
            managePhoto(control);
            break;
        case 'metadata':
            editDish(control, dish);
            break;
        case 'create-dish':
            editDish(control);
            break;
        case 'edit-meal':
        case 'delete-meal':
            manageMeal(Number(control.dataset.meal), control);
            break;
        case 'add-dish':
            record(null, control, { [control.dataset.origin]: Number(control.dataset.id) });
            break;
        case 'merchant-name':
            editMerchant(control, state.merchants.find(m => m.id === Number(control.dataset.id)));
            break;
        case 'merchant':
            showMenu(state.merchants.find(m => m.id === Number(control.dataset.id)), true, control);
            break;
        case 'stall':
            showMenu(state.stalls.find(s => s.id === Number(control.dataset.id)), false, control);
            break;
        case 'random':
        case 'recommend':
            recommend(control);
            break;
        case 'detail':
            showDish(dish, control);
            break;
        case 'favorite':
        case 'avoided':
            setMark(dish, control.dataset.action, control);
            break;
        case 'existing-meal':
        case 'record':
            record(dish, control);
            break;
        case 'close':
            dialog.close();
            break;
        case 'browse-avoided':
        case 'browse-favorites':
            Object.assign(state, emptyFilters, { mark: control.dataset.action === 'browse-avoided' ? 'avoided' : 'favorite' });
            location.hash = 'catalog';
            break;
        case 'reset':
            Object.assign(state, emptyFilters);
            render();
            main.querySelector('[data-action="reset"]').focus();
            break;
    }
});

main.addEventListener('input', event => {
    if (!event.target.matches('[data-filter="keyword"]')) return;
    state.keyword = event.target.value;
    renderResults();
});

main.addEventListener('change', event => {
    const field = event.target;
    if (field.id === 'mode' || field.id === 'excludeDays') {
        state[field.id] = field.id === 'mode' ? field.value : Number(field.value);
    } else if (['metric', 'diarySource', 'rankSource'].includes(field.id)) {
        state[field.id] = field.value;
        renderDiary();
    } else if (field.matches('select[data-filter]')) {
        state[field.dataset.filter] = field.value;
        renderResults();
    } else if (field.id === 'month') {
        state.month = field.value || campusDate().slice(0, 7);
        field.value = state.month;
        renderDiary();
    }
});

dialog.addEventListener('input', event => {
    const field = event.target;
    const scope = field.closest('[data-item],form');
    if (!scope) return;
    const art = scope.querySelector('.dish-art');
    if (art && ['dishName','category'].includes(field.name)) {
        const category = scope.elements.category.value;
        art.innerHTML = dishSprite({name:scope.elements.dishName.value,category});
        scope.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind === category));
    }

});

dialog.addEventListener('input', event => {
    const field = event.target;
    const row = field.closest('[data-item]');
    if (!row) return;
    const {paidAmount,quantity,dishId} = row.elements;
    if (field === paidAmount) paidAmount.dataset.manual = 'yes';
    if (dishId && (field === dishId || (field === quantity && !paidAmount.dataset.manual))) {
        const dish = state.dishes.find(d => d.id === Number(dishId.value));
        if (dish) paidAmount.value = (dish.price * Number(quantity.value)).toFixed(2);
        delete paidAmount.dataset.manual;
    }
    updateTotal(field.form);
});

dialog.addEventListener('change', event => {
    if (event.target.name === 'photos') {
        const row = event.target.closest('[data-item]');
        const preview = row.querySelector('[data-preview]');
        preview.replaceChildren();
        row.querySelector('[data-clear-photos]').hidden = !event.target.files.length;
        for (const file of event.target.files) {
            if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg'].includes(file.type)) continue;
            const img = new Image();
            img.alt = file.name;
            img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
            img.src = URL.createObjectURL(file);
            preview.append(img);
        }
    }
});

// Keep the same key when retrying an unchanged receipt after a lost response.
const lastSubmission = new WeakMap();
function receiptKey(form, receipt, files) {
    const previous = lastSubmission.get(form);
    const json = JSON.stringify(receipt);
    if (previous && previous.json === json && previous.photos.length === files.length &&
        previous.photos.every((file, i) => file === files[i])) return previous.key;
    const key = crypto.randomUUID?.() ??
        Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    lastSubmission.set(form, {json, photos: [...files], key});
    return key;
}

dialog.addEventListener('submit', async event => {
    if (event.target.id !== 'meal-form') return;
    event.preventDefault();
    const form = event.target;
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    const error = form.querySelector('.form-error');
    let receipt;
    try {
        receipt = readMeal(form);
    } catch (problem) {
        error.textContent = problem.message;
        return;
    }
    const groups = [...form.querySelectorAll('[name=photos]')].map(input => [...input.files]);
    const files = groups.flat();
    if (files.some(file => !file.size || file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg'].includes(file.type))) {
        error.textContent = '请选择非空的 JPG 或 PNG 照片，每张不超过 5 MB。';
        return;
    }
    if (files.reduce((total, file) => total + file.size, 0) > 6 * 1024 * 1024) {
        error.textContent = '整餐照片合计不能超过 6 MB，请减少照片或压缩后再试。';
        return;
    }
    if (files.length && groups.length > 1) receipt.photoCounts = groups.map(group => group.length);
    const first = receipt.items[0];
    const singleNew = receipt.items.length === 1 && !first.dishId && !receipt.note;
    const existing = !files.length && receipt.items.every(item => item.dishId);
    let path = '/api/meals/record';
    const headers = {};
    let body;
    headers['Idempotency-Key'] = receiptKey(form, receipt, files);
    if (existing) {
        path = '/api/meals';
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(receipt);
    } else {
        body = new FormData();
        let data = receipt;
        if (singleNew) {
            const {merchantId, stallId, ...line} = first;
            path = '/api/' + (merchantId ? 'merchants/' + merchantId : 'stalls/' + stallId) + '/experiences';
            data = {...line, eatenAt: receipt.eatenAt, mealType: receipt.mealType};
        }
        body.append('record', new Blob([JSON.stringify(data)], { type: 'application/json' }));
        for (const file of files) body.append('photos', file);
    }
    submit.disabled = true;
    form.inert = true;
    submit.textContent = '正在保存…';
    error.textContent = '';
    let saved;
    try {
        const response = await apiFetch(path, { method: 'POST', headers, body });
        if (!response.ok) {
            const problem = await response.json().catch(() => ({}));
            error.textContent = problem.message || '保存失败，请检查照片大小和输入内容。';
            return;
        }
        saved = await response.json();
        if (singleNew) saved.items = [saved.item];
        await refreshMeals();
        state.month = saved.eatenAt.slice(0, 7);
        render();
        if (dialog.open && form.isConnected) {
            const dish = state.dishes.find(d => d.id === saved.items[0].dishId);
            if (saved.items.length === 1 && dish) showDish(dish, dialogTrigger);
            else dialog.close();
        }
        announce('用餐记录已保存');
    } catch {
        const message = saved ? '已保存，请刷新页面查看。' : '连接中断，请刷新页面核对记录后再提交。';
        if (form.isConnected) error.textContent = message;
        else announce(message);
    } finally {
        form.inert = false;
        if (!saved) {
            submit.disabled = false;
            submit.textContent = '保存用餐记录';
        }
    }
});

dialog.addEventListener('close', () => {
    if (dialog.open) return;
    if (isGuest() && view() !== 'home') history.replaceState(null, '', location.pathname);
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
    else main.focus({ preventScroll: true });
});

load();
