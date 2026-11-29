-- Public charge points imported from Open Charge Map
CREATE TABLE "PublicCharger" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'OCM',
    "sourceId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "town" TEXT,
    "postcode" TEXT,
    "area" TEXT,
    "areaSlug" TEXT,
    "region" TEXT,
    "regionSlug" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "location" geography(Point, 4326),
    "operator" TEXT,
    "connectors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxPowerKw" DOUBLE PRECISION,
    "points" INTEGER NOT NULL DEFAULT 1,
    "usageType" TEXT,
    "usageCost" TEXT,
    "status" TEXT,
    "operational" BOOLEAN NOT NULL DEFAULT true,
    "connections" JSONB NOT NULL,
    "dataProvider" TEXT,
    "dataLicence" TEXT,
    "sourceUpdatedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PublicCharger_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PublicCharger_source_sourceId_key" ON "PublicCharger"("source", "sourceId");
CREATE INDEX "PublicCharger_location_idx" ON "PublicCharger" USING GIST ("location");
CREATE INDEX "PublicCharger_areaSlug_idx" ON "PublicCharger"("areaSlug");
CREATE INDEX "PublicCharger_regionSlug_idx" ON "PublicCharger"("regionSlug");
