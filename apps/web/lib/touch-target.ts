/**
 * 44px for a finger, with nothing moved and nothing redrawn.
 *
 * The guide asks for 32px targets with a pointer and 44px for touch, and for a
 * small control to keep its size and get padding. `.touch-target` in
 * `globals.css` is that padding: a transparent box centred on the control,
 * only where the pointer is coarse. `relative` is separate so a control that
 * places itself with `absolute` still can.
 */
export const touchTarget = "relative touch-target";
