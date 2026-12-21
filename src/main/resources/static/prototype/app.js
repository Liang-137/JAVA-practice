const main = document.querySelector('#main');
const dialog = document.querySelector('#dialog');
const switcher = document.querySelector('#switcher');
const notification = document.querySelector('#notification');
const variants = { A: '图文首页', B: '筛选工作台', C: '食记首页' };
const mealTypes = { BREAKFAST: '早餐', LUNCH: '午餐', DINNER: '晚餐', SNACK: '加餐' };
const ratingFields = { taste: '味道', valueScore: '性价比', portion: '分量', recommendation: '推荐程度' };
const icons = {
    bowl: '<path d="M3 13h18a9 9 0 0 1-18 0Zm5 8h8M8 10c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5"/>',
    home: '<path d="m3 10 9-7 9 7M5 9v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/>',
    recipe: '<path d="M5 5a2 2 0 0 1 2-2h13v17H7a2 2 0 0 1-2-2V5Zm0 13a2 2 0 0 1 2-2h13M9 7h7M9 11h5"/>',
    market: '<path d="M4 9h16l-2 10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L4 9Zm4 0 4-5 4 5M9 13l1 4m5-4-1 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="m14 6-6 6 6 6"/>',
    right: '<path d="m10 6 6 6-6 6"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" stroke-width="3"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
    heart: '<path d="M20.8 8.9c0 4.1-8.8 9.1-8.8 9.1S3.2 13 3.2 8.9a4.5 4.5 0 0 1 8.8-1.5 4.5 4.5 0 0 1 8.8 1.5Z"/>',
    star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1.1 6.1-5.5-2.9-5.5 2.9 1.1-6.1-4.4-4.3 6.1-.9Z"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

const requestedVariant = new URLSearchParams(location.search).get('variant');
const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const localPreview = loopback || location.protocol === 'file:';
const emptyFilters = { keyword: '', canteenId: '', maxPrice: '', category: '', mark: '' };
const state = {
    variant: localPreview && Object.hasOwn(variants, requestedVariant) ? requestedVariant : 'A',
    canteens: [], stalls: [], dishes: [], meals: [], online: false,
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

function campusDate(daysAgo = 0) {
    const date = new Date(Date.now() - daysAgo * 86_400_000);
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

function showStall(stall, trigger) {
    const canteen = state.canteens.find(item => item.id === stall.canteenId);
    const dishes = state.dishes.filter(item => item.stallId === stall.id);
    const path = [canteen.name, stall.floor].filter(Boolean).join(' · ');
    const menu = dishes.map(item => `<button type="button" class="button" data-action="detail"
        data-id="${item.id}">${escape(item.name)} · ${money(item.price)}</button>`).join('');
    openDialog(stall.name, `<p class="muted">${escape(path)}</p>
        <div class="stalls">${menu || '<p>该档口暂无菜品</p>'}</div>
        <div class="dialog-actions">
            <button type="button" class="button button--accent" data-action="add-dish" data-stall="${stall.id}">＋ 添加菜品</button>
            ${dishes.length ? `<button type="button" class="button" data-action="stall-meal" data-stall="${stall.id}">记一餐</button>` : ''}
        </div>`, trigger);
}

async function get(path) {
    const response = await apiFetch(path, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
}

async function getPages(path) {
    const size = 100;
    const first = await get(`${path}?size=${size}`);
    const items = [...first.items];
    for (let page = 2; (page - 1) * size < first.total; page++) {
        items.push(...(await get(`${path}?size=${size}&page=${page}`)).items);
    }
    return items;
}

let profile;
const accountEvents = location.protocol === 'file:' ? null : new BroadcastChannel('food-account');
if (accountEvents) accountEvents.onmessage = () => location.reload();
window.addEventListener('pageshow', event => {
    if (event.persisted && accountEvents) location.reload();
});

async function apiFetch(path, options = {}) {
    const headers = new Headers(options.headers);
    if (profile) headers.set('X-Account-Id', profile.id);
    const response = await fetch(path, { ...options, headers });
    if (response.status === 401 && profile) location.reload();
    return response;
}

function showAuth(register = false) {
    document.body.classList.add('signed-out');
    main.innerHTML = `<form class="record-form account-form">
        <h1>${register ? '注册账号' : '登录校园食记'}</h1>
        <p class="muted">共享校园菜单，独立保存你的食记、收藏与账单。</p>
        <label class="field">用户名<input name="username" autocomplete="username" minlength="2" maxlength="32" required placeholder="中文、字母、数字、下划线或短横线"></label>
        <label class="field">密码<input name="password" type="password" minlength="8" maxlength="128" required
            autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="至少 8 位"></label>
        ${register ? '<label class="field">确认密码<input type="password" name="confirm" autocomplete="new-password" required></label>' : ''}
        <p class="form-error" role="alert"></p>
        <button type="submit" class="button button--accent">${register ? '注册并登录' : '登录'}</button>
        <button type="button" class="text-button" id="switch-auth">${register ? '已有账号，去登录' : '没有账号？立即注册'}</button>
    </form>`;
    const form = main.querySelector('form');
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
            accountEvents.postMessage('changed');
            location.reload();
        } catch (problem) {
            error.textContent = problem.message;
            submit.disabled = false;
        }
    };
}

document.querySelector('#logout').onclick = async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        await writeApi('auth/logout', 'POST');
        accountEvents.postMessage('changed');
        location.reload();
    } catch {
        announce('退出失败，请检查连接后重试。');
        button.disabled = false;
    }
};

