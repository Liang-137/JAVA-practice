function incrementButton(id, item) {
    return `<button type="button" class="button repeat" data-action="increment" data-meal="${id}" data-id="${item.dishId}"
        aria-label="${escape(item.dishName)}本餐加一份" ${item.quantity >= 100 ? 'disabled' : ''}>本餐加一份</button>`;
}

function repeatButton(id) {
    return `<button type="button" class="button new-meal" data-action="repeat" data-meal="${id}">再吃一次 · 新增一餐</button>`;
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
        const before = adding ? await badgeSnapshot() : null;
        const result = await apiFetch(path, {method: deleting ? 'DELETE' : adding ? 'POST' : 'PUT', body});
        if (!result.ok) throw new Error((await result.json().catch(() => ({}))).message || '操作失败，请检查照片大小。');
        await refreshMeals();
        const dish = state.dishes.find(d => d.id === Number(id));
        if (dish) showDish(dish, trigger);
        void celebrateChanges(before);
    });
}
