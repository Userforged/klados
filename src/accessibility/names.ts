const NAMED = ['in', 'out', 'left', 'right', 'up', 'down', 'back', 'forward'] as const;
const label = (name: string): string => `label-${name}`;

/** The attributes by which a page names the buttons, the words a look shows on them included. */
export const labels = (words: readonly string[]): readonly string[] => [...NAMED, ...words].map(label);

/** In the language of the page. */
export const named = (host: Element, name: string, own: string | null): string | null => host.getAttribute(label(name)) ?? own;
