import { describe, expect, it } from 'vitest';
import { generateRecommendations } from './recommendations';

describe('group activity recommendations', () => {
  it('ranks ideas by combined interests, mood, time, and budget for the chosen area', () => {
    const recommendations = generateRecommendations([
      { categories: ['Cafés'], mood: ['Chill'], time: ['1 hour'], budget: ['€10–20'] },
      { categories: ['Restaurants'], mood: ['Adventurous'], time: ['30 minutes'], budget: ['Free'] },
    ], '  Pangrati ');

    expect(recommendations[0].id).toBe('cafe-catch-up');
    expect(recommendations.find((idea) => idea.id === 'landmark-stroll')?.matchedParticipants).toBe(2);
    expect(recommendations.every((idea) => idea.area === 'Pangrati')).toBe(true);
    expect(recommendations.every((idea) => !('lat' in idea) && !('lon' in idea))).toBe(true);
  });

  it('returns no suggestions without both an area and group answers', () => {
    const member = { categories: ['Cafés'], mood: [], time: [], budget: [] };
    expect(generateRecommendations([member], '  ')).toEqual([]);
    expect(generateRecommendations([], 'Syntagma')).toEqual([]);
  });
});
