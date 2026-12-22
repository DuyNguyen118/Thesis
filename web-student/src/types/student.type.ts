/** Hai biểu mẫu sinh viên phải nộp. */
export type FormType = "M02" | "M03"

/** Trạng thái báo cáo của một biểu mẫu, API suy ra từ bản nộp mới nhất. */
export type ReportStatus = "NOT_SUBMITTED" | "SUBMITTED" | "COMPLETED" | "RESUBMIT_REQUIRED"

export interface ReportInfo {
  status: ReportStatus
  note: string | null // lý do giảng viên ghi, nhất là khi yêu cầu nộp lại
  submittedAt: string | null // lúc nộp bản mới nhất (ISO)
}

/** Hồ sơ sinh viên do khoa nhập; trường null là chưa có thông tin. */
export interface StudentProfile {
  id: string
  studentCode: string // MSSV
  fullName: string
  email: string | null
  company: string | null
  term: string | null // đợt thực tập, ví dụ "2026-HK1"
  supervisor: { fullName: string } | null // giảng viên hướng dẫn
  reports: Record<FormType, ReportInfo>
}
