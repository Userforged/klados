const dark = document.querySelector('.scheme input');
const device = matchMedia('(prefers-color-scheme: dark)');
const key = 'klados-demo-scheme';
let chosen;

/** Light or dark: the visitor's choice, else the device's. */
const show = () => {
    try {
        chosen = localStorage.getItem(key);
    } catch {
        // A browser may refuse storage: the choice then lasts as long as the page.
    }
    if (chosen) document.documentElement.style.colorScheme = chosen;
    dark.checked = chosen ? chosen === 'dark' : device.matches;
};

dark.addEventListener('change', () => {
    chosen = dark.checked ? 'dark' : 'light';
    try {
        localStorage.setItem(key, chosen);
    } catch {
        // Same.
    }
    show();
});
device.addEventListener('change', show);
addEventListener('pageshow', show); // the Back button brings a page back as it was left
show(); // before the first paint
