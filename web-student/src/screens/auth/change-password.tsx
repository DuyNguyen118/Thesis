import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import logo from "@/assets/IU.png";
import { Block, Button, Input } from "@/components/ui";
import { useStudentSession } from "@/routes/require-student";
import { changePassword } from "@/services/auth.service";

// Khớp với kiểm tra của API (api/src/constants/password.constant.ts)
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_BYTES = 72 // bcrypt chỉ dùng 72 byte đầu

/** Lỗi nhập liệu đầu tiên tìm thấy; chuỗi rỗng là hợp lệ. */
function validate(currentPassword: string, newPassword: string, confirmPassword: string): string {
    if (!currentPassword || !newPassword || !confirmPassword) return "Vui lòng nhập đầy đủ các ô"
    if (newPassword.length < PASSWORD_MIN_LENGTH) return `Mật khẩu tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`
    if (new TextEncoder().encode(newPassword).length > PASSWORD_MAX_BYTES) return "Mật khẩu mới quá dài"
    if (newPassword === currentPassword) return "Mật khẩu mới phải khác mật khẩu hiện tại"
    if (newPassword !== confirmPassword) return "Mật khẩu nhập lại không khớp"
    return ""
}

export default function ChangePasswordPage() {
    const navigate = useNavigate()
    const { user, setUser } = useStudentSession()
    const [currentPassword, setCurrentPassword] = useState("")
    const [newPassword, setNewPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)

    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (loading) return
        const message = validate(currentPassword, newPassword, confirmPassword)
        setError(message)
        if (message) return

        setLoading(true)
        changePassword(currentPassword, newPassword)
            .then(({ user }) => {
                setUser(user)
                navigate("/profile", { replace: true })
            })
            .catch((err: Error) => setError(err.message))
            .finally(() => setLoading(false))
    }

    const fields = [
        { label: "Mật khẩu hiện tại", value: currentPassword, onChange: setCurrentPassword },
        { label: "Mật khẩu mới", value: newPassword, onChange: setNewPassword },
        { label: "Nhập lại mật khẩu mới", value: confirmPassword, onChange: setConfirmPassword },
    ]

    return (
        <Block center className="relative">
            <img
                src={logo}
                alt=""
                className="absolute inset-0 m-auto size-[min(90vw,90vh)] object-contain opacity-15 pointer-events-none"
            />
            <Block className="w-xs relative bg-base border border-light rounded-xl">
                <Block center className="gap-1 px-4 pt-5 text-center">
                    <h1 className="text-default font-[600] text-heading-lg">Đổi mật khẩu</h1>
                    <p className="text-description text-body-md">
                        {user.mustChangePassword
                            ? "Bạn đang dùng mật khẩu tạm do khoa cấp. Hãy đặt mật khẩu mới để tiếp tục."
                            : `Mật khẩu tối thiểu ${PASSWORD_MIN_LENGTH} ký tự. Sau khi đổi, các thiết bị khác sẽ bị đăng xuất.`}
                    </p>
                </Block>

                <form onSubmit={submit} className="flex flex-col gap-2 p-4">
                    {fields.map(({ label, value, onChange }) => (
                        <Block key={label}>
                            <p className="text-default font-[500] text-body-md">{label}</p>
                            <Input placeholder={label} type="password" value={value} onChangeValue={onChange} />
                        </Block>
                    ))}

                    {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}

                    <Button type="submit" className="mt-1 py-2.5">
                        <p className="text-white-default font-[600] text-body-md">
                            {loading ? "Đang đổi mật khẩu..." : "Đổi mật khẩu"}
                        </p>
                    </Button>
                    {!user.mustChangePassword && (
                        <Button type="button" onClick={() => navigate("/profile")} className="bg-base border border-tertiary">
                            <p className="text-default font-[600] text-body-md">Hủy</p>
                        </Button>
                    )}
                </form>
            </Block>
        </Block>
    );
}
