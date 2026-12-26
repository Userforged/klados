export const Base: typeof HTMLElement = globalThis.HTMLElement ?? class {};

export function define(name: string, element: CustomElementConstructor): void {
    if (globalThis.customElements && !customElements.get(name)) customElements.define(name, element);
}
