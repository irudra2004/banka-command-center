import { prisma } from '../src/config/database';
import { resetDatabaseToBaseline } from '../src/utils/seedData';

async function main() {
  console.log('Seeding Banka Command Center database...');
  await resetDatabaseToBaseline();
  const [users, personnel, events, incidents] = await Promise.all([
    prisma.user.count(),
    prisma.personnel.count(),
    prisma.systemEvent.count(),
    prisma.incident.count(),
  ]);
  console.log(
    `Seed complete: ${users} users, ${personnel} personnel, ${events} events, ${incidents} incidents.`
  );
}

main()
  .catch(err => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
