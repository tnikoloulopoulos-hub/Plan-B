import { describe, expect, it } from 'vitest';
import {
  areasMatch,
  athensAreas,
  businessListings,
  canonicalizeArea,
  estimateInterestLikelihood,
  generateRecommendations,
  knnTrainingInfo,
  type GroupPreferences,
  type RecommendationProfile,
} from './recommendations';
import type { PlaceCategory } from './data';

const barPreferences: GroupPreferences = {
  budget: ['€10–20'],
  time: ['1 hour'],
  mood: ['Social'],
  categories: ['Bars & nightlife'],
};

function profile(overrides: Partial<RecommendationProfile> = {}): RecommendationProfile {
  return {
    groupSize: 2,
    occasion: 'Birthday',
    members: [{ ...barPreferences }, { ...barPreferences }],
    ...overrides,
  };
}

describe('K-NN recommendations using real Athens listings', () => {
  it('uses the trained, preprocessed model without candidate identity or target leakage features', () => {
    expect(knnTrainingInfo.algorithm).toBe('uniform-euclidean-knn-compact');
    expect(knnTrainingInfo.k).toBe(31);
    expect(knnTrainingInfo.sourceRows).toBe(10_000);
    expect(knnTrainingInfo.trainingRows).toBe(7_867);
    expect(knnTrainingInfo.excludedOutOfAreaRows).toBe(2_133);
    expect(knnTrainingInfo.featureNames).toHaveLength(66);
    expect(knnTrainingInfo.featureNames.some((feature) => (
      /user|scenario|candidateBusiness|candidateArea|locationDetails|label/i.test(feature)
    ))).toBe(false);
  });

  it('derives selectable areas from actual listings and ranks at most five records from the selected area', () => {
    expect(businessListings).toHaveLength(523);
    expect(athensAreas).toHaveLength(33);
    expect(athensAreas).toContain('Παγκράτι');
    expect(canonicalizeArea('ΚΟΥΚΑΚΙ')).toBe('Κουκάκι');

    const recommendations = generateRecommendations(profile(), 'Παγκράτι');
    expect(recommendations.length).toBeGreaterThan(0);
    expect(recommendations.length).toBeLessThanOrEqual(5);
    expect(recommendations.every((listing) => listing.area === 'Παγκράτι')).toBe(true);
    expect(recommendations.every((listing) => listing.category === 'bar')).toBe(true);
    expect(recommendations.every((listing) => businessListings.some((record) => record.id === listing.id))).toBe(true);
    expect(recommendations.every((listing) => listing.interestProbability! >= 0 && listing.interestProbability! <= 1)).toBe(true);
  });

  it('changes model estimates when budget, time, mood, occasion, group size, or interests change', () => {
    const baseline = profile();
    const withFreeBudget = profile({
      members: baseline.members.map((member) => ({ ...member, budget: ['Free'] })),
    });
    const withLongTime = profile({
      members: baseline.members.map((member) => ({ ...member, time: ['4+ hours'] })),
    });
    const withAdventureMood = profile({
      members: baseline.members.map((member) => ({ ...member, mood: ['Adventurous'] })),
    });
    const withDifferentOccasion = profile({ occasion: 'Coffee catch-up' });
    const largerGroup = profile({
      groupSize: 3,
      members: [...baseline.members, { ...barPreferences }],
    });
    const withDifferentInterests = profile({
      members: baseline.members.map((member) => ({ ...member, categories: ['Cafés'] })),
    });

    const candidateCategories: PlaceCategory[] = [
      'cafe', 'restaurant', 'bar', 'museum', 'attraction',
      'shopping', 'sport', 'entertainment', 'park',
    ];
    const estimateVector = (candidateProfile: RecommendationProfile) => (
      candidateCategories.map((category) => estimateInterestLikelihood(candidateProfile, 'Παγκράτι', category))
    );
    const baselineEstimates = estimateVector(baseline);

    for (const [name, changed] of [
      ['budget', withFreeBudget],
      ['time', withLongTime],
      ['mood', withAdventureMood],
      ['occasion', withDifferentOccasion],
      ['group size', largerGroup],
      ['interests', withDifferentInterests],
    ] as const) {
      expect(estimateVector(changed), name).not.toEqual(baselineEstimates);
    }

    const cafesOnly = generateRecommendations(withDifferentInterests, 'Παγκράτι');
    expect(cafesOnly.length).toBeGreaterThan(0);
    expect(cafesOnly.every((listing) => listing.category === 'cafe' || listing.category === 'brunch')).toBe(true);
  });

  it('uses exact area filtering and never substitutes synthetic businesses', () => {
    const pangrati = generateRecommendations(profile(), 'Παγκράτι');
    const moschato = generateRecommendations(profile(), 'Μοσχάτο');

    expect(pangrati.length).toBeGreaterThan(0);
    expect(moschato.length).toBeGreaterThan(0);
    expect(pangrati.every((listing) => listing.area === 'Παγκράτι')).toBe(true);
    expect(moschato.every((listing) => listing.area === 'Μοσχάτο')).toBe(true);
    expect(pangrati.map((listing) => listing.id)).not.toEqual(moschato.map((listing) => listing.id));
    expect(generateRecommendations(profile(), 'Unknown Athens area')).toEqual([]);
    expect(areasMatch('Παγκράτι', 'Κολωνάκι')).toBe(false);
  });

  it('returns fewer than five results when fewer actual listings meet the area and category filter', () => {
    const parkProfile = profile({
      members: [{ ...barPreferences, categories: ['Parks & outdoors'] }, { ...barPreferences, categories: ['Parks & outdoors'] }],
    });
    const parks = generateRecommendations(parkProfile, 'Παγκράτι');

    expect(parks.length).toBeGreaterThan(0);
    expect(parks.length).toBeLessThanOrEqual(5);
    expect(parks.every((listing) => listing.category === 'park' && listing.area === 'Παγκράτι')).toBe(true);
  });
});
