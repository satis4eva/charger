/**
 * Demo data: an admin, a host with three live chargers in south London, and a driver with a car.
 * Run: pnpm --filter @charger/api seed   (all passwords: Charger123!)
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { fuzzLocation } from '@charger/core';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await argon2.hash('Charger123!');

  const admin = await prisma.user.upsert({
    where: { email: 'admin@charger.local' },
    update: {},
    create: { email: 'admin@charger.local', passwordHash, firstName: 'Platform', lastName: 'Admin', roles: ['DRIVER', 'ADMIN'], emailVerified: true },
  });

  const host = await prisma.user.upsert({
    where: { email: 'host@charger.local' },
    update: {},
    create: {
      email: 'host@charger.local',
      passwordHash,
      firstName: 'Priya',
      lastName: 'Host',
      phone: '+447700900001',
      phoneVerified: true,
      roles: ['DRIVER', 'HOST'],
      kycStatus: 'VERIFIED',
      payPayeeId: 'mock_payee_seed',
      payoutsEnabled: true,
    },
  });

  const driver = await prisma.user.upsert({
    where: { email: 'driver@charger.local' },
    update: {},
    create: { email: 'driver@charger.local', passwordHash, firstName: 'Sam', lastName: 'Driver', phone: '+447700900002', phoneVerified: true, roles: ['DRIVER'] },
  });

  await prisma.vehicle.upsert({
    where: { userId_registration: { userId: driver.id, registration: 'EV24DEM' } },
    update: {},
    create: { userId: driver.id, registration: 'EV24DEM', make: 'Kia', model: 'Niro EV', connector: 'TYPE2_SOCKET', batteryKwh: 64, maxAcKw: 11, isDefault: true },
  });

  const chargers = [
    { id: 'chg_seed_croydon', title: 'Driveway 7kW wallbox near East Croydon', town: 'Croydon', postcode: 'CR0 1LF', addressLine1: '12 Example Road', lat: 51.3762, lng: -0.0928, powerKw: 7.4, price: 36, instant: true },
    { id: 'chg_seed_brixton', title: 'Tethered Type 2, off-street, Brixton', town: 'London', postcode: 'SW2 1RW', addressLine1: '4 Sample Street', lat: 51.4613, lng: -0.1156, powerKw: 7, price: 38, instant: false },
    { id: 'chg_seed_sutton', title: '22kW fast charger, quiet close', town: 'Sutton', postcode: 'SM1 1DA', addressLine1: '9 Demo Close', lat: 51.3618, lng: -0.1945, powerKw: 22, price: 42, instant: true },
  ];

  for (const c of chargers) {
    const pin = fuzzLocation({ lat: c.lat, lng: c.lng }, c.id);
    await prisma.charger.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        hostId: host.id,
        title: c.title,
        description: 'Off-street space on the driveway. Lit at night. Please park straight so the gate can open.',
        addressLine1: c.addressLine1,
        town: c.town,
        postcode: c.postcode,
        lat: c.lat,
        lng: c.lng,
        publicLat: pin.lat,
        publicLng: pin.lng,
        connector: c.powerKw === 7 ? 'TYPE2_TETHERED' : 'TYPE2_SOCKET',
        powerKw: c.powerKw,
        make: 'Ohme',
        model: 'Home Pro',
        photos: ['https://placehold.co/800x600?text=Charger'],
        accessNotes: 'Gate code 1234. Charger is on the left of the garage.',
        parkingNotes: 'Driveway, room for one car.',
        houseRules: 'No idling engines. Please unplug on time.',
        status: 'LIVE',
        instantBook: c.instant,
        modes: ['NEIGHBOUR', 'DESTINATION', 'INSTANT'],
        hasPermission: true,
        energySource: 'Green tariff',
        pricing: { create: { type: 'KWH', pricePence: c.price, minFeePence: 100, idleFeePencePerHour: 300, idleGraceMinutes: 15 } },
        availability: {
          create: [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [
            { dayOfWeek: d, start: '00:00', end: '07:30' },
            { dayOfWeek: d, start: '09:00', end: '24:00' },
          ]),
        },
      },
    });
    await prisma.$executeRaw`UPDATE "Charger" SET location = ST_SetSRID(ST_MakePoint(${c.lng}, ${c.lat}), 4326)::geography WHERE id = ${c.id}`;
  }

  await prisma.platformSetting.upsert({
    where: { key: 'fees' },
    update: {},
    create: { key: 'fees', value: { hostCommissionBps: 1000, driverServiceBps: 500, driverServiceMinPence: 30 } },
  });

  console.log(`Seeded: admin ${admin.email}, host ${host.email}, driver ${driver.email} (password Charger123!)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
