import listings from './businessListings.json';
import modelData from './knnModel.json';
import type { PlaceCategory } from './data';

export type GroupPreferences = {
  budget: string[];
  time: string[];
  mood: string[];
  categories: string[];
};

export type RecommendationProfile = {
  groupSize: number;
  occasion: string;
  members: GroupPreferences[];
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
  interestProbability?: number;
};

type BusinessListing = (typeof listings)[number];
type KnnSchema = {
  occasion: string[];
  budgetChoice: string[];
  mood: string[];
  area: string[];
  selectedCategory: string[];
  candidateCategory: string[];
  budgetChoiceDefaultMaximumEur: Record<string, number>;
  defaultMaximumBudgetPerPersonEur: number;
  numericScales: {
    groupSize: number[];
    maxBudgetPerPersonEur: number[];
    availableTimeMinutes: number[];
  };
};
type KnnModel = {
  version: number;
  algorithm: string;
  k: number;
  featureNames: string[];
  compactFeatureCount: number;
  schema: KnnSchema;
  trainingRows: number;
  sourceRows: number;
  excludedOutOfAreaRows: number;
  positiveLabels: number;
  trainingVectorsBase64: string;
  trainingLabelsBase64: string;
  areaRowIndices: Record<string, number[]>;
};

const model: KnnModel = modelData;
const featureCount = model.compactFeatureCount;
const trainingVectors = decodeBase64(model.trainingVectorsBase64);
const trainingLabels = decodeBase64(model.trainingLabelsBase64);

if (model.version !== 2 || model.algorithm !== 'uniform-euclidean-knn-compact') {
  throw new Error('Unsupported Plan B K-NN model format.');
}
if (
  featureCount !== 10 ||
  trainingVectors.length !== model.trainingRows * featureCount ||
  trainingLabels.length !== model.trainingRows
) {
  throw new Error('Plan B K-NN model feature and label dimensions do not match.');
}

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
  Cafés: 'cafe',
  Restaurants: 'restaurant',
  Sightseeing: 'attraction',
  Shopping: 'shopping',
  Sports: 'sport',
  Entertainment: 'entertainment',
  'Parks & outdoors': 'park',
  Brunch: 'brunch',
};

const categoryByPlaceCategory: Record<PlaceCategory, string> = {
  cafe: 'Καφέ',
  restaurant: 'Εστιατόρια',
  bar: 'Μπαρ και νυχτερινή ζωή',
  museum: 'Μουσεία και πολιτισμός',
  attraction: 'Αξιοθέατα',
  shopping: 'Αγορές',
  sport: 'Αθλητισμός',
  entertainment: 'Ψυχαγωγία',
  park: 'Πάρκα και υπαίθριες δραστηριότητες',
  brunch: 'Καφέ',
  activity: 'Ψυχαγωγία',
};

const occasionByAppLabel: Record<string, string> = {
  'Just because': 'Χωρίς ιδιαίτερο λόγο',
  Birthday: 'Γενέθλια',
  'Coffee catch-up': 'Καφές και κουβέντα',
  'After hours': 'Βραδινή έξοδος',
};

const moodByAppLabel: Record<string, string> = {
  Chill: 'Χαλαρά',
  Social: 'Κοινωνικά',
  Adventurous: 'Περιπέτεια',
  'Treat yourself': 'Κακομάθετε τον εαυτό σας',
};

const budgetByAppLabel: Record<string, string> = {
  Free: 'Δωρεάν',
  '€1–10': '€1–10',
  '€10–20': '€10–20',
  '€20+': '€20+',
};

const timeByAppLabel: Record<string, number> = {
  '30 minutes': 30,
  '1 hour': 60,
  '2 hours': 120,
  '4+ hours': 240,
};

export const businessListings: BusinessListing[] = listings;
export const businessListingIds = new Set(listings.map((listing) => listing.id));
export const athensAreas = [...new Set(listings.map((listing) => listing.area))]
  .sort((left, right) => left.localeCompare(right, 'el'));
export const knnTrainingInfo = {
  algorithm: model.algorithm,
  k: model.k,
  trainingRows: model.trainingRows,
  sourceRows: model.sourceRows,
  excludedOutOfAreaRows: model.excludedOutOfAreaRows,
  featureNames: model.featureNames,
  positiveLabels: model.positiveLabels,
};

