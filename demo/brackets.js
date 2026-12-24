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

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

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

const place = (where, text) => (text === undefined ? '' : ` <span data-place="${where}">${escapeHtml(text)}</span> `);

const attribute = (name, value) => (value === undefined ? '' : ` data-${name}="${escapeHtml(value)}"`);

const side = ({ name, winnerOf, loserOf, winner, left, above, right }) =>
    `<p${attribute('winner-of', winnerOf)}${attribute('loser-of', loserOf)}${winner ? ' data-winner' : ''}>${place('left', left)}${place('above', above)}${escapeHtml(name)}${place('right', right)}</p>`;

const match = ({ id, sides, left, right }) => `<li${attribute('match', id)}>${sides.map(side).join('')}${place('left', left)}${place('right', right)}</li>`;

const round = ({ rank, title, section, matches }) =>
    `<li${attribute('round', rank)}${attribute('section', section)}>${title === undefined ? '' : `<h3>${escapeHtml(title)}</h3>`}<ol>${matches.map(match).join('')}</ol></li>`;

/** What a page writes inside the tag. */
export const list = (data) => `<ol>${data.map(round).join('')}</ol>`;

export const write = (data, attributes = '') => `<klados-single-bracket${attributes && ` ${attributes}`}>${list(data)}</klados-single-bracket>`;
