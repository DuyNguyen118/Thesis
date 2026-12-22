import { useRef, useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { cn } from "@/lib/utils"

interface InputProps {
    placeholder: string,
    type: string,
    className?: string,
    value: string,
    onChangeValue: (value: string) => void,
}

function Input({ placeholder, type, className, value, onChangeValue }: InputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [visible, setVisible] = useState(false)
  const isPassword = type === "password"

  const toggleVisible = () => {
    const input = inputRef.current
    const start = input?.selectionStart ?? null
    const end = input?.selectionEnd ?? null
    setVisible(!visible)
    // Đổi type làm trình duyệt đặt lại con trỏ, nên trả về vị trí cũ sau khi render
    requestAnimationFrame(() => input?.setSelectionRange(start, end))
  }

  const input = (
    <input
      ref={inputRef}
      type={isPassword && visible ? "text" : type}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChangeValue(e.target.value)}
      className={cn(
        "bg-base text-body-md placeholder:text-tertiary",
        "w-full px-3 py-2 rounded-md border border-tertiary outline-none transition",
        "focus:border-primary",
        "disabled:cursor-not-allowed disabled:opacity-50",
        // Ẩn nút hiện mật khẩu có sẵn của Edge
        isPassword && "pr-10 [&::-ms-reveal]:hidden",
        className,
      )}
    />
  )

  if (!isPassword) return input

  const Icon = visible ? EyeOff : Eye
  return (
    <div className="relative w-full">
      {input}
      <button
        type="button"
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        className="absolute inset-y-0 right-0 px-3 text-description cursor-pointer"
        // Giữ focus ở ô nhập khi bấm chuột vào nút
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggleVisible}
      >
        <Icon className="size-4" />
      </button>
    </div>
  )
}

export { Input }
