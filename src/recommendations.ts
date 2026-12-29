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
  matchedParticipants: number;
  participantCount: number;
};

type ActivityIdea = {
  id: string;
  category: PlaceCategory;
  title: string;
  description: string;
  spend: 'free' | 'low' | 'flexible';
  times: string[];
  moods: string[];
};

const categoryLabels: Record<PlaceCategory, string> = {
  cafe: 'Cafés',
  restaurant: 'Restaurants',
  bar: 'Bars & nightlife',
  museum: 'Museums & culture',
  attraction: 'Sightseeing',
  shopping: 'Shopping',
  sport: 'Sports',
  entertainment: 'Entertainment',
  park: 'Parks & outdoors',
  activity: 'Entertainment',
};

const ideas: ActivityIdea[] = [
  { id: 'cafe-catch-up', category: 'cafe', title: 'Café catch-up', description: 'Find a relaxed café for coffee and conversation.', spend: 'low', times: ['30 minutes', '1 hour', '2 hours'], moods: ['Chill', 'Social', 'Treat yourself'] },
  { id: 'neighborhood-meal', category: 'restaurant', title: 'Share a neighborhood meal', description: 'Settle in for a meal together at a spot in your chosen area.', spend: 'flexible', times: ['1 hour', '2 hours', '4+ hours'], moods: ['Social', 'Treat yourself'] },
  { id: 'evening-drink', category: 'bar', title: 'Drinks and a catch-up', description: 'Make time for a relaxed drink or a lively evening out.', spend: 'flexible', times: ['1 hour', '2 hours', '4+ hours'], moods: ['Chill', 'Social', 'Treat yourself'] },
  { id: 'museum-gallery', category: 'museum', title: 'Explore a museum or gallery', description: 'Spend some time with an exhibition, collection, or local culture.', spend: 'low', times: ['1 hour', '2 hours', '4+ hours'], moods: ['Chill', 'Adventurous', 'Treat yourself'] },
  { id: 'landmark-stroll', category: 'attraction', title: 'Take an Athens stroll', description: 'Walk around the area, discover its streets, and enjoy the city together.', spend: 'free', times: ['30 minutes', '1 hour', '2 hours', '4+ hours'], moods: ['Chill', 'Adventurous', 'Social'] },
  { id: 'local-shops', category: 'shopping', title: 'Browse local shops', description: 'Wander through the neighborhood shops and see what catches your eye.', spend: 'low', times: ['30 minutes', '1 hour', '2 hours'], moods: ['Adventurous', 'Social', 'Treat yourself'] },
  { id: 'active-outing', category: 'sport', title: 'Get moving together', description: 'Look for a casual sport or active experience nearby.', spend: 'flexible', times: ['1 hour', '2 hours', '4+ hours'], moods: ['Adventurous', 'Social'] },
  { id: 'show-or-film', category: 'entertainment', title: 'Catch a show or a film', description: 'Make an outing of a screening, performance, or other local event.', spend: 'flexible', times: ['1 hour', '2 hours', '4+ hours'], moods: ['Chill', 'Social', 'Treat yourself'] },
  { id: 'green-break', category: 'park', title: 'Take a green-space break', description: 'Find a nearby park or garden for a breather and an easy stroll.', spend: 'free', times: ['30 minutes', '1 hour', '2 hours'], moods: ['Chill', 'Adventurous'] },
];

function fitsBudget(budget: string[], spend: ActivityIdea['spend']): boolean {
  if (spend === 'free') return budget.includes('Free') || budget.includes('€1–10') || budget.some((item) => item.startsWith('Custom €'));
  if (spend === 'low') {
    return budget.some((item) =>
      ['€1–10', '€10–20', '€20+'].includes(item) ||
      (item.startsWith('Custom €') && Number(item.slice('Custom €'.length)) >= 1),
    );
  }
  return budget.some((item) =>
    ['€10–20', '€20+'].includes(item) ||
    (item.startsWith('Custom €') && Number(item.slice('Custom €'.length)) >= 10),
  );
}

export function generateRecommendations(members: GroupPreferences[], area: string): ActivitySuggestion[] {
  const selectedArea = area.trim();
  if (!selectedArea || members.length === 0) return [];

  return ideas
    .map((idea, order) => {
      let score = 0;
      let matchedParticipants = 0;

      for (const member of members) {
        const matches: boolean[] = [];
        if (member.categories.length) matches.push(member.categories.includes(categoryLabels[idea.category]));
        if (member.mood.length) matches.push(member.mood.some((mood) => idea.moods.includes(mood)));
        if (member.time.length) matches.push(member.time.some((time) => idea.times.includes(time)));
        if (member.budget.length) matches.push(fitsBudget(member.budget, idea.spend));

        const participantScore = matches.filter(Boolean).length;
        score += participantScore;
        if (participantScore > 0) matchedParticipants += 1;
      }

      return {
        suggestion: {
          id: idea.id,
          category: idea.category,
          title: idea.title,
          description: idea.description,
          area: selectedArea,
          matchedParticipants,
          participantCount: members.length,
        },
        score,
        order,
      };
    })
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .map(({ suggestion }) => suggestion);
}
