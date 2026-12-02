import {useCallback, useEffect, useMemo, useState} from 'react';
import {SAMPLE_VEHICLES_BY_ID} from '../data/sampleVehicles';
import type {VehicleListing} from '../types/vehicle';
import {
  readWishlistIdsFromStorage,
  removeWishlistId,
  resolveSavedVehicles,
  toggleWishlistId,
  writeWishlistIdsToStorage,
  type StorageLike,
} from '../utils/wishlistHelpers';

const VALID_VEHICLE_IDS: ReadonlySet<string> = new Set(
  SAMPLE_VEHICLES_BY_ID.keys(),
);

function getBrowserLocalStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useWishlist() {
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readWishlistIdsFromStorage(getBrowserLocalStorage(), VALID_VEHICLE_IDS),
  );

  useEffect(() => {
    writeWishlistIdsToStorage(getBrowserLocalStorage(), savedIds);
  }, [savedIds]);

  const savedIdSet = useMemo(() => new Set<string>(savedIds), [savedIds]);

  const savedVehicles = useMemo<VehicleListing[]>(
    () => resolveSavedVehicles(savedIds, SAMPLE_VEHICLES_BY_ID),
    [savedIds],
  );

  const toggleWishlist = useCallback((vehicleId: string) => {
    setSavedIds((currentIds) =>
      toggleWishlistId(currentIds, vehicleId, VALID_VEHICLE_IDS),
    );
  }, []);

  const removeFromWishlist = useCallback((vehicleId: string) => {
    setSavedIds((currentIds) => removeWishlistId(currentIds, vehicleId));
  }, []);

  return {
    savedIds,
    savedIdSet,
    savedVehicles,
    toggleWishlist,
    removeFromWishlist,
  };
}
