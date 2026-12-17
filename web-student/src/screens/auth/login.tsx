import { useState } from "react";
import { useNavigate } from "react-router";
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
            .then(() => navigate("/home", { replace: true }))
            .catch((err: Error) => setError(err.message))
            .finally(() => setLoading(false))
    }

    return (
        <Block center className="w-3xs">
            <Input
                placeholder="MSSV"
                type="text"
                value={studentId}
                onChangeValue={setStudentId}
                className="mt-3"
            />
            <Input
                placeholder="Mật khẩu"
                type="password"
                value={password}
                onChangeValue={setPassword}
                className="mt-3"
            />
            {error && <p className="mt-3 w-full text-error text-body-sm">{error}</p>}
            <Block className="mt-3 w-full">
                <Button type="button" onClick={login}>
                    <p className="text-default font-[600] text-body-md">
                        {loading ? "Đang đăng nhập..." : "Đăng nhập"}
                    </p>
                </Button>
            </Block>
        </Block>
    );
}
