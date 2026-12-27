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

const pages = {
    home: homePage, catalog: catalogPage, recommend: catalogPage, delivery: deliveryPage,
    canteens: () => heading('校内食堂', 'catalog') + directory(),
    diary: diaryPage, mine: minePage, report: diaryPage, rank: diaryPage,
};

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

dialog.addEventListener('close', () => {
    if (dialog.open) return;
    if (isGuest() && view() !== 'home') history.replaceState(null, '', location.pathname);
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
    else main.focus({ preventScroll: true });
});

load();
