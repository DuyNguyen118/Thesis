// Tài liệu OpenAPI 3.1 cho backend; Swagger UI ở /api/docs, JSON thô ở /api/docs.json.
// Body request lấy từ chính schema zod trong validators/ để tài liệu không lệch với kiểm tra thật.
// Khi thêm / đổi route: sửa `paths` bên dưới.
import { z } from "zod";
import { config } from "@/config";
import {
  AUTH_LOCK_WINDOW_MS,
  AUTH_MAX_FAILED_ATTEMPTS,
  FormType,
  MAX_STUDENTS_PER_REQUEST,
  PASSWORD_LENGTH,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  ReportStatus,
  ReviewStatus,
  Role,
  ScanStatus,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_MS,
} from "@/constants";
import { M02_QUESTIONS, M03_QUESTIONS } from "@/services/answers.mapping";
import { changePasswordSchema, lecturerLoginSchema, studentLoginSchema } from "@/validators/auth.validator";
import { createStudentsSchema } from "@/validators/student.validator";
import { reviewSchema } from "@/validators/submission.validator";

function jsonSchema(schema: z.ZodType) {
  // io "input": mô tả dữ liệu client gửi lên (trước chuẩn hóa), và không lỗi nếu schema có .transform()
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, { io: "input" }) as Record<string, unknown>;
  return rest;
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const uuid = (extra: object = {}) => ({ type: "string", format: "uuid", ...extra });
const nullable = (type: string, extra: object = {}) => ({ type: [type, "null"], ...extra });
const json = (schema: object, description: string) => ({ description, content: { "application/json": { schema } } });
const error = (description: string) => json(ref("Error"), description);

/** Schema của 1 dòng câu trả lời: cột q1, q2, ... lấy tiêu đề từ answers.mapping.ts. */
function answersSchema(
  description: string,
  questions: readonly { column: string; title: string }[],
  type: "string" | "integer",
) {
  const properties: Record<string, object> = { submissionId: uuid() };
  for (const q of questions) properties[q.column] = nullable(type, { description: q.title });
  properties.updatedAt = { type: "string", format: "date-time" };
  return { type: "object", description, properties };
}

const unauthorized = error("Chưa đăng nhập / phiên hết hạn / phiên cũ đã bị thu hồi (mật khẩu đã đổi)");
const tempPasswordForbidden = error("Còn dùng mật khẩu tạm: phải đổi mật khẩu trước (hoặc vai trò không được phép)");
const LOCK_MINUTES = AUTH_LOCK_WINDOW_MS / 60_000;
const tooManyAttempts = {
  ...error(`Sai ${AUTH_MAX_FAILED_ATTEMPTS} lần -> khóa ${LOCK_MINUTES} phút`),
  headers: { "Retry-After": { schema: { type: "integer" }, description: "Số giây còn bị khóa" } },
};
const setCookie = {
  "Set-Cookie": { schema: { type: "string" }, description: `${SESSION_COOKIE_NAME}=<JWT>; HttpOnly; SameSite=Lax` },
};
const idParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string", format: "uuid" },
  description: "ID bản nộp (UUID; sai định dạng -> 404)",
};

