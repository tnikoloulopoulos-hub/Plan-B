import type { PlaceCategory } from './data';

export type LocationSelection = {
  name: string;
  lat: number;
  lon: number;
  source: 'manual';
};

export type LocationSearchResult = {
  id: string;
  name: string;
  lat: number;
  lon: number;
};

export type GeoapifyPlace = {
  id: string;
  name: string;
  category: PlaceCategory;
  sourceCategories: string[];
  lat: number;
  lon: number;
  address: string;
  website: string;
  description?: string;
  openingHours?: string;
  price?: string;
  rating?: number;
  ratingCount?: number;
  photoUrl?: string;
  mapUrl: string;
  distanceKm: number;
  interestMatchCount: number;
  interestParticipantCount: number;
  preferenceMatchCount: number;
  preferenceParticipantCount: number;
  budgetMatchCount?: number;
  budgetParticipantCount?: number;
  budgetPreferenceParticipantCount?: number;
};

type GeocodeProperties = {
  place_id?: unknown;
  name?: unknown;
  formatted?: unknown;
  lat?: unknown;
  lon?: unknown;
  country_code?: unknown;
  country?: unknown;
  country_name?: unknown;
  state?: unknown;
  city?: unknown;
  municipality?: unknown;
  county?: unknown;
  district?: unknown;
  city_district?: unknown;
  state_district?: unknown;
  suburb?: unknown;
  neighbourhood?: unknown;
  neighborhood?: unknown;
  quarter?: unknown;
  locality?: unknown;
  place?: unknown;
  address_line1?: unknown;
  address_line2?: unknown;
  result_type?: unknown;
  other_names?: unknown;
};

type PlaceProperties = {
  place_id?: unknown;
  name?: unknown;
  lat?: unknown;
  lon?: unknown;
  formatted?: unknown;
  address_line1?: unknown;
  address_line2?: unknown;
  website?: unknown;
  categories?: unknown;
  description?: unknown;
  opening_hours?: unknown;
  price?: unknown;
  price_level?: unknown;
  rating?: unknown;
  review_count?: unknown;
  image?: unknown;
  datasource?: unknown;
};

type MemberPreferences = {
  budget?: string[];
  categories?: string[];
  mood?: string[];
  time?: string[];
};

const geocodingUrl = 'https://api.geoapify.com/v1/geocode/search';
const placesUrl = 'https://api.geoapify.com/v2/places';
const athensFilter = 'rect:23.55,37.85,24.05,38.15';
const searchRadiusMeters = 2000;
const placesLimit = 25;
const locationResultsLimit = 10;
export const maxRecommendations = 7;
const requestTimeoutMs = 12000;
const geocodeCache = new Map<string, LocationSearchResult[]>();
const placesCache = new Map<string, GeoapifyPlace[]>();
export type GeoapifyLanguage = 'en' | 'el';
const suggestedAthensAreas = [
  'Pangrati',
  'Syntagma',
  'Kolonaki',
  'Koukaki',
  'Exarchia',
  'Gazi',
  'Monastiraki',
  'Galatsi',
  'Marousi',
  'Nea Smyrni',
] as const;
const suggestedAreaAliases: Record<(typeof suggestedAthensAreas)[number], string> = {
  Pangrati: 'Παγκράτι',
  Syntagma: 'Σύνταγμα',
  Kolonaki: 'Κολωνάκι',
  Koukaki: 'Κουκάκι',
  Exarchia: 'Εξάρχεια',
  Gazi: 'Γκάζι',
  Monastiraki: 'Μοναστηράκι',
  Galatsi: 'Γαλάτσι',
  Marousi: 'Μαρούσι',
  'Nea Smyrni': 'Νέα Σμύρνη',
};

export { placesLimit, searchRadiusMeters, suggestedAthensAreas };

function getApiKey(): string {
  const apiKey = import.meta.env.VITE_GEOAPIFY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Geoapify API key is missing. Add VITE_GEOAPIFY_API_KEY to your .env.local file.');
  }
  return apiKey;
}