async function load() {
    if (location.protocol === 'file:') {
        Object.assign(state, offlineDirectory());
    } else {
        try {
            const response = await fetch('/api/me');
            if (response.status === 401) return showAuth();
            if (!response.ok) throw new Error();
            profile = await response.json();
            document.querySelector('#account-name').textContent = profile.displayName;
            document.querySelector('.account').hidden = false;
            const [canteens, stalls, dishes, meals] = await Promise.all([
                get('/api/canteens?includeArchived=true'), get('/api/stalls?includeArchived=true'),
                getPages('/api/dishes'), getPages('/api/meals'),
            ]);
            Object.assign(state, { canteens, stalls, dishes, meals, online: true });
        } catch {
            main.innerHTML = '<p class="loading">连接失败，请检查本地服务后刷新页面。</p>';
            return;
        }
    }
    state.dishes.sort((a, b) => a.id - b.id);
    document.querySelector('#source').textContent = state.online ? '数据来源 · 本地食记' : '数据来源 · 离线目录';
    main.removeAttribute('aria-busy');
    render();
}

function view() {
    const hash = location.hash.slice(1);
    if (hash === 'categories') return 'catalog';
    return ['catalog', 'diary'].includes(hash) ? hash : 'home';
}

function dayLabel(date) {
    const [month, day] = date.slice(5, 10).split('-').map(Number);
    return `${month}月${day}日`;
}

function place(dish) {
    const canteen = state.canteens.find(entry => entry.id === dish.canteenId);
    const stall = state.stalls.find(entry => entry.id === dish.stallId);
    return [canteen?.name, stall?.floor, stall?.name].filter(Boolean).join(' · ');
}

function photo(dish, { decorate = false } = {}) {
    if (!dish.photoUrl) return `<div class="photo photo--empty" aria-label="暂无照片">${icon('bowl')}</div>`;
    return `<div class="photo"><img src="${escape(dish.photoUrl)}" alt="${decorate ? '' : escape(dish.name)}" loading="lazy"></div>`;
}

function allMeals() {
    return [...state.meals].sort((a, b) => b.eatenAt.localeCompare(a.eatenAt));
}

function rankedDishes() {
    const scores = new Map();
    for (const meal of allMeals()) {
        for (const { dishId, dishName, rating } of meal.items) {
            if (!rating) continue;
            const entry = scores.get(dishId) ?? { dishId, dishName, total: 0, count: 0 };
            entry.total += Object.keys(ratingFields).reduce((sum, key) => sum + rating[key], 0) / 4;
            entry.count++;
            scores.set(dishId, entry);
        }
    }
    return [...scores.values()].map(entry => ({
        ...entry,
        dishName: state.dishes.find(dish => dish.id === entry.dishId)?.name ?? entry.dishName,
        score: entry.total / entry.count,
    })).sort((a, b) => b.score - a.score || b.count - a.count || a.dishId - b.dishId);
}