const schemas = {
  Error: {
    type: "object",
    required: ["error"],
    properties: {
      error: { type: "string", examples: ["Không tìm thấy"] },
      details: {
        type: "array",
        description: "Chỉ có khi body sai định dạng: trường nào sai",
        items: {
          type: "object",
          properties: {
            path: { type: "string", examples: ["students.3.email"] },
            message: { type: "string" },
          },
        },
      },
    },
  },
  Role: { type: "string", enum: Object.values(Role) },
  FormType: { type: "string", enum: Object.values(FormType) },
  ScanStatus: { type: "string", enum: Object.values(ScanStatus) },
  ReviewStatus: { type: "string", enum: Object.values(ReviewStatus) },
  ReportStatus: {
    type: "string",
    enum: Object.values(ReportStatus),
    description:
      "Suy ra từ bản nộp mới nhất của biểu mẫu: không có bản nộp -> NOT_SUBMITTED; reviewStatus PENDING -> SUBMITTED, " +
      "APPROVED -> COMPLETED, REJECTED -> RESUBMIT_REQUIRED.",
  },
  ReportInfo: {
    type: "object",
    required: ["status", "note", "submittedAt"],
    properties: {
      status: ref("ReportStatus"),
      note: nullable("string", { description: "Lý do giảng viên ghi khi duyệt / yêu cầu nộp lại" }),
      submittedAt: nullable("string", { format: "date-time", description: "Lúc nộp bản mới nhất" }),
    },
  },
  User: {
    type: "object",
    description: "Người dùng đang đăng nhập (đọc từ DB mỗi request).",
    required: ["id", "email", "fullName", "role", "mustChangePassword"],
    properties: {
      id: uuid(),
      email: { type: "string", format: "email" },
      fullName: { type: "string" },
      role: ref("Role"),
      mustChangePassword: {
        type: "boolean",
        description: "true = đang dùng mật khẩu tạm; mọi API trừ /auth/me, /auth/change-password, /auth/logout trả 403",
      },
    },
  },
  StudentBrief: {
    type: "object",
    properties: { id: uuid(), studentCode: { type: "string" }, fullName: { type: "string" } },
  },
  Student: {
    type: "object",
    properties: {
      id: uuid(),
      studentCode: { type: "string", description: "MSSV" },
      fullName: { type: "string" },
      email: nullable("string"),
      company: nullable("string"),
      term: nullable("string", { examples: ["2026-HK1"] }),
      userId: nullable("string", { format: "uuid" }),
      supervisorId: nullable("string", { format: "uuid", description: "Giảng viên hướng dẫn (users.id)" }),
      createdAt: { type: "string", format: "date-time" },
    },
  },
  StudentProfile: {
    type: "object",
    required: ["id", "studentCode", "fullName", "email", "company", "term", "supervisor", "reports"],
    properties: {
      id: uuid({ description: "students.id" }),
      studentCode: { type: "string", description: "MSSV" },
      fullName: { type: "string" },
      email: nullable("string"),
      company: nullable("string"),
      term: nullable("string", { examples: ["2026-HK1"] }),
      supervisor: {
        type: ["object", "null"],
        description: "Giảng viên hướng dẫn; null nếu chưa phân công",
        properties: { fullName: { type: "string" } },
      },
      reports: {
        type: "object",
        description: "Trạng thái báo cáo theo từng biểu mẫu",
        required: Object.values(FormType),
        properties: Object.fromEntries(Object.values(FormType).map((form) => [form, ref("ReportInfo")])),
      },
    },
  },
  StudentCredentials: {
    type: "object",
    description: "Tài khoản + mật khẩu tạm khoa phát cho sinh viên (tạo mới / đặt lại mật khẩu).",
    required: ["id", "studentCode", "fullName", "email", "userId", "password"],
    properties: {
      id: uuid({ description: "students.id" }),
      studentCode: { type: "string" },
      fullName: { type: "string" },
      email: { type: "string", format: "email", description: "Email đăng nhập" },
      userId: uuid({ description: "users.id (role STUDENT)" }),
      password: {
        type: "string",
        description: `Mật khẩu tạm ${PASSWORD_LENGTH} ký tự; chỉ trả về một lần, DB chỉ lưu hash`,
      },
    },
  },
  Submission: {
    type: "object",
    description: "Một lần upload; bản mới nhất của (sinh viên, biểu mẫu) là bản đang dùng.",
    properties: {
      id: uuid(),
      studentId: uuid(),
      formType: ref("FormType"),
      uploadedById: uuid(),
      originalName: { type: "string" },
      scanStatus: ref("ScanStatus"),
      scanError: nullable("string", { description: "Câu báo lỗi cho người dùng khi scanStatus = FAILED" }),
      detectedForm: nullable("string"),
      needsReview: { type: "boolean" },
      toReview: { type: "integer", description: "Số câu cần giảng viên xem lại" },
      scanSeconds: nullable("number"),
      scannedAt: nullable("string", { format: "date-time" }),
      reviewStatus: ref("ReviewStatus"),
      reviewedById: nullable("string", { format: "uuid" }),
      reviewedAt: nullable("string", { format: "date-time" }),
      reviewNote: nullable("string"),
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
    },
  },
  SubmissionListItem: {
    allOf: [ref("Submission"), { type: "object", properties: { student: ref("StudentBrief") } }],
    description: "Không kèm `result` cho nhẹ.",
  },
  SubmissionDetail: {
    allOf: [
      ref("Submission"),
      {
        type: "object",
        properties: {
          result: { type: ["object", "null"], description: "Nguyên result.json của scanner/pipeline/extract.py" },
          student: ref("Student"),
        },
      },
    ],
  },
  M02Answers: answersSchema(
    "Bảng m02_answers: 1 dòng / bản nộp M02, giá trị = nhãn chữ của lựa chọn được đánh dấu (null = máy không đọc được).",
    M02_QUESTIONS,
    "string",
  ),
  M03Answers: answersSchema(
    "Bảng m03_answers: 1 dòng / bản nộp M03, giá trị = điểm 1..5 (null = máy không đọc được).",
    M03_QUESTIONS,
    "integer",
  ),
};

