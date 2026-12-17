import * as React from "react"
import { cn } from "@/lib/utils"

interface ButtonProps {
    type: "submit" | "reset" | "button";
    onClick?: () => void;
    children?: React.ReactNode;
    className?: string;
}
function Button({ type, onClick, children, className }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "bg-primary active:scale-[0.97] cursor-pointer px-4 py-2 rounded-md transition",
        className,
      )}
      onClick={onClick}
    >
        {children}
    </button>
  )
}

export { Button }
