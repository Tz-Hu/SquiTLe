"use client";
import type {ReactNode} from "react";
import {Dialog as DialogPrimitive} from "radix-ui";
import {X} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {useSwipe} from "@/features/mobile/month-calendar";

type Props = {
  title: ReactNode; open: boolean; onClose: () => void; children: ReactNode;
  /** Fills most of the screen, for embedded lists that scroll on their own. */
  tall?: boolean; className?: string; style?: React.CSSProperties;
};

/** iOS-style sheet that rises from the bottom edge; dragging its header down, the backdrop, Escape and the close button dismiss it. */
export function BottomSheet({title, open, onClose, children, tall, className, style}: Props) {
  const {t} = useLocale();
  const drag = useSwipe(() => undefined, up => {if (!up) onClose();});
  return <DialogPrimitive.Root open={open} onOpenChange={next => {if (!next) onClose();}}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="m-sheet-backdrop"/>
      <DialogPrimitive.Content className={"m-sheet" + (className ? " " + className : "")} data-tall={tall || undefined} style={style} aria-describedby={undefined}
        onOpenAutoFocus={event => {event.preventDefault(); (event.currentTarget as HTMLElement).focus();}} onCloseAutoFocus={event => event.preventDefault()}>
        <div className="m-sheet-drag" {...drag}>
          <div className="m-sheet-grabber" aria-hidden="true"/>
          <header className="m-sheet-head">
            <DialogPrimitive.Title className="m-sheet-title">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close className="m-sheet-close" aria-label={t("关闭")}><X size={16}/></DialogPrimitive.Close>
          </header>
        </div>
        <div className="m-sheet-body">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
