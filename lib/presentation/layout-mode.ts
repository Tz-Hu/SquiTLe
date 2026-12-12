export type LayoutMode = "gantt" | "mobile";

export const MOBILE_LAYOUT_MAX_WIDTH = 640;
export const MOBILE_LANDSCAPE_MAX_HEIGHT = 500;
export const MOBILE_LANDSCAPE_MAX_WIDTH = 1024;

/**
 * Matches portrait phones (`< 640px` wide) as well as landscape phones
 * (touch devices with short viewports `< 500px` tall and `< 1024px` wide),
 * preventing landscape phones from falling into the cramped desktop Gantt layout.
 */
export const MOBILE_LAYOUT_QUERY =
  `(max-width: ${MOBILE_LAYOUT_MAX_WIDTH - 0.02}px), ` +
  `(max-height: ${MOBILE_LANDSCAPE_MAX_HEIGHT - 0.02}px) and (max-width: ${MOBILE_LANDSCAPE_MAX_WIDTH - 0.02}px) and (pointer: coarse)`;

export function layoutFor(narrowViewport: boolean): LayoutMode {
  return narrowViewport ? "mobile" : "gantt";
}
