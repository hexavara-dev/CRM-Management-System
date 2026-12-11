import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Kontainer scroll native dengan scrollbar ramping yang konsisten.
 * Dipakai untuk area yang butuh scroll asli (mis. kanban dengan drag & drop auto-scroll);
 * untuk panel biasa, ScrollArea (Radix) tetap bisa dipakai.
 */
function ScrollContainer({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="scroll-container"
      className={cn("scrollbar-styled overflow-auto", className)}
      {...props}
    />
  );
}

export { ScrollContainer };
