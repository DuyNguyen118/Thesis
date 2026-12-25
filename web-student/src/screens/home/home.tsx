import { useEffect, useState } from "react";
import { Block, ReportStatusBadge } from "@/components/ui";
import { FORMS } from "@/constants";
import { getMyProfile } from "@/services/student.service";
import type { StudentProfile } from "@/types/student.type";

export default function Home() {
    const [student, setStudent] = useState<StudentProfile | null>(null)
    const [error, setError] = useState("")

    useEffect(() => {
        getMyProfile()
            .then(({ student }) => setStudent(student))
            .catch((err: Error) => setError(err.message))
    }, [])

    if (!student) {
        return (
            <Block center>
                {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}
            </Block>
        )
    }

    const details = [
        { label: "Công ty", value: student.company },
        { label: "Đợt thực tập", value: student.term },
        { label: "Giảng viên hướng dẫn", value: student.supervisor?.fullName },
    ]

    return (
        <Block className="gap-4 p-4">
            <h1 className="text-default font-[600] text-heading-md">Tổng quan</h1>

            <Block className="w-full bg-base border border-tertiary rounded-xl">
                <Block className="gap-4 p-6 border-b border-tertiary">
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

                <Block className="gap-4 p-6">
                    <h2 className="text-default font-[600] text-body-lg">Trạng thái báo cáo</h2>
                    {FORMS.map(({ formType }) => {
                        const report = student.reports[formType]
                        return (
                            <Block row key={formType} className="gap-4">
                                <p className="w-40 shrink-0 text-description text-body-md">Báo cáo {formType}</p>
                                <Block className="min-w-0 gap-1">
                                    <ReportStatusBadge status={report.status} />
                                    {report.status === "RESUBMIT_REQUIRED" && report.note && (
                                        <p className="break-words text-description text-body-md">Lý do: {report.note}</p>
                                    )}
                                </Block>
                            </Block>
                        )
                    })}
                </Block>
            </Block>
        </Block>
    );
}
