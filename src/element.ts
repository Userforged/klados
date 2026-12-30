export const Base: typeof HTMLElement = globalThis.HTMLElement ?? class {};

export function define(name: string, element: CustomElementConstructor): void {
    if (globalThis.customElements && !customElements.get(name)) customElements.define(name, element);
}

/** Hands the settings of a view to the code it shares with others, `--swiss-standings-match-gap` as `--_site-match-gap`: nothing, hence the default, when the site wrote none. */
export function settings(view: string, names: readonly string[]): CSSStyleSheet {
    return styled(`:host { ${names.map((name) => `--_site-${name}: var(--${view}-${name})`).join('; ')} }`);
}

export function styled(own: string): CSSStyleSheet {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(own);
    return sheet;
}
