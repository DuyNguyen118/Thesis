import { apiGet, apiPostForm } from "@/lib/api"
import type { FormType } from "@/types/student.type"
import type { Submission } from "@/types/submission.type"

/** Các bản nộp của sinh viên đang đăng nhập, mới nhất trước. */
export function getMySubmissions() {
  return apiGet<{ submissions: Submission[] }>("/submissions")
}

/** Nộp bản scan PDF của một biểu mẫu; API đưa vào hàng đợi quét (scanStatus = QUEUED). */
export function uploadSubmission(formType: FormType, file: File) {
  const form = new FormData()
  form.append("formType", formType)
  form.append("file", file)
  return apiPostForm<{ submission: Submission }>("/submissions", form)
}

/** Bản nộp còn đang chờ quét / đang quét. */
export function isScanning(submission: Submission) {
  return submission.scanStatus === "QUEUED" || submission.scanStatus === "SCANNING"
}
