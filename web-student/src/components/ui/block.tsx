import * as React from "react"
import { cn } from "@/lib/utils"

interface BlockProps extends React.HTMLAttributes<HTMLDivElement> {
  row?: boolean;   
  flex?: boolean;    
  center?: boolean;  
  middle?: boolean;  
}

function Block({ row, flex, center, middle, className, children, ...props }: BlockProps) {
  return (
    <div
      className={cn(
        "flex",
        row ? "flex-row" : "flex-col",
        flex && "flex-1",
        center && "mx-auto w-full flex-1 items-center justify-center",
        middle && (row ? "flex-1 items-center" : "flex-1 justify-center"),
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { Block }
