import { describe, expect, it } from 'vitest';
import {
  areasMatch,
  athensAreas,
  businessListings,
  canonicalizeArea,
  generateRecommendations,
} from './recommendations';

describe('dataset-backed group recommendations', () => {
  it('loads all curated records and derives areas from the dataset', () => {
    expect(businessListings).toHaveLength(523);
    expect(athensAreas).toHaveLength(33);
    expect(athensAreas).toContain('Παγκράτι');
    expect(athensAreas).toContain('Μοναστηράκι / Ψυρρή');
  });

  it('can categorize every source listing without dropping workbook records', () => {
    const allListings = athensAreas.flatMap((area) => generateRecommendations([
      { categories: [], mood: [], time: [], budget: [] },
    ], area));

    expect(allListings).toHaveLength(businessListings.length);
    expect(new Set(allListings.map((listing) => listing.category)).size).toBe(10);
  });

  it('returns actual listings only from the selected area and chosen interests', () => {
    const recommendations = generateRecommendations([
      { categories: ['Cafés', 'Restaurants'], mood: ['Chill'], time: ['1 hour'], budget: ['€10–20'] },
      { categories: ['Restaurants'], mood: ['Adventurous'], time: ['30 minutes'], budget: ['Free'] },
    ], 'Παγκράτι');

    expect(recommendations.length).toBeGreaterThan(0);
    expect(recommendations.some((listing) => listing.title === 'OHH BOY')).toBe(true);
    expect(recommendations.every((listing) => listing.area === 'Παγκράτι')).toBe(true);
    expect(recommendations.every((listing) => ['cafe', 'restaurant'].includes(listing.category))).toBe(true);
    expect(recommendations.every((listing) => listing.source.length > 0 && listing.description.length > 0)).toBe(true);
    expect(recommendations.every((listing) => !('lat' in listing) && !('lon' in listing) && !('distanceKm' in listing))).toBe(true);
  });

  it('does not fall back to unrelated areas or make up listings for unsupported areas', () => {
    const member = { categories: [], mood: [], time: [], budget: [] };
    const pangrati = generateRecommendations([member], 'Παγκράτι');

    expect(pangrati.length).toBeGreaterThan(0);
    expect(generateRecommendations([member], 'Unknown Athens area')).toEqual([]);
    expect(areasMatch('Παγκράτι', 'Παγκράτι')).toBe(true);
    expect(areasMatch('Παγκράτι', 'Κολωνάκι')).toBe(false);
    expect(areasMatch('Unknown Athens area', 'Unknown Athens area')).toBe(false);
    expect(canonicalizeArea('Koukaki')).toBe('');
  });

  it('returns no listings when selected interests have no matching dataset records in the chosen area', () => {
    expect(generateRecommendations([
      { categories: ['Sports'], mood: [], time: [], budget: [] },
    ], 'Παγκράτι')).toEqual([]);
  });
});
