import type { ReportStatus } from "@/types/student.type";

/** Nhãn + màu của từng trạng thái báo cáo. */
const REPORT_STATUS_VIEW: Record<ReportStatus, { label: string; className: string }> = {
    NOT_SUBMITTED: { label: "Chưa nộp báo cáo", className: "bg-grey text-description" },
    SUBMITTED: { label: "Đã nộp báo cáo", className: "bg-light-blue text-primary" },
    COMPLETED: { label: "Hoàn thành báo cáo", className: "bg-success text-success" },
    RESUBMIT_REQUIRED: { label: "Yêu cầu nộp lại báo cáo", className: "bg-error text-error" },
}

/** Nhãn trạng thái báo cáo của một biểu mẫu (M02 / M03). */
export function ReportStatusBadge({ status }: { status: ReportStatus }) {
    const { label, className } = REPORT_STATUS_VIEW[status]
    return (
        <span className={`w-fit px-2 py-0.5 rounded-md font-[500] text-body-md ${className}`}>
            {label}
        </span>
    );
}