export function isAthensCoordinate(lat: number, lon: number): boolean {
  return lat >= 37.85 && lat <= 38.15 && lon >= 23.55 && lon <= 24.05;
}

export function geoapifyMapTileUrl(): string {
  return `https://maps.geoapify.com/v1/tile/osm-carto/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(getApiKey())}`;
}

async function requestJson(url: URL): Promise<unknown> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
        throw new Error('Geoapify request timed out. Please try again.');
      }
      throw new Error('Geoapify could not be reached. Check your connection and try again.');
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error('Geoapify rejected the API key. Check that it is valid and that its referrer restrictions allow this app.');
    }
    if (response.status === 429) {
      throw new Error('Geoapify rate limit reached. Please wait a moment and try again.');
    }
    if (!response.ok) {
      throw new Error(`Geoapify request failed (HTTP ${response.status}). Please try again later.`);
    }

    try {
      return await response.json();
    } catch (error) {
      if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
        throw new Error('Geoapify request timed out. Please try again.');
      }
      throw new Error('Geoapify returned an invalid response. Please try again.');
    }
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function geocodeResult(value: unknown): LocationSearchResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const properties = value as GeocodeProperties;
  const lat = Number(properties.lat);
  const lon = Number(properties.lon);
  const formatted = typeof properties.formatted === 'string' ? properties.formatted.trim() : '';
  const name = typeof properties.name === 'string' ? properties.name.trim() : '';
  const state = normalizeLocationText(typeof properties.state === 'string' ? properties.state : '');
  const locationLabels = [
    properties.name,
    properties.formatted,
    properties.country,
    properties.country_name,
    properties.state,
    properties.city,
    properties.municipality,
    properties.county,
    properties.district,
    properties.city_district,
    properties.state_district,
    properties.suburb,
    properties.neighbourhood,
    properties.neighborhood,
    properties.quarter,
    properties.locality,
    properties.place,
    properties.address_line1,
    properties.address_line2,
    properties.other_names,
  ].flatMap(locationStrings).map(normalizeLocationText);
  const countryCode = typeof properties.country_code === 'string'
    ? properties.country_code.trim().toLocaleLowerCase()
    : '';
  const countryNames = [properties.country, properties.country_name]
    .flatMap(locationStrings)
    .map(normalizeLocationText);
  const hasGreeceCountryName = countryNames.length === 0 || countryNames.some((label) =>
    label === 'gr' || label.includes('greece') || label.includes('ελλαδ'),
  );
  const hasAthensAreaContext = locationLabels.some((label) =>
    /\b(attica|athens|athina|athinon)\b/.test(label) ||
    /αττικ|αθην/.test(label),
  );
  const hasSupportedLocationDetails = Boolean(formatted || name || locationLabels.length);
  if (
    (countryCode !== '' && countryCode !== 'gr') ||
    (countryCode === '' && !hasGreeceCountryName) ||
    !hasSupportedLocationDetails ||
    (state !== '' && !state.includes('attica') && !state.includes('attik') && !/αττικ/.test(state) && !hasAthensAreaContext) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    !isAthensCoordinate(lat, lon)
  ) return null;
  return {
    id: typeof properties.place_id === 'string' ? properties.place_id : `${lat},${lon}`,
    name: formatted || name,
    lat,
    lon,
  };
}

function locationStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(locationStrings);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(locationStrings);
  return [];
}

function normalizeLocationText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

function resultTypePriority(value: unknown): number {
  if (typeof value !== 'string') return 0;
  const type = value.toLocaleLowerCase().replace(/[\s-]+/g, '_');
  if (['neighbourhood', 'neighborhood'].includes(type)) return 800;
  if (['suburb', 'quarter', 'district', 'city_district', 'state_district'].includes(type)) return 700;
  if (['locality', 'municipality', 'administrative', 'place', 'city', 'county', 'village', 'town'].includes(type)) return 600;
  if (['street', 'road'].includes(type)) return 150;
  if (['address', 'building', 'amenity', 'commercial', 'house'].includes(type)) return -500;
  return 100;
}

