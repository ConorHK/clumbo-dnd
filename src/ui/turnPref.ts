import { flagStore } from "./flag";

const turnHelper = flagStore("turnHelper");

export const setTurnHelper = turnHelper.set;
export const useTurnHelper = turnHelper.use;
