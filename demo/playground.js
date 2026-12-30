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
const themes = form.querySelector('[data-themes]');
const tell = (theme) => {
    for (const about of form.querySelectorAll('.buttons ~ p')) about.hidden = about !== theme;
};
// A file of `themes/`: the button, the text below it, the CSS, then the HTML.
const offer = async (name) => {
    const text = await (await fetch(`themes/${name}.html`, { cache: 'no-cache' })).text();
    // Cut as a text: a parser would lose the line breaks between the attributes.
    const [, head, look, tournament] = text.match(/^(.*?)<style>\n(.*?)<\/style>\n(.*)$/s);
    const template = document.createElement('template');
    template.innerHTML = head;
    const [button, about] = template.content.children;
    about.hidden = true;
    button.addEventListener('click', () => {
        css.value = look;
        html.value = tournament;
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

form.reset(); // a browser puts back what was typed before a reload
start(); // before the first paint
