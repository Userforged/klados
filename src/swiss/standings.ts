import { define, settings, styled } from '../element.ts';
import type { WrittenMatch, WrittenSide } from '../reading/competition.ts';
import { type Column, type Player, type RankedRound, readSwiss, type Swiss, type Value } from '../reading/ranking.ts';
import { CELLS, cellSheet, filled, matchBox, type Result, said, scoreOf, separatorOf, showing } from '../table/cells.ts';
import { addParts, type Built, bare, element, figureCell, header, lettersOf, playerRow, TABLE, tableOf, unlinked, unread } from '../table/element.ts';
import { MATCHES, matchesSheet } from '../table/matches.ts';
import { KladosRounds } from '../table/rounds/element.ts';
import { sheets as roundSheets } from '../table/rounds/rounds.ts';
import { fit, type Widths, widthOf } from './standings/widths.ts';

type Fate = 'qualified' | 'eliminated';
/** Of each player of the table, as text. */
type Ranks = ReadonlyMap<string, string>;

/** A match seen from one of its sides. */
export interface Played {
    readonly match: WrittenMatch;
    readonly mine: WrittenSide;
    readonly other: WrittenSide;
    readonly result: Result | undefined;
}

/** Whether the site writes this figure in its own ranking. */
const isWritten = ({ figure }: Column): boolean => !figure;

/** Whether the column of a round shows its title, as long as there is room: the site has written no shorter one. */
const hasLongTitle = ({ heading }: RankedRound): boolean => heading !== undefined && heading.dataset.short === undefined;

/** Of each player, their matches in each round. */
export function cells({ players, rounds }: Pick<Swiss, 'players' | 'rounds'>): ReadonlyMap<Player, readonly (readonly Played[])[]> {
    const played = rounds.map(({ matches }) => Map.groupBy(matches.flatMap(bothWays), ({ mine }) => mine.player));
    return new Map(players.map((player) => [player, played.map((own) => own.get(player.id) ?? [])]));
}

function bothWays(match: WrittenMatch): readonly Played[] {
    const [first, second] = match.sides;
    if (!first || !second) return [];
    const seen = (mine: WrittenSide, other: WrittenSide): Played => {
        const result = match.isDraw ? 'drawn' : mine.won ? 'won' : other.won ? 'lost' : undefined;
        return { match, mine, other, result };
    };
    return [seen(first, second), seen(second, first)];
}

/** What a row holds besides its name and its cells. */
interface Line {
    readonly player: Player;
    readonly rank: string;
    readonly record: Value;
    readonly points: string | undefined;
    readonly figures: readonly Value[];
    readonly fate: Fate | undefined;
}

const css = `
.frame {
    margin-block-end: 1rem;
    overflow-y: hidden; /* a large figure is taller than its line in some fonts: no scrollbar for it */
}
table { inline-size: 100%; table-layout: fixed }
td { position: relative; block-size: var(--swiss-standings-row-height, 2.875rem); overflow-wrap: anywhere }
.rank, .name, .record, .points { position: sticky; z-index: 1 }
tbody tr { background: Canvas }
tbody :is(.rank, .name, .record, .points) { background: inherit }
.rank { inset-inline-start: 0 }
.record, .points { font-weight: 700 }
td.large { font-size: 2.5rem; line-height: 1.1 }
.tiny, .narrow { display: none }
.stack { display: grid; gap: 2px; padding: .1875rem .125rem; font-size: .75rem }
.stack > * {
    position: relative;
    border-radius: 5px;
    display: grid;
    place-content: center;
    min-block-size: 2.25rem;
    line-height: 1.125rem;
}
:where(.stack > *) { background: var(--swiss-standings-cell-background, light-dark(#eef0f2, #2a2f36)) }
.wide :is(img, svg) { block-size: 1em; inline-size: auto; vertical-align: -.125em }
:is(.wide, .tiny) :is(img, svg) { margin-inline-end: .125rem }
.ranked { font-size: inherit }
.ranked > :has(.rival) { grid-template-columns: 1fr 1fr; column-gap: .25rem; text-align: start }
.ranked .rival { text-align: end }
.ranked .narrow { grid-column: 1 / -1; justify-content: center }
.end > * { border-block-end: 2px solid var(--swiss-standings-qualified-border-color, light-dark(#1f2328, #e6e8eb)) }
`;

