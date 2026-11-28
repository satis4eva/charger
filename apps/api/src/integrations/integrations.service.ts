import { Global, Injectable, Logger, Module, NotFoundException } from '@nestjs/common';
import { env } from '../config';
import { normalisePostcode, normaliseReg } from '../common/util';

export interface PostcodeResult {
  postcode: string;
  lat: number;
  lng: number;
  town: string | null;
  district: string | null;
}

export interface VehicleLookup {
  registration: string;
  make: string | null;
  model: string | null;
  fuelType: string | null;
  colour: string | null;
  batteryKwh: number | null;
  connector: 'TYPE2_SOCKET' | 'TYPE1' | null;
}

/** Wrappers for outside APIs. See docs/APIS.md for sign-up details. */
@Injectable()
export class IntegrationsService {
  private readonly log = new Logger('Integrations');

  /** postcodes.io — free UK postcode lookup, no key. */
  async postcode(raw: string): Promise<PostcodeResult> {
    const pc = normalisePostcode(raw);
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`);
    if (res.status === 404) throw new NotFoundException('We could not find that postcode.');
    if (!res.ok) throw new Error(`postcodes.io ${res.status}`);
    const { result } = (await res.json()) as { result: any };
    return {
      postcode: result.postcode,
      lat: result.latitude,
      lng: result.longitude,
      town: result.post_town ?? result.admin_district ?? null,
      district: result.admin_district ?? null,
    };
  }

  /** Google Geocoding API — turns a full street address into an exact point. */
  async geocode(address: string): Promise<{ lat: number; lng: number } | null> {
    const key = env().GOOGLE_MAPS_SERVER_KEY;
    if (!key) return null;
    const url = `https://maps.googleapis.com/maps/api/geocode/json?region=uk&address=${encodeURIComponent(address)}&key=${key}`;
    const data = (await (await fetch(url)).json()) as any;
    const loc = data.results?.[0]?.geometry?.location;
    return loc ? { lat: loc.lat, lng: loc.lng } : null;
  }

  /**
   * DVLA Vehicle Enquiry Service — make, colour and fuel type from a number plate.
   * DVLA does not return the model or battery size; a paid vehicle-data API fills those in if configured.
   */
  async vehicle(rawReg: string): Promise<VehicleLookup> {
    const registration = normaliseReg(rawReg);
    const out: VehicleLookup = { registration, make: null, model: null, fuelType: null, colour: null, batteryKwh: null, connector: null };
    const dvlaKey = env().DVLA_VES_API_KEY;
    if (dvlaKey) {
      const res = await fetch('https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles', {
        method: 'POST',
        headers: { 'x-api-key': dvlaKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationNumber: registration }),
      });
      if (res.status === 404) throw new NotFoundException('No vehicle found with that registration.');
      if (res.ok) {
        const v = (await res.json()) as any;
        out.make = v.make ?? null;
        out.colour = v.colour ?? null;
        out.fuelType = v.fuelType ?? null;
      } else {
        this.log.warn(`DVLA lookup failed: ${res.status}`);
      }
    }
    // Most EVs sold in the UK use a Type 2 inlet; the driver can change it.
    if (out.fuelType === 'ELECTRICITY' || out.fuelType === null) out.connector = 'TYPE2_SOCKET';
    return out;
  }

  /**
   * Read the battery % from a dashboard photo with Google Cloud Vision text detection.
   * Returns null when no key is set or no clear percentage is found; the driver then types it.
   */
  async readBatteryPercent(imageUrl: string): Promise<number | null> {
    const key = env().GOOGLE_VISION_API_KEY;
    if (!key) return null;
    const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [{ image: { source: { imageUri: imageUrl } }, features: [{ type: 'TEXT_DETECTION' }] }],
      }),
    });
    if (!res.ok) return null;
    const text: string = ((await res.json()) as any).responses?.[0]?.fullTextAnnotation?.text ?? '';
    return pickPercent(text);
  }

  /**
   * Octopus Energy public products API (no key) — current unit rates for common EV tariffs,
   * used by the host rate calculator to suggest a fair price.
   */
  async octopusEvRates(): Promise<Array<{ code: string; name: string; offPeakPence?: number; standardPence?: number }>> {
    const res = await fetch('https://api.octopus.energy/v1/products/?brand=OCTOPUS_ENERGY&is_variable=true');
    if (!res.ok) return [];
    const data = (await res.json()) as { results: Array<{ code: string; display_name: string }> };
    return data.results
      .filter((p) => /go|intelligent|agile|flux/i.test(p.display_name))
      .slice(0, 6)
      .map((p) => ({ code: p.code, name: p.display_name }));
  }
}

/** Pick the most likely battery percentage out of OCR text, e.g. "Battery 47%" → 47. */
export function pickPercent(text: string): number | null {
  const matches = [...text.matchAll(/(\d{1,3})\s?%/g)].map((m) => Number(m[1])).filter((n) => n >= 0 && n <= 100);
  if (!matches.length) return null;
  return matches[0]!;
}

@Global()
@Module({ providers: [IntegrationsService], exports: [IntegrationsService] })
export class IntegrationsModule {}