function filteredDishes() {
    const keyword = state.keyword.trim().toLocaleLowerCase();
    const category = view() === 'catalog' || state.variant === 'B' ? state.category : '';
    return state.dishes.filter(dish =>
        (!keyword || `${dish.name} ${place(dish)} ${dish.category} ${dish.flavors.join(" ")}`.toLocaleLowerCase().includes(keyword)) &&
        (!state.canteenId || dish.canteenId === Number(state.canteenId)) &&
        (!state.maxPrice || Number(dish.price) <= Number(state.maxPrice)) &&
        (!category || dish.category === category) &&
        (!state.mark || dish[state.mark]));
}

function option(value, label, selected) {
    return `<option value="${escape(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escape(label)}</option>`;
}

function filters() {
    return `<div class="filters">
        <label class="search">${icon('search')}<input type="search" aria-label="搜索菜名、档口或食堂" maxlength="80" data-filter="keyword" placeholder="搜菜名、口味或档口" value="${escape(state.keyword)}"></label>
        <select data-filter="canteenId" aria-label="按食堂筛选">${option('', '全部食堂', state.canteenId)}${state.canteens.filter(canteen => canteen.active !== false).map(canteen => option(canteen.id, canteen.name, state.canteenId)).join('')}</select>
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

function card(dish, overall) {
    return `<article class="dish">
        ${photo(dish, { decorate: true })}
        <div class="dish-body">
            <div class="dish-title"><h3>${escape(dish.name)}</h3><span class="price">${money(dish.price)}</span></div>
            <p>${escape(place(dish))}</p>
            <div class="tags">${dish.flavors.map(flavor => `<span class="tag">${escape(flavor)}</span>`).join('')}${dish.avoided ? '<span class="tag">已踩雷</span>' : ''}</div>
            <div class="dish-actions">
                <span class="dish-action-label">${score(overall.get(dish.id) ?? dish.score)}</span>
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

function results(layout) {
    return `<p class="filter-note" id="match-count" role="status"></p><div id="results" class="dishes dishes--${layout}"></div>`;
}

function renderResults() {
    const destination = document.querySelector('#results');
    if (!destination) return;
    const dishes = filteredDishes();
    const overall = new Map(rankedDishes().map(entry => [entry.dishId, entry.score]));
    document.querySelector('#match-count').textContent = `${dishes.length} 道菜`;
    destination.innerHTML = dishes.length ? dishes.map(dish => card(dish, overall)).join('') :
        empty('没有找到符合条件的菜', '试试更换关键词或放宽筛选条件。');
}

function recommendButton(label = '帮我选一道', accent = false) {
    return `<button class="button ${accent ? 'button--accent' : ''}" type="button" data-action="recommend">${icon('dice')}${label}</button>`;
}

function variantA() {
    return `<div class="home-layout">
        <div class="home-intro">
            <h1 id="page-heading">今天吃什么？</h1>
            ${recommendButton('帮我选一道', true)}
        </div>
        <section aria-labelledby="menu-title">
            <h2 class="menu-heading" id="menu-title">食堂菜谱</h2>
            ${filters()}${results('menu')}
        </section>
    </div>`;
}

function variantB(catalog = false) {
    return `<div class="page-heading"><h1 id="page-heading">${catalog ? '菜谱' : '按条件找饭'}</h1></div>
    <div class="finder">
        <aside class="finder-sidebar" aria-label="筛选菜品">${categoryFilter()}${filters()}<button class="button" type="button" data-action="reset">清除筛选</button></aside>
        <section aria-label="菜品结果">
            <div class="finder-banner"><div><strong>选择困难？</strong><p>结合你的口味、评分和用餐习惯，推荐一道菜。</p></div>${recommendButton('为我推荐', true)}</div>
            ${results('list')}
        </section>
    </div>`;
}

function variantC(home = false) {
    const favorites = state.dishes.filter(dish => dish.favorite).length;
    return `<div class="diary-heading">
        <div class="page-heading"><h1 id="page-heading">${home ? '校园饮食日记' : '我的市集'}</h1></div>
        <div class="day-control"><label class="field">统计月份<input type="month" id="month" value="${escape(state.month)}"></label>
            ${home ? `<a class="button" href="#catalog">去找饭 ${icon('arrow')}</a>` : `<button class="button" type="button" data-action="browse-favorites">${icon('heart')} 收藏 ${favorites}</button>`}
        </div>
    </div>
    <div class="diary-contents" id="diary-contents"></div>`;
}

function renderDiary() {
    const destination = document.querySelector('#diary-contents');
    if (!destination) return;
    const meals = allMeals().filter(meal => meal.eatenAt.startsWith(state.month));
    const daily = new Map();
    for (const meal of meals) {
        const date = meal.eatenAt.slice(0, 10);
        daily.set(date, (daily.get(date) ?? 0) + Math.round(Number(meal.totalAmount) * 100));
    }
    const cents = [...daily.values()].reduce((sum, amount) => sum + amount, 0);
    const ranks = rankedDishes().slice(0, 5);
    destination.innerHTML = `<div class="metrics" aria-label="本月统计">
        <div class="metric"><span>本月餐费</span><strong>${money(cents / 100)}</strong></div>
        <div class="metric"><span>用餐次数</span><strong>${meals.length}</strong></div>
        <div class="metric"><span>平均每餐</span><strong>${money(meals.length ? Math.round(cents / meals.length) / 100 : 0)}</strong></div>
    </div>
    <div class="journal-layout">
        <section class="section" aria-labelledby="meals-title"><h2 id="meals-title">用餐记录</h2>
            ${meals.length ? `<ul class="meals">${meals.map(meal => `<li class="meal">
                <time datetime="${escape(meal.eatenAt)}">${dayLabel(meal.eatenAt)}<small>${mealTypes[meal.mealType] ?? ''}</small></time>
                <div><h3>${meal.items.map(item => escape(item.dishName)).join('、')}</h3>
                    ${mealActions(meal.id)}
                    ${meal.note ? `<p>${escape(meal.note)}</p>` : ''}${meal.items.map(item => item.comment ? `<p>${escape(item.comment)}</p>` : '').join('')}</div>
                <span class="price">${money(meal.totalAmount)}</span>
            </li>`).join('')}</ul>` : empty('这个月还没有食记', '可以用「记一餐」试记一笔。')}
        </section>
        <section class="section" aria-labelledby="rank-title"><h2 id="rank-title">个人口味榜</h2>
            ${ranks.length ? `<ol class="ranks">${ranks.map((rank, index) => `<li class="rank"><span class="rank-index">${index + 1}</span><div><strong>${escape(rank.dishName)}</strong><p class="muted">${rank.count} 次评价</p></div>${score(rank.score)}</li>`).join('')}</ol>` : empty('还没有评分', '试记一餐并填写评分，就能看到榜单。')}
        </section>
    </div>
    ${daily.size ? `<details class="expense section"><summary>查看逐日消费</summary><ul>${[...daily].map(([date, amount]) => `<li><time datetime="${date}">${dayLabel(date)}</time><span class="price">${money(amount / 100)}</span></li>`).join('')}</ul></details>` : ''}`;
}

function render() {
    const currentView = view();
    document.querySelectorAll('#navigation [data-view]').forEach(link => {
        if (link.dataset.view === currentView) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    document.querySelector('#variant-label').textContent = `${state.variant} · ${variants[state.variant]}`;
    if (main.hasAttribute('aria-busy')) return;
    if (currentView === 'catalog') main.innerHTML = variantB(true);
    else if (currentView === 'diary') main.innerHTML = variantC();
    else main.innerHTML = { A: variantA, B: variantB, C: () => variantC(true) }[state.variant]();
    if (currentView === 'catalog' || (currentView === 'home' && state.variant !== 'C')) {
        if (state.dishes.length === 0) {
            main.innerHTML = directory();
        } else {
            main.insertAdjacentHTML('afterbegin', directory());
        }
    }
    renderResults();
    renderDiary();
}

function announce(message) {
    clearTimeout(notificationTimer);
    notification.textContent = message;
    notificationTimer = setTimeout(() => { notification.textContent = ''; }, 3300);
}

function openDialog(title, content, trigger) {
    dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title">${escape(title)}</h2>
        <button class="icon-button" type="button" data-action="close" aria-label="关闭" autofocus>${icon('close')}</button></div>
        <div class="dialog-content">${content}</div>`;
    dialog.scrollTop = 0;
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
        const ids = new Set(filteredDishes().map(item => item.id));
        const ranked = await get('/api/recommendations/personalized');
        if (!trigger.isConnected) return;
        const choices = ranked.filter(item => ids.has(item.dish.id));
        if (!choices.length) {
            openDialog('没有符合条件的推荐', '<p>请调整筛选条件，已踩雷的菜品会自动排除。</p>', trigger);
            return;
        }
        showDish(choices[0].dish, trigger, { choices, index: 0 });
    } catch {
        openDialog('推荐暂时不可用', '<p>请检查本地服务连接，稍后重试。</p>', trigger);
    } finally {
        trigger.disabled = false;
    }
}

function showDish(dish, trigger, recommendation) {
    const choice = recommendation?.choices[recommendation.index];
    const overall = rankedDishes().find(entry => entry.dishId === dish.id)?.score ?? dish.score;
    openDialog(recommendation ? '这次就吃这一道？' : dish.name, `
        ${photo(dish, { decorate: !recommendation })}
        ${recommendation ? `<div class="dish-title"><h3>${escape(dish.name)}</h3><span class="price">${money(dish.price)}</span></div>` : `<p class="price">${money(dish.price)}</p>`}
        <p class="muted">${escape([place(dish), dish.category, ...dish.flavors].filter(Boolean).join(' · '))}</p>
        <p>${score(overall)}</p>
        ${recommendation ? `<section class="recommendation">
            <strong>推荐理由 · ${recommendation.index + 1} / ${recommendation.choices.length}</strong>
            <p>${escape(choice.reason)}</p>
            <details><summary>推荐分 ${choice.points.toFixed(1)} / 100</summary>
            <p>口味匹配 35% · 历史评分 30% · 食用次数 15% · 距上次用餐时间 15% · 收藏 5%。同分时随机排序。</p></details>
        </section>` : ''}
        <div class="dialog-actions">
            <button class="button button--accent" type="button" data-action="record" data-id="${dish.id}">${icon('plus')} 记一餐</button>
            <button class="button" data-action="favorite" data-id="${dish.id}">${dish.favorite ? '取消收藏' : '收藏'}</button>
            ${dish.editable ? `<button class="button" data-action="metadata" data-id="${dish.id}">分类与口味</button>` : ''}
            ${recommendation ? (recommendation.choices.length > 1 ? '<button type="button" class="button" id="next-choice">换一道</button>' : '') : `<button class="button" type="button" data-action="avoided" data-id="${dish.id}">${dish.avoided ? '取消踩雷' : '标记踩雷'}</button>`}
        </div>
        <section id="visits" aria-live="polite">正在读取用餐记录…</section>`, trigger);
    const next = dialog.querySelector('#next-choice');
    if (next) next.onclick = () => {
        const { choices, index } = recommendation;
        const nextIndex = (index + 1) % choices.length;
        showDish(choices[nextIndex].dish, trigger, { choices, index: nextIndex });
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
                <div class="visit-images">${photos.map(url => `<a href="${escape(url)}" target="_blank" rel="noopener">
                    <img loading="lazy" src="${escape(url)}" alt="查看本次用餐原图"></a>`).join('')}</div>
                ${mealActions(mealId)}
            </article>`;
        }).join('');
    } catch {
        section.textContent = '用餐记录读取失败，请重新打开菜品。';
    }
}