const sheets = globalThis.CSSStyleSheet ? [settings('swiss-standings', [...TABLE, ...CELLS, ...MATCHES]), styled(css), cellSheet, matchesSheet, ...roundSheets] : [];

/** What a side says, its score and its places left aside. */
const textOf = (side: HTMLElement): string => bare(side).textContent.trim();

/** The rank of an opponent, when the cells show it: that of the table, else the one written on their side. */
const rankOf = ({ player, element }: WrittenSide, ranks: Ranks | undefined): string | undefined => ranks && (ranks.get(player ?? '') || element.dataset.rank);

/** A name in little room, without its link: the images and the short name, else the name. */
function face(name: HTMLElement, short: string | undefined): HTMLElement {
    unlinked(name);
    if (short !== undefined) name.replaceChildren(...name.querySelectorAll(':is(img, svg):not(svg *)'), short);
    return name;
}

/** The players from first to last, with their record and one cell per round, then the matches themselves. */
export class KladosSwissStandings extends KladosRounds<Swiss> {
    protected override readonly states: readonly string[] = ['swiss-standings', 'boxed', 'matched'];
    readonly #widths = new CSSStyleSheet();
    protected override readonly sheets: readonly CSSStyleSheet[] = [...sheets, this.#widths];

    protected override read(faults: Set<string>): Swiss {
        return readSwiss(this, faults);
    }

    protected override table(swiss: Swiss, isAlone: boolean): Required<Built> {
        const faces = new Map(swiss.players.map((player) => [player.id, face(this.copy(player), player.short)]));
        const played = cells(swiss);
        const lines = this.#lines(swiss);
        // The site's first figure takes the place of the record counted.
        const written = swiss.columns.filter(isWritten);
        const [record, ...figures] = written;
        const hasPoints = lines.some(({ points }) => points !== undefined);
        const places = new Map<HTMLElement, HTMLElement>();
        const ranks = this.getAttribute('opponent') === 'rank' ? new Map(lines.map(({ player, rank }) => [player.id, rank])) : undefined;

        const name = this.heading('player', 'name');
        const main = record
            ? addParts(header('col', 'record', record.heading), record.part)
            : this.heading(this.#isLarge && swiss.columns.some(({ figure }) => figure === 'points') ? 'points' : 'record', 'record');
        const headings = [
            this.heading('rank', 'rank'),
            ...(this.#isLarge ? [main, name] : [name, main]),
            ...(hasPoints ? [addParts(this.heading('points', 'points'), 'points')] : []),
            ...swiss.rounds.map((round, index) => this.#roundHeading(round, index)),
            ...figures.map(({ heading, part }, index) => addParts(header('col', `f${index}`, heading), part)),
        ];
        const rows = lines.map((line, index) => {
            const { player } = line;
            const name = header('row', 'name', this.#name(player));
            for (const listed of player.elements) places.set(listed, name);
            const rounds = (played.get(player) ?? []).map((own) => {
                const boxes = own.map((one) => {
                    const box = this.#box(one, player, faces.get(one.other.player ?? ''), rankOf(one.other, ranks));
                    // A link to a match leads to the row of the player written first.
                    if (isAlone && one.match.sides.find((side) => side.player)?.player === player.id) places.set(one.match.element, box);
                    return box;
                });
                const cell = element('td', '', ...(boxes.length ? [element('div', ranks ? 'stack ranked' : 'stack', ...boxes)] : []));
                cell.part.add('cell');
                return cell;
            });
            return this.#row(line, name, rounds, written, lines[index + 1]);
        });

        this.#widths.replaceSync(fit(this.#measure(swiss, lines, played, record, figures, ranks)));
        return { table: tableOf(headings, rows), places };
    }

    #lines({ columns, standings, tallies }: Swiss): readonly Line[] {
        const hasOwnFigures = columns.some(isWritten);
        const hasDraws = [...tallies.values()].some(({ drawn }) => drawn);
        const points = columns.findIndex(({ figure }) => figure === 'points');
        const wins = this.#bound('qualified-wins');
        const losses = this.#bound('eliminated-losses');
        return standings.map(({ player, rank, figures }) => {
            const { won, lost, drawn } = tallies.get(player.id) ?? { won: 0, lost: 0, drawn: 0 };
            let fate: Fate | undefined;
            if (player.group !== undefined) fate = 'qualified';
            else if (player.isOut) fate = 'eliminated';
            else if (won >= wins) fate = 'qualified';
            else if (lost >= losses) fate = 'eliminated';
            const counted = [won, lost, ...(hasDraws ? [drawn] : [])].join('–');
            const sum = points < 0 ? undefined : String(figures[points]);
            return {
                player,
                rank: String(rank ?? ''),
                record: hasOwnFigures ? (figures[0] ?? '') : this.#isLarge && sum !== undefined ? sum : counted,
                points: this.#isLarge ? undefined : sum,
                figures: hasOwnFigures ? figures.slice(1) : [],
                fate,
            };
        });
    }

    get #isLarge(): boolean {
        return this.hasAttribute('large-record');
    }

    #bound(name: string): number {
        const bound = Number(this.getAttribute(name));
        return Number.isInteger(bound) && bound >= 1 ? bound : Number.POSITIVE_INFINITY;
    }

    #shortTitle({ rank, heading }: RankedRound): string {
        return heading?.dataset.short ?? `${this.word('round', 'short')}${rank}`;
    }

    #roundHeading(round: RankedRound, index: number): HTMLTableCellElement {
        const short = this.#shortTitle(round);
        const full = this.titleOf(round);
        const forms = hasLongTitle(round) ? [element('span', 'full', full), unread('tiny', short)] : [unread('', short), element('span', 'sr', full)];
        const th = header('col', `round r${index}`, ...forms);
        th.title = full;
        return th;
    }

