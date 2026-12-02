export type VehicleCity = 'Chandigarh' | 'Panchkula' | 'Mohali';

export type VehicleBadge = 'Popular' | 'Guest Favourite';

export type VehicleCategory = 'SUV' | 'Sedan' | 'City';

export interface VehicleListing {
  id: string;
  name: string;
  rating: string;
  city: VehicleCity;
  area: string;
  fuel: 'Petrol' | 'Diesel' | 'CNG' | 'EV';
  transmission: 'Manual' | 'Auto';
  priceAmount: string;
  category?: VehicleCategory;
  badge?: VehicleBadge;
}
