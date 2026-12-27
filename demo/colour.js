const TOKENS = {
    html: {
        tag: /(?<=<\/?)[\w-]+/g,
        attribute: /(?<=<[^<>]*\s)[\w-]+(?=[^<>"]*(?:"[^"]*"[^<>"]*)*>)/g,
        string: /(?<=<[^<>]*=)"[^"]*"/g,
        comment: /<!--[\s\S]*?-->/g,
    },
    css: {
        attribute: /[^{};/]+(?=\{)/g,
        property: /[\w-]+(?=:[^{}]*[;}])/g,
        number: /(?<=:[^;{}]*)(?:#[\da-f]{3,8}|\b\d[\w.%]*)/gi,
        comment: /\/\*[\s\S]*?\*\//g,
    },
};

// A field shows one colour only: its own text is clear, and the same text stands behind it, coloured.
export const colour = (fields) => {
    const highlights = {};
    for (const field of fields) {
        const behind = field.previousElementSibling;
        behind.textContent = `${field.value}\n`; // the empty last line takes its height
        if (!globalThis.Highlight) continue;
        for (const [kind, pattern] of Object.entries(TOKENS[field.id])) {
            highlights[kind] ??= new Highlight();
            for (const { index, 0: token } of field.value.matchAll(pattern)) {
                const [startContainer, endContainer] = [behind.firstChild, behind.firstChild];
                highlights[kind].add(new StaticRange({ startContainer, startOffset: index, endContainer, endOffset: index + token.length }));
            }
        }
    }
    for (const [kind, highlight] of Object.entries(highlights)) {
        if (kind === 'comment') highlight.priority = 1;
        CSS.highlights.set(kind, highlight);
    }
};
