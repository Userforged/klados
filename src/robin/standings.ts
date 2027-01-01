import { define, settings, styled } from '../element.ts';
import { type Column, type Player, readStandings, type Standing, type Standings } from '../reading/ranking.ts';
import { addParts, type Built, element, figureCell, header, lettersOf, playerRow, TABLE, tableOf } from '../table/element.ts';
import { MATCHES, matchesSheet } from '../table/matches.ts';
import { KladosRounds } from '../table/rounds/element.ts';
import { sheets as roundSheets } from '../table/rounds/rounds.ts';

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
    // The site's own widths, as long as every column shows: the names keep their room, or the table scrolls.
    const own = [
        `var(--robin-standings-rank-column-width, ${rank}rem)`,
        ...figures.map((width, index) => `var(--robin-standings-${index === record ? 'record' : 'stat'}-column-width, ${width}rem)`),
    ];
    const sites = [
        `table { min-inline-size: calc(var(--robin-standings-player-column-width, 9rem) + ${own.join(' + ')}) }`,
        'thead .name { inline-size: var(--robin-standings-player-column-width, auto) }',
        ...own.map((width, index) => `thead th${index ? nth(index - 1) : ':first-child'} { inline-size: ${width} }`),
    ];
    rules.push(`@container (inline-size >= ${needed}rem) { ${sites.join(' ')} }`);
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
td { block-size: var(--robin-standings-row-height, 2.25rem); overflow-wrap: anywhere }
[part~=qualified] { background: var(--robin-standings-qualified-row-background, light-dark(#eef0f2, #2a2f36)) }
[part~=qualified] > :first-child { box-shadow: inset 3px 0 var(--robin-standings-qualified-border-color, light-dark(#1f2328, #e6e8eb)) }
.end > * { border-block-end: 2px solid var(--robin-standings-qualified-border-color, light-dark(#1f2328, #e6e8eb)) }
`;

const sheets = globalThis.CSSStyleSheet ? [settings('robin-standings', [...TABLE, ...MATCHES]), styled(css), matchesSheet, ...roundSheets] : [];

/** The players from first to last, with their rank and their figures, then the matches themselves. */
export class KladosRobinStandings extends KladosRounds<Standings> {
    protected override readonly states: readonly string[] = ['robin-standings', 'boxed', 'matched'];
    readonly #widths = new CSSStyleSheet();
    protected override readonly sheets: readonly CSSStyleSheet[] = [...sheets, this.#widths];

    protected override read(faults: Set<string>): Standings {
        return readStandings(this, faults);
    }

    protected override table({ columns, standings, matches }: Standings, isAlone: boolean): Required<Built> {
        const record = recordOf(columns);
        this.#widths.replaceSync(fit(this.#measure(columns, standings), record));
        const places = new Map<HTMLElement, HTMLElement>();
        const nameOf = new Map<string, HTMLTableCellElement>();
        const rows = standings.map((standing, index) => {
            const { player } = standing;
            const name = header('row', 'name', this.copy(player));
            for (const listed of player.elements) places.set(listed, name);
            nameOf.set(player.id, name);
            return this.#row(standing, name, columns, record, standings[index + 1]?.player);
        });
        for (const { element, sides } of isAlone ? matches : []) {
            const name = nameOf.get(sides.find(({ player }) => player)?.player ?? '');
            if (name) places.set(element, name);
        }
        const headings = columns.map(({ figure, heading, part }) => addParts(figure ? this.heading(figure, '') : header('col', '', heading), part));
        return { table: tableOf([this.heading('rank', ''), this.heading('player', 'name'), ...headings], rows), places };
    }

    #measure(columns: readonly Column[], standings: readonly Standing[]): readonly number[] {
        const ranks = [this.word('rank', 'short'), ...standings.map(({ rank }) => String(rank ?? ''))];
        const figures = columns.map(({ figure, heading }, index) =>
            widthOf([figure ? this.word(figure, 'short') : heading, ...standings.map((standing) => lettersOf(standing.figures[index] ?? ''))]),
        );
        return [widthOf(ranks), ...figures];
    }

    #row({ player, rank, figures }: Standing, name: HTMLTableCellElement, columns: readonly Column[], record: number, next: Player | undefined): HTMLTableRowElement {
        const cells = columns.map((column, index) => figureCell(figures[index] ?? '', column, player));
        cells[record]?.part.add('record', ...(player.group === undefined ? [] : ['record-qualified']));
        const first = element('td', '', String(rank ?? ''));
        first.part.add('rank');
        const row = playerRow(player, first, name, ...cells);
        if (player.group === undefined) return row;
        addParts(row, `qualified ${player.group}`);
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
