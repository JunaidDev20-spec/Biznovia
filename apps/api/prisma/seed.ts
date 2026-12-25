/**
 * Biznovia Demo Seed Script
 *
 * Creates a demo school, admin, teacher, students, cohort, and team.
 * Safe to rerun: existing records are reused, not duplicated.
 *
 * Emails are the login identity: every demo account is provisioned with
 * a deterministic @bizbloom.demo email address (defined once in
 * src/lib/demo-accounts.ts, shared with the dev-only demo-credentials
 * endpoint). These addresses are preserved for backward compatibility
 * with any existing database records.
 *
 * Run with: pnpm --filter api db:seed
 */
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import dotenv from "dotenv";

// Load .env before importing PrismaClient.
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, "../.env") });

import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password.js";
import { DEMO_ACCOUNTS, DEMO_SCHOOL, type DemoAccount } from "../src/lib/demo-accounts.js";

const prisma = new PrismaClient();

const DEMO = {
  schoolName: DEMO_SCHOOL.name,
  schoolSlug: DEMO_SCHOOL.slug,
  academicYearName: "2026-2027",
  academicYearStart: new Date("2026-04-01T00:00:00.000Z"),
  academicYearEnd: new Date("2027-03-31T23:59:59.999Z"),
  programName: "Young Entrepreneurs 2026",
  cohortName: "2026 Cohort",
  teamName: "Team Alpha",
  // Extra student account (beyond the three core demo logins).
  student2: { name: "Diya Verma", username: "student2", email: "student2@bizbloom.demo", password: "student123", role: "STUDENT" as const },
} as const;

async function upsertDemoUser(schoolId: string, account: DemoAccount) {
  return prisma.user.upsert({
    where: { schoolId_username: { schoolId, username: account.username } },
    // Keep the demo email in sync on reruns (e.g. after the email
    // backfill migration assigned username@pending.invalid).
    update: { email: account.email },
    create: {
      schoolId,
      name: account.name,
      username: account.username,
      email: account.email,
      passwordHash: hashPassword(account.password),
      role: account.role,
    },
  });
}

async function main() {
  // School
  const school = await prisma.school.upsert({
    where: { slug: DEMO.schoolSlug },
    update: { name: DEMO.schoolName },
    create: { name: DEMO.schoolName, slug: DEMO.schoolSlug },
  });

  const created: Record<string, { id: string }> = {};
  for (const account of DEMO_ACCOUNTS) {
    const user = await upsertDemoUser(school.id, account);
    created[account.role] = user;
  }
  const admin = created["ADMIN"];
  const teacher = created["TEACHER"];
  const student1 = created["STUDENT"];
  const student2 = await upsertDemoUser(school.id, { ...DEMO.student2 });

  // Academic Year — reuse existing demo year if present; otherwise create as
  // ACTIVE only if the school does not already have an active academic year
  // (respects AcademicYear_one_active_per_school without overwriting existing data).
  let academicYear = await prisma.academicYear.findUnique({
    where: { schoolId_name: { schoolId: school.id, name: DEMO.academicYearName } },
  });
  if (!academicYear) {
    const existingActiveYear = await prisma.academicYear.findFirst({
      where: { schoolId: school.id, status: "ACTIVE" },
      select: { id: true },
    });
    academicYear = await prisma.academicYear.create({
      data: {
        schoolId: school.id,
        name: DEMO.academicYearName,
        startDate: DEMO.academicYearStart,
        endDate: DEMO.academicYearEnd,
        status: existingActiveYear ? "UPCOMING" : "ACTIVE",
      },
    });
  }

  // Enterprise Program
  const program = await prisma.enterpriseProgram.upsert({
    where: {
      schoolId_academicYearId_name: {
        schoolId: school.id,
        academicYearId: academicYear.id,
        name: DEMO.programName,
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      academicYearId: academicYear.id,
      name: DEMO.programName,
      description: "Demo enterprise program for supervised student ventures.",
      startDate: DEMO.academicYearStart,
      endDate: DEMO.academicYearEnd,
      status: "ACTIVE",
    },
  });

  // Assign demo teacher (Ms. Patel) to the demo enterprise program
  await prisma.teacherProgramAssignment.upsert({
    where: {
      programId_teacherId: {
        programId: program.id,
        teacherId: teacher.id,
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      programId: program.id,
      teacherId: teacher.id,
      assignedById: admin.id,
    },
  });

  // Cohort
  const cohort = await prisma.cohort.upsert({
    where: { schoolId_name: { schoolId: school.id, name: DEMO.cohortName } },
    update: {},
    create: { schoolId: school.id, name: DEMO.cohortName },
  });

  // Team
  const team = await prisma.team.upsert({
    where: { cohortId_name: { cohortId: cohort.id, name: DEMO.teamName } },
    update: {},
    create: { schoolId: school.id, cohortId: cohort.id, name: DEMO.teamName },
  });

  // Team members — assign both students to the team
  for (const student of [student1, student2]) {
    await prisma.teamMember.upsert({
      where: { cohortId_userId: { cohortId: cohort.id, userId: student.id } },
      update: {},
      create: {
        schoolId: school.id,
        cohortId: cohort.id,
        teamId: team.id,
        userId: student.id,
      },
    });
  }

  console.log("Seed complete.");
  console.log("=".repeat(60));
  console.log("Demo School : %s (slug: %s)", school.name, school.slug);
  for (const account of DEMO_ACCOUNTS) {
    console.log("%-10s : %s / %s", account.role, account.email, account.password);
  }
  console.log("Student 2   : %s / %s", DEMO.student2.email, DEMO.student2.password);
  console.log("Academic Yr : %s (%s)", academicYear.name, academicYear.status);
  console.log("Program     : %s (assigned to %s)", program.name, DEMO_ACCOUNTS.find((a) => a.role === "TEACHER")?.name ?? "teacher");
  console.log("Cohort      : %s", cohort.name);
  console.log("Team        : %s", team.name);
  console.log("=".repeat(60));
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
