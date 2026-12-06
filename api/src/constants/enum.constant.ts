// Enum lấy thẳng từ Prisma (sinh từ prisma/schema.prisma): mỗi tên vừa là object giá trị vừa là kiểu.
// Không chép tay danh sách giá trị ở nơi khác: đổi enum trong schema thì validator, phân quyền, Swagger tự theo.
export { FormType, ReviewStatus, Role, ScanStatus } from "../../generated/prisma/enums";
