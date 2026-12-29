const NAMES = [
    'Goku',
    'Batman',
    'Pikachu',
    'Frieren',
    'Zelda',
    'Naruto',
    'Ripley',
    'Totoro',
    'Sailor Moon',
    'Luffy',
    'Lupin',
    'Conan',
    'Link',
    'Mario',
    'Sonic',
    'Kirby',
    'Yoda',
    'Leia',
    'Neo',
    'Gandalf',
    'Frodo',
    'Aragorn',
    'Hermione',
    'Harry Potter',
    'Sherlock',
    'Watson',
    'Indiana Jones',
    'Dana Scully',
    'Mulder',
    'Bart Simpson',
    'Homer',
    'Marge',
    'Lisa',
    'Ash Ketchum',
    'Misty',
    'Brock',
    'Sakura',
    'Tanjiro',
    'Nezuko',
    'Levi',
    'Eren',
    'Mikasa',
    'Light Yagami',
    'L',
    'Edward Elric',
    'Alphonse Elric',
    'Spike Spiegel',
    'Faye Valentine',
    'Kiki',
    'Ponyo',
    'Chihiro',
    'Haku',
    'Simba',
    'Nala',
    'Mufasa',
    'Scar',
    'Woody',
    'Buzz Lightyear',
    'Nemo',
    'Dory',
    'Elsa',
    'Anna',
    'Olaf',
    'Mulan',
    'Aladdin',
    'Jasmine',
    'Genie',
    'Ariel',
    'Belle',
    'Cinderella',
    'Snow White',
    'Donkey Kong',
    'Samus',
    'Pac-Man',
    'Crash Bandicoot',
    'Lara Croft',
    'Master Chief',
    'Kratos',
    'Ryu',
    'Ken',
    'Chun-Li',
    'Guile',
    'Blanka',
    'Dhalsim',
    'Zangief',
    'Cammy',
    'Akuma',
    'Sagat',
    'Vega',
    'M. Bison',
    'Rimuru',
    'Subaru',
    'Kazuma',
    'Aqua',
    'Megumin',
    'Darkness',
    'Denji',
    'Makima',
    'Gojo',
    'Yuji Itadori',
    'Megumi Fushiguro',
    'Nobara',
    'Asuka Langley',
    'Shinji Ikari',
    'Rei Ayanami',
    'Kaneda',
    'Tetsuo',
    'Jiji',
    'Hei',
    'San',
    'Ashitaka',
    'Pazu',
    'Sheeta',
    'Muska',
    'Yuna',
    'Tidus',
    'Cloud Strife',
    'Tifa',
    'Sephiroth',
    'Aerith',
    'Vivi',
    'Zidane',
    'Kefka',
    'Terra',
    'Marcus Fenix',
    'Gordon Freeman',
    'Chell',
    'Ezio',
    'Solid Snake',
    'Sam Fisher',
];

const seeds = (size) => (size === 1 ? [1] : seeds(size / 2).flatMap((seed) => [seed, size + 1 - seed]));

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const title = (index, count) => ['Final', 'Semi-finals', 'Quarter-finals'][count - index - 1] ?? `Round ${index + 1}`;

/** Goku, then Goku 2 once every name is taken. */
const name = (seed) => [NAMES[(seed - 1) % NAMES.length], Math.ceil(seed / NAMES.length)].filter((part) => part !== 1).join(' ');

export function draw(slots, { third = false } = {}) {
    let id = 0;
    let entrants = slots.map((seed) => (seed === 0 ? undefined : { name: name(seed) }));
    const found = [];
    while (entrants.length > 1) {
        const matches = [];
        const next = [];
        for (let i = 0; i < entrants.length; i += 2) {
            const pair = entrants.slice(i, i + 2);
            if (pair.every(Boolean)) {
                const match = { id: `${++id}`, sides: pair };
                matches.push(match);
                next.push({ name: 'to come', winnerOf: match.id });
            } else next.push(pair.find(Boolean));
        }
        found.push(matches);
        entrants = next;
    }
    const data = found.map((matches, index) => ({ rank: index + 1, title: title(index, found.length), matches }));
    if (third) {
        const sides = found.at(-2).map(({ id: from }) => ({ name: 'to come', loserOf: from }));
        data.push({ rank: found.length, title: 'Third place', matches: [{ id: `${++id}`, sides }] });
    }
    return data;
}

export function rounds(players, { third = false } = {}) {
    const size = 2 ** Math.ceil(Math.log2(players));
    return draw(
        seeds(size).map((seed) => (seed <= players ? seed : 0)),
        { third },
    );
}

const meet = (matches, section, round, a, b) => {
    if (!a || !b) return { w: a ?? b, l: null };
    const match = { id: `${matches.length + 1}`, section, round, sides: [a, b] };
    matches.push(match);
    return { w: { m: match, r: 'winner' }, l: { m: match, r: 'loser' } };
};

