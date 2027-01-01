import { define, settings, styled } from '../element.ts';
import { type Meeting, type Player, type Pool, readPool } from '../reading/ranking.ts';
import { CELLS, cellSheet, filled, matchBox, type Result, said, scoreOf, separatorOf, showing } from '../table/cells.ts';
import { type Built, element, header, KladosTable, playerRow, TABLE, tableOf } from '../table/element.ts';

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
.frame { scroll-padding-inline-start: min(var(--robin-crosstable-player-column-width, 13.25rem), 38cqi + 1.25rem) }
@media screen { .frame { max-block-size: 85svh } }
table { inline-size: max-content; border-block-start: 1px solid var(--_border); border-inline-start: 1px solid var(--_border) }
th, td { border-inline-end-width: 1px; white-space: nowrap }
thead th { white-space: normal; position: sticky; inset-block-start: 0; z-index: 1 }
.name { position: sticky; inset-inline-start: 0; z-index: 1; background: var(--_heading); white-space: normal }
thead .name { z-index: 2 }
tbody .name, .column { padding-inline: 0 }
.label { box-sizing: border-box }
.name .label {
    min-inline-size: min(var(--robin-crosstable-player-column-width, 0rem), 38cqi + 1.25rem);
    max-inline-size: min(var(--robin-crosstable-player-column-width, 13.25rem), 38cqi + 1.25rem);
    padding-inline: .625rem;
}
.column .label {
    inline-size: max-content;
    min-inline-size: var(--robin-crosstable-cell-width, 3.625rem);
    max-inline-size: var(--robin-crosstable-cell-width, 4.875rem);
    margin-inline: auto;
    padding-inline: .1875rem;
}
td { block-size: var(--robin-crosstable-row-height, 2.25rem) }
.own { background: linear-gradient(to top right, transparent calc(50% - .6px), var(--_border) 0 calc(50% + .6px), transparent 0) var(--_heading) }
.stack { display: grid; min-block-size: 100%; grid-auto-rows: minmax(min(var(--robin-crosstable-row-height, 2.25rem), 2.25rem), 1fr) }
.stack > * { display: grid; grid-auto-flow: column; place-content: center; position: relative }
.stack > * + * { border-block-start: 1px solid color-mix(in srgb, var(--_border) 55%, transparent) }
.won { font-weight: 700 }
`;

const sheets = globalThis.CSSStyleSheet ? [settings('robin-crosstable', [...TABLE, ...CELLS]), styled(css), cellSheet] : [];

/** The players down the side and across the top, and each match where its two players cross. */
export class KladosRobinCrosstable extends KladosTable {
    protected override readonly states: readonly string[] = ['robin-crosstable'];
    protected override readonly sheets: readonly CSSStyleSheet[] = sheets;

    protected override draw(faults: Set<string>): Built | undefined {
        const pool = readPool(this, faults);
        if (!pool.players.length) return undefined;
        const times = this.#times();
        this.#noteCrowds(pool, times, faults);
        const places = new Map<HTMLElement, HTMLElement>();
        const headings = [this.heading('player', 'name'), ...pool.players.map((player) => this.#columnHeading(player))];
        const rows = [...cells(pool, times, this.hasAttribute('home-away'))].map(([player, own]) => {
            const name = header('row', 'name', this.copy(player));
            for (const listed of player.elements) places.set(listed, name);
            const others = pool.players.map((column) => this.#cell(player, own.get(column), places));
            return playerRow(player, name, ...others);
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
        const box = element('td', '', ...(all.length ? [element('div', 'stack', ...all)] : []));
        box.part.add('cell');
        return box;
    }

    #result(meeting: Meeting, row: Player): HTMLElement {
        const side = meeting.players[0] === row ? 0 : 1;
        const [mine = '', other = ''] = [meeting.scores[side], meeting.scores[1 - side]];
        const result: Result | undefined = meeting.isDraw ? 'drawn' : meeting.winner && (meeting.winner === row ? 'won' : 'lost');
        const hasScore = Boolean(mine || other);
        const score = hasScore ? [scoreOf(mine, result === 'won'), separatorOf(this), scoreOf(other, result === 'lost')] : [result ? this.word(result, 'short') : ''];
        const played = meeting.played[side];
        const outcome = showing(element('span', '', ...score), result, played);
        const box = matchBox(meeting.element, row.id);
        if (result) return filled(box, result, outcome, said(this.word(result, 'label')));
        return hasScore ? filled(box, '', outcome) : this.#open(played ? filled(box, '', outcome) : box);
    }

    #open(box: HTMLElement): HTMLElement {
        return filled(box, 'open', element('span', 'sr', this.word('open', 'label')));
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-robin-crosstable': KladosRobinCrosstable;
    }
}

define('klados-robin-crosstable', KladosRobinCrosstable);
