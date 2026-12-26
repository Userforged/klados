import { define, styled } from '../element.ts';
import type { Figure, Player, Pool } from '../reading/pool.ts';
import { type Built, element, header, KladosTable, tableOf } from '../table/element.ts';

type Column = Figure | 'player';

/** The first to go when the room is short. */
const LEAST: readonly Figure[] = ['against', 'for', 'lost', 'drawn', 'won', 'played', 'difference'];

/** The place, the name, then each figure where the page first writes it. */
function columns(players: readonly Player[]): readonly Column[] {
    const written = new Set(players.flatMap(({ figures }) => [...figures.keys()]));
    const figures = [...written].filter((figure) => figure !== 'place');
    return written.has('place') ? ['place', 'player', ...figures] : ['player', ...figures];
}

/** Those that leave a narrow table, in that order: never the points, nor the wins of a game without them. */
function leaving(shown: readonly Column[]): readonly Figure[] {
    const stays: Figure = shown.includes('points') ? 'points' : 'won';
    return LEAST.filter((figure) => figure !== stays && shown.includes(figure));
}

/** One rule per figure, for the columns this pool has: the browser then follows the width by itself. */
function drops(shown: readonly Column[]): string {
    const figures = shown.length - 1;
    // In rem: the narrowest a name may get, and the width of a figure.
    return leaving(shown)
        .map((figure, gone) => `@container (inline-size < ${9 + 3.25 * (figures - gone)}rem) { .${figure} { display: none } }`)
        .join('\n');
}

const css = `
.frame { margin-block-end: 1rem }
table { inline-size: 100%; table-layout: fixed }
thead th:not(.name) { inline-size: 3.25rem }
td { block-size: 2.25rem; overflow-wrap: anywhere }
td.points, table:not(:has(.points)) td.won { font-weight: 700 }
tr[part] { background: var(--_fill) }
tr[part] > :first-child { box-shadow: inset 3px 0 var(--klados-winner-color, light-dark(#1f2328, #e6e8eb)) }
.end > * { border-block-end: 2px solid var(--klados-winner-color, light-dark(#1f2328, #e6e8eb)) }
`;

const sheet = globalThis.CSSStyleSheet && styled(css);

/** The players from first to last, with their place and their figures. */
export class KladosRobinStandings extends KladosTable {
    protected override readonly states: readonly string[] = ['robin-standings', 'boxed'];
    readonly #drops = new CSSStyleSheet();
    protected override readonly sheets: readonly CSSStyleSheet[] = [sheet, this.#drops];
    protected override readonly tabStop = -1;

    protected override table({ players }: Pool): Built {
        const shown = columns(players);
        this.#drops.replaceSync(drops(shown));
        const places = new Map<HTMLElement, HTMLElement>();
        const rows = players.map((player, index) => {
            const row = this.#row(player, shown, players[index + 1]);
            places.set(player.element, row);
            return row;
        });
        const headings = shown.map((column) => this.heading(column, column === 'player' ? 'name' : column));
        return { table: tableOf(headings, rows), places };
    }

    #row(player: Player, shown: readonly Column[], next: Player | undefined): HTMLTableRowElement {
        const cells = shown.map((column) => (column === 'player' ? header('row', 'name', this.copy(player)) : element('td', column, player.figures.get(column) ?? '')));
        const row = element('tr', '', ...cells);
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
