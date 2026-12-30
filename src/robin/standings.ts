import { define, styled } from '../element.ts';
import { type Column, type Player, readPool, type Standing } from '../reading/ranking.ts';
import { type Built, element, header, KladosTable, tableOf } from '../table/element.ts';
import { matchesSheet } from '../table/matches.ts';

/** The figure that stays: the points, else the wins; in the site's own ranking, the first. */
function recordOf(columns: readonly Column[]): number {
    return Math.max(
        0,
        columns.findLastIndex(({ figure }) => figure === 'won' || figure === 'points'),
    );
}

/** In rem, for the longest of these texts: past the widest, it goes on several lines. */
function widthOf(texts: readonly string[]): number {
    const characters = Math.max(...texts.map((text) => [...text].length));
    return Math.min(10, Math.max(3.25, 0.55 * characters + 0.75));
}

/** The width of each column, the rank first, and one rule per figure that may leave, the last one first: the browser then follows the width by itself. */
function fit([rank = 0, ...figures]: readonly number[], record: number): string {
    const nth = (figure: number): string => `:nth-child(${figure + 3})`; // after the rank and the name
    const rules = [`thead th:first-child { inline-size: ${rank}rem }`, `td${nth(record)} { font-weight: 700 }`];
    for (const [index, width] of figures.entries()) rules.push(`thead th${nth(index)} { inline-size: ${width}rem }`);
    // 9rem: the narrowest a name may get.
    let needed = figures.reduce((sum, width) => sum + width, 9 + rank);
    for (const [index, width] of [...figures.entries()].reverse()) {
        if (index === record) continue;
        rules.push(`@container (inline-size < ${needed}rem) { tr > ${nth(index)} { display: none } }`);
        needed -= width;
    }
    return rules.join('\n');
}

const css = `
.frame { margin-block-end: 1rem }
table { inline-size: 100%; table-layout: fixed }
td { block-size: 2.25rem; overflow-wrap: anywhere }
[part~=qualified] { background: var(--_fill) }
[part~=qualified] > :first-child { box-shadow: inset 3px 0 var(--klados-winner-color, light-dark(#1f2328, #e6e8eb)) }
.end > * { border-block-end: 2px solid var(--klados-winner-color, light-dark(#1f2328, #e6e8eb)) }
`;

const sheet = globalThis.CSSStyleSheet && styled(css);

/** The players from first to last, with their rank and their figures. */
export class KladosRobinStandings extends KladosTable {
    protected override readonly states: readonly string[] = ['robin-standings', 'boxed', 'matched'];
    readonly #widths = new CSSStyleSheet();
    protected override readonly sheets: readonly CSSStyleSheet[] = [sheet, matchesSheet, this.#widths];
    protected override readonly tabStop = -1;

    protected override draw(faults: Set<string>): Built | undefined {
        const { players, columns, standings } = readPool(this, faults);
        if (!players.length) return undefined;
        this.#widths.replaceSync(fit(this.#measure(columns, standings), recordOf(columns)));
        const places = new Map<HTMLElement, HTMLElement>();
        const rows = standings.map((standing, index) => {
            const row = this.#row(standing, standings[index + 1]?.player);
            for (const listed of standing.player.elements) places.set(listed, row);
            return row;
        });
        const headings = columns.map(({ figure, heading }) => (figure ? this.heading(figure, '') : header('col', '', heading)));
        return { table: tableOf([this.heading('rank', ''), this.heading('player', 'name'), ...headings], rows), places };
    }

    #measure(columns: readonly Column[], standings: readonly Standing[]): readonly number[] {
        const ranks = [this.word('rank', 'short'), ...standings.map(({ rank }) => String(rank ?? ''))];
        const figures = columns.map(({ figure, heading }, index) =>
            widthOf([figure ? this.word(figure, 'short') : heading, ...standings.map((standing) => standing.figures[index] ?? '')]),
        );
        return [widthOf(ranks), ...figures];
    }

    #row({ player, rank, figures }: Standing, next: Player | undefined): HTMLTableRowElement {
        const cells = figures.map((value) => element('td', '', value));
        const row = element('tr', '', element('td', '', String(rank ?? '')), header('row', 'name', this.copy(player)), ...cells);
        if (player.group === undefined) return row;
        row.setAttribute('part', `qualified ${player.group}`.trim()); // open to the site's CSS
        if (next?.group !== player.group) row.className = 'end';
        return row;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-robin-standings': KladosRobinStandings;
    }
}

define('klados-robin-standings', KladosRobinStandings);
