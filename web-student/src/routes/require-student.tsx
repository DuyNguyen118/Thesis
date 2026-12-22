import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router";
import { Block } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { getCurrentUser } from "@/services/auth.service";

/** Bọc các màn cần đăng nhập: không phải sinh viên đang đăng nhập thì chuyển về trang đăng nhập. */
export function RequireStudent() {
    const [status, setStatus] = useState<"checking" | "allowed" | "denied">("checking")
    const [error, setError] = useState("")

    useEffect(() => {
        getCurrentUser()
            .then(({ user }) => setStatus(user.role === "STUDENT" ? "allowed" : "denied"))
            .catch((err: ApiError) => {
                if (err.status === 401) setStatus("denied")
                else setError(err.message)
            })
    }, [])

    if (error) {
        return (
            <Block center>
                <p className="text-error text-body-md">{error}</p>
            </Block>
        )
    }
    if (status === "checking") return null
    if (status === "denied") return <Navigate to="/" replace />
    return <Outlet />
}