function decodeBase64(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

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

function scaledByte(value: number, [minimum, maximum]: number[]): number {
  const bounded = Math.min(maximum, Math.max(minimum, value));
  return Math.round(255 * (bounded - minimum) / (maximum - minimum));
}

function categoryIndex(values: string[], selected: string | undefined): number {
  const index = selected === undefined ? -1 : values.indexOf(selected);
  return index < 0 ? 255 : index;
}

function getBudgetFeatures(budget: string[]) {
  const customBudget = budget.find((choice) => choice.startsWith('Custom €'));
  if (customBudget) {
    const maximum = Number(customBudget.replace('Custom €', ''));
    if (Number.isFinite(maximum) && maximum >= 0) {
      const selectedChoice = budget.find((choice) => choice in budgetByAppLabel);
      const choice = selectedChoice
        ? budgetByAppLabel[selectedChoice]
        : maximum === 0 ? 'Δωρεάν' : maximum <= 10 ? '€1–10' : maximum <= 20 ? '€10–20' : '€20+';
      return { choice, maximum };
    }
  }

  const selectedChoice = budget.find((choice) => choice in budgetByAppLabel);
  const trainingChoice = selectedChoice ? budgetByAppLabel[selectedChoice] : undefined;
  return {
    choice: trainingChoice,
    maximum: trainingChoice
      ? model.schema.budgetChoiceDefaultMaximumEur[trainingChoice]
      : model.schema.defaultMaximumBudgetPerPersonEur,
  };
}

function encodeMemberProfile(
  profile: RecommendationProfile,
  member: GroupPreferences,
  area: string,
  candidateCategory: PlaceCategory,
): Uint8Array {
  const budget = getBudgetFeatures(member.budget);
  const candidateTrainingCategory = categoryByPlaceCategory[candidateCategory];
  const selectedTrainingCategories = new Set(
    member.categories
      .map((label) => categoryByPreferenceLabel[label])
      .filter((category): category is PlaceCategory => Boolean(category))
      .map((category) => categoryByPlaceCategory[category]),
  );
  const mood = member.mood.map((label) => moodByAppLabel[label]).filter(Boolean);
  const selectedTime = member.time.find((label) => label in timeByAppLabel);
  const timeMinutes = selectedTime ? timeByAppLabel[selectedTime] : 120;
  const occasion = occasionByAppLabel[profile.occasion];
  let selectedCategoryMask = 0;
  for (let index = 0; index < model.schema.selectedCategory.length; index += 1) {
    if (selectedTrainingCategories.has(model.schema.selectedCategory[index])) {
      selectedCategoryMask |= 1 << index;
    }
  }
  const features = [
    categoryIndex(model.schema.occasion, occasion),
    categoryIndex(model.schema.budgetChoice, budget.choice),
    categoryIndex(model.schema.mood, mood[0]),
    categoryIndex(model.schema.area, area),
    selectedCategoryMask & 255,
    selectedCategoryMask >>> 8,
    categoryIndex(model.schema.candidateCategory, candidateTrainingCategory),
    scaledByte(profile.groupSize, model.schema.numericScales.groupSize),
    scaledByte(budget.maximum, model.schema.numericScales.maxBudgetPerPersonEur),
    scaledByte(timeMinutes, model.schema.numericScales.availableTimeMinutes),
  ];

  if (features.length !== featureCount) {
    throw new Error(`K-NN query has ${features.length} features; expected ${featureCount}.`);
  }
  return Uint8Array.from(features);
}

function popcount(value: number): number {
  let remaining = value;
  let count = 0;
  while (remaining) {
    count += remaining & 1;
    remaining >>>= 1;
  }
  return count;
}

function squaredDistance(query: Uint8Array, trainingOffset: number): number {
  let distance = 0;
  const categoricalGroups: [number, number][] = [
    [0, model.schema.occasion.length],
    [1, model.schema.budgetChoice.length],
    [2, model.schema.mood.length],
    [3, model.schema.area.length],
    [6, model.schema.candidateCategory.length],
  ];
  for (const [feature, vocabularySize] of categoricalGroups) {
    const left = query[feature];
    const right = trainingVectors[trainingOffset + feature];
    if (left !== right) {
      distance += left >= vocabularySize || right >= vocabularySize ? 255 ** 2 : 2 * 255 ** 2;
    }
  }
  const queryCategoryMask = query[4] | (query[5] << 8);
  const trainingCategoryMask = trainingVectors[trainingOffset + 4] |
    (trainingVectors[trainingOffset + 5] << 8);
  distance += popcount(queryCategoryMask ^ trainingCategoryMask) * 255 ** 2;
  for (const feature of [7, 8, 9]) {
    const difference = query[feature] - trainingVectors[trainingOffset + feature];
    distance += difference * difference;
  }
  return distance;
}

function predictMemberInterest(query: Uint8Array, area: string): number {
  const areaRows = model.areaRowIndices[area] ?? [];
  if (!areaRows.length) return 0;
  const nearest: { distance: number; row: number }[] = [];

  for (const row of areaRows) {
    const start = row * featureCount;
    const distance = squaredDistance(query, start);
    nearest.push({ distance, row });
  }

  nearest.sort((left, right) => left.distance - right.distance || left.row - right.row);
  const k = Math.min(model.k, nearest.length);
  let interestedNeighbors = 0;
  for (let index = 0; index < k; index += 1) interestedNeighbors += trainingLabels[nearest[index].row];
  return interestedNeighbors / k;
}

function isSelectedCategory(category: PlaceCategory, selectedCategories: Set<PlaceCategory>): boolean {
  return selectedCategories.has(category) || (category === 'brunch' && selectedCategories.has('cafe'));
}

export function estimateInterestLikelihood(
  profile: RecommendationProfile,
  area: string,
  candidateCategory: PlaceCategory,
): number {
  const canonicalArea = canonicalizeArea(area);
  if (
    !canonicalArea ||
    !profile.members.length ||
    profile.members.length !== profile.groupSize ||
    !Number.isInteger(profile.groupSize) ||
    profile.groupSize < 1 ||
    profile.groupSize > 4
  ) {
    return 0;
  }
  const probabilities = profile.members.map((member) => (
    predictMemberInterest(encodeMemberProfile(profile, member, canonicalArea, candidateCategory), canonicalArea)
  ));
  return probabilities.reduce((total, probability) => total + probability, 0) / probabilities.length;
}

export function generateRecommendations(profile: RecommendationProfile, area: string): ActivitySuggestion[] {
  const selectedArea = canonicalizeArea(area);
  if (
    !selectedArea ||
    !profile.members.length ||
    profile.members.length !== profile.groupSize ||
    !Number.isInteger(profile.groupSize) ||
    profile.groupSize < 1 ||
    profile.groupSize > 4
  ) return [];

  const selectedCategories = new Set(
    profile.members.flatMap((member) => member.categories
      .map((label) => categoryByPreferenceLabel[label])
      .filter((category): category is PlaceCategory => Boolean(category))),
  );
  const matchedRecords = listings.filter((listing) => {
    const category = categoryBySourceLabel[listing.sourceCategory];
    return listing.area === selectedArea &&
      Boolean(category) &&
      (!selectedCategories.size || isSelectedCategory(category, selectedCategories));
  });

  return matchedRecords
    .map((listing) => {
      const category = categoryBySourceLabel[listing.sourceCategory];
      const matchedParticipants = profile.members.filter((member) => {
        const memberCategories = member.categories
          .map((label) => categoryByPreferenceLabel[label])
          .filter((memberCategory): memberCategory is PlaceCategory => Boolean(memberCategory));
        return isSelectedCategory(category, new Set(memberCategories));
      }).length;
      const probabilities = profile.members.map((member) => (
        predictMemberInterest(
          encodeMemberProfile(profile, member, selectedArea, category),
          selectedArea,
        )
      ));
      const interestProbability = probabilities.reduce((total, probability) => total + probability, 0) / probabilities.length;

      return {
        id: listing.id,
        category,
        title: listing.name,
        description: listing.details,
        area: listing.area,
        source: listing.source,
        matchedParticipants,
        participantCount: profile.groupSize,
        interestProbability,
      };
    })
    .sort((left, right) => right.interestProbability! - left.interestProbability! || left.title.localeCompare(right.title))
    .slice(0, 5);
}
