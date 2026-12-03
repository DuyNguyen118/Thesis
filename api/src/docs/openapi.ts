// Tài liệu OpenAPI 3.1 cho backend; Swagger UI ở /api/docs, JSON thô ở /api/docs.json.
// Body request lấy từ chính schema zod trong validators/ để tài liệu không lệch với kiểm tra thật.
// Khi thêm / đổi route: sửa `paths` bên dưới.
import { z } from "zod";
import { config } from "../config";
import { loginSchema } from "../validators/auth.validator";
import { uploadSchema } from "../validators/submission.validator";

function jsonSchema(schema: z.ZodType) {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const nullable = (type: string, extra: object = {}) => ({ type: [type, "null"], ...extra });
const json = (schema: object, description: string) => ({ description, content: { "application/json": { schema } } });
const error = (description: string) => json(ref("Error"), description);

const unauthorized = error("Chưa đăng nhập / phiên hết hạn");
const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "ID bản nộp" };

const schemas = {
  Error: {
    type: "object",
    required: ["error"],
    properties: { error: { type: "string", examples: ["Không tìm thấy"] } },
  },
  Role: { type: "string", enum: ["STUDENT", "LECTURER", "STAFF"] },
  FormType: { type: "string", enum: uploadSchema.shape.formType.options },
  ScanStatus: { type: "string", enum: ["QUEUED", "SCANNING", "DONE", "FAILED"] },
  ReviewStatus: { type: "string", enum: ["PENDING", "APPROVED", "REJECTED"] },
  User: {
    type: "object",
    description: "Người dùng của phiên đăng nhập (nội dung JWT).",
    required: ["id", "email", "fullName", "role"],
    properties: {
      id: { type: "integer" },
      email: { type: "string", format: "email" },
      fullName: { type: "string" },
      role: ref("Role"),
    },
  },
  StudentBrief: {
    type: "object",
    properties: { id: { type: "integer" }, studentCode: { type: "string" }, fullName: { type: "string" } },
  },
  Student: {
    type: "object",
    properties: {
      id: { type: "integer" },
      studentCode: { type: "string", description: "MSSV" },
      fullName: { type: "string" },
      email: nullable("string"),
      company: nullable("string"),
      term: nullable("string", { examples: ["2026-HK1"] }),
      userId: nullable("integer"),
      supervisorId: nullable("integer", { description: "Giảng viên hướng dẫn (users.id)" }),
      createdAt: { type: "string", format: "date-time" },
    },
  },
  Submission: {
    type: "object",
    description: "Một lần upload; bản mới nhất của (sinh viên, biểu mẫu) là bản đang dùng.",
    properties: {
      id: { type: "integer" },
      studentId: { type: "integer" },
      formType: ref("FormType"),
      uploadedById: { type: "integer" },
      originalName: { type: "string" },
      pdfPath: { type: "string", description: "Tương đối so với STORAGE_DIR" },
      outDir: { type: "string" },
      scanStatus: ref("ScanStatus"),
      scanError: nullable("string"),
      detectedForm: nullable("string"),
      needsReview: { type: "boolean" },
      toReview: { type: "integer", description: "Số câu cần giảng viên xem lại" },
      scanSeconds: nullable("number"),
      scannedAt: nullable("string", { format: "date-time" }),
      reviewStatus: ref("ReviewStatus"),
      reviewedById: nullable("integer"),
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
          result: { type: ["object", "null"], description: "Nguyên result.json của scanner/extract.py" },
          student: ref("Student"),
        },
      },
    ],
  },
  Answer: {
    type: "object",
    description: "Một câu chọn 1 (q1..q12, overall) hoặc một hàng bảng (q13.attendance, skills.s3...).",
    properties: {
      id: { type: "integer" },
      submissionId: { type: "integer" },
      questionId: { type: "string", examples: ["q4", "q13.attendance", "skills.s3"] },
      questionTitle: { type: "string" },
      machineValue: nullable("string", { description: "Máy đọc được (null = không thấy dấu / nhiều dấu)" }),
      machineIndex: nullable("integer", { description: "1-based: hạng lựa chọn (M02) hoặc điểm cột (bảng)" }),
      value: nullable("string", { description: "Giá trị đang dùng (máy hoặc giảng viên đã sửa)" }),
      valueIndex: nullable("integer"),
      needsReview: { type: "boolean" },
      flags: { type: "array", items: {}, description: "Cờ của câu (no_answer, unsure_box, blurry_page...)" },
      page: nullable("integer"),
      corrected: { type: "boolean" },
    },
  },
};

