import type { Way, Zoom } from '../../components/buttons.ts';
import { HEADINGS } from '../../reading/competition.ts';
import type { RankedRound, Standings } from '../../reading/ranking.ts';
import { type Built, element, KladosTable, unlinked } from '../element.ts';
import { Rounds } from './rounds.ts';

/** What the page's own title of a round says, without the elements that have no place in a button. */
function words(heading: HTMLElement): readonly Node[] {
    const copy = unlinked(heading.cloneNode(true) as HTMLElement);
    for (const inner of copy.querySelectorAll(HEADINGS)) inner.replaceWith(...inner.childNodes);
    return [...copy.childNodes];
}

/** A table, and the matches of the page below or above it, every round or one at a time. */
export abstract class KladosRounds<Reading extends Pick<Standings, 'players' | 'rounds'>> extends KladosTable {
    readonly #bar: HTMLElement = element('div', 'rounds');
    #rounds: Rounds | undefined;

    protected abstract read(faults: Set<string>): Reading;

    /** Alone, the table takes the matches out of the page's list, too. */
    protected abstract table(reading: Reading, isAlone: boolean): Required<Built>;

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.#rounds?.show();
    }

    showRound(rank: number): void {
        this.#rounds?.showRound(rank);
    }

    zoom(way: Zoom): void {
        this.#rounds?.zoom(way);
    }

    move(way: Way): void {
        this.#rounds?.move(way);
    }

    protected override draw(faults: Set<string>): Built | undefined {
        const reading = this.read(faults);
        const show = (this.getAttribute('show') ?? '').split(/\s+/).filter((part) => part === 'table' || part === 'rounds');
        const hasTable = !show.length || show.includes('table');
        const hasRounds = !show.length || show.includes('rounds');
        const isEmpty = !reading.players.length;
        this.#rounds ??= new Rounds(
            this,
            this.#bar,
            (word, form) => this.word(word, form),
            (act) => this.write(act),
        );
        this.#arrange(show[0] === 'rounds', this.#rounds.pager);
        const tabbed = reading.rounds.map((round) => ({
            ...round,
            matches: round.matches.map(({ element }) => element),
            words: round.heading ? words(round.heading) : [this.titleOf(round)],
        }));
        this.#rounds.show(isEmpty || !hasRounds ? [] : tabbed, this.getAttribute('label-out') ?? 'All');
        if (isEmpty) return undefined;
        const gone = [...this.#rounds.off, ...(hasTable ? [] : reading.players.flatMap(({ elements }) => elements))].map((own) => [own, undefined] as const);
        if (!hasTable) return { places: new Map(gone) };
        const { table, places } = this.table(reading, !hasRounds);
        return { table, places: new Map([...gone, ...places]) };
    }

    protected titleOf({ rank, heading }: RankedRound): string {
        return heading?.textContent.trim() ?? `${this.word('round', 'label')} ${rank}`;
    }

    /** In the tree itself, so that the keyboard and screen readers follow. The frame alone moves, and only when it must: it drops its focus. */
    #arrange(isRoundsFirst: boolean, pager: HTMLElement): void {
        const root = this.shadowRoot;
        if (!pager.isConnected) {
            this.frame.after(this.#bar);
            root?.append(pager);
        }
        if (isRoundsFirst === (root?.lastElementChild === this.frame)) return;
        if (isRoundsFirst) root?.append(this.frame);
        else root?.firstElementChild?.after(this.frame);
    }
}