function record(dish, trigger, stallId = dish?.stallId, adding = false) {
    if (!state.online) {
        openDialog('连接本地食记', `<p>请先在项目目录运行 <code>.\\build.ps1 run</code>，再打开本地网页保存记录。</p>
            <a class="button button--accent" href="http://127.0.0.1:8080/prototype/index.html#catalog">打开本地食记</a>`, trigger);
        return;
    }
    const choices = state.dishes.filter(entry => entry.available && (!stallId || entry.stallId === stallId));
    if (!adding && !choices.length) {
        openDialog('记一餐', '<p>请先在食堂目录选择档口，点击「添加菜品」记下第一餐。</p><a class="button" href="#catalog" onclick="dialog.close()">去选档口</a>', trigger);
        return;
    }
    const selected = dish ?? choices[0];
    const stall = state.stalls.find(item => item.id === stallId);
    const canteen = state.canteens.find(item => item.id === stall?.canteenId);
    const now = campusDate();
    openDialog(adding ? '添加菜品并记一餐' : '记一餐', `<form class="record-form" id="meal-form" data-stall="${stallId ?? ''}">
        ${stall ? `<p class="muted">${escape([canteen.name, stall.floor, stall.name].filter(Boolean).join(' · '))}</p>` : ''}
        ${adding ? '<label class="field">菜品名称（名称、参考单价、分类和口味将共享）<input name="dishName" maxlength="80" required placeholder="例如：牛肉面"></label>' :
            `<label class="field">吃了什么<select name="dishId" required>${choices.map(entry => option(entry.id, stall ? entry.name : entry.name + ' · ' + place(entry), selected.id)).join('')}</select></label>`}
        ${adding ? metadataFields() : ''}
        <div class="fields">
            <label class="field">用餐时间<input type="datetime-local" name="eatenAt" value="${now}" max="${now}" required></label>
            <label class="field">餐次<select name="mealType">${Object.entries(mealTypes).map(([key, value]) => option(key, value, 'LUNCH')).join('')}</select></label>
            <label class="field">份数<input type="number" name="quantity" value="1" min="1" max="100" required></label>
            <label class="field">实付总额（元）<input type="number" name="paidAmount" value="${adding ? '' : Number(selected.price)}"  min="0" max="999999.99" step="0.01" required></label>
        </div>
        <fieldset><legend>评分（可选）</legend><div class="fields">
            ${Object.entries(ratingFields).map(([key, label]) => `<label class="field">${label}<select name="${key}">${option('', '未评分', '')}${[5, 4, 3, 2, 1].map(value => option(value, `${value} 分`)).join('')}</select></label>`).join('')}
        </div></fieldset>
        <label class="field">本次评价（可选）<textarea name="note" rows="2" maxlength="1000" placeholder="这顿吃得怎么样？"></textarea></label>
        <label class="field">用餐照片（可多选）<input type="file" name="photos" accept="image/jpeg,image/png" multiple></label>
        <small>JPG 或 PNG，每张不超过 5 MB，合计建议小于 6 MB。</small>
        <div class="visit-images" id="preview"></div>
        <p class="form-error" id="form-error" role="alert"></p>
        <div class="dialog-actions"><button class="button button--accent" type="submit">保存用餐记录</button><button class="button" type="button" data-action="close">取消</button></div>
    </form>`, trigger);
}