const paths = {
  "/health": {
    get: {
      tags: ["Hệ thống"],
      summary: "Kiểm tra server + kết nối database",
      security: [],
      responses: {
        200: json(
          {
            type: "object",
            properties: {
              ok: { type: "boolean" },
              db: { type: "string" },
              dbUser: { type: "string" },
              users: { type: "integer" },
            },
          },
          "Server và database hoạt động",
        ),
      },
    },
  },
  "/auth/login": {
    post: {
      tags: ["Đăng nhập"],
      summary: "Đăng nhập, nhận cookie phiên (8 giờ)",
      description: `Đặt cookie httpOnly \`${config.cookieName}\`. Đăng nhập ngay trong Swagger UI là các request sau tự gửi cookie.`,
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: jsonSchema(loginSchema),
            example: { email: "student@test.local", password: "Thesis@123" },
          },
        },
      },
      responses: {
        200: {
          ...json({ type: "object", properties: { user: ref("User") } }, "Đăng nhập thành công"),
          headers: { "Set-Cookie": { schema: { type: "string" }, description: `${config.cookieName}=<JWT>; HttpOnly` } },
        },
        400: error("Email hoặc mật khẩu không hợp lệ (sai định dạng)"),
        401: error("Sai email hoặc mật khẩu"),
      },
    },
  },
  "/auth/logout": {
    post: {
      tags: ["Đăng nhập"],
      summary: "Đăng xuất (xóa cookie)",
      security: [],
      responses: { 200: json({ type: "object", properties: { ok: { type: "boolean" } } }, "Đã xóa cookie") },
    },
  },
  "/auth/me": {
    get: {
      tags: ["Đăng nhập"],
      summary: "Người dùng hiện tại",
      responses: { 200: json({ type: "object", properties: { user: ref("User") } }, "OK"), 401: unauthorized },
    },
  },
  "/submissions": {
    post: {
      tags: ["Bản nộp"],
      summary: "Upload bản scan M02/M03 (PDF) → vào hàng đợi quét",
      description:
        `Vai trò được upload: \`UPLOAD_ROLES\` (hiện tại: ${config.uploadRoles.join(", ")}). ` +
        `Sinh viên chỉ nộp cho hồ sơ của mình. PDF ≤ ${config.maxUploadMb} MB, nội dung phải bắt đầu bằng %PDF.`,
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
                studentId: { type: "integer", description: "Chỉ khi khoa upload hộ (UPLOAD_ROLES có STAFF)" },
              },
            },
          },
        },
      },
      responses: {
        201: json({ type: "object", properties: { submission: ref("Submission") } }, "Đã nhận, scanStatus = QUEUED"),
        400: error("Thiếu file / không phải PDF / formType sai / file quá lớn"),
        401: unauthorized,
        403: error("Vai trò không được upload, hoặc không có quyền với sinh viên này"),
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
            properties: { submission: ref("SubmissionDetail"), answers: { type: "array", items: ref("Answer") } },
          },
          "OK",
        ),
        401: unauthorized,
        404: error("Không có hoặc không được xem (không phân biệt để không lộ bản nộp tồn tại)"),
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
      "Sinh viên upload bản scan M02/M03 → máy quét (scanner/extract.py) → giảng viên hướng dẫn xem, sửa, duyệt.\n\n" +
      "Mọi lỗi trả về `{ error }`. Tài khoản mẫu (`npm run db:seed`): `student@test.local`, `lecturer@test.local`, " +
      "`staff@test.local`, mật khẩu `Thesis@123`.",
  },
  servers: [{ url: "/api" }],
  tags: [
    { name: "Hệ thống" },
    { name: "Đăng nhập" },
    { name: "Bản nộp", description: "Phạm vi xem do services/access.service.ts quyết định" },
  ],
  security: [{ cookieAuth: [] }],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: config.cookieName, description: "Đặt bởi POST /auth/login" },
    },
    schemas,
  },
  paths,
};
