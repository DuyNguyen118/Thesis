import type { FormType } from "@/types/student.type"

/** Các biểu mẫu sinh viên phải nộp, theo thứ tự hiển thị. */
export const FORMS: { formType: FormType; title: string }[] = [
  { formType: "M02", title: "Internship Evaluation" },
  { formType: "M03", title: "Labour Market's Feedback" },
]
