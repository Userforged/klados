import { readFileSync, writeFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

/** A minifier leaves a text as it is: the CSS and the HTML written in the JavaScript would ship with their spaces and comments. */
const CSS = /`(\n[.:][^`]*)`/g;
const HTML = /`(\n<[^`]*)`/g;

const check = (file, [fault]) => {
    if (fault) throw new Error(`${file}: ${fault.text}`);
};

for (const file of process.argv.slice(2)) {
    const js = readFileSync(file, 'utf8')
        .replace(CSS, (_, text) => {
            const named = text.replace(/\$\{(\w+)\}/g, '__$1__'); // the CSS minifier reads a word, not a constant
            const { code, warnings } = transformSync(named, { loader: 'css', minify: true });
            check(file, warnings);
            return `\`${code.trim().replace(/__(\w+?)__/g, (_, name) => `\${${name}}`)}\``;
        })
        .replace(HTML, (_, text) => `\`${text.replace(/>\s*\n\s*</g, '><').trim()}\``);
    const { code, warnings } = transformSync(js, { minify: true });
    check(file, warnings);
    writeFileSync(file, code);
}
