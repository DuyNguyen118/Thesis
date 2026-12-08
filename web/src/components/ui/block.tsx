import * as React from "react"
import { cn } from "@/lib/utils"

interface BlockProps extends React.HTMLAttributes<HTMLDivElement> {
  row?: boolean;     // xếp ngang (mặc định xếp dọc, giống View của React Native)
  flex?: boolean;    // chiếm hết không gian còn lại (flex: 1)
  center?: boolean;  // căn giữa theo trục phụ
  middle?: boolean;  // căn giữa theo trục chính
  between?: boolean; // dàn đều, 2 phần tử đầu cuối sát 2 mép
  wrap?: boolean;    // cho phép xuống dòng khi hết chỗ
}

function Block({ row, flex, center, middle, between, wrap, className, children, ...props }: BlockProps) {
  return (
    <div
      className={cn(
        "flex",
        row ? "flex-row" : "flex-col",
        flex && "flex-1",
        center && "items-center",
        middle && "justify-center",
        between && "justify-between",
        wrap && "flex-wrap",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { Block }
