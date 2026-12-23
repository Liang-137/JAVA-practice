const main = document.querySelector('#main');
const dialog = document.querySelector('#dialog');

const notification = document.querySelector('#notification');

const mealTypes = { BREAKFAST: '早餐', LUNCH: '午餐', DINNER: '晚餐', SNACK: '加餐' };
const ratingFields = { taste: '味道', valueScore: '性价比', portion: '分量', recommendation: '推荐程度' };
const icons = {
    journal: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18m3-12h5m-5 4h4"/>',
    bowl: '<path d="M3 13h18a9 9 0 0 1-18 0Zm5 8h8M8 10c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5"/>',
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

const emptyFilters = { keyword: '', canteenId: '', maxPrice: '', category: '', mark: '' };
const modes = { PERSONALIZED: '懂我口味', RANDOM: '随便吃吃', CHEAP: '今天省钱', NEW: '只看没吃过', RATED: '好评优先', VARIETY: '换换口味' };
const state = {
    mode: 'PERSONALIZED', excludeDays: 0,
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
            accountEvents?.postMessage('changed');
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
        accountEvents?.postMessage('changed');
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
            const response = await fetch('/api/me', { signal: AbortSignal.timeout(12000) });
            if (response.status === 401) return showAuth();
            if (!response.ok) throw new Error();
            profile = await response.json();
            document.querySelector('#account-name').textContent = profile.displayName;
            document.querySelector('.account').hidden = false;
            const [canteens, stalls, dishes, meals] = await Promise.all([
                get('/api/canteens?includeArchived=true'), get('/api/stalls?includeArchived=true'),
                getPages('/api/dishes'), get('/api/meals?size=3'),
            ]);
            Object.assign(state, { canteens, stalls, dishes, meals: meals.items, online: true });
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

function filteredDishes() {
    const keyword = state.keyword.trim().toLocaleLowerCase();
    const category = state.category;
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

function recommendations() {
    return get(`/api/recommendations/personalized?mode=${state.mode}&excludeDays=${state.excludeDays}`);
}

function repeatButton(id) {
    return `<button type="button" class="text-button repeat" data-action="repeat" data-meal="${id}">再吃一次</button>`;
}

function homePage() {
    const recent = state.meals;
    const ready = state.online && state.dishes.length > 0;
    return `<div class="home-layout">
        <section class="home-intro">
            <div><p>学院路校区</p><h1 id="page-heading">今天吃什么？</h1></div>
            ${state.online ? recommendationControls('帮我选一道') : ''}
            ${ready ? '' : '<a class="button" href="#catalog">去选档口</a>'}
        </section>
        <section>
            <div class="section-line"><h2>为你推荐</h2><a href="#catalog">全部菜谱 →</a></div>
            ${ready ? '<div id="picks" class="dishes" aria-live="polite">正在挑选菜品…</div>' :
                empty(state.online ? '从第一餐开始' : '离线浏览', state.online ? '去菜谱选择食堂和档口，添加第一道菜后就能获得推荐。' : '可以查看食堂目录，连接服务后可记餐和获取推荐。')}
        </section>
        <section>
            <div class="section-line"><h2>最近吃过</h2><a href="#diary">我的食记 →</a></div>
            ${recent.length ? recent.map(meal => `<div class="recent-row"><span>${dayLabel(meal.eatenAt)}</span>
                <strong>${meal.items.map(item => escape(item.dishName)).join('、')}</strong>
                <span class="price">${money(meal.totalAmount)}</span>${repeatButton(meal.id)}</div>`).join('') :
                empty('还没有用餐记录', '记下第一餐后，就能在这里回顾。')}
        </section>
    </div>`;
}

let pickRequest = 0;
async function renderPicks() {
    const target = main.querySelector('#picks');
    if (!target) return;
    const request = ++pickRequest;
    try {
        const ranked = await recommendations();
        if (request !== pickRequest) return;
        target.innerHTML = ranked.length ? ranked.slice(0, 3).map(item => card(item.dish)).join('') :
            empty('暂时没有符合条件的菜', '试试其他模式或缩短排除天数，踩雷的菜不会参与推荐。');
    } catch {
        if (request === pickRequest) target.textContent = '推荐暂时不可用，请稍后重试。';
    }
}

function catalogPage() {
    return `<div class="page-heading"><h1 id="page-heading">菜谱</h1></div>
        ${directory()}
        ${state.dishes.length ? `<div class="finder">
            <aside class="finder-sidebar" aria-label="筛选菜品">${categoryFilter()}${filters()}<button class="button" type="button" data-action="reset">清除筛选</button></aside>
            <section aria-label="菜品结果">
                <div class="finder-banner"><h2>菜品列表</h2>${recommendationControls('按条件推荐')}</div>
                ${results()}
            </section>
        </div>` : state.online ? empty('还没有菜品', '展开食堂和楼层，选择档口后点击「添加菜品」。') : ''}`;
}

function diaryPage() {
    const favorites = state.dishes.filter(dish => dish.favorite).length;
    return `<div class="diary-heading">
        <div class="page-heading"><h1 id="page-heading">我的食记</h1></div>
        <div class="day-control"><label class="field">统计月份<input type="month" id="month" value="${escape(state.month)}"></label>
            <button class="button" type="button" data-action="browse-favorites">${icon('heart')} 收藏 ${favorites}</button>
        </div>
    </div>
    <div class="diary-contents" id="diary-contents"></div>`;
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
        ${days.length ? `<p>尝过 <b>${report.uniqueDishes}</b> 道菜，其中 <b>${report.newDishes}</b> 道是第一次吃。${delta}。</p>
        <p>最常去 <b>${escape(report.frequentCanteen)}</b> · 最常吃 <b>${escape(report.frequentDish)}</b></p>
        <h3>每日消费 · 峰值 ${money(peak)}</h3>
        <div class="daily-chart">${expense.days.map(({date,amount},index) => `<div title="${date} · ${money(amount)}">
            <i style="height:${peak ? amount / peak * 100 : 0}%"></i><small>${index % 5 === 0 ? index + 1 : ''}</small></div>`).join('')}</div>
        <details class="expense"><summary>查看逐日消费</summary><ul>${days.map(({date,amount}) =>
            `<li><time datetime="${date}">${dayLabel(date)}</time><span>${money(amount)}</span></li>`).join('')}</ul></details>
        <div class="split"><div><h3>食堂消费</h3>${bars(report.canteens)}</div><div><h3>餐次消费</h3>${bars(report.mealTypes, mealTypes)}</div></div>` :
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
        const [report, exploration, ranks, meals] = await Promise.all([
            get('/api/statistics/report?month=' + month), get('/api/exploration'),
            get('/api/rankings?limit=5'), getPages('/api/meals?month=' + month),
        ]);
        if (request !== diaryRequest) return;
        const {totalAmount,mealCount,averagePerMeal} = report.expense;
        destination.innerHTML = `<div class="metrics" aria-label="本月统计">
        <div class="metric"><span>本月餐费</span><strong>${money(totalAmount)}</strong></div>
        <div class="metric"><span>用餐次数</span><strong>${mealCount}</strong></div>
        <div class="metric"><span>平均每餐</span><strong>${money(averagePerMeal)}</strong></div>
    </div>
    ${monthlyPanel(report)}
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
        <section class="section" aria-labelledby="rank-title"><h2 id="rank-title">个人口味榜 · 历史</h2>
            ${ranks.length ? `<ol class="ranks">${ranks.map((rank, index) => `<li class="rank"><span class="rank-index">${index + 1}</span><div><strong>${escape(rank.name)}</strong><p class="muted">${rank.ratingCount} 次评价</p></div>${score(rank.score)}</li>`).join('')}</ol>` : empty('还没有评分', '试记一餐并填写评分，就能看到榜单。')}
        </section>
    </div>
    ${explorationPanel(exploration)}`;
    } catch {
        if (request === diaryRequest) destination.innerHTML = '<p>读取食记失败，请检查连接。</p><button class="button" data-action="retry-diary">重新加载</button>';
    }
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

function render() {
    const currentView = view();
    document.querySelectorAll('#navigation [data-view]').forEach(link => {
        if (link.dataset.view === currentView) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });

    if (main.hasAttribute('aria-busy')) return;
    main.innerHTML = { home: homePage, catalog: catalogPage, diary: diaryPage }[currentView]();
    renderPicks();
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
        const ids = new Set((view() === 'catalog' ? filteredDishes() : state.dishes).map(item => item.id));
        const mode = state.mode;
        const ranked = await recommendations();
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
            ${dish.editable ? `<button class="button" data-action="metadata" data-id="${dish.id}">分类与口味</button>` : ''}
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
    const selected = dish ?? state.dishes.find(d => d.available && (!stallId || d.stallId === stallId));
    if (!adding && !selected) {
        openDialog('记一餐', '<p>在食堂目录选择档口，点击「添加菜品」就可以记录第一餐。</p><a class="button" href="#catalog" onclick="dialog.close()">去选档口</a>', trigger);
        return;
    }
    const now = campusDate();
    const hour = Number(now.slice(11,13));
    const mealType = hour < 5 || hour >= 21 ? 'SNACK' : hour < 10 ? 'BREAKFAST' : hour < 15 ? 'LUNCH' : 'DINNER';
    const item = adding ? { stallId } : { dishId: selected.id, paidAmount: selected.price };
    openReceipt({ eatenAt: now, mealType, items: [item] }, trigger, adding ? '添加菜品并记一餐' : '记一餐');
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
        renderPicks();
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

function editMetadata(dish, trigger) {
    editForm(dish.name, metadataFields(dish), '保存分类与口味', trigger, async form => {
        const { name, price, stallId } = dish;
        const updated = await writeApi('dishes/' + dish.id, 'PUT', { name, price, stallId, ...readMetadata(form) });
        Object.assign(state.dishes.find(item => item.id === dish.id), updated);
        if (!state.dishes.some(item => item.category === state.category)) state.category = '';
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
    const adding = !item.dishId;
    let choice;
    if (editing) {
        choice = `<strong>${escape(item.dishName)}</strong>`;
    } else if (adding) {
        choice = `<label class="field">所属档口<select name="stallId" required>${state.stalls.filter(s => s.active &&
            state.canteens.some(c => c.active && c.id === s.canteenId)).map(s => option(s.id,place({stallId:s.id,canteenId:s.canteenId}),item.stallId)).join('')}</select></label>
            <label class="field">新菜名（名称、单价与分类将共享）<input name="dishName" required maxlength="80" placeholder="例如牛肉面"></label>
            <details><summary>分类与口味</summary>${metadataFields()}</details>`;
    } else {
        choice = `<label class="field">菜品<select name="dishId" required>
            ${!selected ? '<option value="">请重新选择菜品</option>' : ''}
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
    return `<div class="fields">
        <label class="field">用餐时间<input type="datetime-local" name="eatenAt" step="any" value="${escape(meal.eatenAt.slice(0, 23))}" required></label>
        <label class="field">餐次<select name="mealType">${Object.entries(mealTypes).map(([k,v]) => option(k,v,meal.mealType)).join('')}</select></label>
        </div>
        <div class="lines">${meal.items.map(item => lineFields(item, !!meal.id)).join('')}</div>
        ${meal.id ? '' : `<div class="dialog-actions">
            <button class="button" type="button" data-action="add-item">＋ 添加一道菜</button>
            <button class="button" type="button" data-action="new-item">＋ 新建菜品</button>
        </div>`}
        <strong class="meal-total"></strong>
        <label class="field">整餐备注<textarea name="note" maxlength="1000">${escape(meal.note)}</textarea></label>`;
}

function updateTotal(form) {
    const lines = form.querySelectorAll('[data-item]');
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
    const used = [...lines.querySelectorAll('[name=dishId]')].map(el => Number(el.value));
    const dish = state.dishes.find(d => d.available && !used.includes(d.id));
    const last = lines.lastElementChild.elements;
    const stallId = last.stallId?.value || state.dishes.find(d => d.id === Number(last.dishId?.value))?.stallId;
    const item = button.dataset.action === 'new-item' || !dish ? {stallId} : {dishId:dish.id};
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
            return {...item, ...readMetadata(row), dishName: fields.dishName.value.trim(), stallId: Number(fields.stallId.value)};
        }
        return {...item, dishId: Number(fields.dishId?.value ?? row.dataset.id)};
    });
    return { items, eatenAt: form.elements.eatenAt.value, mealType: form.elements.mealType.value, note: form.elements.note.value };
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
           <p>将删除整餐的 ${meal.items.length} 道菜品记录和本次照片，删除后无法恢复。档口菜单中的菜品会保留。</p>`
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
    render();
    if (dialog.open) dialog.close();
    if (!main.hasAttribute('aria-busy')) main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
});

document.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control) return;
    if (main.hasAttribute('aria-busy')) return;
    if ('category' in control.dataset) {
        state.category = control.dataset.category;
        main.querySelectorAll('[data-category]').forEach(chip => chip.setAttribute('aria-pressed', chip === control));
        renderResults();
        return;
    }
    const dish = state.dishes.find(entry => entry.id === Number(control.dataset.id));
    switch (control.dataset.action) {
        case 'add-item':
        case 'new-item':
            addItem(control);
            break;
        case 'remove-item': {
            const form = control.form;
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
    if (field.id === 'mode' || field.id === 'excludeDays') {
        state[field.id] = field.id === 'mode' ? field.value : Number(field.value);
        renderPicks();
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
    const body = new FormData();
    try {
        body.append('record', new Blob([JSON.stringify(readMeal(form))], { type: 'application/json' }));
    } catch (problem) {
        error.textContent = problem.message;
        return;
    }
    for (const file of form.elements.photos.files) body.append('photos', file);
    submit.disabled = true;
    submit.textContent = '正在保存…';
    error.textContent = '';
    let saved;
    try {
        const response = await apiFetch('/api/meals/record', { method: 'POST', body });
        if (!response.ok) {
            const problem = await response.json().catch(() => ({}));
            error.textContent = problem.message || '保存失败，请检查照片大小和输入内容。';
            return;
        }
        saved = await response.json();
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
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
    else main.focus({ preventScroll: true });
});

load();
