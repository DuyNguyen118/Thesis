import * as React from "react"
import { cn } from "@/lib/utils"

interface ButtonProps {
    type: "submit" | "reset" | "button";
    onClick?: () => void;
    children?: React.ReactNode;
}
function Button({ type, onClick, children}: ButtonProps) {
  return (
    <button
      type={type}
      className="bg-primary hover:bg-primary active:scale-[0.97] cursor-pointer px-4 py-2 rounded-md transition"
      onClick={onClick}
    >
        {children}
    </button>
  )
}

export { Button }
