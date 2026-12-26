export function reach(host: HTMLElement, call: (target: EventTarget | null) => void): void {
    host.addEventListener('beforematch', ({ target }) => call(target));
    // Not on focus: it also comes back with the window, and the page would move under the reader.
    host.addEventListener('keyup', ({ key, ctrlKey, metaKey, target }) => {
        if (key === 'Tab' && !ctrlKey && !metaKey) call(target); // Safari reaches links with Option and Tab
    });
}
