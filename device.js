'use strict';

const deviceTools = (() => {
    let installPrompt;
    window.addEventListener('beforeinstallprompt',event => {
        event.preventDefault();
        installPrompt = event;
        const install = document.querySelector('#install');
        if (install) install.hidden = false;
    });
    const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const wechat = /MicroMessenger/i.test(navigator.userAgent);
    const installGuide = wechat ? '微信中请先点右上角「···」，选择在浏览器打开。'
        : /iPhone|iPad/i.test(navigator.userAgent) ? '在 Safari 点分享，选择「添加到主屏幕」。'
        : '打开浏览器菜单，选择「安装应用」或「添加到主屏幕」。';
    const localHint = '食记和照片只保存在当前浏览器。清除网站数据或更换浏览器前请先导出备份。';
    function deviceInfo() {
        return `<aside class="device-info"><p>${localHint}</p>
            <p id="cache-state">${navigator.serviceWorker?.controller ? '已支持离线使用' : '正在准备离线使用…'}</p>
            ${standalone() ? '' : `<p>${installGuide}</p><button class="button" id="install" ${installPrompt ? '' : 'hidden'}>添加到桌面</button>`}
        </aside>`;
    }
    function cacheStatus(ready) {
        const label = document.querySelector('#cache-state');
        if (label) label.textContent = ready ? '已支持离线使用' : '离线资源未就绪，请联网刷新。';
    }
    window.addEventListener('load',async () => {
        if (wechat) {
            const tip = document.createElement('p');
            tip.className = 'browser-tip';
            tip.textContent = installGuide + '不同浏览器的食记不互通。';
            document.querySelector('#main').before(tip);
        }
        try {
            await navigator.serviceWorker.register('./sw.js');
            await navigator.serviceWorker.ready;
            cacheStatus(true);
        } catch {
            cacheStatus(false);
        }
    });
    document.addEventListener('click',async event => {
        if (event.target.id !== 'install' || !installPrompt) return;
        event.target.hidden = true;
        await installPrompt.prompt();
        installPrompt = null;
    });

    // Treat imported JSON as untrusted. In particular, IDs, money, dates and
    // scores are bound directly to form attributes by the shared UI.
    function parseBackup(text) {
        const {format,data,photos} = JSON.parse(text);
        const invalid = () => { throw new Error('备份格式或内容不正确，原食记未改动。'); };
        const check = valid => { if (!valid) invalid(); };
        check(format === 'campus-food-v1' && data && photos);
        const ids = new Set();
        const register = id => {
            check(Number.isSafeInteger(id) && id > 0 && id < data.next && !ids.has(id));
            ids.add(id);
        };
        check(Number.isSafeInteger(data.next) && data.next > 0);
        const directory = offlineDirectory();
        const merchants = data.merchants.map(({id,name}) => {
            register(id);
            check(typeof name === 'string' && name.trim());
            return {id,name,editable:true};
        });
        const money = n => Number.isFinite(n) && n >= 0 && n <= 999999.99 && Math.round(n*100)/100 === n;
        const dishes = data.dishes.map(({id,name,price,category,flavors,merchantId,stallId,favorite,avoided}) => {
            register(id);
            check(typeof name === 'string' && name.trim() && typeof category === 'string' && money(price)
                && Array.isArray(flavors) && flavors.every(f => typeof f === 'string'));
            const shop = merchants.find(m => m.id === merchantId);
            const stall = directory.stalls.find(s => s.id === stallId);
            check(!!shop !== !!stall);
            const place = shop ? {source:'DELIVERY',merchantId,merchantName:shop.name}
                : {source:'CANTEEN',stallId,canteenId:stall.canteenId,canteenName:directory.canteens.find(c => c.id === stall.canteenId).name};
            return {id,name,price,category,flavors,...place,favorite:!!favorite,avoided:!!avoided,editable:true,available:true};
        });
        const files = new Map();
        function decode(id) {
            register(id);
            const match = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(photos[id]);
            check(match && match[2].length <= 7000000);
            const bytes = Uint8Array.from(atob(match[2]), s => s.charCodeAt(0));
            check(bytes.length && bytes.length <= 5*1024*1024);
            files.set(id,new Blob([bytes],{type:match[1]}));
            return id;
        }
        const meals = data.meals.map(({id,eatenAt,mealType,note,items}) => {
            register(id);
            check(typeof eatenAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(eatenAt)
                && new Date(eatenAt+'Z').toISOString().slice(0,16) === eatenAt.slice(0,16)
                && typeof mealType === 'string' && Object.hasOwn(mealTypes,mealType) && typeof note === 'string'
                && items.length && new Set(items.map(i => i.dishId)).size === items.length);
            const lines = items.map(({dishId,dishName,quantity,paidAmount,rating,comment,photos}) => {
                const dish = dishes.find(d => d.id === dishId);
                check(dish && typeof dishName === 'string' && typeof comment === 'string' && money(paidAmount)
                    && Number.isInteger(quantity) && quantity > 0 && quantity <= 100);
                check(rating === null || (Object.keys(rating).length === 4 && Object.keys(ratingFields).every(k =>
                    typeof rating[k] === 'number' && rating[k] >= 0.5 && rating[k] <= 5 && Number.isInteger(rating[k]*2))));
                const {source,merchantId,merchantName,stallId,canteenId,canteenName} = dish;
                return {dishId,dishName,source,merchantId,merchantName,stallId,canteenId,canteenName,
                    quantity,paidAmount,rating,comment,photos:photos.map(decode)};
            });
            return {id,eatenAt,mealType,note,items:lines,totalAmount:mobileInsights.sum(lines)/100};
        }).sort((a,b) => b.eatenAt.localeCompare(a.eatenAt) || b.id-a.id);
        const budgets = {};
        for (const [month,amount] of Object.entries(data.budgets)) {
            check(/^\d{4}-\d\d$/.test(month) && Number.isFinite(amount) && amount > 0);
            budgets[month] = amount;
        }
        return {data:{next:data.next,merchants,dishes,meals,budgets},files};
    }

    function showDevice(trigger) {
        openDialog('备份与恢复',`<p>${localHint}</p>
            <button type="button" class="button button--accent" id="backup">导出完整备份</button>
            <small>备份包含用餐记录、照片、菜谱、标记和预算。文件未加密，请妥善保管。</small>
            <label class="field">从备份恢复<input type="file" id="restore" accept=".json,application/json"></label>
            <p id="backup-status" role="status"></p>
            <button type="button" id="confirm-restore" class="button" hidden>确认覆盖并恢复</button>`,trigger);
        const status = dialog.querySelector('#backup-status');
        const confirm = dialog.querySelector('#confirm-restore');
        const input = dialog.querySelector('#restore');
        const backup = dialog.querySelector('#backup');
        let pending;
        backup.onclick = async () => {
            backup.disabled = true;
            try {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(await diaryStore.backup());
                link.download = '校园食记-' + campusDate().slice(0,10) + '.json';
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href),60000);
                status.textContent = '请确认备份文件已保存到设备。';
            } catch {
                status.textContent = '未能导出备份，请检查可用空间。';
            } finally { backup.disabled = false; }
        };
        input.onchange = async () => {
            confirm.hidden = true;
            if (!input.files.length) return;
            input.disabled = true;
            try {
                pending = parseBackup(await input.files[0].text());
                status.textContent = `将恢复 ${pending.data.dishes.length} 道菜、${pending.data.meals.length} 餐和 ${pending.files.size} 张照片，覆盖当前全部记录。建议先导出备份。`;
                confirm.hidden = false;
            } catch {
                status.textContent = '无法读取此备份，请选择手机版导出的完整 JSON 文件。原记录未改动。';
            } finally { input.disabled = false; }
        };
        confirm.onclick = async () => {
            confirm.disabled = input.disabled = true;
            try {
                await diaryStore.transact(true,(data,photos) => {
                    photos.reset();
                    Object.assign(data,pending.data);
                    for (const [id,file] of pending.files) photos.put(id,file);
                });
                accountEvents?.postMessage('restore');
                location.reload();
            } catch {
                status.textContent = '恢复失败，请检查可用空间。原记录未改动。';
                confirm.disabled = input.disabled = false;
            }
        };
    }
    return {deviceInfo,showDevice};
})();
