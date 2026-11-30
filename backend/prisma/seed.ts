import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { seedRobustCourses } from "./seed-robust-courses";

const CORE_COURSE_TITLES = [
  "SS101: Seguridad Industrial Básica en Terminales",
  "SS104: Seguridad Eléctrica y Libranza (NOM-029)",
  "TEC102: Operación y Purga de Bombas Centrífugas",
  "TEC110: Construcción y Pruebas de Redes PEAD",
];

async function main() {
  console.log("=== AURA Idempotent Database Seed ===");

  const existingCourses = await prisma.course.findMany({
    where: { title: { in: CORE_COURSE_TITLES } },
    select: { id: true, title: true },
  });

  if (existingCourses.length === 0) {
    console.log("Core Sempra courses not found. Running seedRobustCourses()...");
    await seedRobustCourses();
  } else {
    console.log(
      `Found ${existingCourses.length}/${CORE_COURSE_TITLES.length} core courses already seeded — skipping course creation to remain idempotent.`
    );
  }

  // Idempotently enroll any existing profiles into the seeded core courses
  const courses = await prisma.course.findMany({
    where: { title: { in: CORE_COURSE_TITLES } },
    select: { id: true, title: true },
  });

  const profiles = await prisma.profile.findMany({
    select: { id: true, email: true },
  });

  let createdOrVerified = 0;
  for (const profile of profiles) {
    for (const course of courses) {
      await prisma.courseEnrollment.upsert({
        where: {
          profileId_courseId: {
            profileId: profile.id,
            courseId: course.id,
          },
        },
        update: {},
        create: {
          profileId: profile.id,
          courseId: course.id,
          status: "ASSIGNED",
        },
      });
      createdOrVerified++;
    }
  }

  console.log(
    `Seed complete: ${courses.length} core courses ready, ${profiles.length} profiles synchronized (${createdOrVerified} enrollments verified).`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
