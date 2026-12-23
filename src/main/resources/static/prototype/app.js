const main = document.querySelector('#main');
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
            const response = await fetch('/api/me', { signal: AbortSignal.timeout(12000) });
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
            main.innerHTML = '<p class="loading">连接失败，请检查本地服务后刷新页面。</p>';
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
    if (!dish.photoUrl) return '';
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

function repeatButton(id) {
    return `<button type="button" class="text-button repeat" data-action="repeat" data-meal="${id}">再吃一次</button>`;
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
    const login = isGuest() ? '<button class="text-button" data-action="login">登录 / 注册</button>' : '';
    return `${heading('今天吃什么？', '', login)}
        ${destinations()}
        <section><h2>帮我选</h2>
            ${entry('sliders', '按条件推荐', '按预算、口味和用餐记录挑选', '#recommend')}
            ${entry('dice', '随机选一道', '随机抽取，自动排除踩雷菜品', 'random')}
        </section>
        <section><h2>我的食记</h2>
            ${entry('heart', '我的收藏', '查看收藏的菜品', 'browse-favorites')}
            ${entry('clock', '最近吃过', '回顾最近三餐，快速再记一餐', 'recent')}
        </section>`;
}

function showRecent(trigger) {
    const recent = state.meals.map(meal => `<div class="recent-row"><div>
        <strong>${meal.items.map(item => escape(item.dishName)).join('、')}</strong>
        <small>${dayLabel(meal.eatenAt)} · ${mealTypes[meal.mealType]} · ${money(meal.totalAmount)}</small></div>
        ${repeatButton(meal.id)}</div>`).join('');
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
    return `${heading('我的', '', profile ? '<button class="text-button" data-action="logout">退出登录</button>' : '')}
        <p>${escape(profile?.displayName || '离线浏览')}</p>
        <section><h2>菜品标记</h2>
            ${entry('heart', '我的收藏', '查看收藏的菜品', 'browse-favorites')}
            ${entry('close', '踩雷记录', '查看或取消踩雷标记', 'browse-avoided')}
        </section>
        <section><h2>统计与分析</h2>
            ${entry('journal', '月度账单', '查看餐费明细，设置每月预算', '#report')}
            ${entry('chart', '个人口味榜', '按评分查看历史榜单', '#rank')}
            ${entry('star', '食堂探索', '查看档口进度和美食成就', '#explore')}
        </section>`;
}

function sourceOptions(selected) {
    return option('', '全部来源', selected) + option('CANTEEN','食堂',selected) + option('DELIVERY','外卖',selected);
}

