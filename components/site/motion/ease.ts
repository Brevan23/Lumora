// Motion tokens for the dark site (matches the hero's ENTER / EXIT curves).

/** Entrances: quick out, long soft settle. */
export const EASE_ENTER: [number, number, number, number] = [0.16, 1, 0.3, 1];
/** Exits: accelerate away. Always shorter than the matching entrance. */
export const EASE_EXIT: [number, number, number, number] = [0.7, 0, 0.84, 0];

/** One-time "switch on" of a lit image as it enters view. */
export const SWITCH_ON_S = 0.65;