    /** Both forms in the one link, or the keyboard could stand on the one out of sight. */
    #name(player: Player): HTMLElement {
        const name = this.copy(player);
        if (player.short === undefined) return name;
        const link = name.querySelector('a');
        const forms = [element('span', 'full', ...unlinked(name).childNodes), unread('tiny', ...face(this.copy(player), player.short).childNodes)];
        link?.replaceChildren(...forms);
        name.replaceChildren(...(link ? [link] : forms));
        return name;
    }

    #box({ match, mine, other, result }: Played, row: Player, rival: HTMLElement | undefined, rank: string | undefined): HTMLElement {
        const letter = result ? this.word(result, 'short') : '';
        const score = rival && (mine.score || other.score) ? [scoreOf(mine.score, mine.won), separatorOf(this), scoreOf(other.score, other.won)] : undefined;
        const isOpen = rival && !result;
        const { played } = mine.element.dataset;
        const outcome = score ? [element('span', 'wide', ...score)] : letter || played ? [element('span', 'wide', unread('', letter))] : [];
        const short = unread(isOpen ? 'narrow open' : 'narrow', result || isOpen ? letter : '–');
        // The ring of a match to play stays as it is.
        for (const own of isOpen ? outcome : [...outcome, short]) showing(own, result, played);
        const name = rival?.cloneNode(true) ?? textOf(other.element);
        const opponent = rank ? element('span', 'wide rival', unread('', rank), element('span', 'sr', name)) : element('span', 'wide', name);
        opponent.part.add('opponent');
        return filled(
            matchBox(match.element, row.id),
            result ?? '',
            ...(rank ? [opponent, ...outcome] : [...outcome, opponent]),
            short,
            ...(result ? [said(this.word(result, 'label'))] : []),
            ...(isOpen && !score ? [said(this.word('open', 'label'))] : []),
        );
    }

    #row(
        { player, rank, record, points, figures, fate }: Line,
        name: HTMLTableCellElement,
        rounds: readonly HTMLTableCellElement[],
        [written, ...columns]: readonly Column[],
        next: Line | undefined,
    ): HTMLTableRowElement {
        const size = this.#isLarge ? 'record large' : 'record';
        const main = written ? figureCell(record, written, player, size) : element('td', size, record);
        if (fate) main.append(said(this.word(fate, 'label')));
        main.part.add('record', ...(fate ? [`record-${fate}`] : []));
        const first = element('td', 'rank', rank);
        first.part.add('rank');
        const row = playerRow(
            player,
            first,
            ...(this.#isLarge ? [main, name] : [name, main]),
            ...(points === undefined ? [] : [addParts(element('td', 'points', points), 'figure points')]),
            ...rounds,
            ...columns.map((column, index) => figureCell(figures[index] ?? '', column, player, `f${index}`)),
        );
        if (fate) row.part.add(fate);
        if (fate !== 'qualified') return row;
        addParts(row, player.group ?? '');
        if (next?.fate !== fate || (next.player.group ?? '') !== (player.group ?? '')) row.className = 'end';
        return row;
    }

    #measure(
        { rounds, players }: Swiss,
        lines: readonly Line[],
        played: ReturnType<typeof cells>,
        record: Column | undefined,
        figures: readonly Column[],
        ranks: Ranks | undefined,
    ): Widths {
        const image = players.some(({ source }) => source.querySelector('img, svg')) ? 1.25 : 0;
        const smallImage = image && 1; // the cells are written smaller
        const names = players.map(({ source }) => textOf(source));
        const shortNames = new Map(players.map(({ id, source, short }) => [id, short ?? textOf(source)]));
        // A name goes on several lines, a word does not.
        const inCells = [...played.values()].flat(2).flatMap(({ mine, other }) => {
            const rival = shortNames.get(other.player ?? '') ?? textOf(other.element);
            return [`${mine.score}${separatorOf(this)}${other.score}`, ...rival.split(/\s+/)];
        });
        const inRanked = [...played.values()]
            .flat(2)
            .map(({ mine, other, result }) => (mine.score || other.score ? `${mine.score}${separatorOf(this)}${other.score}` : result ? this.word(result, 'short') : ''));
        const unranked = [...played.values()]
            .flat(2)
            .flatMap(({ other }) => (rankOf(other, ranks) ? [] : (shortNames.get(other.player ?? '') ?? textOf(other.element)).split(/\s+/)));
        const result = widthOf(
            rounds.map((round) => this.#shortTitle(round)),
            1.875,
            0.375,
        );
        // The rank of the opponent and the result each take half of the cell, the result with room for a sign of the site's.
        const inRivals = [...played.values()].flat(2).map(({ other }) => rankOf(other, ranks) ?? '');
        const half = Math.max(widthOf(inRivals, 1, 0.25), widthOf(inRanked, 1, 0.75));
        const cell = Math.max(result, ranks ? Math.max(2 * half, widthOf(unranked, 1, 0.5 + smallImage, 5)) : widthOf(inCells, 2.25, 0.5 + smallImage, 5, 0.47));
        const records = lines.map(({ record }) => lettersOf(record));
        const points = lines.flatMap(({ points }) => points ?? []);
        return {
            rank: widthOf([this.word('rank', 'short'), ...lines.map(({ rank }) => rank)], 1.75),
            name: widthOf(names, 4, 1.25 + image),
            shortName: widthOf([...shortNames.values()], 3, 0.5 + image, 7),
            // With room for a sign of the site's.
            record: Math.max(widthOf([record?.heading ?? this.word('record', 'short')], 3, 0.25), this.#isLarge ? widthOf(records, 1, 0.5, 10, 1.5) : widthOf(records, 1, 1.25)),
            isLarge: this.#isLarge,
            points: points.length ? widthOf([this.word('points', 'short'), ...points], 2.5) : 0,
            titled: rounds.map((round) => Math.max(cell, widthOf([hasLongTitle(round) ? this.titleOf(round) : this.#shortTitle(round)], 4.5))),
            cell,
            result,
            figures: figures.map(({ heading }, index) => widthOf([heading, ...lines.map((line) => lettersOf(line.figures[index] ?? ''))], 3.25)),
        };
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-swiss-standings': KladosSwissStandings;
    }
}

define('klados-swiss-standings', KladosSwissStandings);
