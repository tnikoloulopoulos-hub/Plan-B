import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Coffee,
  Compass,
  MapPin,
  Music2,
  Sparkles,
  Utensils,
  Wallet,
  Wine,
} from 'lucide-react';

export type Choice = {
  label: string;
  icon?: LucideIcon;
  color?: string;
};

export type PreferenceGroup = {
  key: 'budget' | 'time' | 'mood' | 'categories' | 'distance';
  title: string;
  subtitle: string;
  choices: Choice[];
};

export type PlaceCategory =
  | 'cafe'
  | 'restaurant'
  | 'bar'
  | 'museum'
  | 'attraction'
  | 'shopping'
  | 'sport'
  | 'entertainment'
  | 'park'
  | 'activity';

export const placeCategories: { id: PlaceCategory; label: string }[] = [
  { id: 'cafe', label: 'Cafés' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'bar', label: 'Bars & nightlife' },
  { id: 'museum', label: 'Museums & culture' },
  { id: 'attraction', label: 'Sightseeing' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'sport', label: 'Sports' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'park', label: 'Parks & outdoors' },
];

export const preferenceGroups: PreferenceGroup[] = [
  {
    key: 'budget',
    title: 'What are we spending?',
    subtitle: 'Keep everyone’s wallet happy.',
    choices: [
      { label: 'Free', icon: Sparkles, color: 'lime' },
      { label: '€1–10', icon: Wallet, color: 'peach' },
      { label: '€10–20', icon: Wallet, color: 'pink' },
      { label: '€20+', icon: Wallet, color: 'purple' },
    ],
  },
  {
    key: 'time',
    title: 'How much time have you got?',
    subtitle: 'Big plans, tiny window. We get it.',
    choices: [
      { label: '30 minutes', icon: Coffee, color: 'peach' },
      { label: '1 hour', icon: Coffee, color: 'lime' },
      { label: '2 hours', icon: Music2, color: 'pink' },
      { label: '4+ hours', icon: Compass, color: 'purple' },
    ],
  },
  {
    key: 'mood',
    title: 'What’s the mood?',
    subtitle: 'Pick the energy, we’ll find the plan.',
    choices: [
      { label: 'Chill', icon: Coffee, color: 'lime' },
      { label: 'Social', icon: Music2, color: 'pink' },
      { label: 'Adventurous', icon: Compass, color: 'peach' },
      { label: 'Treat yourself', icon: Sparkles, color: 'purple' },
    ],
  },
  {
    key: 'categories',
    title: 'What are we in the mood for?',
    subtitle: 'Pick one or mix a few. We’re not judging.',
    choices: [
      { label: 'Museums & culture', icon: Sparkles, color: 'purple' },
      { label: 'Bars & nightlife', icon: Wine, color: 'pink' },
      { label: 'Cafés', icon: Coffee, color: 'lime' },
      { label: 'Restaurants', icon: Utensils, color: 'peach' },
      { label: 'Sightseeing', icon: Compass, color: 'lime' },
      { label: 'Shopping', icon: Wallet, color: 'pink' },
      { label: 'Sports', icon: Activity, color: 'peach' },
      { label: 'Entertainment', icon: Music2, color: 'peach' },
      { label: 'Parks & outdoors', icon: MapPin, color: 'purple' },
    ],
  },
  {
    key: 'distance',
    title: 'How far should we wander?',
    subtitle: 'A quick stroll or a little city adventure?',
    choices: [
      { label: 'Walkable', icon: MapPin, color: 'lime' },
      { label: 'Up to 5 km', icon: Compass, color: 'pink' },
      { label: 'Anywhere', icon: Sparkles, color: 'peach' },
    ],
  },
];

export const occasions = [
  { label: 'Just because', icon: Sparkles, color: 'lime' },
  { label: 'Birthday', icon: Music2, color: 'pink' },
  { label: 'Coffee catch-up', icon: Coffee, color: 'peach' },
  { label: 'After hours', icon: Wine, color: 'purple' },
];
