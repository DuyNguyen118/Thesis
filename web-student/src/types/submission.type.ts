import type { FormType } from "@/types/student.type"

export type ScanStatus = "QUEUED" | "SCANNING" | "DONE" | "FAILED"
export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED"

/** Một lần nộp bản scan; bản mới nhất của mỗi biểu mẫu là bản đang dùng. */
export interface Submission {
  id: string
  formType: FormType
  originalName: string // tên file sinh viên đã chọn
  scanStatus: ScanStatus
  scanError: string | null // câu báo lỗi khi scanStatus = FAILED
  reviewStatus: ReviewStatus
  reviewNote: string | null
  reviewedAt: string | null // ISO
  createdAt: string // ISO, lúc nộp
}
