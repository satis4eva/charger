-- Drivers asking for charging near them (community map)
CREATE TABLE "ChargingRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postcode" TEXT NOT NULL,
    "area" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChargingRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChargingRequest_userId_key" ON "ChargingRequest"("userId");
CREATE INDEX "ChargingRequest_lat_lng_idx" ON "ChargingRequest"("lat", "lng");
ALTER TABLE "ChargingRequest" ADD CONSTRAINT "ChargingRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
