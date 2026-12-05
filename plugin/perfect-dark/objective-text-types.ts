/** One stage objective, and where its official text is: entry `index` of language bank `bank`. */
export interface ObjectiveTextRef {
    id: string;
    bank: string;
    index: number;
    minDifficulty: string;
    difficulties: string[];
}

export interface StageObjectiveText {
    name: string;
    act: string;
    objectives: ObjectiveTextRef[];
}
