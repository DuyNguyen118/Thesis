import { useCallback, useEffect, useState } from "react";
import { Block, SubmitFormCard } from "@/components/ui";
import { FORMS, MAX_UPLOAD_MB } from "@/constants";
import { getMyProfile } from "@/services/student.service";
import { getMySubmissions, isScanning } from "@/services/submission.service";
import type { FormType, StudentProfile } from "@/types/student.type";
import type { Submission } from "@/types/submission.type";

/** Còn bản đang quét thì hỏi lại API mỗi chừng này (mỗi file quét khoảng 10–30 giây). */
const POLL_INTERVAL_MS = 3000

export default function SubmitPage() {
    const [reports, setReports] = useState<StudentProfile["reports"] | null>(null)
    const [submissions, setSubmissions] = useState<Submission[]>([])
    const [error, setError] = useState("")

    const load = useCallback(() => {
        Promise.all([getMyProfile(), getMySubmissions()])
            .then(([{ student }, { submissions }]) => {
                setReports(student.reports)
                setSubmissions(submissions)
                setError("")
            })
            .catch((err: Error) => setError(err.message))
    }, [])

    useEffect(load, [load])

    // API trả mới nhất trước: bản đầu tiên của mỗi biểu mẫu là bản đang dùng
    const latestOf = (formType: FormType) => submissions.find((s) => s.formType === formType)
    const scanning = FORMS.some(({ formType }) => {
        const latest = latestOf(formType)
        return latest !== undefined && isScanning(latest)
    })

    useEffect(() => {
        if (!scanning) return
        const timer = setInterval(load, POLL_INTERVAL_MS)
        return () => clearInterval(timer)
    }, [scanning, load])

    return (
        <Block className="gap-4 p-4">
            <Block className="gap-1">
                <h1 className="text-default font-[600] text-heading-md">Nộp hồ sơ</h1>
                <p className="text-description text-body-md">Tải lên bản scan PDF của từng biểu mẫu (tối đa {MAX_UPLOAD_MB} MB).</p>
            </Block>

            {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}

            {reports && (
                <Block className="gap-4 md:flex-row md:items-start">
                    {/* items-start: mỗi khung cao theo nội dung của nó, không kéo khung bên cạnh cao bằng */}
                    {FORMS.map(({ formType, title }) => (
                        <SubmitFormCard
                            key={formType}
                            formType={formType}
                            title={title}
                            report={reports[formType]}
                            latest={latestOf(formType)}
                            onSubmitted={load}
                        />
                    ))}
                </Block>
            )}
        </Block>
    );
}
