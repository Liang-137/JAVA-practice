'use strict';

const mobileInsights = (() => {
    const cents = n => Math.round(n * 100);
    const sum = rows => rows.reduce((total, row) => total + cents(row.paidAmount), 0);
    const average = values => values.length ? values.reduce((a,b) => a+b, 0) / values.length : null;
    const percent = (part, total) => total ? Math.round(part * 10000 / total) / 100 : 0;
    const byAmount = (a,b) => b.amount - a.amount;

    function history(data) {
        const visits = new Map(data.dishes.map(d => [d.id, []]));
        for (const meal of data.meals) {
            for (const item of meal.items) visits.get(item.dishId).push({mealId:meal.id, eatenAt:meal.eatenAt, item});
        }
        return visits;
    }

    function score(visits, metric = 'OVERALL') {
        const key = { TASTE:'taste', VALUE:'valueScore', PORTION:'portion', RECOMMENDATION:'recommendation' }[metric];
        const ratings = visits.map(v => v.item.rating).filter(Boolean);
        return {
            score:average(ratings.map(r => key ? r[key] : average(Object.values(r)))),
            ratingCount:ratings.length,
        };
    }

    function rankings(data, metric, source) {
        const visits = history(data);
        return data.dishes.filter(d => !source || d.source === source)
            .map(d => ({id:d.id, name:d.name, ...score(visits.get(d.id),metric)}))
            .filter(r => r.ratingCount)
            .sort((a,b) => b.score-a.score || b.ratingCount-a.ratingCount || a.id-b.id)
            .map((r,i) => ({...r, rank:i+1}));
    }

    function recommendations(data, mode, excludeDays, today) {
        const visits = history(data);
        const tastes = new Map();
        for (const d of data.dishes) {
            for (const {item} of visits.get(d.id)) {
                if (!item.rating) continue;
                for (const tag of d.flavors) {
                    if (!tastes.has(tag)) tastes.set(tag, []);
                    tastes.get(tag).push(item.rating.taste);
                }
            }
        }
        const normalize = value => value == null ? 0.5 : (value - 0.5) / 4.5;
        const choices = [];
        for (const d of data.dishes) {
            const past = visits.get(d.id);
            const last = past[0]?.eatenAt.slice(0,10);
            const days = last ? Math.max(0,(Date.parse(today)-Date.parse(last))/86400000) : Infinity;
            if (d.avoided || (mode === 'NEW' && last) || days < excludeDays) continue;
            const dish = {...d, ...score(past)};
            const flavor = average(d.flavors.map(tag => normalize(average(tastes.get(tag) || [])))) ?? 0.5;
            const points = 35*flavor + 30*normalize(dish.score) + 15*Math.min(past.length/3,1)
                + 15*Math.min(days/7,1) + (dish.favorite ? 5 : 0);
            const recent = last ? '上次吃是在 ' + last + '。' : '还没吃过，试试新口味。';
            const rating = dish.score == null ? '暂无评分。' : '综合评分 ' + dish.score.toFixed(2) + ' 分。';
            const reason = {
                RANDOM:'从符合条件的菜品中随机抽取。', CHEAP:'按参考单价从低到高推荐。',
                NEW:recent, VARIETY:recent, RATED:rating,
                PERSONALIZED:(dish.favorite ? '已收藏。' : '') + (past.length ? rating : '') + recent,
            }[mode];
            const priority = {CHEAP:-dish.price, VARIETY:days, RATED:dish.score ?? 0, PERSONALIZED:points}[mode] ?? 0;
            choices.push({dish, points, reason, priority, tie:Math.random()});
        }
        return choices.sort((a,b) => b.priority-a.priority || b.tie-a.tie);
    }

    function exploration(data, directory) {
        const visits = history(data);
        const seen = data.dishes.filter(d => visits.get(d.id).length);
        const stalls = new Set(seen.map(d => d.stallId));
        const canteens = directory.canteens.map(c => {
            const list = directory.stalls.filter(s => s.canteenId === c.id);
            return {name:c.name, total:list.length, visited:list.filter(s => stalls.has(s.id)).length};
        });
        const items = data.meals.flatMap(m => m.items);
        const fan = seen.map(d => ({name:d.name, portions:visits.get(d.id).reduce((n,v) => n+v.item.quantity,0)}))
            .sort((a,b) => b.portions-a.portions)[0];
        function badge(title, rule, count, thresholds = [10,20,50]) {
            const level = thresholds.filter(x => count >= x).length;
            return {title, rule, count, thresholds, level, goal:thresholds[level], unlocked:level > 0};
        }
        return {canteens, badges:[
            badge('初来乍到','记录第一餐',data.meals.length,[1]),
            badge('食堂常客','累计记录用餐',data.meals.length),
            badge('美食探险家','尝试不同菜品',seen.length),
            badge('校园美食家','在每个食堂用餐',canteens.filter(c => c.visited).length,[canteens.length]),
            badge('忠实粉丝',(fan?.name || '同一道菜') + ' · 累计份数',fan?.portions || 0),
            badge('美食评论家','为菜品评分',items.filter(i => i.rating).length),
            badge('摄影达人','保存用餐照片',items.reduce((n,i) => n+i.photos.length,0)),
        ]};
    }

    function monthly(data, month, source) {
        const count = new Date(month + '-01T00:00:00Z');
        count.setUTCMonth(count.getUTCMonth()+1,0);
        const days = Array.from({length:count.getUTCDate()}, (_,i) => ({
            date:month + '-' + String(i+1).padStart(2,'0'), amount:0, mealCount:0,
        }));
        let total = 0, mealCount = 0;
        for (const meal of data.meals) {
            if (!meal.eatenAt.startsWith(month)) continue;
            const items = meal.items.filter(i => !source || source === i.source);
            if (!items.length) continue;
            const day = days[Number(meal.eatenAt.slice(8,10))-1];
            const amount = sum(items);
            day.mealCount++;
            day.amount = (cents(day.amount)+amount)/100;
            mealCount++;
            total += amount;
        }
        return {days, mealCount, totalAmount:total/100, averagePerMeal:mealCount ? Math.round(total/mealCount)/100 : 0};
    }

    function group(rows,key) {
        const groups = new Map();
        for (const row of rows) {
            if (!groups.has(row[key])) groups.set(row[key],[]);
            groups.get(row[key]).push(row);
        }
        return [...groups].map(([label,list]) => ({label, list, amount:sum(list)/100,
            visits:new Set(list.map(i => i.mealId)).size})).sort((a,b) => b.visits-a.visits);
    }

    function report(data, month, directory) {
        const expense = monthly(data,month);
        const budget = data.budgets[month];
        const trend = Array.from({length:6}, (_, i) => {
            const date = new Date(month + '-01T00:00:00Z');
            date.setUTCMonth(date.getUTCMonth()+i-5);
            const key = date.toISOString().slice(0,7);
            return {month:key,totalAmount:monthly(data,key).totalAmount};
        });
        const previousTotal = trend[4].totalAmount;
        const change = (cents(expense.totalAmount)-cents(previousTotal))/100;
        const rows = data.meals.filter(m => m.eatenAt.startsWith(month)).flatMap(m =>
            m.items.map(i => ({...i,mealId:m.id,mealType:m.mealType})));
        const campus = rows.filter(i => i.source === 'CANTEEN');
        const dishes = group(campus,'dishId');
        const canteens = group(campus,'canteenName');
        const old = new Set(data.meals.filter(m => m.eatenAt < month).flatMap(m => m.items.map(i => i.dishId)));
        const share = amount => percent(cents(amount),cents(expense.totalAmount));
        const sources = ['CANTEEN','DELIVERY'].map(source => {
            const items = rows.filter(i => i.source === source);
            const amount = sum(items)/100;
            const children = group(items,source === 'CANTEEN' ? 'stallId' : 'merchantId').map(g => {
                const first = g.list[0];
                const stall = directory.stalls.find(s => s.id === first.stallId);
                return {name:stall?.name ?? first.merchantName, floor:stall?.floor, canteenName:first.canteenName,
                    amount:g.amount, sharePercent:share(g.amount)};
            }).sort(byAmount);
            return {source,amount,sharePercent:share(amount),children};
        });
        const bars = groups => groups.map(({label,amount}) => ({label,amount})).sort(byAmount);
        return {expense,budget,remaining:budget ? (cents(budget)-cents(expense.totalAmount))/100 : null,
            change, uniqueDishes:dishes.length,newDishes:dishes.filter(d => !old.has(d.label)).length,
            frequentDish:dishes[0]?.list[0].dishName, frequentCanteen:canteens[0]?.label,
            canteens:bars(canteens), mealTypes:bars(group(campus,'mealType')),
            summary:expense, trend, sources, previousTotal, changeAmount:change,
            changePercent:previousTotal ? percent(cents(change),cents(previousTotal)) : null};
    }

    return {history, score, rankings, recommendations, exploration, monthly, report, cents, sum};
})();
