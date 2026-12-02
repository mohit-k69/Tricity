export type VehicleCity = 'Chandigarh' | 'Panchkula' | 'Mohali';

/**
 * Demand signal shown on a listing. Meant to come from real data:
 * "Most searched" = most looked-up / asked about in Rizz AI,
 * "Most booked" = most test drives booked. Sample values for now.
 */
export type VehicleDemandTag = 'Most searched' | 'Most booked';

export type VehicleCategory = 'SUV' | 'Sedan' | 'City';

export interface VehicleListing {
  id: string;
  name: string;
  city: VehicleCity;
  area: string;
  fuel: 'Petrol' | 'Diesel' | 'CNG' | 'EV';
  transmission: 'Manual' | 'Auto';
  priceAmount: string;
  /** Registration / manufacturing year. */
  year?: number;
  /** Odometer reading in kilometres. */
  kmDriven?: number;
  /** Number of previous owners (1 = first owner). */
  owners?: number;
  category?: VehicleCategory;
  demandTag?: VehicleDemandTag;
}
