// actors/reach.js — how high the fence is, for the hands. No three.js, so node checks can use it.
/** How tall the fence being built is, so hands go to the real top rail and ties. Set by the yard. */
export const FENCE = { top: 5 };
/** Up on the step stool: only a fence too tall to reach from the ground. */
export const stool = (pose) => (pose === 'rail' || pose === 'tie') && FENCE.top > 7 ? 1.1 : 0;
