import { define, styled } from '../element.ts';
import type { Meeting, Player, Pool } from '../reading/ranking.ts';
import { type Built, element, header, KladosTable, keyed, tableOf } from '../table/element.ts';

export interface Cell {
    readonly meetings: readonly Meeting[];
    /** The places left for matches to play. */
    readonly open: number;
}

/** Of each player, their cell against each of the others. With `isHome`, a match stands in the row of the player written first only. */
export function cells({ players, meetings }: Pick<Pool, 'players' | 'meetings'>, times: number, isHome: boolean): ReadonlyMap<Player, ReadonlyMap<Player, Cell>> {
    const between = byPair(meetings);
    const cell = (row: Player, column: Player): Cell => {
        const all = between.get(pair(row, column)) ?? [];
        const shown = isHome ? all.filter(({ players: [home] }) => home === row) : all;
        const missing = times - all.length;
        const room = isHome ? Math.ceil(times / 2) - shown.length : missing; // a row hosts half of them at most
        return { meetings: shown, open: Math.max(0, Math.min(missing, room)) };
    };
    return new Map(players.map((row) => [row, new Map(players.filter((column) => column !== row).map((column) => [column, cell(row, column)]))]));
}

/** The matches of each two players, whoever is written first. */
function byPair(meetings: readonly Meeting[]): ReadonlyMap<string, readonly Meeting[]> {
    return Map.groupBy(meetings, ({ players: [home, away] }) => pair(home, away));
}

function pair(one: Player, other: Player): string {
    return JSON.stringify([one.id, other.id].sort());
}

const css = `
.frame { scroll-padding-inline-start: min(12rem, 38cqi) }
@media screen { .frame { max-block-size: 85svh } }
table { inline-size: max-content; border-block-start: 1px solid var(--_line); border-inline-start: 1px solid var(--_line) }
th, td { border-inline-end-width: 1px; white-space: nowrap }
thead th { white-space: normal; position: sticky; inset-block-start: 0; z-index: 1 }
.name { position: sticky; inset-inline-start: 0; z-index: 1; background: var(--_fill); white-space: normal }
thead .name { z-index: 2 }
.name .label { max-inline-size: min(12rem, 38cqi) }
.column .label { inline-size: max-content; min-inline-size: 3.25rem; max-inline-size: 4.5rem; margin-inline: auto }
td { block-size: 2.25rem }
.own { background: linear-gradient(to top right, transparent calc(50% - .6px), var(--_line) 0 calc(50% + .6px), transparent 0) var(--_fill) }
.stack { display: grid; block-size: 100%; grid-auto-rows: minmax(2.25rem, 1fr) }
.stack > * { display: grid; place-content: center; position: relative }
.stack > * + * { border-block-start: 1px solid color-mix(in srgb, var(--_line) 55%, transparent) }
.won { font-weight: 700; background: var(--klados-robin-win, light-dark(#cfeeda, #1d4a30)) }
.lost { background: var(--klados-robin-loss, light-dark(#f9dcdc, #54272a)) }
.drawn { background: var(--klados-robin-draw, light-dark(#f3ecc8, #494120)) }
.open::before {
    content: "";
    justify-self: center;
    inline-size: .5rem;
    block-size: .5rem;
    border: 1px solid color-mix(in srgb, CanvasText 45%, transparent);
    border-radius: 50%;
}
`;

const sheet = globalThis.CSSStyleSheet && styled(css);

/** The players down the side and across the top, and each match where its two players cross. */
export class KladosRobinCrosstable extends KladosTable {
    protected override readonly states: readonly string[] = ['robin-crosstable'];
    protected override readonly sheets: readonly CSSStyleSheet[] = [sheet];
    protected override readonly tabStop = 0;

    protected override table(pool: Pool, faults: Set<string>): Built {
        const times = this.#times();
        this.#noteCrowds(pool, times, faults);
        const places = new Map<HTMLElement, HTMLElement>();
        const headings = [this.heading('player', 'name'), ...pool.players.map((player) => this.#columnHeading(player))];
        const rows = [...cells(pool, times, this.hasAttribute('home-away'))].map(([player, own]) => {
            const name = header('row', 'name', this.copy(player));
            for (const listed of player.elements) places.set(listed, name);
            const others = pool.players.map((column) => this.#cell(player, own.get(column), places));
            return element('tr', '', name, ...others);
        });
        return { table: tableOf(headings, rows), places };
    }

    #times(): number {
        const times = Number(this.getAttribute('meetings') ?? 1);
        return Number.isInteger(times) && times >= 1 ? times : 1;
    }

    #noteCrowds({ meetings }: Pool, times: number, faults: Set<string>): void {
        for (const met of byPair(meetings).values()) {
            const [first] = met;
            if (!first || met.length <= times) continue;
            const [one, other] = first.players.map(({ id }) => id).sort();
            faults.add(`"${one}" and "${other}" meet more often than meetings="${times}" says, all their matches show`);
        }
    }

    #columnHeading(player: Player): HTMLTableCellElement {
        const th = header('col', 'column', this.copy(player, true));
        if (player.short !== undefined) th.title = this.copy(player).textContent.trim();
        return th;
    }

    /** No cell: a player does not meet themselves. */
    #cell(row: Player, cell: Cell | undefined, places: Map<HTMLElement, HTMLElement>): HTMLTableCellElement {
        if (!cell) return element('td', 'own');
        const results = cell.meetings.map((meeting) => {
            const result = this.#result(meeting, row);
            if (meeting.players[0] === row) places.set(meeting.element, result);
            return result;
        });
        const open = Array.from({ length: cell.open }, () => this.#open(element('span')));
        const all = [...results, ...open];
        return element('td', '', ...(all.length ? [element('div', 'stack', ...all)] : []));
    }

    #result(meeting: Meeting, row: Player): HTMLElement {
        const side = meeting.players[0] === row ? 0 : 1;
        const [mine, other] = [meeting.scores[side], meeting.scores[1 - side]];
        const score = mine || other ? `${mine}–${other}` : '';
        const result = meeting.isDraw ? 'drawn' : meeting.winner && (meeting.winner === row ? 'won' : 'lost');
        const box = this.#box(meeting, row);
        if (!result) return score ? filled(box, '', score) : this.#open(box);
        return filled(box, result, score || this.word(result, 'short'), element('span', 'sr', ` ${this.word(result, 'label')}`));
    }

    /** A match that is a link gives it to its cells. */
    #box({ element: match }: Meeting, row: Player): HTMLElement {
        if (!match.matches('a[href]')) return element('span');
        const link = match.cloneNode(false) as HTMLElement;
        link.removeAttribute('style'); // meant for the page's list
        keyed(link, 'match', match.dataset.match, row.id);
        return link;
    }

    #open(box: HTMLElement): HTMLElement {
        return filled(box, 'open', element('span', 'sr', this.word('open', 'label')));
    }
}

function filled(box: HTMLElement, className: string, ...content: readonly (Node | string)[]): HTMLElement {
    box.className = className;
    box.append(...content);
    return box;
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-robin-crosstable': KladosRobinCrosstable;
    }
}

define('klados-robin-crosstable', KladosRobinCrosstable);
