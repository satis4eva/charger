-- Smart chargers over OCPP 1.6J
ALTER TABLE "Charger" ADD COLUMN "ocppId" TEXT,
  ADD COLUMN "ocppLastSeenAt" TIMESTAMP(3),
  ADD COLUMN "ocppStatus" TEXT,
  ADD COLUMN "ocppVendor" TEXT,
  ADD COLUMN "ocppModel" TEXT;
CREATE UNIQUE INDEX "Charger_ocppId_key" ON "Charger"("ocppId");

CREATE TABLE "OcppTransaction" (
    "id" SERIAL NOT NULL,
    "chargerId" TEXT NOT NULL,
    "bookingId" TEXT,
    "connectorId" INTEGER NOT NULL,
    "idTag" TEXT NOT NULL,
    "meterStartWh" INTEGER NOT NULL,
    "lastMeterWh" INTEGER,
    "meterStopWh" INTEGER,
    "powerW" DOUBLE PRECISION,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "stoppedAt" TIMESTAMP(3),
    "stopReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OcppTransaction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OcppTransaction_chargerId_stoppedAt_idx" ON "OcppTransaction"("chargerId", "stoppedAt");
CREATE INDEX "OcppTransaction_bookingId_idx" ON "OcppTransaction"("bookingId");
ALTER TABLE "OcppTransaction" ADD CONSTRAINT "OcppTransaction_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OcppCredential" (
    "chargerId" TEXT NOT NULL,
    "secretHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OcppCredential_pkey" PRIMARY KEY ("chargerId")
);
ALTER TABLE "OcppCredential" ADD CONSTRAINT "OcppCredential_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE CASCADE ON UPDATE CASCADE;