/** 2 route đăng nhập (sinh viên / giảng viên) chỉ khác trường tài khoản. */
function loginPath(summary: string, accountLabel: string, schema: z.ZodType, example: object) {
  return {
    post: {
      tags: ["Đăng nhập"],
      summary: `${summary}, nhận cookie phiên (${SESSION_MAX_AGE_MS / 3_600_000} giờ)`,
      description:
        `Đặt cookie httpOnly \`${SESSION_COOKIE_NAME}\`. Đăng nhập ngay trong Swagger UI là các request sau tự gửi cookie. ` +
        "`user.mustChangePassword = true` (tài khoản khoa vừa tạo / vừa đặt lại mật khẩu): giao diện phải chuyển ngay " +
        `sang đổi mật khẩu, mọi API khác trả 403. Sai ${AUTH_MAX_FAILED_ATTEMPTS} lần (theo IP + ${accountLabel}) -> khóa ${LOCK_MINUTES} phút.`,
      security: [],
      requestBody: {
        required: true,
        content: { "application/json": { schema: jsonSchema(schema), example } },
      },
      responses: {
        200: {
          ...json({ type: "object", properties: { user: ref("User") } }, "Đăng nhập thành công"),
          headers: setCookie,
        },
        400: error(`Thiếu ${accountLabel} / mật khẩu hoặc sai định dạng`),
        401: error(`Sai ${accountLabel} hoặc mật khẩu`),
        429: tooManyAttempts,
      },
    },
  };
}

