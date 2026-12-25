import * as React from "react"
import { useRef } from "react"
import { Button } from "@/components/ui/button"

interface FilePickerProps {
    accept: string // ví dụ "application/pdf,.pdf"
    onPick: (file: File) => void
    children?: React.ReactNode // nội dung nút
    className?: string
}

/** Nút mở hộp thoại chọn một file (ô input file thật được ẩn đi). */
function FilePicker({ accept, onPick, children, className }: FilePickerProps) {
    const inputRef = useRef<HTMLInputElement>(null)

    const change = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = "" // chọn lại đúng file vừa bỏ vẫn nhận được sự kiện
        if (file) onPick(file)
    }

    return (
        <>
            <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={change} />
            <Button type="button" onClick={() => inputRef.current?.click()} className={className}>
                {children}
            </Button>
        </>
    )
}

export { FilePicker }
