"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { arrow, autoUpdate, detectOverflow, offset, shift, size, useFloating, type ReferenceType } from "@floating-ui/react-dom";
import { editorGap, editorSide, visibleEditorTarget } from "@/lib/presentation/editor-placement";
import { DialogContent } from "@/components/ui/dialog";

// Keep a new grid item's anchor attached to the clicked spot as the timeline scrolls.
export function gridPointAnchor(canvas: HTMLElement, x: number, y: number): ReferenceType {
  const bounds = canvas.getBoundingClientRect();
  const dx = x - bounds.left;
  const dy = y - bounds.top;
  return {
    contextElement: canvas,
    getBoundingClientRect() {
      const rect = canvas.getBoundingClientRect();
      return new DOMRect(rect.left + dx, rect.top + dy, 0, 0);
    },
  };
}

// A long task can extend behind the frozen columns or beyond the scrollport.
function visibleReference(anchor: ReferenceType | null) {
  if (!anchor) return null;
  const element = anchor instanceof Element ? anchor : anchor.contextElement;
  const viewport = element?.closest<HTMLElement>(".timeline-viewport");
  const corner = viewport?.querySelector("[data-timeline-corner]");
  const taskId = element?.matches(".task-body") ? element.getAttribute("data-task-motion") : null;
  const inDateGrid = !(anchor instanceof Element) || taskId !== null;
  let taskElement = element;
  let visible = true;
  return {
    contextElement: viewport?.firstElementChild ?? element,
    isVisible: () => visible,
    getBoundingClientRect() {
      const screen = window.visualViewport;
      const left = screen?.offsetLeft ?? 0;
      const top = screen?.offsetTop ?? 0;
      const bounds = {
        left, top,
        right: left + (screen?.width ?? document.documentElement.clientWidth),
        bottom: top + (screen?.height ?? document.documentElement.clientHeight),
      };
      if (viewport) {
        const frame = viewport.getBoundingClientRect();
        const sticky = inDateGrid ? corner?.getBoundingClientRect() : undefined;
        bounds.left = Math.max(left, sticky?.right ?? frame.left);
        bounds.top = Math.max(top, sticky?.bottom ?? frame.top);
        bounds.right = Math.min(bounds.right, frame.left + viewport.clientLeft + viewport.clientWidth);
        bounds.bottom = Math.min(bounds.bottom, frame.top + viewport.clientTop + viewport.clientHeight);
      }
      // Tasks are remounted when scrolling between a normal bar and an edge marker.
      if (taskId && !taskElement?.isConnected) {
        taskElement = viewport?.querySelector(`button.task-body[data-task-motion="${CSS.escape(taskId)}"]`) ?? undefined;
      }
      const target = taskId ? taskElement : anchor;
      const rect = visibleEditorTarget(target?.getBoundingClientRect() ?? new DOMRect(), bounds);
      visible = rect.visible && !!(taskId ? taskElement : element)?.isConnected;
      return new DOMRect(rect.left, rect.top, rect.width, rect.height);
    },
  };
}

function trackEditor(reference: ReferenceType, floating: HTMLElement, update: () => void) {
  return autoUpdate(reference, floating, update, { animationFrame: true });
}

export type EditorMode = "adjacent" | "panel" | "dialog";

export function restoreEditorMode(value: unknown): EditorMode {
  return value === "panel" || value === "dialog" ? value : "adjacent";
}

type Props = ComponentProps<typeof DialogContent> & { anchor: ReferenceType | null; toolbarBottom: number };

export function TaskEditorContent({ anchor, toolbarBottom, style, children, ...props }: Props) {
  const [tip, setTip] = useState<HTMLSpanElement | null>(null);
  const reference = useMemo(() => visibleReference(anchor), [anchor]);
  const padding = { top: toolbarBottom, left: editorGap, right: editorGap, bottom: editorGap };
  const { refs, floatingStyles, placement, middlewareData, isPositioned } = useFloating({
    open: !!anchor,
    elements: { reference },
    placement: "right",
    strategy: "fixed",
    transform: false,
    whileElementsMounted: trackEditor,
    middleware: [
      offset(editorGap),
      {
        name: "editorSide",
        options: padding,
        async fn(state) {
          const overflow = await detectOverflow(state, { padding });
          const { x, y, width, height } = state.rects.reference;
          const bounds = {
            left: state.x + overflow.left, top: state.y + overflow.top,
            right: state.x + state.rects.floating.width - overflow.right,
            bottom: state.y + state.rects.floating.height - overflow.bottom,
          };
          state.elements.floating.style.setProperty("--editor-available-width", Math.max(0, Math.floor(bounds.right - bounds.left)) + "px");
          const side = editorSide({ left: x, top: y, right: x + width, bottom: y + height }, bounds, state.rects.floating.width);
          return { data: { visible: reference?.isVisible() }, reset: side !== state.placement && { placement: side } };
        },
      },
      shift({ padding }),
      size({ padding, apply({ availableHeight, elements }) {
        elements.floating.style.setProperty("--editor-available-height", Math.max(0, Math.floor(availableHeight)) + "px");
      } }),
      arrow({ element: tip, padding: 18 }),
    ],
  });

  return (
    <DialogContent {...props}
      positioning={anchor ? "anchored" : "centered"}
      ref={anchor ? refs.setFloating : undefined}
      data-adjacent={anchor ? placement : undefined}
      data-positioned={anchor ? isPositioned : undefined}
      onInteractOutside={event => {
        if (anchor instanceof Element && event.target instanceof Node && anchor.contains(event.target)) {
          event.preventDefault();
        } else {
          props.onInteractOutside?.(event);
        }
      }}
      style={anchor ? { ...style, ...floatingStyles } : style}>
      {anchor && <span ref={setTip} aria-hidden="true" className="editor-pointer"
        hidden={!middlewareData.editorSide?.visible}
        style={{ left: middlewareData.arrow?.x, top: middlewareData.arrow?.y }}/>}
      <div className="editor-card-body">{children}</div>
    </DialogContent>
  );
}
