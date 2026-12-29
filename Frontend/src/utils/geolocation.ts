export type LocationStatus =
  | 'idle'
  | 'locating'
  | 'granted'
  | 'denied'
  | 'timeout'
  | 'unavailable'
  | 'unsupported';

export interface ResolvedGpsLocation {
  lat: number;
  lng: number;
  city: string;
  locality: string;
  state: string;
  placeLabel: string;
  formattedCoordinates: string;
  address: string;
  accuracyMeters?: number;
}

export interface GpsLocationState {
  status: LocationStatus;
  location: ResolvedGpsLocation | null;
  errorMessage: string;
}

const GEOCODE_TIMEOUT_MS = 5000;

export const formatCoordinates = (lat: number, lng: number): string => {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
};

export const isGeolocationSupportedInContext = (): { supported: boolean; reason?: string } => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { supported: false, reason: 'Location detection is only available in a browser environment.' };
  }
  if (!navigator.geolocation) {
    return { supported: false, reason: 'Location detection is not supported by this browser.' };
  }
  if (window.isSecureContext === false) {
    return {
      supported: false,
      reason: 'GPS location requires an HTTPS connection (such as https://jivexahealth.com).'
    };
  }
  return { supported: true };
};

const fetchJsonWithTimeout = async (url: string, timeoutMs = GEOCODE_TIMEOUT_MS): Promise<any | null> => {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...(controller ? { signal: controller.signal } : {})
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }
  }
};

const buildPlaceParts = (locality: string, city: string, state: string): {
  city: string;
  locality: string;
  state: string;
  placeLabel: string;
} => {
  const cleanCity = String(city || '').trim();
  const cleanLocality = String(locality || '').trim();
  const cleanState = String(state || '').trim();
  const distinctParts = Array.from(
    new Set([cleanCity ? cleanLocality : '', cleanCity || cleanLocality, cleanState].filter(Boolean))
  );
  return {
    city: cleanCity || cleanLocality,
    locality: cleanLocality && cleanLocality !== cleanCity ? cleanLocality : '',
    state: cleanState,
    placeLabel: distinctParts.join(', ')
  };
};

export const reverseGeocodeCoordinates = async (
  lat: number,
  lng: number
): Promise<{ city: string; locality: string; state: string; placeLabel: string }> => {
  const bdcData = await fetchJsonWithTimeout(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`
  );
  if (bdcData) {
    const city = bdcData.city || bdcData.locality || '';
    const locality = bdcData.locality || '';
    const state = bdcData.principalSubdivision || '';
    const built = buildPlaceParts(locality, city, state);
    if (built.placeLabel) {
      return built;
    }
  }

  const osmData = await fetchJsonWithTimeout(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=12&accept-language=en`
  );
  if (osmData?.address) {
    const addr = osmData.address;
    const city = addr.city || addr.town || addr.village || addr.municipality || addr.state_district || '';
    const locality = addr.suburb || addr.neighbourhood || addr.quarter || '';
    const state = addr.state || '';
    const built = buildPlaceParts(locality, city, state);
    if (built.placeLabel) {
      return built;
    }
  }

  return { city: '', locality: '', state: '', placeLabel: '' };
};

export const mapGeolocationError = (
  err: { code?: number; message?: string } | null | undefined
): { status: Exclude<LocationStatus, 'idle' | 'locating' | 'granted'>; message: string } => {
  const code = err?.code;
  if (code === 1) {
    return {
      status: 'denied',
      message: 'Location permission denied. Enable browser location access and click "Use Current Location".'
    };
  }
  if (code === 3) {
    return {
      status: 'timeout',
      message: 'Location detection timed out. Please try clicking "Use Current Location" again.'
    };
  }
  return {
    status: 'unavailable',
    message: 'Live GPS location is currently unavailable on this device.'
  };
};

export const detectBrowserGpsLocation = (options?: {
  maximumAge?: number;
  timeoutMs?: number;
}): Promise<GpsLocationState> => {
  const support = isGeolocationSupportedInContext();
  if (!support.supported) {
    return Promise.resolve({
      status: 'unsupported',
      location: null,
      errorMessage: support.reason || 'Location detection is unsupported in this browser.'
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const formattedCoordinates = formatCoordinates(lat, lng);
        const geo = await reverseGeocodeCoordinates(lat, lng);
        const address = geo.placeLabel
          ? `${geo.placeLabel} (${formattedCoordinates})`
          : `GPS (${formattedCoordinates})`;

        resolve({
          status: 'granted',
          location: {
            lat,
            lng,
            city: geo.city,
            locality: geo.locality,
            state: geo.state,
            placeLabel: geo.placeLabel,
            formattedCoordinates,
            address,
            accuracyMeters: typeof pos.coords.accuracy === 'number' ? Math.round(pos.coords.accuracy) : undefined
          },
          errorMessage: ''
        });
      },
      (err) => {
        const mapped = mapGeolocationError(err);
        resolve({
          status: mapped.status,
          location: null,
          errorMessage: mapped.message
        });
      },
      {
        enableHighAccuracy: true,
        timeout: options?.timeoutMs ?? 10000,
        maximumAge: options?.maximumAge ?? 0
      }
    );
  });
};