function locationFieldValues(properties: GeocodeProperties): string[] {
  return [
    properties.name,
    properties.suburb,
    properties.neighbourhood,
    properties.neighborhood,
    properties.quarter,
    properties.district,
    properties.city_district,
    properties.state_district,
    properties.locality,
    properties.place,
    properties.municipality,
    properties.county,
    properties.city,
    properties.other_names,
  ].flatMap(locationStrings).map(normalizeLocationText);
}

function localityFieldPriority(properties: GeocodeProperties): number {
  const localityFields = [
    properties.suburb,
    properties.neighbourhood,
    properties.neighborhood,
    properties.quarter,
    properties.district,
    properties.city_district,
    properties.state_district,
    properties.locality,
    properties.place,
    properties.municipality,
    properties.county,
  ];
  return localityFields.some((field) => locationStrings(field).some((label) => label.trim())) ? 500 : 0;
}

function isNeighborhoodCandidate(value: unknown, area: string): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const properties = value as GeocodeProperties;
  const resultType = typeof properties.result_type === 'string'
    ? properties.result_type.toLocaleLowerCase().replace(/[\s-]+/g, '_')
    : '';
  const localityTypes = new Set([
    'neighbourhood', 'neighborhood', 'suburb', 'quarter', 'district', 'city_district',
    'state_district', 'locality', 'municipality', 'administrative', 'place', 'city',
    'county', 'village', 'town',
  ]);
  if (['address', 'building', 'amenity', 'commercial', 'house', 'street', 'road'].includes(resultType)) {
    return false;
  }
  const areaNames = suggestedAthensAreas.flatMap((name) =>
    normalizeLocationText(name) === normalizeLocationText(area) ||
    normalizeLocationText(suggestedAreaAliases[name]) === normalizeLocationText(area)
      ? [normalizeLocationText(name), normalizeLocationText(suggestedAreaAliases[name])]
      : [],
  );
  const matchesArea = (label: string) => areaNames.some((areaName) =>
    label === areaName || label.includes(areaName) || areaName.includes(label),
  );
  const directNames = [properties.name, properties.other_names]
    .flatMap(locationStrings)
    .map(normalizeLocationText);
  const localityFields = [
    properties.suburb,
    properties.neighbourhood,
    properties.neighborhood,
    properties.quarter,
    properties.district,
    properties.city_district,
    properties.state_district,
    properties.locality,
    properties.place,
    properties.municipality,
    properties.county,
    properties.city,
  ].flatMap(locationStrings).map(normalizeLocationText);
  const directNameMatches = directNames.some(matchesArea);
  const localityFieldMatches = localityFields.some(matchesArea);
  return (localityTypes.has(resultType) || localityFieldMatches) && (directNameMatches || localityFieldMatches);
}

function rankLocationResult(value: unknown, query: string): number {
  if (typeof value !== 'object' || value === null) return 0;
  const properties = value as GeocodeProperties;
  const queryText = normalizeLocationText(query);
  const resultType = resultTypePriority(properties.result_type);
  const queryFields = [...locationFieldValues(properties), ...locationStrings(properties.formatted).map(normalizeLocationText)];
  const exactMatch = queryFields.some((field) => field === queryText);
  const containsMatch = queryFields.some((field) => field.includes(queryText) || queryText.includes(field));
  return resultType + localityFieldPriority(properties) + (exactMatch ? 200 : containsMatch ? 100 : 0);
}

