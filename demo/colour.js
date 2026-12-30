const TOKENS = {
    html: {
        comment: /<!--[\s\S]*?-->/g,
        tag: /(?<=<\/?)[\w-]+/g,
        attribute: /(?<=<[^<>]*\s)[\w-]+(?=[^<>"]*(?:"[^"]*"[^<>"]*)*>)/g,
        string: /(?<=<[^<>]*=)"[^"]*"/g,
    },
    css: {
        comment: /\/\*[\s\S]*?\*\//g,
        string: /"[^"]*"/g,
        attribute: /[^{};/]+(?=\{)/g,
        property: /[\w-]+(?=:[^{}]*[;}])/g,
        number: /(?<=:[^;{}]*)(?:#[\da-f]{3,8}|\b\d[\w.%]*)/gi,
    },
};

// A field shows one colour only: its own text is clear, and the same text stands behind it, coloured.
// Elements rather than `CSS.highlights`, which freezes Safari on a few hundred lines.
export const colour = (fields) => {
    for (const field of fields) {
        const text = field.value;
        const tokens = Object.entries(TOKENS[field.id]).flatMap(([kind, pattern]) => [...text.matchAll(pattern)].map(({ index, 0: token }) => ({ kind, index, token })));
        tokens.sort((a, b) => a.index - b.index); // what is inside a comment or a string is left to it
        const pieces = [];
        let end = 0;
        for (const { kind, index, token } of tokens) {
            if (index < end) continue;
            const piece = document.createElement('span');
            piece.className = kind;
            piece.textContent = token;
            pieces.push(text.slice(end, index), piece);
            end = index + token.length;
        }
        field.previousElementSibling.replaceChildren(...pieces, `${text.slice(end)}\n`); // the empty last line takes its height
    }
};
