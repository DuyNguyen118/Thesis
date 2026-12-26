-- AlterTable
ALTER TABLE "internships" ADD COLUMN     "review_note" TEXT,
ADD COLUMN     "review_status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "reviewed_at" TIMESTAMP(3),
ADD COLUMN     "reviewed_by_id" UUID,
ALTER COLUMN "company_name" SET NOT NULL,
ALTER COLUMN "company_address" SET NOT NULL,
ALTER COLUMN "position" SET NOT NULL,
ALTER COLUMN "start_date" SET NOT NULL,
ALTER COLUMN "end_date" SET NOT NULL,
ALTER COLUMN "mentor_name" SET NOT NULL,
ALTER COLUMN "mentor_position" SET NOT NULL,
ALTER COLUMN "mentor_phone" SET NOT NULL,
ALTER COLUMN "mentor_email" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
