// Trạng thái báo cáo của sinh viên theo từng biểu mẫu: không lưu trong DB, suy ra từ bản nộp mới nhất.
import type { ReviewStatus } from "./enum.constant";

export const ReportStatus = {
  NOT_SUBMITTED: "NOT_SUBMITTED", // chưa có bản nộp nào
  SUBMITTED: "SUBMITTED", // bản mới nhất đang chờ giảng viên duyệt
  COMPLETED: "COMPLETED", // giảng viên đã duyệt bản mới nhất
  RESUBMIT_REQUIRED: "RESUBMIT_REQUIRED", // giảng viên trả lại bản mới nhất: cần nộp bản scan khác
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

/** reviewStatus của bản nộp mới nhất -> trạng thái báo cáo (thêm giá trị vào ReviewStatus thì TypeScript báo thiếu ở đây). */
export const REPORT_STATUS_BY_REVIEW = {
  PENDING: ReportStatus.SUBMITTED,
  APPROVED: ReportStatus.COMPLETED,
  REJECTED: ReportStatus.RESUBMIT_REQUIRED,
} as const satisfies Record<ReviewStatus, ReportStatus>;
