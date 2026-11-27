// Seeds the database with sample tasks so the dashboard has data to show.
// Run with: npx prisma db seed
import "dotenv/config"; // load DATABASE_URL from .env (Next.js does this for us, plain scripts don't)
import { prisma } from "../lib/prisma";

async function main() {
  // Start from a clean slate so running the seed twice doesn't duplicate rows.
  await prisma.task.deleteMany();

  await prisma.task.createMany({
    data: [
      {
        title: "Set up Prisma with SQLite",
        description: "Install Prisma, define the Task model and run the first migration.",
        priority: "HIGH",
        completed: true,
      },
      {
        title: "Build the REST API",
        description: "CRUD route handlers for /api/tasks.",
        priority: "HIGH",
      },
      {
        title: "Design the dashboard",
        priority: "MEDIUM",
      },
      {
        title: "Write the AI agent tools",
        description: "create_task, get_tasks, update_task, delete_task",
        priority: "LOW",
      },
    ],
  });

  const tasks = await prisma.task.findMany({ orderBy: { id: "asc" } });
  console.log(`Seeded ${tasks.length} tasks:`);
  console.table(
    tasks.map(({ id, title, priority, completed }) => ({ id, title, priority, completed })),
  );
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
