import { PrismaClient, type $Enums } from '@prisma/client';
import bcrypt from 'bcryptjs';

/**
 * Seed a handful of demo isles across a spread of trophy counts so matchmaking
 * has real opponents to serve immediately. Idempotent: it wipes and recreates
 * the demo accounts on every run. All demo accounts share the password below.
 *
 * Run with:  npm run db:seed -w @aether/server
 */
const prisma = new PrismaClient();
const DEMO_PASSWORD = 'password123';

type Placed = { type: $Enums.BuildingType; x: number; y: number; level: number };

/** A compact, non-overlapping starter base scaled loosely by core level. */
function baseLayout(coreLevel: number): Placed[] {
  const lvl = (max: number) => Math.max(1, Math.min(coreLevel, max));
  const layout: Placed[] = [
    { type: 'AETHER_CORE', x: 18, y: 18, level: coreLevel },
    { type: 'GOLD_MINE', x: 12, y: 12, level: lvl(3) },
    { type: 'AETHER_COLLECTOR', x: 25, y: 12, level: lvl(3) },
    { type: 'GOLD_VAULT', x: 12, y: 25, level: lvl(2) },
    { type: 'AETHER_VAULT', x: 25, y: 25, level: lvl(2) },
    { type: 'CANNON', x: 15, y: 22, level: lvl(3) },
    { type: 'CANNON', x: 22, y: 15, level: lvl(3) },
    // Scattered walls forming a loose perimeter.
    { type: 'WALL', x: 17, y: 16, level: lvl(3) },
    { type: 'WALL', x: 22, y: 16, level: lvl(3) },
    { type: 'WALL', x: 17, y: 22, level: lvl(3) },
    { type: 'WALL', x: 22, y: 22, level: lvl(3) },
  ];
  if (coreLevel >= 2) layout.push({ type: 'ARROW_TOWER', x: 18, y: 10, level: lvl(2) });
  if (coreLevel >= 2) layout.push({ type: 'ARMY_CAMP', x: 8, y: 18, level: lvl(2) });
  return layout;
}

interface DemoSpec {
  username: string;
  trophies: number;
  coreLevel: number;
  gold: number;
  aether: number;
}

const DEMOS: DemoSpec[] = [
  { username: 'skybaron', trophies: 80, coreLevel: 1, gold: 2400, aether: 1800 },
  { username: 'nimbus', trophies: 160, coreLevel: 2, gold: 5200, aether: 4100 },
  { username: 'stormforge', trophies: 240, coreLevel: 2, gold: 8000, aether: 6000 },
  { username: 'zephyrqueen', trophies: 360, coreLevel: 3, gold: 14000, aether: 11000 },
  { username: 'ironcloud', trophies: 500, coreLevel: 3, gold: 22000, aether: 17000 },
  { username: 'auroraveil', trophies: 640, coreLevel: 3, gold: 30000, aether: 24000 },
];

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  for (const spec of DEMOS) {
    // Recreate cleanly (cascades to isle + buildings).
    await prisma.user.deleteMany({ where: { username: spec.username } });

    await prisma.user.create({
      data: {
        username: spec.username,
        passwordHash,
        isle: {
          create: {
            name: `${spec.username}'s Isle`,
            gold: spec.gold,
            aether: spec.aether,
            trophies: spec.trophies,
            coreLevel: spec.coreLevel,
            buildings: {
              create: baseLayout(spec.coreLevel).map((b) => ({
                type: b.type,
                tileX: b.x,
                tileY: b.y,
                level: b.level,
                constructing: false,
              })),
            },
          },
        },
      },
    });
    // eslint-disable-next-line no-console
    console.log(`Seeded ${spec.username} (${spec.trophies} 🏆, core ${spec.coreLevel})`);
  }

  // eslint-disable-next-line no-console
  console.log(`\n✅ Seeded ${DEMOS.length} demo isles. Password for all: "${DEMO_PASSWORD}"`);
}

main()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
