
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/lib/password";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not defined");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  const rooms = [
    {
      name: "Newton Hall",
      code: "NEWTON-HALL",
      description: "Newton Hall at the Incubation Centre",
      capacity: 30,
      location: "Incubation Centre",
    },
    {
      name: "Meeting Hall",
      code: "MEETING-HALL",
      description: "Meeting Hall at the Incubation Centre",
      capacity: 20,
      location: "Incubation Centre",
    },
    {
      name: "Common Forum",
      code: "COMMON-FORUM",
      description: "Common Forum at the Incubation Centre",
      capacity: 50,
      location: "Incubation Centre",
    },
  ];

  for (const room of rooms) {
    await prisma.room.upsert({
      where: { code: room.code },
      update: {
        name: room.name,
        description: room.description,
        capacity: room.capacity,
        location: room.location,
        isActive: true,
      },
      create: room,
    });
  }

const studentPasswordHash = await hashPassword("Student@12345");
const supervisorPasswordHash = await hashPassword("Supervisor@12345");
const adminPasswordHash = await hashPassword("Admin@12345");

  const testUser = await prisma.user.upsert({
    where: { email: "demo.student@booking.local" },
    update: {
      name: "Demo Student",
      role: "STUDENT",
      passwordHash: studentPasswordHash,
      isActive: true,
    },
    create: {
      name: "Demo Student",
      email: "demo.student@booking.local",
      passwordHash: studentPasswordHash,
      role: "STUDENT",
      isActive: true,
    },
  });

  const testSupervisor = await prisma.user.upsert({
    where: { email: "demo.supervisor@booking.local" },
    update: {
      name: "Demo Supervisor",
      role: "SUPERVISOR",
      passwordHash: supervisorPasswordHash,
      isActive: true,
    },
    create: {
      name: "Demo Supervisor",
      email: "demo.supervisor@booking.local",
      passwordHash: supervisorPasswordHash,
      role: "SUPERVISOR",
      isActive: true,
    },
  });
const testAdmin = await prisma.user.upsert({
  where: { email: "demo.admin@booking.local" },
  update: {
    name: "Demo Admin",
    role: "ADMIN",
    passwordHash: adminPasswordHash,
    isActive: true,
  },
  create: {
    name: "Demo Admin",
    email: "demo.admin@booking.local",
    passwordHash: adminPasswordHash,
    role: "ADMIN",
    isActive: true,
  },
});
  console.log("Test supervisor created:", testSupervisor.id);
  console.log("Test user created:", testUser.id);
  console.log("Successfully seeded the three incubation centre rooms.");
  console.log("Demo passwords updated successfully.");
console.log("Test admin created:", testAdmin.id);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
