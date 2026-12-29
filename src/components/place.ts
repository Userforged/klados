/** CSS declarations. */
export type Place = Readonly<Record<string, string>>;

export function write(element: HTMLElement, place: Place, priority = ''): void {
    for (const [name, value] of Object.entries(place)) element.style.setProperty(name, value, priority);
}

/** On the page's own elements, whose style may come back from a copy: what is no longer said is removed, told from the page's own by its priority. */
export function setPlace(element: HTMLElement, place: Place): void {
    const { style } = element;
    for (const name of ['position', 'display', 'grid-area', 'grid-column', 'z-index']) {
        if (!(name in place) && style.getPropertyPriority(name)) style.removeProperty(name);
    }
    write(element, place, 'important');
}

export function reveal(element: HTMLElement, place: Place): void {
    element.hidden = false;
    setPlace(element, place);
}

/** Where a match off screen stands: it takes no room. */
export const OFF: Place = { position: 'absolute', 'grid-area': '1 / 1' };

/** A match off screen stays within reach of links and of the browser's own search, which call it back. */
export function hide(element: HTMLElement): void {
    element.setAttribute('hidden', 'until-found');
    setPlace(element, 'onbeforematch' in document ? OFF : { ...OFF, display: 'none' });
}

/** Out of the view, an element gets back what the page wrote. */
export function release(element: HTMLElement): void {
    if (element.getAttribute('hidden') === 'until-found') element.hidden = false;
    setPlace(element, {});
}
