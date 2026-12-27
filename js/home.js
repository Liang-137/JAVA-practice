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
