import * as React from "react"
import { cn } from "@/lib/utils"

interface BlockProps extends React.HTMLAttributes<HTMLDivElement> {
  row?: boolean;   
  flex?: boolean;    
  center?: boolean;  
  middle?: boolean;
  left?: boolean;
  right?: boolean;
}

function Block({ row, flex, center, middle, left, right, className, children, ...props }: BlockProps) {
  return (
    <div
      className={cn(
        "flex",
        row ? "flex-row" : "flex-col",
        flex && "flex-1",
        center && "mx-auto w-full flex-1 items-center justify-center",
        middle && (row ? "flex-1 items-center" : "flex-1 justify-center"),
        left && (row ? "w-full justify-start" : "w-full items-start"),
        right && (row ? "w-full justify-end" : "w-full items-end"),
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { Block }
