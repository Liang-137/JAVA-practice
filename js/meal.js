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
        const before = await badgeSnapshot();
        const updated = await writeApi(`meals/${id}/dishes/${dishId}/increment`, 'POST');
        state.meals = state.meals.map(meal => meal.id === id ? updated : meal);
        if (trigger.isConnected && dialog.contains(trigger)) {
            const visits = trigger.closest('#visits');
            if (visits) await loadVisits(dishId,visits);
            else showRecent(dialogTrigger);
        }
        if (['diary','report','mine'].includes(view())) await renderDiary();
        void celebrateChanges(before);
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
        const before = deleting ? null : await badgeSnapshot();
        const path = 'meals/' + id;
        if (deleting) {
            await writeApi(path, 'DELETE');
        } else {
            const updated = await writeApi(path, 'PUT', readMeal(form));
            state.month = updated.eatenAt.slice(0, 7);
        }
        try {
            await refreshMeals();
            void celebrateChanges(before);
        } catch {
            throw new Error('操作已完成，请刷新页面更新菜品封面与评分。');
        }
    });
}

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
        const before = await badgeSnapshot();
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
        void celebrateChanges(before);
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
