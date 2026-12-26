const tag = document.querySelector('[data-demo]');
const form = document.querySelector('.panel form');
const html = document.querySelector('.source textarea');

const set = (name, value) => {
    if (name.startsWith('--')) tag.style.setProperty(name, value);
    else if (value) tag.setAttribute(name, value);
    else tag.removeAttribute(name);
};

// A colour picker is never empty: it opens on the colour Klados takes by default.
const pick = (input) => {
    input.style.color = input.dataset.default;
    const channels = getComputedStyle(input).color.match(/\d+/g).slice(0, 3);
    input.value = `#${channels.map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`;
};

const draw = () => {
    // The examples of the README bring the tag itself. A template starts nothing: no second bracket, no warning said twice.
    const template = document.createElement('template');
    template.innerHTML = html.value;
    tag.innerHTML = template.content.querySelector(tag.localName)?.innerHTML ?? html.value;
};

form.addEventListener('input', ({ target: { name, value, validity, dataset } }) => {
    const outside = validity.rangeUnderflow || validity.rangeOverflow;
    set(name, value && !outside ? value + (dataset.unit ?? '') : '');
});
form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('reset', () => {
    // The fields are emptied after this event.
    setTimeout(() => {
        for (const field of form.querySelectorAll('[name]')) {
            const isColour = field.type === 'color';
            set(field.name, isColour ? '' : field.value);
            if (isColour) pick(field);
        }
    });
});

// A redraw takes longer than a keystroke: wait for a pause.
let pause;
html.addEventListener('input', () => {
    clearTimeout(pause);
    pause = setTimeout(draw, 200);
});

html.value = html.defaultValue; // a browser puts back what was typed before a reload
form.reset();
draw();
