import { useState } from "react";
import { useNavigate } from "react-router";
import logo from "@/assets/IU.png";
import { Block, Button, Input } from "@/components/ui";
import { loginStudent } from "@/services/auth.service";

export default function LoginPage() {
    const navigate = useNavigate()
    const [studentId, setStudentId] = useState("")
    const [password, setPassword] = useState("")
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)

    const login = () => {
        if (loading) return
        if (!studentId.trim() || !password) {
            setError("Vui lòng nhập MSSV và mật khẩu")
            return
        }
        setLoading(true)
        setError("")
        loginStudent(studentId, password)
            // tài khoản khoa vừa tạo / vừa đặt lại mật khẩu: phải đổi mật khẩu tạm trước
            .then(({ user }) => navigate(user.mustChangePassword ? "/change-password" : "/profile", { replace: true }))
            .catch((err: Error) => setError(err.message))
            .finally(() => setLoading(false))
    }

    return (
        <Block center className="relative">
            <img
                src={logo}
                alt=""
                className="absolute inset-0 m-auto size-[min(90vw,90vh)] object-contain opacity-15 pointer-events-none"
            />
            <Block className="w-2xs relative bg-base border border-light rounded-xl">
                <Block center className="pt-5">
                    <h1 className="text-default font-[600] text-heading-lg">Đăng nhập</h1>
                </Block>

                <Block className=" gap-2 p-4">
                    <Block>
                        <p className="text-default font-[500] text-body-md">Mã số sinh viên</p>
                        <Input
                            placeholder="VD: ITITIU00001"
                            type="text"
                            value={studentId}
                            onChangeValue={setStudentId}
                        />
                    </Block>

                    <Block>
                        <p className="text-default font-[500] text-body-md">Mật khẩu</p>
                        <Input
                            placeholder="Mật khẩu"
                            type="password"
                            value={password}
                            onChangeValue={setPassword}
                        />
                    </Block>

                    {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}

                    <Button type="button" onClick={login} className="mt-1 py-2.5">
                        <p className="text-white-default font-[600] text-body-md">
                            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
                        </p>
                    </Button>

                    <Block center>
                        <p className="text-primary font-[500] text-body-md">Quên mật khẩu?</p>
                    </Block>
                </Block>
            </Block>
        </Block>
    );
}
