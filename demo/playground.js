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
const tell = (theme) => {
    for (const about of form.querySelectorAll('[data-about]')) about.hidden = about.dataset.about !== theme;
};
let isBorrowed = false; // the tournament came with a theme, and leaves with it
for (const button of form.querySelectorAll('[data-css]')) {
    button.addEventListener('click', async () => {
        const [text, tournament] = await Promise.all([button.dataset.css, button.dataset.html].map(async (file) => file && (await fetch(file, { cache: 'no-cache' })).text()));
        css.value = text;
        tell(button.dataset.css);
        if (tournament || isBorrowed) {
            html.value = tournament ?? html.defaultValue;
            draw(); // the tag takes its new attributes, read below
        }
        isBorrowed = Boolean(tournament);
        const { attribute } = button.dataset;
        // From the comment, where it waits, into the tag.
        if (attribute && !tag.hasAttribute(attribute)) html.value = html.value.replace(`    ${attribute}\n`, '').replace('\n>', `\n  ${attribute}\n>`);
        colour([html, css]);
        dress();
        draw();
    });
}
form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('reset', () => {
    isBorrowed = false;
    tell();
    setTimeout(start); // the fields get their text back after this event
});

form.reset(); // a browser puts back what was typed before a reload
start(); // before the first paint