const paths = {
  "/health": {
    get: {
      tags: ["Hệ thống"],
      summary: "Kiểm tra server + kết nối database",
      security: [],
      responses: {
        200: json(
          { type: "object", properties: { ok: { type: "boolean" }, db: { type: "string", enum: ["up"] } } },
          "Server và database hoạt động",
        ),
        503: json(
          { type: "object", properties: { ok: { type: "boolean" }, db: { type: "string", enum: ["down"] } } },
          "Không kết nối được database",
        ),
      },
    },
  },
  "/auth/login/student": loginPath("Web sinh viên: đăng nhập bằng MSSV", "MSSV", studentLoginSchema, {
    studentId: "ITITIU00001",
    password: "Thesis@123",
  }),
  "/auth/login/lecturer": loginPath("Web giảng viên (và khoa): đăng nhập bằng email", "email", lecturerLoginSchema, {
    email: "lecturer@test.local",
    password: "Thesis@123",
  }),
  "/auth/logout": {
    post: {
      tags: ["Đăng nhập"],
      summary: "Đăng xuất (xóa cookie)",
      security: [],
      responses: { 204: { description: "Đã xóa cookie" } },
    },
  },
  "/auth/change-password": {
    post: {
      tags: ["Đăng nhập"],
      summary: "Đổi mật khẩu của chính mình (cả khi còn mật khẩu tạm)",
      description:
        "Thành công: bỏ cờ mustChangePassword, **mọi phiên cũ trên mọi máy hết hiệu lực**, cookie phiên mới được cấp lại. " +
        `Mật khẩu mới từ ${PASSWORD_MIN_LENGTH} ký tự, tối đa ${PASSWORD_MAX_BYTES} byte, khác mật khẩu cũ. ` +
        `Sai ${AUTH_MAX_FAILED_ATTEMPTS} lần -> khóa ${LOCK_MINUTES} phút.`,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: jsonSchema(changePasswordSchema),
            example: { currentPassword: "<mật khẩu hiện tại>", newPassword: "<mật khẩu mới, ≥ 8 ký tự>" },
          },
        },
      },
      responses: {
        200: {
          ...json({ type: "object", properties: { user: ref("User") } }, "Đã đổi, cookie mới"),
          headers: setCookie,
        },
        400: error("Mật khẩu mới sai độ dài / trùng mật khẩu cũ / mật khẩu hiện tại không đúng"),
        401: unauthorized,
        429: tooManyAttempts,
      },
    },
  },
  "/auth/me": {
    get: {
      tags: ["Đăng nhập"],
      summary: "Người dùng hiện tại",
      responses: { 200: json({ type: "object", properties: { user: ref("User") } }, "OK"), 401: unauthorized },
    },
  },
  "/students": {
    post: {
      tags: ["Sinh viên"],
      summary: "Khoa nhập danh sách sinh viên → tạo tài khoản với mật khẩu ngẫu nhiên",
      description:
        `Chỉ STAFF, tối đa ${MAX_STUDENTS_PER_REQUEST} sinh viên / lần. Tài khoản mới có mustChangePassword = true. ` +
        "MSSV chuyển thành chữ hoa, email chữ thường. Cả lô trong 1 transaction: " +
        "trùng trong danh sách (400), MSSV / email đã có (409) hoặc supervisorId không phải giảng viên (400) " +
        "thì không tạo ai. Body sai định dạng: `details` chỉ ra dòng / trường sai. " +
        "Mật khẩu tạm chỉ có trong response này (`Cache-Control: no-store`).",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: jsonSchema(createStudentsSchema),
            example: {
              students: [
                { studentCode: "ITITIU00002", fullName: "Nguyễn Văn A", email: "a@test.local", term: "2026-HK1" },
              ],
            },
          },
        },
      },
      responses: {
        201: json(
          { type: "object", properties: { students: { type: "array", items: ref("StudentCredentials") } } },
          "Đã tạo, kèm mật khẩu tạm",
        ),
        400: error("Body sai định dạng / trùng trong danh sách / supervisorId không hợp lệ"),
        401: unauthorized,
        403: tempPasswordForbidden,
        409: error("MSSV hoặc email đã tồn tại"),
      },
    },
  },
  "/students/me": {
    get: {
      tags: ["Sinh viên"],
      summary: "Sinh viên xem hồ sơ của mình",
      description: "Chỉ STUDENT.",
      responses: {
        200: json({ type: "object", properties: { student: ref("StudentProfile") } }, "OK"),
        401: unauthorized,
        403: tempPasswordForbidden,
        404: error("Tài khoản chưa gắn với hồ sơ sinh viên"),
      },
    },
  },
  "/students/{id}/reset-password": {
    post: {
      tags: ["Sinh viên"],
      summary: "Khoa đặt lại mật khẩu cho sinh viên → mật khẩu tạm mới",
      description:
        "Chỉ STAFF. Mật khẩu cũ và **mọi phiên sinh viên đang đăng nhập** hết hiệu lực ngay; tài khoản bật lại " +
        "mustChangePassword nên sinh viên phải đổi ở lần đăng nhập sau. " +
        "Mật khẩu tạm chỉ có trong response này (`Cache-Control: no-store`).",
      parameters: [{ ...idParam, description: "ID sinh viên (students.id, UUID; sai định dạng -> 404)" }],
      responses: {
        200: json({ type: "object", properties: { student: ref("StudentCredentials") } }, "Đã đặt lại, kèm mật khẩu tạm"),
        400: error("Sinh viên chưa có tài khoản đăng nhập"),
        401: unauthorized,
        403: tempPasswordForbidden,
        404: error("Không tìm thấy sinh viên"),
      },
    },
  },
  "/submissions": {
    post: {
      tags: ["Bản nộp"],
      summary: "Upload bản scan M02/M03 (PDF) → vào hàng đợi quét",
      description:
        `Vai trò được upload: \`UPLOAD_ROLES\` (hiện tại: ${config.uploadRoles.join(", ")}). ` +
        `Sinh viên chỉ nộp cho hồ sơ của mình. PDF ≤ ${config.maxUploadMb} MB, nội dung phải bắt đầu bằng %PDF. ` +
        "Bản mới nhất của biểu mẫu đã được duyệt (APPROVED) hoặc chưa quét xong (QUEUED / SCANNING) thì không nộp được (409).",
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["file", "formType"],
              properties: {
                file: { type: "string", format: "binary", description: "File PDF" },
                formType: ref("FormType"),
                studentId: uuid({ description: "Chỉ khi khoa upload hộ (UPLOAD_ROLES có STAFF)" }),
              },
            },
          },
        },
      },
      responses: {
        201: json({ type: "object", properties: { submission: ref("Submission") } }, "Đã nhận, scanStatus = QUEUED"),
        400: error("Thiếu file / không phải PDF / formType sai"),
        401: unauthorized,
        403: error("Còn mật khẩu tạm / vai trò không được upload / không có quyền với sinh viên này"),
        409: error("Biểu mẫu này đã được giảng viên duyệt / bản nộp trước chưa quét xong"),
        413: error(`File quá ${config.maxUploadMb} MB`),
      },
    },
    get: {
      tags: ["Bản nộp"],
      summary: "Danh sách bản nộp được xem",
      description: "Sinh viên: bài của mình; giảng viên: sinh viên mình hướng dẫn; khoa: tất cả. Mới nhất trước.",
      responses: {
        200: json(
          { type: "object", properties: { submissions: { type: "array", items: ref("SubmissionListItem") } } },
          "OK",
        ),
        401: unauthorized,
      },
    },
  },
  "/submissions/queue": {
    get: {
      tags: ["Bản nộp"],
      summary: "Trạng thái hàng đợi quét (1 file / lần)",
      responses: {
        200: json(
          { type: "object", properties: { running: { type: "boolean" }, waiting: { type: "integer" } } },
          "OK",
        ),
        401: unauthorized,
      },
    },
  },
  "/submissions/{id}": {
    get: {
      tags: ["Bản nộp"],
      summary: "Chi tiết bản nộp + câu trả lời + result",
      parameters: [idParam],
      responses: {
        200: json(
          {
            type: "object",
            properties: {
              submission: ref("SubmissionDetail"),
              answers: {
                oneOf: [ref("M02Answers"), ref("M03Answers"), { type: "null" }],
                description: "Theo formType của bản nộp; null khi chưa quét xong",
              },
            },
          },
          "OK",
        ),
        401: unauthorized,
        404: error("Không có hoặc không được xem (không phân biệt để không lộ bản nộp tồn tại)"),
      },
    },
  },
  "/submissions/{id}/review": {
    patch: {
      tags: ["Bản nộp"],
      summary: "Giảng viên duyệt / yêu cầu nộp lại bản nộp",
      description:
        "Chỉ LECTURER, với sinh viên mình hướng dẫn. APPROVED -> sinh viên thấy \"Hoàn thành báo cáo\"; " +
        "REJECTED (bắt buộc `note`, ví dụ bản scan mờ / quét ra quá ít thông tin) -> \"Yêu cầu nộp lại báo cáo\". " +
        "Chỉ duyệt được bản mới nhất của (sinh viên, biểu mẫu), sau khi quét xong; bản quét lỗi chỉ có thể REJECTED. " +
        "Sinh viên nộp bản mới thì trạng thái tự về \"Đã nộp báo cáo\".",
      parameters: [idParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: jsonSchema(reviewSchema),
            examples: {
              approve: { value: { status: ReviewStatus.APPROVED } },
              reject: { value: { status: ReviewStatus.REJECTED, note: "Bản scan bị mờ, chụp lại rõ hơn" } },
            },
          },
        },
      },
      responses: {
        200: json({ type: "object", properties: { submission: ref("Submission") } }, "Đã lưu kết quả duyệt"),
        400: error("Body sai / REJECTED thiếu note / chưa quét xong / duyệt bản quét lỗi"),
        401: unauthorized,
        403: tempPasswordForbidden,
        404: error("Không có hoặc không được xem"),
        409: error("Sinh viên đã nộp bản mới hơn"),
      },
    },
  },
  "/submissions/{id}/files/{folder}/{name}": {
    get: {
      tags: ["Bản nộp"],
      summary: "Ảnh trang hoặc ảnh cắt con dấu / chữ ký",
      parameters: [
        idParam,
        { name: "folder", in: "path", required: true, schema: { type: "string", enum: ["pages", "crops"] } },
        {
          name: "name",
          in: "path",
          required: true,
          schema: { type: "string" },
          examples: {
            page: { value: "p1.jpg" },
            seal: { value: "company_seal.png" },
            signature: { value: "evaluator_signature.png" },
          },
        },
      ],
      responses: {
        200: {
          description: "Ảnh",
          content: { "image/jpeg": { schema: { type: "string", format: "binary" } }, "image/png": {} },
        },
        400: error("Đường dẫn không hợp lệ (chỉ .jpg/.png trong thư mục kết quả)"),
        401: unauthorized,
        404: error("Không có bản nộp / không có file"),
      },
    },
  },
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "API số hóa biểu mẫu thực tập M02 / M03",
    version: "1.0.0",
    description:
      "Sinh viên upload bản scan M02/M03 → máy quét (scanner/pipeline/extract.py) → giảng viên hướng dẫn xem, sửa, duyệt.\n\n" +
      "Mọi lỗi trả về `{ error, details? }`. Tài khoản mẫu (`npm run db:seed`): `student@test.local`, `lecturer@test.local`, " +
      "`staff@test.local`, mật khẩu `Thesis@123`.",
  },
  servers: [{ url: "/api" }],
  tags: [
    { name: "Hệ thống" },
    { name: "Đăng nhập" },
    { name: "Sinh viên", description: "Không có đăng ký tự do: khoa tạo tài khoản sinh viên" },
    { name: "Bản nộp", description: "Phạm vi xem do services/access.service.ts quyết định" },
  ],
  security: [{ cookieAuth: [] }],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: SESSION_COOKIE_NAME, description: "Đặt bởi POST /auth/login/*" },
    },
    schemas,
  },
  paths,
};
