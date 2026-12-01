-- AlterEnum
ALTER TYPE "ContentType" ADD VALUE 'AUDIO';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CourseType" ADD VALUE 'CONCEPTUAL';
ALTER TYPE "CourseType" ADD VALUE 'PROCEDURAL';
ALTER TYPE "CourseType" ADD VALUE 'SKILLS';

-- AlterEnum
BEGIN;
CREATE TYPE "Role_new" AS ENUM ('WORKER', 'SUPERVISOR', 'ADMIN');
ALTER TABLE "public"."Profile" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "Profile" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "public"."Role_old";
ALTER TABLE "Profile" ALTER COLUMN "role" SET DEFAULT 'WORKER';
COMMIT;

-- AlterTable
ALTER TABLE "Profile" ALTER COLUMN "role" SET DEFAULT 'WORKER';

-- AlterTable
ALTER TABLE "Simulation" DROP COLUMN "content",
ADD COLUMN     "configuration" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "SimulationAttempt" ADD COLUMN     "events" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "riskScore" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CompletedModule" (
    "profileId" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompletedModule_pkey" PRIMARY KEY ("profileId","moduleId")
);

-- AddForeignKey
ALTER TABLE "CompletedModule" ADD CONSTRAINT "CompletedModule_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompletedModule" ADD CONSTRAINT "CompletedModule_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

