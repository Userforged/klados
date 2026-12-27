/** Each fault gives one warning in the console, never repeated: `warned` keeps what was said. */
export function report(root: Element, faults: ReadonlySet<string>, warned: Set<string>): void {
    for (const fault of faults.difference(warned)) {
        console.warn(`<${root.localName}> ${fault}`, root);
        warned.add(fault);
    }
}