function selectVariant(direction) {
    const keys = Object.keys(variants);
    state.variant = keys[(keys.indexOf(state.variant) + direction + keys.length) % keys.length];
    const url = new URL(location.href);
    if (location.protocol !== 'file:') url.searchParams.set('variant', state.variant);
    url.hash = '';
    history.replaceState(null, '', url);
    render();
    window.scrollTo(0, 0);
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

async function setMark(dish, mark, trigger) {
    trigger.disabled = true;
    const marks = { favorite: false, avoided: false, [mark]: !dish[mark] };
    try {
        const updated = await writeApi(`dishes/${dish.id}/marks`, 'PUT', marks);
        Object.assign(dish, updated);
        Object.assign(state.dishes.find(item => item.id === dish.id), updated);
        renderResults();
        renderDiary();
        if (dialog.open && dialog.contains(trigger)) showDish(dish, dialogTrigger);
        announce((dish[mark] ? '已' : '已取消') + (mark === 'favorite' ? '收藏' : '踩雷'));
    } catch (error) {
        trigger.disabled = false;
        if (dialog.contains(trigger)) trigger.insertAdjacentText('afterend', error.message);
        else announce(error.message);
    }
}

function metadataFields(dish) {
    const categories = new Set(['米饭', '面食', '小吃', '饮品', '甜品', '其他', ...state.dishes.map(item => item.category)]);
    return `<label class="field">菜品分类<input list="categories" name="category" maxlength="30"
        value="${escape(dish?.category ?? '')}" placeholder="选择或输入分类"></label>
        <datalist id="categories">${[...categories].map(name => option(name, name)).join('')}</datalist>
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

function editMetadata(dish, trigger) {
    editForm(dish.name, metadataFields(dish), '保存分类与口味', trigger, async form => {
        const { name, price, stallId } = dish;
        const updated = await writeApi('dishes/' + dish.id, 'PUT', { name, price, stallId, ...readMetadata(form) });
        Object.assign(state.dishes.find(item => item.id === dish.id), updated);
        if (!state.dishes.some(item => item.category === state.category)) state.category = '';
    });
}

function mealActions(id) {
    return `<div class="visit-actions">
        <button type="button" class="text-button" data-action="edit-meal" data-meal="${id}">编辑本餐</button>
        <button type="button" class="text-button" data-action="delete-meal" data-meal="${id}">删除本餐</button>
    </div>`;
}

function mealFields(meal) {
    return `<label class="field">用餐时间<input type="datetime-local" name="eatenAt" step="any"
        value="${escape(meal.eatenAt.slice(0, 23))}" required></label>
        <label class="field">餐次<select name="mealType">${Object.entries(mealTypes).map(([k,v]) => option(k,v,meal.mealType)).join('')}</select></label>
        ${meal.items.map(item => `<fieldset data-item><legend>${escape(item.dishName)}</legend>
            <div class="fields">
                <label class="field">份数<input name="quantity" type="number" min="1" max="100" value="${item.quantity}" required></label>
                <label class="field">实付总额（元）<input name="paidAmount" type="number" min="0" max="999999.99" step=".01" value="${item.paidAmount}" required></label>
                ${Object.entries(ratingFields).map(([key, label]) => `<label class="field">${label}<select name="${key}">
                    <option value="">未评分</option>${[5,4,3,2,1].map(n => option(n, n + ' 分', item.rating?.[key])).join('')}</select></label>`).join('')}
            </div>
            <label class="field">本次评价<textarea name="comment" maxlength="1000">${escape(item.comment)}</textarea></label>
        </fieldset>`).join('')}
        <label class="field">整餐备注<textarea name="note" maxlength="1000">${escape(meal.note)}</textarea></label>`;
}

function readMeal(form, meal) {
    const items = [...form.querySelectorAll('[data-item]')].map(({ elements }, index) => {
        const rating = Object.fromEntries(Object.keys(ratingFields).map(key => [key, Number(elements[key].value)]));
        const scores = Object.values(rating);
        if (scores.some(Boolean) && !scores.every(Boolean)) throw new Error('每道菜请填完四项评分或全部留空。');
        return { dishId: meal.items[index].dishId, quantity: Number(elements.quantity.value),
            paidAmount: Number(elements.paidAmount.value), comment: elements.comment.value,
            rating: scores.every(Boolean) ? rating : null };
    });
    return { items, eatenAt: form.elements.eatenAt.value, mealType: form.elements.mealType.value, note: form.elements.note.value };
}

function manageMeal(id, trigger) {
    const meal = state.meals.find(entry => entry.id === id);
    if (!meal) return;
    const deleting = trigger.dataset.action === 'delete-meal';
    const names = meal.items.map(item => item.dishName).join('、');
    const fields = deleting
        ? `<p>${escape(meal.eatenAt.slice(0,16).replace('T',' '))} · ${escape(names)}</p>
           <p>将删除整餐的 ${meal.items.length} 道菜品记录和本次照片，删除后无法恢复。档口菜单中的菜品会保留。</p>`
        : mealFields(meal);
    editForm(deleting ? '删除这顿饭？' : '编辑用餐记录', fields, deleting ? '确认删除' : '保存修改', trigger, async form => {
        const path = 'meals/' + id;
        if (deleting) {
            await writeApi(path, 'DELETE');
            state.meals = state.meals.filter(entry => entry.id !== id);
        } else {
            const updated = await writeApi(path, 'PUT', readMeal(form, meal));
            Object.assign(meal, updated);
            state.month = updated.eatenAt.slice(0, 7);
        }
        try {
            state.dishes = await getPages('/api/dishes');
        } catch {
            throw new Error('操作已完成，请刷新页面更新菜品封面与评分。');
        }
    });
}

document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
switcher.hidden = !localPreview;
window.addEventListener('hashchange', () => {
    render();
    if (!main.hasAttribute('aria-busy')) main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
});

document.addEventListener('keydown', event => {
    if (!localPreview || dialog.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest('#navigation, input, select, textarea, [contenteditable]:not([contenteditable="false"])')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    selectVariant(event.key === 'ArrowLeft' ? -1 : 1);
});

document.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control) return;
    if (localPreview && control.dataset.variant) {
        selectVariant(Number(control.dataset.variant));
        return;
    }
    if (main.hasAttribute('aria-busy')) return;
    if ('category' in control.dataset) {
        state.category = control.dataset.category;
        main.querySelectorAll('[data-category]').forEach(chip => chip.setAttribute('aria-pressed', chip === control));
        renderResults();
        return;
    }
    const dish = state.dishes.find(entry => entry.id === Number(control.dataset.id));
    switch (control.dataset.action) {
        case 'metadata':
            editMetadata(dish, control);
            break;
        case 'edit-meal':
        case 'delete-meal':
            manageMeal(Number(control.dataset.meal), control);
            break;
        case 'add-dish':
        case 'stall-meal':
            record(null, control, Number(control.dataset.stall), control.dataset.action === 'add-dish');
            break;
        case 'stall':
            showStall(state.stalls.find(item => item.id === Number(control.dataset.id)), control);
            break;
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
        case 'record':
            record(dish, control);
            break;
        case 'close':
            dialog.close();
            break;
        case 'browse-favorites':
            Object.assign(state, emptyFilters, { mark: 'favorite' });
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
    if (field.matches('select[data-filter]')) {
        state[field.dataset.filter] = field.value;
        renderResults();
    } else if (field.id === 'month') {
        state.month = field.value || campusDate().slice(0, 7);
        field.value = state.month;
        renderDiary();
    }
});

dialog.addEventListener('change', event => {
    if (Object.hasOwn(ratingFields, event.target.name)) dialog.querySelector('#form-error').textContent = '';
    if (event.target.name === 'photos') {
        const preview = dialog.querySelector('#preview');
        preview.replaceChildren();
        for (const file of event.target.files) {
            if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg'].includes(file.type)) continue;
            const img = new Image();
            img.alt = file.name;
            img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
            img.src = URL.createObjectURL(file);
            preview.append(img);
        }
    }
    if (event.target.name !== 'dishId') return;
    const dish = state.dishes.find(entry => entry.id === Number(event.target.value));
    event.target.form.elements.paidAmount.value = Number(dish.price);
});

dialog.addEventListener('submit', async event => {
    if (event.target.id !== 'meal-form') return;
    event.preventDefault();
    const data = new FormData(event.target);
    const ratings = Object.keys(ratingFields).map(key => [key, Number(data.get(key))]);
    const rated = ratings.filter(([, value]) => value > 0).length;
    if (rated > 0 && rated !== ratings.length) {
        dialog.querySelector('#form-error').textContent = '请填写全部四项评分，或全部留空。';
        return;
    }
    const form = event.target;
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    const error = form.querySelector('#form-error');
    const dish = state.dishes.find(entry => entry.id === Number(data.get('dishId')));
    const stallId = dish?.stallId ?? Number(form.dataset.stall);
    const input = {
        dishId: dish?.id, dishName: data.get('dishName')?.trim(),
        eatenAt: data.get('eatenAt'), mealType: data.get('mealType'),
        paidAmount: Number(data.get('paidAmount')), quantity: Number(data.get('quantity')),
        rating: rated ? Object.fromEntries(ratings) : null, comment: data.get('note').trim(),
    };
    if (!dish && !input.dishName) {
        error.textContent = '请填写菜品名称。';
        return;
    }
    if (form.elements.category) {
        try {
            Object.assign(input, readMetadata(form));
        } catch (problem) {
            error.textContent = problem.message;
            return;
        }
    }
    const body = new FormData();
    body.append('record', new Blob([JSON.stringify(input)], { type: 'application/json' }));
    for (const file of form.elements.photos.files) body.append('photos', file);
    submit.disabled = true;
    submit.textContent = '正在保存…';
    error.textContent = '';
    let saved;
    try {
        const response = await apiFetch(`/api/stalls/${stallId}/experiences`, { method: 'POST', body });
        if (!response.ok) {
            const problem = await response.json().catch(() => ({}));
            error.textContent = problem.message || '保存失败，请检查照片大小和输入内容。';
            return;
        }
        saved = await response.json();
        const [updated, meal] = await Promise.all([
            get(`/api/dishes/${saved.item.dishId}`), get(`/api/meals/${saved.mealId}`),
        ]);
        const existing = state.dishes.find(item => item.id === updated.id);
        if (existing) Object.assign(existing, updated);
        else state.dishes.push(updated);
        state.meals.push(meal);
        state.month = input.eatenAt.slice(0, 7);
        render();
        if (dialog.open && form.isConnected) showDish(updated, dialogTrigger);
        announce('用餐记录已保存');
    } catch {
        const message = saved ? '已保存，请刷新页面查看。' : '连接中断，请刷新页面核对记录后再提交。';
        if (form.isConnected) error.textContent = message;
        else announce(message);
    } finally {
        if (!saved) {
            submit.disabled = false;
            submit.textContent = '保存用餐记录';
        }
    }
});

dialog.addEventListener('close', () => {
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
    else main.focus({ preventScroll: true });
});

load();
