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

function dayLabel(date) {
    const [month, day] = date.slice(5, 10).split('-').map(Number);
    return `${month}月${day}日`;
}

function option(value, label, selected) {
    return `<option value="${escape(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escape(label)}</option>`;
}

function empty(title, detail) {
    return `<div class="empty"><strong>${title}</strong><p>${detail}</p></div>`;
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
