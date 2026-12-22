/** Hồ sơ sinh viên do khoa nhập; trường null là chưa có thông tin. */
export interface StudentProfile {
  id: string
  studentCode: string // MSSV
  fullName: string
  email: string | null
  company: string | null
  term: string | null // đợt thực tập, ví dụ "2026-HK1"
  supervisor: { fullName: string } | null // giảng viên hướng dẫn
}
