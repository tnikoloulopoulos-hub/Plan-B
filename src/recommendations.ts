import listings from './businessListings.json';
import type { PlaceCategory } from './data';

export type GroupPreferences = {
  budget: string[];
  time: string[];
  mood: string[];
  categories: string[];
};

export type ActivitySuggestion = {
  id: string;
  category: PlaceCategory;
  title: string;
  description: string;
  area: string;
  source: string;
  matchedParticipants: number;
  participantCount: number;
};

type BusinessListing = (typeof listings)[number];

const categoryBySourceLabel: Record<string, PlaceCategory> = {
  'Καφέ': 'cafe',
  'Εστιατόρια': 'restaurant',
  'Μπαρ / ποτό': 'bar',
  'Μουσεία / πολιτισμός': 'museum',
  'Αξιοθέατα': 'attraction',
  'Αγορές': 'shopping',
  'Αθλητισμός': 'sport',
  'Ψυχαγωγία': 'entertainment',
  'Πάρκα / υπαίθριες δραστηριότητες': 'park',
  Brunch: 'brunch',
};

const categoryByPreferenceLabel: Record<string, PlaceCategory> = {
  'Museums & culture': 'museum',
  'Bars & nightlife': 'bar',
  'Cafés': 'cafe',
  Restaurants: 'restaurant',
  Sightseeing: 'attraction',
  Shopping: 'shopping',
  Sports: 'sport',
  Entertainment: 'entertainment',
  'Parks & outdoors': 'park',
  Brunch: 'brunch',
};

const moodSuitability: Partial<Record<PlaceCategory, string[]>> = {
  cafe: ['Chill', 'Social', 'Treat yourself'],
  restaurant: ['Social', 'Treat yourself'],
  bar: ['Chill', 'Social', 'Treat yourself'],
  museum: ['Chill', 'Adventurous', 'Treat yourself'],
  attraction: ['Chill', 'Adventurous', 'Social'],
  shopping: ['Adventurous', 'Social', 'Treat yourself'],
  sport: ['Adventurous', 'Social'],
  entertainment: ['Chill', 'Social', 'Treat yourself'],
  park: ['Chill', 'Adventurous'],
  brunch: ['Chill', 'Social', 'Treat yourself'],
};

const timeSuitability: Record<string, PlaceCategory[]> = {
  '30 minutes': ['cafe', 'attraction', 'shopping', 'park', 'brunch'],
  '1 hour': ['cafe', 'restaurant', 'bar', 'museum', 'attraction', 'shopping', 'park', 'brunch'],
  '2 hours': ['restaurant', 'bar', 'museum', 'attraction', 'sport', 'entertainment', 'park', 'brunch'],
  '4+ hours': ['restaurant', 'bar', 'museum', 'attraction', 'sport', 'entertainment'],
};

export const businessListings: BusinessListing[] = listings;
export const businessListingIds = new Set(listings.map((listing) => listing.id));
export const athensAreas = [...new Set(listings.map((listing) => listing.area))]
  .sort((left, right) => left.localeCompare(right, 'el'));

function normalizeArea(area: string): string {
  return area.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('el').replace(/\s+/g, ' ');
}

export function canonicalizeArea(area: string): string {
  const cleanArea = area.trim();
  return athensAreas.find((knownArea) => normalizeArea(knownArea) === normalizeArea(cleanArea)) ?? '';
}

export function areasMatch(left: string, right: string): boolean {
  const canonicalLeft = canonicalizeArea(left);
  const canonicalRight = canonicalizeArea(right);
  return athensAreas.some((area) => area === canonicalLeft && area === canonicalRight);
}

function isBusinessListingCategory(category: string): category is keyof typeof categoryBySourceLabel {
  return category in categoryBySourceLabel;
}

export function generateRecommendations(members: GroupPreferences[], area: string): ActivitySuggestion[] {
  const selectedArea = canonicalizeArea(area);
  if (!members.length || !athensAreas.includes(selectedArea)) return [];

  const selectedCategories = new Set(
    members.flatMap((member) => member.categories.map((category) => categoryByPreferenceLabel[category]).filter(Boolean)),
  );

  return listings
    .filter((listing) => listing.area === selectedArea && isBusinessListingCategory(listing.sourceCategory))
    .filter((listing) => selectedCategories.size === 0 || selectedCategories.has(categoryBySourceLabel[listing.sourceCategory]))
    .map((listing) => {
      const category = categoryBySourceLabel[listing.sourceCategory];
      let score = 0;
      let matchedParticipants = 0;

      for (const member of members) {
        const selectedMemberCategories = member.categories
          .map((label) => categoryByPreferenceLabel[label])
          .filter(Boolean);
        const matchedInterest = selectedMemberCategories.includes(category);
        if (matchedInterest) {
          score += 4;
          matchedParticipants += 1;
        }
        if (member.mood.length && member.mood.some((mood) => moodSuitability[category]?.includes(mood))) score += 1;
        if (member.time.length && member.time.some((time) => timeSuitability[time]?.includes(category))) score += 1;
      }

      return {
        suggestion: {
          id: listing.id,
          category,
          title: listing.name,
          description: listing.details,
          area: listing.area,
          source: listing.source,
          matchedParticipants,
          participantCount: members.length,
        },
        score,
      };
    })
    .sort((left, right) => right.score - left.score || left.suggestion.title.localeCompare(right.suggestion.title))
    .map(({ suggestion }) => suggestion);
}
