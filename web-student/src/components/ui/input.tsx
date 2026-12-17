import { cn } from "@/lib/utils"

interface InputProps {
    placeholder: string,
    type: string,
    className?: string,
    value: string,
    onChangeValue: (value: string) => void,
}

function Input({ placeholder, type, className, value, onChangeValue }: InputProps) {
  return (
    <input
      type={type}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChangeValue(e.target.value)}
      className={cn(
        "bg-base text-body-md placeholder:text-tertiary",
        "w-full px-3 py-2 rounded-md border border-tertiary outline-none transition",
        "focus:border-primary",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    />
  )
}

export { Input }