async function geocodeLocations(
  normalized: string,
  limit: number,
  language: GeoapifyLanguage,
  requireNeighborhood = false,
): Promise<LocationSearchResult[]> {
  const cacheKey = `${normalized.toLocaleLowerCase()}|${limit}|${language}|${requireNeighborhood}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  const url = new URL(geocodingUrl);
  url.search = new URLSearchParams({
    text: `${normalized}, Athens, Greece`,
    filter: athensFilter,
    limit: String(limit),
    lang: language,
    format: 'json',
    apiKey: getApiKey(),
  }).toString();
  const payload = await requestJson(url);
  if (typeof payload !== 'object' || payload === null || !('results' in payload) || !Array.isArray(payload.results)) {
    throw new Error('Geoapify returned an invalid location response. Please try again.');
  }
  const results = payload.results
    .map((value, index) => ({ value, index, result: geocodeResult(value) }))
    .filter((item): item is { value: unknown; index: number; result: LocationSearchResult } => item.result !== null)
    .filter((item) => !requireNeighborhood || isNeighborhoodCandidate(item.value, normalized))
    .sort((left, right) =>
      rankLocationResult(right.value, normalized) - rankLocationResult(left.value, normalized) ||
      left.index - right.index,
    )
    .map((item) => item.result);
  geocodeCache.set(cacheKey, results);
  return results;
}

export async function searchLocations(query: string, language: GeoapifyLanguage = 'en'): Promise<LocationSearchResult[]> {
  const normalized = query.trim().replace(/\s+/g, ' ');
  if (!normalized) throw new Error('Enter an Athens neighbourhood or area to search.');
  return geocodeLocations(normalized, locationResultsLimit, language);
}

export async function resolveSuggestedArea(area: string, language: GeoapifyLanguage = 'en'): Promise<LocationSearchResult> {
  const areaQuery = area.trim();
  const normalizedArea = suggestedAthensAreas.find((suggestion) =>
    suggestion.toLocaleLowerCase() === areaQuery.toLocaleLowerCase() ||
    normalizeLocationText(suggestedAreaAliases[suggestion]) === normalizeLocationText(areaQuery),
  );
  if (!normalizedArea) throw new Error('Choose a neighbourhood from the suggested Athens areas.');

  const searchTerm = language === 'el' ? suggestedAreaAliases[normalizedArea] : normalizedArea;
  const [result] = await geocodeLocations(searchTerm, locationResultsLimit, language, true);
  if (!result) {
    throw new Error(`Geoapify could not verify ${normalizedArea} as a location in Athens, Greece.`);
  }
  return { ...result, name: `${normalizedArea}, Athens, Greece` };
}

function placeCategory(categories: string[]): PlaceCategory | null {
  if (categories.some((category) => category.startsWith('catering.cafe'))) return 'cafe';
  if (categories.some((category) =>
    category.startsWith('catering.restaurant') ||
    category.startsWith('catering.fast_food') ||
    category.startsWith('catering.food_court') ||
    category.startsWith('catering.ice_cream'),
  )) return 'restaurant';
  if (categories.some((category) =>
    category.startsWith('catering.bar') ||
    category.startsWith('catering.pub') ||
    category.startsWith('catering.biergarten') ||
    category.startsWith('catering.taproom'),
  )) return 'bar';
  if (categories.some((category) =>
    category.startsWith('entertainment.museum') ||
    category.startsWith('entertainment.culture') ||
    category.startsWith('tourism.museum') ||
    category.startsWith('tourism.gallery'),
  )) return 'museum';
  if (categories.some((category) =>
    category.startsWith('tourism.attraction') ||
    category.startsWith('tourism.viewpoint') ||
    category.startsWith('tourism.sights') ||
    category.startsWith('historic'),
  )) return 'attraction';
  if (categories.some((category) => category.startsWith('commercial'))) return 'shopping';
  if (categories.some((category) =>
    category.startsWith('sport') ||
    category.startsWith('leisure.sports_centre') ||
    category.startsWith('leisure.fitness_centre') ||
    category.startsWith('leisure.swimming_pool'),
  )) return 'sport';
  if (categories.some((category) =>
    category.startsWith('leisure.park') ||
    category.startsWith('leisure.garden') ||
    category.startsWith('natural'),
  )) return 'park';
  if (categories.some((category) =>
    category.startsWith('entertainment') ||
    category.startsWith('leisure.bowling_alley') ||
    category.startsWith('leisure.escape_game'),
  )) return 'entertainment';
  if (categories.some((category) =>
    category.startsWith('activity') ||
    category.startsWith('leisure'),
  )) return 'activity';
  return null;
}

function validWebsite(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function validHttpUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function rawSourceProperties(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || !('raw' in value)) return {};
  const raw = value.raw;
  return typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {};
}

function sourceText(...values: unknown[]): string {
  return values.find((value): value is string => typeof value === 'string' && Boolean(value.trim()))?.trim() ?? '';
}

function validRating(value: unknown): number | undefined {
  const rating = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : NaN;
  return Number.isFinite(rating) && rating >= 0 && rating <= 5 ? rating : undefined;
}

function validRatingCount(value: unknown): number | undefined {
  const count = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : NaN;
  return Number.isSafeInteger(count) && count > 0 ? count : undefined;
}

function placeFromFeature(value: unknown, origin: Pick<LocationSelection, 'lat' | 'lon'>): GeoapifyPlace | null {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('properties' in value) ||
    typeof value.properties !== 'object' ||
    value.properties === null
  ) return null;
  const properties = value.properties as PlaceProperties;
  const lat = Number(properties.lat);
  const lon = Number(properties.lon);
  const name = typeof properties.name === 'string' ? properties.name.trim() : '';
  const categories = Array.isArray(properties.categories)
    ? properties.categories.filter((category): category is string => typeof category === 'string')
    : [];
  const category = placeCategory(categories);
  if (!name || !category || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const raw = rawSourceProperties(properties.datasource);

  const address = typeof properties.formatted === 'string' && properties.formatted.trim()
    ? properties.formatted
    : [properties.address_line1, properties.address_line2]
      .filter((line): line is string => typeof line === 'string' && Boolean(line.trim()))
      .join(', ') || 'Address unavailable';
  const mapUrl = new URL('https://www.openstreetmap.org/');
  mapUrl.searchParams.set('mlat', String(lat));
  mapUrl.searchParams.set('mlon', String(lon));
  mapUrl.hash = `map=18/${lat}/${lon}`;

  return {
    id: typeof properties.place_id === 'string' ? properties.place_id : `${lat},${lon}`,
    name,
    category,
    sourceCategories: categories,
    lat,
    lon,
    address,
    website: validWebsite(properties.website),
    description: sourceText(properties.description, raw.description),
    openingHours: sourceText(properties.opening_hours, raw.opening_hours),
    price: sourceText(properties.price, raw.charge, raw.price, raw.fee === 'no' ? 'Free' : ''),
    rating: validRating(properties.rating) ?? validRating(raw.rating),
    ratingCount: validRatingCount(properties.review_count) ?? validRatingCount(raw.review_count),
    photoUrl: validHttpUrl(properties.image ?? raw.image),
    mapUrl: mapUrl.toString(),
    distanceKm: distanceBetweenKm(origin.lat, origin.lon, lat, lon),
    interestMatchCount: 0,
    interestParticipantCount: 0,
    preferenceMatchCount: 0,
    preferenceParticipantCount: 0,
    budgetMatchCount: 0,
    budgetParticipantCount: 0,
  };
}

const interestCategories: Record<string, string[]> = {
  Coffee: ['catering.cafe'],
  Cafés: ['catering.cafe'],
  Food: ['catering.restaurant', 'catering.fast_food', 'catering.food_court', 'catering.ice_cream'],
  Restaurants: ['catering.restaurant', 'catering.fast_food', 'catering.food_court', 'catering.ice_cream'],
  Drinks: ['catering.bar', 'catering.pub', 'catering.biergarten', 'catering.taproom'],
  'Bars & nightlife': ['catering.bar', 'catering.pub', 'catering.biergarten', 'catering.taproom', 'entertainment.nightclub'],
  Outdoors: ['leisure', 'sport', 'natural', 'national_park'],
  'Parks & outdoors': ['leisure.park', 'leisure.garden', 'natural'],
  Entertainment: ['entertainment', 'activity', 'tourism'],
  'Museums & culture': ['entertainment.museum', 'entertainment.culture', 'tourism.museum', 'tourism.gallery'],
  Sightseeing: ['tourism.attraction', 'tourism.viewpoint', 'tourism.sights', 'historic'],
  Shopping: ['commercial'],
  Sports: ['sport', 'leisure.sports_centre', 'leisure.fitness_centre', 'leisure.swimming_pool'],
};

function hasCategory(place: GeoapifyPlace, prefixes: string[]): boolean {
  return place.sourceCategories.some((category) => prefixes.some((prefix) => category.startsWith(prefix)));
}

function moodCategoryFit(place: GeoapifyPlace, moods: string[]): boolean {
  return moods.some((mood) => {
    if (mood === 'Chill') {
      return place.category === 'cafe' || hasCategory(place, ['leisure.park', 'entertainment.culture', 'entertainment.museum']);
    }
    if (mood === 'Social') return place.category === 'restaurant' || place.category === 'bar' || place.category === 'cafe';
    if (mood === 'Adventurous') return hasCategory(place, ['activity', 'entertainment', 'sport', 'leisure']);
    if (mood === 'Treat yourself') return place.category === 'restaurant' || place.category === 'cafe' || place.category === 'bar';
    return false;
  });
}

function timeCategoryFit(place: GeoapifyPlace, times: string[]): boolean {
  return times.some((time) => {
    if (time === '30 minutes') return ['cafe', 'park'].includes(place.category) || hasCategory(place, ['catering.fast_food']);
    if (time === '1 hour') return ['cafe', 'restaurant', 'park', 'shopping'].includes(place.category);
    if (time === '2 hours') return ['restaurant', 'bar', 'museum', 'attraction', 'sport', 'entertainment', 'activity'].includes(place.category);
    if (time === '4+ hours') return ['attraction', 'sport', 'park', 'entertainment', 'activity'].includes(place.category);
    return false;
  });
}

function budgetMaximum(preference: string): number | null {
  if (preference === 'Free') return 0;
  if (preference === '€20+') return Number.POSITIVE_INFINITY;
  const custom = preference.match(/€\s*(\d+(?:[.,]\d{1,2})?)/);
  if (!custom) return null;
  const amounts = [...preference.matchAll(/\d+(?:[.,]\d{1,2})?/g)]
    .map((match) => Number(match[0].replace(',', '.')));
  return amounts.length ? Math.max(...amounts) : Number(custom[1].replace(',', '.'));
}

function knownPrice(price = ''): number | null {
  if (/^(free|no fee)$/i.test(price.trim())) return 0;
  const amounts = [...price.matchAll(/\d+(?:[.,]\d{1,2})?/g)]
    .map((match) => Number(match[0].replace(',', '.')));
  return amounts.length ? Math.max(...amounts) : null;
}

export function rankPlaces(
  places: GeoapifyPlace[],
  members: MemberPreferences[],
  origin: Pick<LocationSelection, 'lat' | 'lon'>,
): GeoapifyPlace[] {
  return places.map((place) => {
    const interestedMembers = members.filter((member) => (member.categories?.length ?? 0) > 0);
    const interestMatchCount = interestedMembers.filter((member) =>
      member.categories?.some((interest) =>
        interestCategories[interest]?.some((prefix) => hasCategory(place, [prefix])),
      ),
    ).length;
    const preferenceMembers = members.filter((member) => (member.mood?.length ?? 0) > 0 || (member.time?.length ?? 0) > 0);
    const preferenceMatchCount = preferenceMembers.filter((member) =>
      moodCategoryFit(place, member.mood ?? []) || timeCategoryFit(place, member.time ?? []),
    ).length;
    const budgetMatches = members.map((member) => {
      if (!member.budget?.length) return null;
      const price = knownPrice(place.price);
      if (price === null) return null;
      const maximums = member.budget.map(budgetMaximum).filter((value): value is number => value !== null);
      return maximums.length ? price <= Math.max(...maximums) : null;
    }).filter((match): match is boolean => match !== null);
    return {
      ...place,
      distanceKm: distanceBetweenKm(origin.lat, origin.lon, place.lat, place.lon),
      interestMatchCount,
      interestParticipantCount: interestedMembers.length,
      preferenceMatchCount,
      preferenceParticipantCount: preferenceMembers.length,
      budgetMatchCount: budgetMatches.filter(Boolean).length,
      budgetParticipantCount: budgetMatches.length,
      budgetPreferenceParticipantCount: members.filter((member) => (member.budget?.length ?? 0) > 0).length,
    };
  }).sort((a, b) =>
    (b.interestMatchCount / Math.max(1, b.interestParticipantCount)) -
      (a.interestMatchCount / Math.max(1, a.interestParticipantCount)) ||
    ((b.budgetMatchCount ?? 0) / Math.max(1, b.budgetParticipantCount ?? 0)) -
      ((a.budgetMatchCount ?? 0) / Math.max(1, a.budgetParticipantCount ?? 0)) ||
    (b.preferenceMatchCount / Math.max(1, b.preferenceParticipantCount)) -
      (a.preferenceMatchCount / Math.max(1, a.preferenceParticipantCount)) ||
    a.distanceKm - b.distanceKm ||
    a.name.localeCompare(b.name),
  ).slice(0, maxRecommendations);
}

function distanceBetweenKm(latA: number, lonA: number, latB: number, lonB: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDifference = radians(latB - latA);
  const longitudeDifference = radians(lonB - lonA);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(radians(latA)) * Math.cos(radians(latB)) * Math.sin(longitudeDifference / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function normalizedPlaceName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function deduplicatePlaces(places: GeoapifyPlace[]): GeoapifyPlace[] {
  const uniquePlaces: GeoapifyPlace[] = [];
  const placeIds = new Set<string>();
  for (const place of places) {
    const name = normalizedPlaceName(place.name);
    const duplicate = placeIds.has(place.id) || uniquePlaces.some((existing) =>
      normalizedPlaceName(existing.name) === name &&
      distanceBetweenKm(existing.lat, existing.lon, place.lat, place.lon) <= 0.05,
    );
    if (!duplicate) {
      uniquePlaces.push(place);
      placeIds.add(place.id);
    }
  }
  return uniquePlaces;
}

export async function fetchNearbyPlaces(lat: number, lon: number, language: GeoapifyLanguage = 'en'): Promise<GeoapifyPlace[]> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !isAthensCoordinate(lat, lon)) {
    throw new Error('Choose a valid meeting area in Athens, Greece before searching for places.');
  }
  const cacheKey = `${lat.toFixed(5)},${lon.toFixed(5)}|${language}`;
  const cached = placesCache.get(cacheKey);
  if (cached) return cached;

  const url = new URL(placesUrl);
  url.search = new URLSearchParams({
    categories: [
      'catering.cafe',
      'catering.restaurant',
      'catering.fast_food',
      'catering.bar',
      'catering.pub',
      'catering.biergarten',
      'catering.taproom',
      'entertainment',
      'activity',
      'leisure',
      'commercial',
      'tourism',
      'historic',
      'natural',
      'sport.sports_centre',
      'sport.fitness',
      'sport.swimming_pool',
    ].join(','),
    filter: `circle:${lon},${lat},${searchRadiusMeters}`,
    limit: String(placesLimit),
    lang: language,
    apiKey: getApiKey(),
  }).toString();
  const payload = await requestJson(url);
  if (typeof payload !== 'object' || payload === null || !('features' in payload) || !Array.isArray(payload.features)) {
    throw new Error('Geoapify returned an invalid places response. Please try again.');
  }

  const places = deduplicatePlaces(payload.features
    .map((feature) => placeFromFeature(feature, { lat, lon }))
    .filter((place): place is GeoapifyPlace => place !== null)
    .filter((place) => place.distanceKm <= searchRadiusMeters / 1000))
    .slice(0, placesLimit);
  placesCache.set(cacheKey, places);
  return places;
}