function diaryPage() {
    const page = view();
    const titles = {diary: '食记', report: '月度账单', rank: '个人口味榜', explore: '食堂探索'};
    const metrics = {OVERALL:'综合评分', TASTE:'味道', VALUE:'性价比', PORTION:'分量', RECOMMENDATION:'推荐程度'};
    const month = `<input aria-label="选择月份" type="month" id="month" value="${escape(state.month)}">`;
    const source = page === 'rank' ? 'rankSource' : 'diarySource';
    const select = `<select aria-label="筛选来源" id="${source}">${sourceOptions(state[source])}</select>`;
    const controls = {
        diary: month + select,
        report: month,
        rank: `<select aria-label="评分维度" id="metric">${Object.entries(metrics).map(([k,v]) => option(k,v,state.metric)).join('')}</select>` + select,
        explore: '',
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

function monthlyPanel(report) {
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
    <section class="insight"><h2>月度饮食报告</h2>
        ${days.length ? `<p>${delta}。</p>${report.uniqueDishes ? `<p>食堂尝过 <b>${report.uniqueDishes}</b> 道菜，其中 <b>${report.newDishes}</b> 道是第一次吃。</p>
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

function explorationPanel({canteens, badges}) {
    return `<section class="insight"><h2>食堂探索 · 全部时间</h2>
        <p class="muted">每个在册档口只计一次，已归档的档口不计入进度。</p>
        ${canteens.map(c => `<div class="bar-row"><span>${escape(c.name)}</span>
            <progress value="${c.visited}" max="${c.total}" aria-label="${escape(c.name)}"></progress>
            <strong>${c.visited} / ${c.total}</strong></div>`).join('') || '暂无可探索的档口'}
        <h3>美食成就 · 已解锁 ${badges.filter(b => b.unlocked).length} / ${badges.length}</h3>
        <div class="badges">${badges.map(b => `<div class="badge ${b.unlocked ? 'earned' : ''}">
            <strong>${b.unlocked ? '★' : '☆'} ${escape(b.title)}</strong><small>${escape(b.rule)}</small>
            <span>${b.unlocked ? '已解锁' : b.count + ' / ' + b.goal}</span></div>`).join('')}</div>
    </section>`;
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
    destination.textContent = '正在读取食记…';
    try {
        const source = state.diarySource ? '&source=' + state.diarySource : '';
        const page = view();
        let html;
        if (page === 'explore') {
            html = explorationPanel(await get('/api/exploration'));
        } else if (page === 'rank') {
            const ranks = await get('/api/rankings?metric=' + state.metric + (state.rankSource ? '&source=' + state.rankSource : ''));
            html = ranks.length ? `<ol>${ranks.map(rank => `<li class="rank"><span>${rank.rank}</span>
                <div><strong>${escape(rank.name)}</strong><small>${rank.ratingCount} 次评价</small></div>${score(rank.score)}</li>`).join('')}</ol>` :
                empty('还没有评分', '记餐时填写评分后即可查看榜单。');
        } else if (page === 'report') {
            const report = await get('/api/statistics/report?month=' + month);
            html = metricsPanel(report.expense) + monthlyPanel(report);
        } else {
            const [meals, expense] = await Promise.all([getPages('/api/meals?month=' + month + source),
                get('/api/statistics/monthly?month=' + month + source)]);
            html = metricsPanel(expense) + (source ? '<small>统计只计所选来源，以下记录显示整餐。</small>' : '') +
                (meals.length ? `<ul>${meals.map(meal => `<li class="meal">
                    <div class="panel-title"><time datetime="${escape(meal.eatenAt)}">${dayLabel(meal.eatenAt)} · ${mealTypes[meal.mealType]} ${escape(meal.eatenAt.slice(11,16))}</time>
                    <strong>${money(meal.totalAmount)}</strong></div>
                    ${meal.items.map(item => `<p>${escape(item.dishName)} × ${item.quantity}
                        <small>${item.source === 'DELIVERY' ? '外卖 · ' + escape(item.merchantName) : '食堂'} · ${money(item.paidAmount)}</small>
                        ${escape(item.comment)}</p>`).join('')}
                    ${meal.note ? `<p>备注：${escape(meal.note)}</p>` : ''}${mealActions(meal.id)}
                </li>`).join('')}</ul>` : empty('这个月暂无符合条件的记录', '点击底栏「记一餐」添加记录。'));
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
    diary: diaryPage, mine: minePage, report: diaryPage, rank: diaryPage, explore: diaryPage,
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
    const tab = {canteens:'catalog', delivery:'catalog', recommend:'catalog', report:'mine', rank:'mine', explore:'mine'}[active] || active;
    document.querySelectorAll('#navigation [data-view]').forEach(link => {
        if (link.dataset.view === tab) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    main.innerHTML = pages[active]();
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
                <div class="visit-images">${photos.map(url => `<div><a href="${escape(url)}" target="_blank" rel="noopener">
                    <img loading="lazy" src="${escape(url)}" alt="查看本次用餐原图"></a>
                    <button class="text-button" data-action="replace-photo" data-id="${id}" data-url="${escape(url)}">替换</button>
                    <button class="text-button" data-action="delete-photo" data-id="${id}" data-url="${escape(url)}">删除</button></div>`).join('')}</div>
                <button class="text-button" data-action="append-photo" data-meal="${mealId}" data-id="${id}">补传照片</button>
                ${mealActions(mealId)}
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
    const hour = Number(now.slice(11,13));
    const mealType = hour < 5 || hour >= 21 ? 'SNACK' : hour < 10 ? 'BREAKFAST' : hour < 15 ? 'LUNCH' : 'DINNER';
    const item = origin || { dishId: dish?.id ?? '' };
    openReceipt({ eatenAt: now, mealType, items: [item] }, trigger, origin ? '添加菜品并记一餐' : '记一餐');
}

async function repeatMeal(id, trigger) {
    trigger.disabled = true;
    try {
        const draft = await writeApi('meals/' + id + '/repeat', 'GET');
        openReceipt(draft, trigger, '再吃一次');
    } catch (error) {
        openDialog('无法重复记录', `<p>${escape(error.message)}</p>`, trigger);
    } finally {
        trigger.disabled = false;
    }
}

function openReceipt(meal, trigger, title) {
    openDialog(title, `<form class="record-form" id="meal-form">
        ${mealFields(meal)}
        <label class="field">第一道菜的用餐照片（可多选）<input type="file" name="photos" accept="image/jpeg,image/png" multiple></label>
        <small>JPG 或 PNG，每张不超过 5 MB，合计建议小于 6 MB。</small>
        <div class="visit-images" id="preview"></div>
        <p class="form-error" role="alert"></p>
        <div class="dialog-actions"><button class="button button--accent" type="submit">保存用餐记录</button>
        <button class="button" type="button" data-action="close">取消</button></div>
    </form>`, trigger);
    updateTotal(dialog.querySelector('form'));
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
    return `<label class="field">菜品分类<input list="categories" name="category" maxlength="30"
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
    const fields = `<label class="field">菜名<input name="dishName" maxlength="80" value="${escape(dish?.name)}" required></label>
        <label class="field">参考单价（元）<input name="price" type="number" min="0" max="999999.99" step=".01" value="${dish?.price ?? ''}" required></label>
        ${metadataFields(dish)}<small>菜名、参考单价、分类和口味会在菜单中共享。</small>`;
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
    return `<div class="visit-actions">${repeatButton(id)}
        <button type="button" class="text-button" data-action="edit-meal" data-meal="${id}">编辑本餐</button>
        <button type="button" class="text-button" data-action="delete-meal" data-meal="${id}">删除本餐</button>
    </div>`;
}

function lineFields(item, editing = false) {
    const selected = state.dishes.find(d => d.id === item.dishId);
    const adding = item.dishId == null;
    let choice;
    if (editing) {
        choice = `<strong>${escape(item.dishName)}</strong>`;
    } else if (adding) {
        const merchant = state.merchants.find(m => m.id === item.merchantId);
        const location = merchant ? `<strong>外卖 · ${escape(merchant.name)}</strong><input type="hidden" name="merchantId" value="${merchant.id}">` :
            `<label class="field">所属档口<select name="stallId" required>
                ${option('', '请选择档口', item.stallId ?? '')}
                ${state.stalls.map(s => option(s.id,place({stallId:s.id,canteenId:s.canteenId}),item.stallId)).join('')}</select></label>`;
        choice = `${location}
            <label class="field">新菜名（名称、单价与分类将共享）<input name="dishName" required maxlength="80" placeholder="例如牛肉面"></label>
            <details><summary>分类与口味</summary>${metadataFields()}</details>`;
    } else {
        choice = `<label class="field">菜品<select name="dishId" required>
            ${!selected ? '<option value="">请选择菜品</option>' : ''}
            ${state.dishes.filter(d => d.available).map(d => option(d.id, d.name + ' · ' + place(d), item.dishId)).join('')}</select></label>`;
    }
    return `<fieldset data-item data-id="${item.dishId ?? ''}">
        <legend>菜品明细</legend>${choice}
        <div class="fields">
            <label class="field">份数<input name="quantity" type="number" min="1" max="100" step="1" value="${item.quantity ?? 1}" required></label>
            <label class="field">这道菜实付（元）<input name="paidAmount" type="number" min="0" max="999999.99" step=".01" value="${item.paidAmount ?? selected?.price ?? ''}" required></label>
        </div>
        <details ${item.rating || item.comment ? 'open' : ''}><summary>评分与评价（选填）</summary>
            <div class="fields">${Object.entries(ratingFields).map(([key, label]) => `<label class="field">${label}<select name="${key}">
                <option value="">未评分</option>${[5,4,3,2,1].map(n => option(n, n + ' 分', item.rating?.[key])).join('')}</select></label>`).join('')}</div>
            <label class="field">本次评价<textarea name="comment" maxlength="1000">${escape(item.comment)}</textarea></label>
        </details>
        ${editing ? '' : '<button type="button" class="text-button remove-item" data-action="remove-item">移除这道菜</button>'}
    </fieldset>`;
}

function mealFields(meal) {
    const newDelivery = !!meal.items[0].merchantId && !meal.items[0].dishId;
    return `<div class="fields">
        <label class="field">用餐时间<input type="datetime-local" name="eatenAt" step="any" value="${escape(meal.eatenAt.slice(0, 23))}" required></label>
        <label class="field">餐次<select name="mealType">${Object.entries(mealTypes).map(([k,v]) => option(k,v,meal.mealType)).join('')}</select></label>
        </div>
        <div class="lines">${meal.items.map(item => lineFields(item, !!meal.id)).join('')}</div>
        ${meal.id || newDelivery ? '' : `<div class="dialog-actions">
            <button class="button" type="button" data-action="add-item">＋ 已有菜品</button>
            <button class="button" type="button" data-action="new-item">＋ 新建食堂菜</button>
        </div>`}
        <strong class="meal-total"></strong>
        ${newDelivery ? '' : `<label class="field">整餐备注<textarea name="note" maxlength="1000">${escape(meal.note)}</textarea></label>`}`;
}

function updateTotal(form) {
    const lines = form.querySelectorAll('[data-item]');
    for (const button of form.querySelectorAll('.remove-item')) button.hidden = lines.length === 1;
    const add = form.querySelector('[data-action="add-item"]');
    if (add) add.hidden = !state.dishes.length;
    const cents = [...lines].reduce((sum, row) => sum + Math.round(Number(row.elements.paidAmount.value) * 100), 0);
    form.querySelector('.meal-total').textContent = `${lines.length} 道菜 · 合计 ${money(cents / 100)}`;
}

function addItem(button) {
    const form = button.form;
    const lines = form.querySelector('.lines');
    if (lines.childElementCount >= 30) {
        form.querySelector('.form-error').textContent = '每餐最多 30 道菜。';
        return;
    }
    const last = lines.lastElementChild.elements;
    const stallId = last.stallId?.value || state.dishes.find(d => d.id === Number(last.dishId?.value))?.stallId;
    const item = button.dataset.action === 'new-item' ? {stallId} : {dishId:''};
    delete form.dataset.key;
    lines.insertAdjacentHTML('beforeend', lineFields(item));
    lines.lastElementChild.querySelector('input,select').focus();
    updateTotal(form);
}

function readMeal(form) {
    const items = [...form.querySelectorAll('[data-item]')].map(row => {
        const fields = row.elements;
        const rating = Object.fromEntries(Object.keys(ratingFields).map(key => [key, Number(fields[key].value)]));
        const scores = Object.values(rating);
        if (scores.some(Boolean) && !scores.every(Boolean)) throw new Error('每道菜请填完四项评分或全部留空。');
        const item = {quantity: Number(fields.quantity.value), paidAmount: Number(fields.paidAmount.value),
            comment: fields.comment.value.trim(), rating: scores.every(Boolean) ? rating : null};
        if (fields.dishName) {
            if (!fields.dishName.value.trim()) throw new Error('请填写菜名。');
            const origin = fields.merchantId ? {merchantId: Number(fields.merchantId.value)} : {stallId: Number(fields.stallId.value)};
            return {...item, ...readMetadata(row), dishName: fields.dishName.value.trim(), ...origin};
        }
        return {...item, dishId: Number(fields.dishId?.value ?? row.dataset.id)};
    });
    return { items, eatenAt: form.elements.eatenAt.value, mealType: form.elements.mealType.value, note: form.elements.note?.value ?? '' };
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
    if ('category' in control.dataset) {
        state.category = control.dataset.category;
        main.querySelectorAll('[data-category]').forEach(chip => chip.setAttribute('aria-pressed', chip === control));
        renderResults();
        return;
    }
    const dish = state.dishes.find(entry => entry.id === Number(control.dataset.id));
    switch (control.dataset.action) {
        case 'logout':
            logout(control);
            break;
        case 'recent':
            showRecent(control);
            break;
        case 'add-item':
        case 'new-item':
            addItem(control);
            break;
        case 'remove-item': {
            const form = control.form;
            if (form.querySelectorAll('[data-item]').length < 2) return;
            delete form.dataset.key;
            control.closest('[data-item]').remove();
            updateTotal(form);
            break;
        }
        case 'budget':
            editBudget(control);
            break;
        case 'retry-diary':
            renderDiary();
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
    if (field.form?.id === 'meal-form') delete field.form.dataset.key;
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
});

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
    const files = form.elements.photos.files;
    const first = receipt.items[0];
    const singleNew = receipt.items.length === 1 && !first.dishId && !receipt.note;
    const existing = !files.length && receipt.items.every(item => item.dishId);
    let path = '/api/meals/record';
    const headers = {};
    let body;
    if (existing || singleNew) {
        form.dataset.key ??= crypto.randomUUID();
        headers['Idempotency-Key'] = form.dataset.key;
    }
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
