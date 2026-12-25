import { useState } from "react"
import { CircleCheck, FileText, LoaderCircle, X } from "lucide-react"
import { Block } from "@/components/ui/block"
import { Button } from "@/components/ui/button"
import { FilePicker } from "@/components/ui/file-picker"
import { ReportStatusBadge } from "@/components/ui/report-status-badge"
import { MAX_UPLOAD_MB } from "@/constants"
import { formatDateTime, formatFileSize } from "@/lib/utils"
import { isScanning, uploadSubmission } from "@/services/submission.service"
import type { FormType, ReportInfo } from "@/types/student.type"
import type { Submission } from "@/types/submission.type"

/** Lỗi của file vừa chọn; chuỗi rỗng là hợp lệ. */
function validatePdf(file: File): string {
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return "Chỉ nhận file PDF"
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `File quá lớn (tối đa ${MAX_UPLOAD_MB} MB)`
    return ""
}

interface SubmitFormCardProps {
    formType: FormType
    title: string // tên đầy đủ của biểu mẫu
    report: ReportInfo
    latest?: Submission // bản nộp mới nhất của biểu mẫu này
    onSubmitted: () => void // nộp thành công: trang tải lại dữ liệu
}

/** Dòng tình trạng của bản nộp mới nhất: đang quét / quét lỗi / quét xong / đã duyệt. */
function ScanState({ report, latest }: { report: ReportInfo; latest: Submission }) {
    if (report.status === "COMPLETED") {
        return (
            <Block row className="items-center gap-2 text-success">
                <CircleCheck className="size-4 shrink-0" />
                <p className="text-body-md">
                    Giảng viên đã duyệt{latest.reviewedAt && ` lúc ${formatDateTime(latest.reviewedAt)}`}
                </p>
            </Block>
        )
    }
    if (isScanning(latest)) {
        return (
            <Block row className="items-center gap-2 text-primary">
                <LoaderCircle className="size-4 shrink-0 animate-spin" />
                <p className="text-body-md">Đang quét…</p>
            </Block>
        )
    }
    if (latest.scanStatus === "FAILED") {
        return <p className="text-error text-body-md">{latest.scanError ?? "Quét thất bại, vui lòng nộp lại"}</p>
    }
    if (report.status === "SUBMITTED") {
        return (
            <Block row className="items-center gap-2 text-success">
                <CircleCheck className="size-4 shrink-0" />
                <p className="text-body-md">Đã quét xong, đang chờ giảng viên duyệt</p>
            </Block>
        )
    }
    return null
}

/** Khung nộp bản scan của một biểu mẫu: trạng thái, bản đã nộp, chọn file và nộp. */
function SubmitFormCard({ formType, title, report, latest, onSubmitted }: SubmitFormCardProps) {
    const [file, setFile] = useState<File | null>(null)
    const [uploading, setUploading] = useState(false)
    const [error, setError] = useState("")

    const pick = (picked: File) => {
        const message = validatePdf(picked)
        setError(message)
        setFile(message ? null : picked)
    }

    const submit = () => {
        if (!file || uploading) return
        setUploading(true)
        setError("")
        uploadSubmission(formType, file)
            .then(() => {
                setFile(null)
                onSubmitted()
            })
            .catch((err: Error) => setError(err.message))
            .finally(() => setUploading(false))
    }

    // đã duyệt thì khóa; đang quét thì chờ quét xong mới cho nộp bản khác
    const canUpload = report.status !== "COMPLETED" && !(latest && isScanning(latest))
    const waitingReview = report.status === "SUBMITTED" && latest?.scanStatus === "DONE"

    return (
        <Block className="flex-1 min-w-0 bg-base border border-tertiary rounded-xl">
            <Block className="gap-1 p-4 border-b border-tertiary">
                <Block row className="items-center justify-between gap-2">
                    <h2 className="text-default font-[600] text-heading-sm">{formType}</h2>
                    <ReportStatusBadge status={report.status} />
                </Block>
                <p className="text-description text-body-md">{title}</p>
            </Block>

            <Block className="gap-3 p-4">
                {report.status === "RESUBMIT_REQUIRED" && report.note && (
                    <p className="px-3 py-2 rounded-md bg-error text-error text-body-md break-words">
                        Lý do: {report.note}
                    </p>
                )}

                {latest && (
                    <Block className="gap-1">
                        <Block row className="items-center gap-2">
                            <FileText className="size-4 shrink-0 text-description" />
                            <p className="min-w-0 truncate text-default font-[500] text-body-md">{latest.originalName}</p>
                        </Block>
                        <p className="text-description text-body-sm">Nộp lúc {formatDateTime(latest.createdAt)}</p>
                        <ScanState report={report} latest={latest} />
                    </Block>
                )}

                {canUpload && file && (
                    <Block className="gap-2">
                        <Block row className="items-center gap-2 px-3 py-2 rounded-md border border-light">
                            <FileText className="size-4 shrink-0 text-primary" />
                            <p className="min-w-0 flex-1 truncate text-default text-body-md">{file.name}</p>
                            <p className="shrink-0 text-description text-body-sm">{formatFileSize(file.size)}</p>
                            <button
                                type="button"
                                aria-label="Bỏ chọn file"
                                onClick={() => setFile(null)}
                                className="shrink-0 text-description cursor-pointer"
                            >
                                <X className="size-4" />
                            </button>
                        </Block>
                        <Button type="button" onClick={submit} className="py-2.5">
                            <p className="text-white-default font-[600] text-body-md">
                                {uploading ? "Đang tải lên..." : `Nộp ${formType}`}
                            </p>
                        </Button>
                    </Block>
                )}

                {canUpload && !file && (
                    <FilePicker
                        accept="application/pdf,.pdf"
                        onPick={pick}
                        className={waitingReview ? "bg-base border border-tertiary" : "py-2.5"}
                    >
                        <p className={`font-[600] text-body-md ${waitingReview ? "text-default" : "text-white-default"}`}>
                            {waitingReview ? "Nộp bản khác" : "Chọn file PDF"}
                        </p>
                    </FilePicker>
                )}

                {error && <p role="alert" className="text-error font-[500] text-body-md">{error}</p>}
            </Block>
        </Block>
    )
}

export { SubmitFormCard }
