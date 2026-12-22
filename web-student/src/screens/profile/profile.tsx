import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Block, Button } from "@/components/ui";
import { logout } from "@/services/auth.service";
import { getMyProfile } from "@/services/student.service";
import type { StudentProfile } from "@/types/student.type";

export default function ProfilePage() {
    const navigate = useNavigate()
    const [student, setStudent] = useState<StudentProfile | null>(null)
    const [error, setError] = useState("")

    useEffect(() => {
        getMyProfile()
            .then(({ student }) => setStudent(student))
            .catch((err: Error) => setError(err.message))
    }, [])

    const signOut = () => {
        setError("")
        logout()
            .then(() => navigate("/", { replace: true }))
            .catch((err: Error) => setError(err.message))
    }

    if (!student) {
        return (
            <Block center>
                {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}
            </Block>
        )
    }

    const details = [
        { label: "Email", value: student.email },
        { label: "Công ty", value: student.company },
        { label: "Đợt thực tập", value: student.term },
        { label: "Giảng viên hướng dẫn", value: student.supervisor?.fullName },
    ]

    return (
        <Block className="p-4">
            <Block className="w-full bg-base border border-light rounded-xl">
                <Block className="p-6 border-b border-light">
                    <h1 className="text-default font-[600] text-heading-md">{student.fullName}</h1>
                    <p className="text-description font-[500] text-body-lg">{student.studentCode}</p>
                </Block>

                <Block className="gap-4 p-6">
                    <h2 className="text-default font-[600] text-body-lg">Thông tin thực tập</h2>
                    {details.map(({ label, value }) => (
                        <Block row key={label} className="gap-4">
                            <p className="w-40 shrink-0 text-description text-body-md">{label}</p>
                            <p className={`min-w-0 break-words text-body-md ${value ? "text-default font-[500]" : "text-description"}`}>
                                {value || "Chưa có"}
                            </p>
                        </Block>
                    ))}
                </Block>

                <Block className="gap-2 px-6 pb-6">
                    {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}
                    <Button type="button" onClick={() => navigate("/change-password")}>
                        <p className="text-white-default font-[600] text-body-md">Đổi mật khẩu</p>
                    </Button>
                    <Button type="button" onClick={signOut} className="bg-base border border-light">
                        <p className="text-error font-[600] text-body-md">Đăng xuất</p>
                    </Button>
                </Block>
            </Block>
        </Block>
    );
}
