// Snapshot only for mutations that can increase a badge level.
async function badgeSnapshot() {
    try {
        const {badges} = await get('/api/exploration');
        return badges;
    } catch {
        // A failed progress lookup must not prevent a meal from being saved.
        return null;
    }
}

function latestLocation() {
    const locations = (state.meals[0]?.items || []).map(item => {
        const dish = state.dishes.find(d => d.id === item.dishId);
        const stall = state.stalls.find(s => s.id === item.stallId);
        return place(dish || {...item, canteenId:stall?.canteenId});
    });
    return [...new Set(locations.filter(Boolean))].join('、') || '未记录地点';
}

async function celebrateChanges(before) {
    if (!before) return;
    const time = new Date();
    const location = latestLocation();
    const after = await badgeSnapshot();
    if (!after) return;
    const levels = new Map(before.map(b => [b.title,b.level]));
    const earned = after.filter(b => b.level > levels.get(b.title));
    if (!earned.length) return;

    const popup = document.querySelector('#award');
    let index = 0;
    function show() {
        const b = earned[index];
        const tier = b.thresholds.length > 1 ? tierNames[b.level] : '';
        popup.dataset.level = tier ? b.level : 3;
        popup.querySelector('.award-content').innerHTML = `
            <div class="award-logo">${sprite(badgeArt[b.title] || 'star')}</div>
            <strong class="award-label">${levels.get(b.title) ? '成就升级' : '解锁成就'}${tier ? ' · '+tier : ''}</strong>
            <h2 id="award-title">${escape(b.title)}</h2>
            <p>${escape(b.rule)}</p>
            <dl><dt>获得时间</dt><dd><time datetime="${time.toISOString()}">${time.toLocaleString('zh-CN',{hour12:false})}</time></dd>
            <dt>最近一餐</dt><dd>${escape(location)}</dd></dl>`;
        const next = popup.querySelector('.award-next');
        next.hidden = earned.length === 1;
        next.textContent = index+1 === earned.length ? '完成' : `下一枚（${index+1}/${earned.length}）`;
        next.onclick = () => ++index < earned.length ? show() : popup.close();
        if (!popup.open) popup.showModal();
        burstConfetti(popup);
    }
    popup.querySelector('.award-close').onclick = () => popup.close();
    show();
}

function burstConfetti(popup) {
    const layer = popup.querySelector('.confetti');
    layer.replaceChildren();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const palette = ['#ff425f','#ffce12','#2856e8','#22bd95','#9c59ff'];
    for (let i=0; i<48; i++) {
        const paper = document.createElement('i');
        paper.style.background = palette[i % palette.length];
        layer.append(paper);
        const x = (i%2 ? 1 : -1) * (36 + Math.random()*210);
        const y = -50 - Math.random()*150;
        const frames = Array.from({length:21}, (_,n) => {
            const t = n/20;
            return { transform:`translate(${x*t}px,${4*y*t*(1-t)+340*t*t}px) rotate(${t*(360+i*17)}deg) rotateX(${720*t}deg)`,
                opacity:Math.min(1,(1-t)*4) };
        });
        paper.animate(frames,{duration:1100+Math.random()*700,delay:Math.random()*130,fill:'backwards'}).onfinish = () => paper.remove();
    }
}