const ranked = (matches, section) =>
    [...new Set(matches.filter((match) => match.section === section).map((match) => match.round))]
        .sort((a, b) => a - b)
        .map((rank) => ({ rank, matches: matches.filter((match) => match.section === section && match.round === rank) }));

const FINALS = ['Final', 'Semi-Final', 'Quarter-Final'];

const titled = (rounds, prefix) => rounds.map(({ rank, matches }, index) => ({ rank, matches, title: `${prefix} ${FINALS[rounds.length - index - 1] ?? `Round ${index + 1}`}` }));

const shape = ({ seed, m, r }) => (seed ? { name: name(seed) } : { name: 'to come', [r === 'winner' ? 'winnerOf' : 'loserOf']: `${m.id}` });

/** Byes are not written: a player without an opponent keeps the origin he had. */
export function double(players, { second = false } = {}) {
    const matches = [];
    const k = Math.ceil(Math.log2(players));
    let field = seeds(2 ** k).map((seed) => (seed <= players ? { seed } : null));
    const drops = [];
    for (let round = 1; round <= k; round++) {
        const next = [];
        const lost = [];
        for (let i = 0; i < field.length; i += 2) {
            const { w, l } = meet(matches, 'winners', round, field[i], field[i + 1]);
            next.push(w);
            lost.push(l);
        }
        field = next;
        drops.push(lost);
    }
    const pair = (list, round) => {
        const next = [];
        for (let i = 0; i < list.length; i += 2) next.push(meet(matches, 'losers', round, list[i], list[i + 1]).w);
        return next;
    };
    let low = [];
    if (players > 2) {
        low = pair(drops[0], 1);
        for (let r = 2; r <= k; r++) {
            const down = r % 2 ? drops[r - 1] : [...drops[r - 1]].reverse();
            low = low.map((p, i) => meet(matches, 'losers', 2 * r - 2, down[i], p).w);
            if (r < k) low = pair(low, 2 * r - 1);
        }
    }
    const grand = meet(matches, 'winners', k + 1, field[0], players > 2 ? low[0] : drops[0][0]);
    if (second) meet(matches, 'winners', k + 2, grand.w, grand.l);

    const winners = ranked(matches, 'winners');
    const finals = winners
        .filter(({ rank }) => rank > k)
        .map(({ rank, matches: played }) => ({ rank, matches: played, title: rank === k + 1 ? 'Grand Final' : 'Grand Final Reset' }));
    const rounds = [
        ...titled(
            winners.filter(({ rank }) => rank <= k),
            'Winners',
        ),
        ...finals,
        ...titled(ranked(matches, 'losers'), 'Losers').map((round) => ({ ...round, section: 'losers' })),
    ];
    return rounds.map(({ rank, title, section, matches: played }) => ({
        rank,
        section,
        title,
        matches: played.map(({ id, sides }) => ({ id, sides: sides.map(shape) })),
    }));
}

const place = (where, text) => (text === undefined ? '' : ` <span data-place="${where}">${escapeHtml(text)}</span> `);

const attribute = (name, value) => (value === undefined ? '' : ` data-${name}="${escapeHtml(value)}"`);

const shown = ({ name, image }) => (image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(name)}">` : escapeHtml(name));

/** A side whose player is not known says « to come ». */
const side = ({ name, image, winnerOf, loserOf, winner, score, left, above }) =>
    `<li${attribute('player', name === 'to come' ? undefined : name)}${attribute('winner-of', winnerOf)}${attribute('loser-of', loserOf)}${winner ? ' data-winner' : ''}>${place('left', left)}${place('above', above)}${shown({ name, image })}${score === undefined ? '' : ` <span data-score>${escapeHtml(score)}</span>`}</li>`;

const match = ({ id, sides, left, right }) => `<section${attribute('match', id)}><ul>${sides.map(side).join('')}</ul>${place('left', left)}${place('right', right)}</section>`;

const round = ({ rank, title, section, matches }) =>
    `<fieldset${attribute('round', rank)}${attribute('section', section)}>${title === undefined ? '' : `<legend><h3>${escapeHtml(title)}</h3></legend>`}${matches.map(match).join('')}</fieldset>`;

/** This match has its result: 2 to 1 for its first side, whose name goes on to the next matches in place of the origin. */
export const play = (data, id) => {
    const all = data.flatMap(({ matches }) => matches);
    const [won, lost] = all.find((match) => match.id === id).sides;
    won.winner = true;
    won.score = '2';
    lost.score = '1';
    for (const side of all.flatMap(({ sides }) => sides)) {
        const from = side.winnerOf === id ? won : side.loserOf === id ? lost : undefined;
        if (!from) continue;
        delete side.winnerOf;
        delete side.loserOf;
        Object.assign(side, { name: from.name, image: from.image });
    }
};

/** What a page writes inside the tag. */
export const list = (data) => data.map(round).join('');

export const write = (data, attributes = '', tag = 'klados-single-classic') => `<${tag}${attributes && ` ${attributes}`}>${list(data)}</${tag}>`;
