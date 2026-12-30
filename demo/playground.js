import { colour } from './colour.js';
import './scheme.js';

const tag = document.querySelector('[data-demo]');
const form = document.querySelector('.panel form');
const { html, css } = form.elements;
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

const draw = () => {
    // A template starts nothing: no second view, no warning said twice.
    const template = document.createElement('template');
    template.innerHTML = html.value;
    const written = template.content.querySelector(tag.localName);
    if (written) {
        for (const name of tag.getAttributeNames()) {
            if (name !== 'data-demo' && !written.hasAttribute(name)) tag.removeAttribute(name);
        }
        // `setAttribute` refuses some of the names the parser takes from a tag being typed.
        for (const attribute of written.attributes) tag.setAttributeNode(attribute.cloneNode());
    }
    tag.innerHTML = (written ?? template).innerHTML; // without the tag, the whole text is its content
};
const read = async (file) => (await fetch(file, { cache: 'no-cache' })).text();
// The page or the theme writes the tag and its settings, a file of `tournaments/` what the tag holds.
const fill = async (written, name) => {
    const tournament = await read(`tournaments/${name}`);
    return written.replace('</klados-', () => `${tournament}</klados-`);
};
const dress = () => sheet.replaceSync(css.value);
const start = () => {
    colour([html, css]);
    dress();
    draw();
};

// A redraw takes longer than a keystroke: wait for a pause.
const pauses = new Map();
form.addEventListener('input', ({ target }) => {
    colour([html, css]);
    clearTimeout(pauses.get(target));
    pauses.set(target, setTimeout(target === css ? dress : draw, 200));
});
const themes = form.querySelector('[data-themes]');
const tell = (theme) => {
    for (const about of form.querySelectorAll('.buttons ~ p')) about.hidden = about !== theme;
};
const offer = async (name) => {
    const { default: theme } = await import(`./themes/${name}.js`);
    const settings = theme.settings.map((setting) => `  ${setting}\n`).join('');
    const [look, written] = await Promise.all([read(`themes/${theme.css}`), fill(`<${tag.localName}\n${settings}>\n</${tag.localName}>\n`, theme.tournament)]);
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: theme.label });
    const about = Object.assign(document.createElement('p'), { hidden: true });
    const original = Object.assign(document.createElement('a'), { href: theme.original, target: '_blank', textContent: 'original' });
    about.append(theme.text, document.createElement('br'), 'Compare with the ', original, '.');
    button.addEventListener('click', () => {
        css.value = look;
        html.value = written;
        tell(about);
        start();
    });
    return { button, about };
};
if (themes) {
    // Not before the visitor opens the panel: most of them never do.
    form.parentElement.addEventListener(
        'toggle',
        async () => {
            const offered = await Promise.all(themes.dataset.themes.split(' ').map(offer));
            themes.append(...offered.map(({ button }) => button));
            themes.after(...offered.map(({ about }) => about));
        },
        { once: true },
    );
}
form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('reset', () => {
    tell();
    setTimeout(start); // the fields get their text back after this event
});

html.defaultValue = await fill(html.defaultValue, html.dataset.tournament);
form.reset(); // a browser puts back what was typed before a reload
start();
