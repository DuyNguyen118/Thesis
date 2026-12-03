/*
  Warnings:

  - The primary key for the `corrections` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `answer_id` on the `corrections` table. All the data in the column will be lost.
  - You are about to drop the column `new_index` on the `corrections` table. All the data in the column will be lost.
  - You are about to drop the column `old_index` on the `corrections` table. All the data in the column will be lost.
  - The primary key for the `students` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `user_id` column on the `students` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `supervisor_id` column on the `students` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `submissions` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `reviewed_by_id` column on the `submissions` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `users` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the `answers` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `question` to the `corrections` table without a default value. This is not possible if the table is not empty.
  - Added the required column `submission_id` to the `corrections` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `id` on the `corrections` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `user_id` on the `corrections` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `id` on the `students` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `id` on the `submissions` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `student_id` on the `submissions` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `uploaded_by_id` on the `submissions` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `id` on the `users` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- DropForeignKey
ALTER TABLE "answers" DROP CONSTRAINT "answers_submission_id_fkey";

-- DropForeignKey
ALTER TABLE "corrections" DROP CONSTRAINT "corrections_answer_id_fkey";

-- DropForeignKey
ALTER TABLE "corrections" DROP CONSTRAINT "corrections_user_id_fkey";

-- DropForeignKey
ALTER TABLE "students" DROP CONSTRAINT "students_supervisor_id_fkey";

-- DropForeignKey
ALTER TABLE "students" DROP CONSTRAINT "students_user_id_fkey";

-- DropForeignKey
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_reviewed_by_id_fkey";

-- DropForeignKey
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_student_id_fkey";

-- DropForeignKey
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_uploaded_by_id_fkey";

-- DropIndex
DROP INDEX "corrections_answer_id_idx";

-- AlterTable
ALTER TABLE "corrections" DROP CONSTRAINT "corrections_pkey",
DROP COLUMN "answer_id",
DROP COLUMN "new_index",
DROP COLUMN "old_index",
ADD COLUMN     "question" TEXT NOT NULL,
ADD COLUMN     "submission_id" UUID NOT NULL,
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL,
DROP COLUMN "user_id",
ADD COLUMN     "user_id" UUID NOT NULL,
ADD CONSTRAINT "corrections_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "students" DROP CONSTRAINT "students_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL,
DROP COLUMN "user_id",
ADD COLUMN     "user_id" UUID,
DROP COLUMN "supervisor_id",
ADD COLUMN     "supervisor_id" UUID,
ADD CONSTRAINT "students_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL,
DROP COLUMN "student_id",
ADD COLUMN     "student_id" UUID NOT NULL,
DROP COLUMN "uploaded_by_id",
ADD COLUMN     "uploaded_by_id" UUID NOT NULL,
DROP COLUMN "reviewed_by_id",
ADD COLUMN     "reviewed_by_id" UUID,
ADD CONSTRAINT "submissions_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "users" DROP CONSTRAINT "users_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL,
ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");

-- DropTable
DROP TABLE "answers";

-- CreateTable
CREATE TABLE "m02_answers" (
    "submission_id" UUID NOT NULL,
    "q1" TEXT,
    "q2" TEXT,
    "q3" TEXT,
    "q4" TEXT,
    "q5" TEXT,
    "q6" TEXT,
    "q7" TEXT,
    "q8" TEXT,
    "q9" TEXT,
    "q10" TEXT,
    "q11" TEXT,
    "q12" TEXT,
    "q13" TEXT,
    "q14" TEXT,
    "q15" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "m02_answers_pkey" PRIMARY KEY ("submission_id")
);

-- CreateTable
CREATE TABLE "m03_answers" (
    "submission_id" UUID NOT NULL,
    "q1" SMALLINT,
    "q2" SMALLINT,
    "q3" SMALLINT,
    "q4" SMALLINT,
    "q5" SMALLINT,
    "q6" SMALLINT,
    "q7" SMALLINT,
    "q8" SMALLINT,
    "q9" SMALLINT,
    "q10" SMALLINT,
    "q11" SMALLINT,
    "q12" SMALLINT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "m03_answers_pkey" PRIMARY KEY ("submission_id")
);

-- CreateIndex
CREATE INDEX "corrections_submission_id_idx" ON "corrections"("submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_user_id_key" ON "students"("user_id");

-- CreateIndex
CREATE INDEX "students_supervisor_id_idx" ON "students"("supervisor_id");

-- CreateIndex
CREATE INDEX "submissions_student_id_form_type_idx" ON "submissions"("student_id", "form_type");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "m02_answers" ADD CONSTRAINT "m02_answers_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "m03_answers" ADD CONSTRAINT "m03_answers_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
