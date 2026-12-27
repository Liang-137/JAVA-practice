'use strict';

window.mobileDiary = (() => {
    const {transact,photoUrl,photoId} = diaryStore;
    const {cents,sum} = mobileInsights;
    let directory;
    const requireValue = (ok, message = '数据格式不正确，请检查后再试。') => {
        if (!ok) throw new Error(message);
    };
    function find(rows,id) {
        const row = rows.find(row => row.id === id);
        requireValue(row,'找不到这条记录，请刷新后重试。');
        return row;
    }
    const validMoney = n => Number.isFinite(n) && n >= 0 && n <= 999999.99 && cents(n)/100 === n;
    function validFile(file) {
        requireValue(file?.size && file.size <= 5*1024*1024 && ['image/jpeg','image/png'].includes(file.type),
            '请选择不超过 5 MB 的 JPG 或 PNG 照片。');
        return file;
    }
    function origin(data, input) {
        if (input.merchantId) {
            const merchant = find(data.merchants,input.merchantId);
            return {source:'DELIVERY',merchantId:merchant.id,merchantName:merchant.name};
        }
        const stall = find(directory.stalls,input.stallId);
        const canteen = find(directory.canteens,stall.canteenId);
        return {source:'CANTEEN',stallId:stall.id,canteenId:canteen.id,canteenName:canteen.name};
    }
    function merchant(data, name, id) {
        requireValue(typeof name === 'string' && name.trim(), '请填写商家名称。');
        requireValue(!data.merchants.some(m => m.id !== id && m.name === name),'这个商家已存在。');
        if (id) {
            const row = find(data.merchants,id);
            row.name = name;
            for (const dish of data.dishes) if (dish.merchantId === id) dish.merchantName = name;
            return row;
        }
        const row = {id:data.next++, name, editable:true};
        data.merchants.push(row);
        return row;
    }
    function saveDish(data, input, id) {
        const {name,price,category,flavors} = input;
        requireValue(typeof name === 'string' && name.trim(),'请填写菜名。');
        requireValue(validMoney(price) && typeof category === 'string' && Array.isArray(flavors)
            && flavors.every(f => typeof f === 'string'));
        const place = origin(data,input);
        requireValue(!data.dishes.some(d => d.id !== id && d.name === name &&
            d.stallId === place.stallId && d.merchantId === place.merchantId),
            '这里已有同名菜品，请从已有菜品中选择。');
        const dish = id ? find(data.dishes,id) : {id:data.next++,available:true,editable:true,favorite:false,avoided:false};
        Object.assign(dish,place,{name,price,category,flavors});
        if (!id) data.dishes.push(dish);
        return dish;
    }
    function checkLine(item) {
        requireValue(Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 100
            && validMoney(item.paidAmount),'请检查份数和实付金额是否超过上限。');
        if (item.rating) {
            requireValue(Object.keys(item.rating).length === 4 && Object.keys(ratingFields).every(key => {
                const n = item.rating[key];
                return typeof n === 'number' && n >= 0.5 && n <= 5 && Number.isInteger(n*2);
            }));
        }
    }

    function saveMeal(data, photos, input, files, key, id) {
        const previous = key && data.meals.find(m => m.key === key);
        if (previous) return previous;
        const {eatenAt,mealType,note = ''} = input;
        requireValue(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(eatenAt)
            && Number.isFinite(Date.parse(eatenAt)) && Object.hasOwn(mealTypes,mealType) && input.items.length);
        const meal = id ? find(data.meals,id) : {id:data.next++,key};
        let offset = 0;
        const items = input.items.map((line,i) => {
            checkLine(line);
            const {quantity,paidAmount,rating,comment} = line;
            const dish = line.dishId ? find(data.dishes,line.dishId)
                : saveDish(data,{...line,name:line.dishName,price:Math.round(cents(paidAmount)/quantity)/100});
            const old = id && meal.items.find(item => item.dishId === dish.id);
            const count = input.photoCounts?.[i] ?? files.length;
            const photoIds = old ? old.photos : files.slice(offset,offset+count).map(file => photos.add(validFile(file)));
            offset += count;
            return {...origin(data,dish), dishId:dish.id,dishName:old?.dishName ?? dish.name,
                quantity,paidAmount,rating,comment,photos:photoIds};
        });
        requireValue(offset === files.length && new Set(items.map(i => i.dishId)).size === items.length);
        Object.assign(meal,{eatenAt,mealType,note,items,totalAmount:sum(items)/100});
        if (!id) data.meals.push(meal);
        data.meals.sort((a,b) => b.eatenAt.localeCompare(a.eatenAt) || b.id-a.id);
        return meal;
    }

    function mutate(data,photos,path,method,input,files,key) {
        const [resource,rawId,action,rawDish,operation] = path.split('/');
        const id = Number(rawId);
        if (resource === 'merchants' && !action) return merchant(data,input.name,id);
        if (resource === 'budgets') {
            requireValue(/^\d{4}-\d\d$/.test(rawId));
            if (method === 'DELETE') delete data.budgets[rawId];
            else data.budgets[rawId] = input.amount;
            return;
        }
        if (resource === 'dishes') {
            if (action === 'marks') {
                const row = find(data.dishes,id);
                row.favorite = input.favorite;
                row.avoided = input.avoided;
                return input;
            }
            return saveDish(data,input,id);
        }
        if (action === 'experiences') {
            const line = {...input,[resource === 'stalls' ? 'stallId' : 'merchantId']:id};
            const meal = saveMeal(data,photos,{...input,items:[line]},files,key);
            return {item:meal.items[0],eatenAt:meal.eatenAt};
        }
        if (resource === 'photos') {
            for (const meal of data.meals) for (const item of meal.items) {
                const index = item.photos.indexOf(id);
                if (index < 0) continue;
                photos.remove(id);
                if (method === 'DELETE') item.photos.splice(index,1);
                else item.photos[index] = photos.add(validFile(files[0]));
                return;
            }
            throw new Error('照片已变更，请刷新后再试。');
        }
        requireValue(resource === 'meals');
        if (method === 'DELETE') {
            for (const item of find(data.meals,id).items) item.photos.forEach(photos.remove);
            data.meals = data.meals.filter(m => m.id !== id);
            return;
        }
        if (action === 'dishes') {
            const meal = find(data.meals,id);
            const item = meal.items.find(i => i.dishId === Number(rawDish));
            if (operation === 'photos') {
                item.photos.push(...files.map(file => photos.add(validFile(file))));
                return;
            }
            requireValue(operation === 'increment');
            const paid = cents(item.paidAmount);
            item.paidAmount = (paid + Math.round(paid/item.quantity))/100;
            item.quantity++;
            checkLine(item);
            meal.totalAmount = sum(meal.items)/100;
            return meal;
        }
        return saveMeal(data,photos,input,files,key,method === 'PUT' ? id : null);
    }

    async function withPhotos(item) {
        return {...item,photos:await Promise.all(item.photos.map(photoUrl))};
    }
    async function withCover(dish,visits) {
        const cover = visits.find(v => v.item.photos.length)?.item.photos[0];
        return {...dish,...mobileInsights.score(visits), photoUrl:cover ? await photoUrl(cover) : null};
    }

    async function read(data,path,query) {
        const [resource,rawId,action] = path.split('/');
        const id = Number(rawId);
        const size = Number(query.get('size')) || 100;
        const start = ((Number(query.get('page')) || 1)-1)*size;
        const month = query.get('month') || '';
        const source = query.get('source');
        const page = async (rows,transform) => ({
            total:rows.length, items:await Promise.all(rows.slice(start,start+size).map(transform)),
        });
        switch (resource) {
            case 'merchants': return data.merchants;
            case 'dishes': {
                const history = mobileInsights.history(data);
                if (action === 'experiences') return page(history.get(id),async v => {
                    const item = await withPhotos(v.item);
                    return {...v,item,photos:item.photos};
                });
                return page(data.dishes,d => withCover(d,history.get(d.id)));
            }
            case 'meals': {
                if (id) {
                    const meal = find(data.meals,id);
                    if (action !== 'repeat') return meal;
                    const eatenAt = campusDate();
                    return {eatenAt,mealType:suggestedMealType(eatenAt.slice(11)),note:'',
                        items:meal.items.map(({dishId,quantity,paidAmount}) => ({dishId,quantity,paidAmount}))};
                }
                const rows = data.meals.filter(m => m.eatenAt.startsWith(month) && (!source || m.items.some(i => i.source === source)));
                return page(rows, async m => ({...m,items:await Promise.all(m.items.map(withPhotos))}));
            }
            case 'recommendations': {
                const choices = mobileInsights.recommendations(data,query.get('mode'),Number(query.get('excludeDays')),campusDate().slice(0,10));
                const history = mobileInsights.history(data);
                return Promise.all(choices.map(async c => ({...c,dish:await withCover(c.dish,history.get(c.dish.id))})));
            }
            case 'rankings': return mobileInsights.rankings(data,query.get('metric'),source);
            case 'exploration': return mobileInsights.exploration(data,directory);
            case 'statistics': return rawId === 'monthly' ? mobileInsights.monthly(data,month,source)
                : mobileInsights.report(data,month,directory);
            default: throw new Error('本机食记暂不支持该操作。');
        }
    }

    async function request(url,{method = 'GET',body,headers} = {}) {
        try {
            directory ??= offlineDirectory();
            const [path,search] = url.startsWith('blob:') ? ['photos/'+photoId(url)] : url.slice(5).split('?');
            let result;
            if (path === 'me') result = {id:1,displayName:'本机食记'};
            else if (path === 'canteens' || path === 'stalls') result = directory[path];
            else if (method === 'GET') {
                const data = await transact(false,data => data);
                result = await read(data,path,new URLSearchParams(search));
            } else {
                const form = body instanceof FormData;
                const record = form ? await body.get('record')?.text() : body;
                const input = record ? JSON.parse(record) : {};
                const files = form ? [...body.getAll('photos'),...body.getAll('file')] : [];
                result = await transact(true,(data,photos) =>
                    mutate(data,photos,path,method,input,files,headers?.['Idempotency-Key']));
            }
            return result === undefined ? new Response(null,{status:204}) : Response.json(result);
        } catch (error) {
            const message = error.name === 'QuotaExceededError' ? '本机空间不足，未保存。请释放空间后重试。' : error.message;
            return Response.json({message},{status:400});
        }
    }

    return {request, ...deviceTools};
})();
