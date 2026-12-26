-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateTable
CREATE TABLE "internships" (
    "student_id" UUID NOT NULL,
    "company_name" TEXT,
    "company_address" TEXT,
    "position" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "mentor_name" TEXT,
    "mentor_position" TEXT,
    "mentor_phone" TEXT,
    "mentor_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "internships_pkey" PRIMARY KEY ("student_id")
);

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Chuyển tên công ty từ students sang internships trước khi xóa cột
INSERT INTO "internships" ("student_id", "company_name", "updated_at")
SELECT "id", "company", CURRENT_TIMESTAMP FROM "students" WHERE "company" IS NOT NULL;

-- AlterTable
ALTER TABLE "students" DROP COLUMN "company",
ADD COLUMN     "gender" "Gender",
ADD COLUMN     "phone" TEXT;
