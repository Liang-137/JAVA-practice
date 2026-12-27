// Pixel grids use integer coordinates so the icons stay sharp at any layout width.
const sprite = (() => {
    const palette = {
        u:'#386aff', a:'#8cddff', x:'#101010', w:'#fff', s:'#d4d9dc', r:'#fa2825', d:'#bc1224', y:'#ffd744',
        o:'#ff9224', g:'#35a127', l:'#9ee039', b:'#87401e', c:'#c27232', k:'#363636'
    };
    const shapes = {
        calendar: [
            '...xx...xx...', '.xxwwxxxwwxx.', 'xrxxxxrxxxxrx', 'xrrrrrrrrrrrx',
            'xxxxxxxxxxxxx', 'xwwwwwwwwwwwx', 'xwxxxwwxxxwwx','xwwwxwxwwwxwx',
            'xwxxxwxwwwxwx','xwwwxwxwwwxwx','xwxxxwwxxxwwx','xsssssssssssx','.xxxxxxxxxxx.'
        ],
        compass: [
            '.....xxx.....','...xxyyyxx...','..xyyxxxyyx..','.xyxwwwwwxyx.',
            '.xyxwwwrrxyx.','xyxwwwrrrwwyx','xyxwwrxrwwwyx','xyxwuuuwwwwyx',
            '.xyxuuwwwxyx.','.xyxwwwwwxyx.','..xyyxxxyyx..','...xxyyyxx...','.....xxx.....'
        ],
        trophy: [
            '..xxxxxxxxx..','xxxwyyyyyyxxx','xyxwyyyyyyxyx','xyxwyyyyyoxyx',
            'xyxwyyyyyoxyx','.xxxyyyyoxxx.','....xooox....','.....xyx.....',
            '....xxyxx....','...xxxxxxx...','..xkkkkkkkx..','..xkkyyykkx..','..xxxxxxxxx..'
        ],
        review: [
            '.xxxxxxxxxxx.','xuuuuuuuuuuux','xuaaaaaaaaaux','xuaxxxxxaaaux',
            'xuaaaaaaaaaux','xuaxxxxxxxaux','xuaaaaaaaaaux','xuaxxxxaaaaux',
            'xuaaaaaaaaaux','.xxxauuxxxxx.','...xaux......','...xux.......','...xx........'
        ],
        camera: [
            '....xxxxx....','...xkkkkkx...','.xxxxxxxxxxx.','xsssxxxxxsrxx',
            'xssxuuuuuxssx','xkxuaawwauxkx','xkxuwxkxauxkx','xkxuaxkxauxkx',
            'xkxuuaaauuxkx','xkkxuuuuuxkkx','xkkkxxxxxkkkx','xsssssssssssx','.xxxxxxxxxxx.'
        ],
        logo: [
            '.....xxxx.....','....xwwwwx....','...xwwwwwwx...','...xwwwwwwx...',
            '..xwwwwwwwwx..','..xwwwwwwwwx..','.xwwwwwwwwwwx.','.xwwwwwwwwwwx.',
            'xwwwwwwwwwwwwx','xwwwxxxxxxwwwx','xwwwxxxxxxwwwx','xwwwxxxxxxwwwx',
            '.xxxxxxxxxxxx.'
        ],
        heart: ['.xxx...xxx.','xwwwx.xwwwx','xwwwwxwwwwx','xwwwwwwwwwx','xwwwwwwwwwx',
            '.xwwwwwwwx.','..xwwwwwx..','...xwwwx...','....xwx....','.....x.....'],
        star: ['.....x.....','....xyx....','....xyx....','xxxxyyyxxxx',
            'xyyyyyyyyyx','.xyyyyyyyx.','..xyyyyyx..','..xyyyyyx..','.xyyxxxyyx.','.xxx...xxx.'],
        noodles: [
            '........x....x....x.......','.......x....x....x........','.......x....x....x........',
            '........x....x....x.......','........x....x....x.......','.......x....x....x........',
            '..........................','.......xxxxxxxxxxxx.......','.....xxwwwwwwwwwwwwxx.....',
            '...xxwwyyyyyyoyyyywwwxx...','..xwwyoccbyyoyyylggywwwx..','.xwwyocccbbocccygglyoywwx.',
            '.xwyycbbbbbbccbblyyggywwx.','xwoyyybbbbbdbbbbyyyooyywwx','xwwyyyyoyyyyyoyyyoyyyyywwx',
            'xrwwwwwwwwwwwwwwwwwwwwwwrx','.xrrrrrrrrrrrrrrrrrrrrrrx.','.xdrrwwwrwwwrrwwwrwwwrrdx.',
            '..xdrrrwrrrwrrrwrrrwrrdx..','...xdrwwwrwwwrrwwwrwrdx...','....xdrrrrrrrrrrrrrrdx....',
            '.....xxddddddddddddxx.....','.......xrrrrrrrrrrx.......','.......xxxxxxxxxxxx.......'
        ],
        pot: ['......gg...grr......','....ggllgrrroggg....','...xlyrrrogrrrllx...',
            '..xgrryyrrbccrrrgx..','.xkrrroobbrrrlyyrkx.','xxkbyyrrrggoorrrkkxx',
            'xkxxkrrrrryyyrrkxxkx','xx.xkkkkkkkkkkkkx.xx','...xkkkkkkkkkkkkx...',
            '....xkkkkkkkkkkx....','.....xxkkkkkkxx.....','.......xxxxxx.......'],
        rice: ['......xxxxxx......','....xxlggwwsxx....','..xxlggrryyrrwxx..',
            '.xwygrooyyrrooowx.','xwyrrrobrbboorrywx','xwwrrrrbbrroorwwwx',
            'xwwwwwwwwwwwwwwssx','.xwwwwwwwwwwwwssx.','..xswwwwwwwwwssx..',
            '...xsswwwwwsssx...','....xxssssssxx....','......xxxxxx......']
    };
    const cache = new Map();
    return name => {
        if (cache.has(name)) return cache.get(name);
        const grid = shapes[name];
        const paths = {};
        grid.forEach((row,y) => [...row].forEach((color,x) => {
            if (color !== '.') paths[color] = (paths[color] || '') + `M${x} ${y}h1v1h-1z`;
        }));
        const body = Object.entries(paths).map(([color,d]) =>
            `<path fill="${palette[color]}" class="px-${color}" d="${d}"/>`).join('');
        const svg = `<svg class="sprite ${name}" aria-hidden="true" viewBox="0 0 ${grid[0].length} ${grid.length}" shape-rendering="crispEdges">${body}</svg>`;
        cache.set(name, svg);
        return svg;
    };
})();

function dishSprite(dish) {
    const text = dish.name + dish.category;
    return sprite(/[锅辣烤炒]/.test(text) ? 'pot' : /[面粉汤粥馄饨]/.test(text) ? 'noodles' : 'rice');
}
