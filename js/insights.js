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

const tierNames = ['未解锁', '铜牌', '银牌', '金牌'];
function badgeCard(b) {
    const graded = b.thresholds.length > 1;
    const complete = b.level === b.thresholds.length;
    const status = graded ? tierNames[b.level] : b.unlocked ? '已解锁' : '未解锁';
    const style = graded ? 'tier-' + b.level : b.unlocked ? 'won' : '';
    return `<article class="medal ${style}">
        <div class="badge-top">${sprite(badgeArt[b.title] || 'star')}<strong>${escape(b.title)}</strong></div>
        <small>${escape(b.rule)}</small>
        <div class="badge-progress">
            <div class="tier-line"><b>${status}</b>
                ${graded ? `<small>${complete ? '已满级' : '下一档 · ' + tierNames[b.level+1]}</small>` : ''}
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
