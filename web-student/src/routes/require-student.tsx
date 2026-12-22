import { createContext, useContext, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { Block } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { getCurrentUser } from "@/services/auth.service";
import type { User } from "@/types/user.type";

const CHANGE_PASSWORD_PATH = "/change-password"

interface StudentSession {
    user: User
    setUser: (user: User) => void // cập nhật sau khi đổi mật khẩu (mustChangePassword -> false)
}

const StudentSessionContext = createContext<StudentSession | null>(null)

/** Sinh viên đang đăng nhập; chỉ dùng trong các màn nằm dưới <RequireStudent>. */
export function useStudentSession(): StudentSession {
    const session = useContext(StudentSessionContext)
    if (!session) throw new Error("useStudentSession phải nằm trong <RequireStudent>")
    return session
}

/**
 * Bọc các màn cần đăng nhập: không phải sinh viên đang đăng nhập thì chuyển về trang đăng nhập;
 * còn dùng mật khẩu tạm thì chỉ được vào trang đổi mật khẩu (API chặn mọi thứ khác bằng 403).
 */
export function RequireStudent() {
    const location = useLocation()
    const [user, setUser] = useState<User | null>(null)
    const [denied, setDenied] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
        getCurrentUser()
            .then(({ user }) => (user.role === "STUDENT" ? setUser(user) : setDenied(true)))
            .catch((err: ApiError) => {
                if (err.status === 401) setDenied(true)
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
    if (denied) return <Navigate to="/" replace />
    if (!user) return null
    if (user.mustChangePassword && location.pathname !== CHANGE_PASSWORD_PATH) {
        return <Navigate to={CHANGE_PASSWORD_PATH} replace />
    }
    return (
        <StudentSessionContext.Provider value={{ user, setUser }}>
            <Outlet />
        </StudentSessionContext.Provider>
    )
}
