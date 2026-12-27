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
