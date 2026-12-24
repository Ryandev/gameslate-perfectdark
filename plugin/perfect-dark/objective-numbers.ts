/*
 * An objective's number as the game's own list gives it: its place among the objectives of the
 * difficulty being played, not among all the mission has (`menuitemObjectivesRender`, menuitem.c).
 * Escape's second objective is the first on Special Agent, which has no use for its first.
 */

interface ObjectiveOnDifficulties {
    minDifficulty: string;
    /** the difficulties that have it, easiest first */
    difficulties: string[];
}

/** Each objective once for every number it goes by, with the difficulties it goes by it on. */
export function numberObjectives<T extends ObjectiveOnDifficulties>(
    objectives: readonly T[],
): Array<{ objective: T; number: number }> {
    return objectives.flatMap((objective, at) => {
        const byNumber = new Map<number, string[]>();
        for (const difficulty of objective.difficulties) {
            const before = objectives.slice(0, at).filter(o => o.difficulties.includes(difficulty));
            const number = before.length + 1;
            byNumber.set(number, [...(byNumber.get(number) ?? []), difficulty]);
        }
        return [...byNumber].map(([number, difficulties]) => ({
            objective: {
                ...objective,
                difficulties,
                minDifficulty: difficulties[0] ?? objective.minDifficulty,
            },
            number,
        }));
    });
}
