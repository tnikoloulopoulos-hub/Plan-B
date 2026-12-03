import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  Activity,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Coffee,
  Bookmark,
  Dumbbell,
  Heart,
  Landmark,
  LoaderCircle,
  MapPin,
  Navigation,
  Plus,
  ShoppingBag,
  Search,
  Sparkles,
  Ticket,
  Trees,
  Utensils,
  UsersRound,
  Wallet,
  Wine,
} from 'lucide-react';
import {
  placeCategories,
  preferenceGroups,
  type PreferenceGroup,
  type PlaceCategory,
} from './data';
import {
  fetchNearbyPlaces,
  geoapifyMapTileUrl,
  isAthensCoordinate,
  rankPlaces,
  resolveSuggestedArea,
  searchLocations,
  suggestedAthensAreas,
  type GeoapifyPlace,
  type LocationSearchResult,
  type LocationSelection,
} from './geoapify';
import { translate, type Language } from './i18n';

type Screen = 'welcome' | 'group' | 'turn' | 'preferences' | 'location' | 'overview' | 'recommendations';
type PreferenceKey = PreferenceGroup['key'];
type Picks = Record<PreferenceKey, string[]>;
type GroupMember = {
  id: string;
  name: string;
  initials: string;
  color: string;
  picks: Picks;
  preferencesSubmitted: boolean;
};
type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void };
const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => undefined,
});
const shortlistStorageKey = 'planb-shortlist-v1';
const languageStorageKey = 'planb-language-v1';
type GroupSession = {
  name: string;
  participantCount: number;
  occasion: string;
  selectedLocation: LocationSelection | null;
  members: GroupMember[];
};

const sessionStorageKey = 'planb-session-v2';
const memberColors = ['purple', 'pink', 'lime', 'peach'];
const emptyPicks: Picks = { budget: [], time: [], mood: [], categories: [], distance: [] };
const placeMarkerIcon = L.divIcon({
  className: 'place-map-marker',
  html: '<span></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});
const steps: { id: Screen; label: string; number: string }[] = [
  { id: 'group', label: 'Your group', number: '01' },
  { id: 'preferences', label: 'The vibe', number: '02' },
  { id: 'location', label: 'Location', number: '03' },
  { id: 'overview', label: 'Review', number: '04' },
  { id: 'recommendations', label: 'The plan', number: '05' },
];

function useT() {
  const { language } = useContext(LanguageContext);
  return (text: string) => translate(language, text);
}

function readSavedPlaces(): GeoapifyPlace[] {
  try {
    const stored = window.localStorage.getItem(shortlistStorageKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((place): place is GeoapifyPlace => {
      if (typeof place !== 'object' || place === null) return false;
      return 'id' in place && typeof place.id === 'string' &&
        'name' in place && typeof place.name === 'string' &&
        'category' in place && placeCategories.some((category: { id: PlaceCategory }) => category.id === place.category) &&
        'sourceCategories' in place && Array.isArray(place.sourceCategories) &&
        place.sourceCategories.every((category: unknown) => typeof category === 'string') &&
        'lat' in place && typeof place.lat === 'number' &&
        'lon' in place && typeof place.lon === 'number' &&
        'address' in place && typeof place.address === 'string' &&
        'website' in place && typeof place.website === 'string' &&
        'mapUrl' in place && typeof place.mapUrl === 'string' &&
        'distanceKm' in place && typeof place.distanceKm === 'number' &&
        'interestMatchCount' in place && typeof place.interestMatchCount === 'number' &&
        'interestParticipantCount' in place && typeof place.interestParticipantCount === 'number' &&
        'preferenceMatchCount' in place && typeof place.preferenceMatchCount === 'number' &&
        'preferenceParticipantCount' in place && typeof place.preferenceParticipantCount === 'number';
    });
  } catch (error) {
    console.error('Could not read the Plan B shortlist.', error);
    return [];
  }
}

function readLanguage(): Language {
  try {
    return window.localStorage.getItem(languageStorageKey) === 'el' ? 'el' : 'en';
  } catch (error) {
    console.error('Could not read the Plan B language setting.', error);
    return 'en';
  }
}

function readSavedSession(): GroupSession | null {
  try {
    const stored = window.localStorage.getItem(sessionStorageKey);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed === 'object' && parsed !== null &&
      'name' in parsed && typeof parsed.name === 'string' &&
      'participantCount' in parsed && typeof parsed.participantCount === 'number' &&
      'members' in parsed && Array.isArray(parsed.members)
    ) {
      const session = parsed as Omit<GroupSession, 'selectedLocation'> & { selectedLocation: unknown };
      const location = session.selectedLocation;
      if (location === null || location === '') return { ...session, selectedLocation: null };
      if (
        typeof location !== 'object' || location === null ||
        !('name' in location) || typeof location.name !== 'string' ||
        !('lat' in location) || typeof location.lat !== 'number' ||
        !('lon' in location) || typeof location.lon !== 'number' ||
        !('source' in location) || location.source !== 'manual' ||
        !isAthensCoordinate(location.lat, location.lon)
      ) {
        return { ...session, selectedLocation: null };
      }
      return { ...session, selectedLocation: location as LocationSelection };
    }
    console.error('Saved Plan B session has an unexpected format.');
    return null;
  } catch (error) {
    console.error('Could not read the saved Plan B session.', error);
    return null;
  }
}

function getInitialScreen(session: GroupSession | null): Screen {
  if (!session) return 'welcome';
  if (session.members.some((member) => !member.preferencesSubmitted)) return 'preferences';
  if (session.members.length >= session.participantCount) return session.selectedLocation ? 'overview' : 'location';
  if (session.members.length) return 'turn';
  return 'group';
}

function createMember(name: string, index: number): GroupMember {
  const cleanName = name.trim();
  const initials = cleanName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    name: cleanName,
    initials,
    color: memberColors[index % memberColors.length],
    picks: { ...emptyPicks },
    preferencesSubmitted: false,
  };
}

function App() {
  const [language, setLanguage] = useState<Language>(readLanguage);
  useEffect(() => {
    try {
      window.localStorage.setItem(languageStorageKey, language);
      document.documentElement.lang = language;
    } catch (error) {
      console.error('Could not save the Plan B language setting.', error);
    }
  }, [language]);
  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      <AppContent />
    </LanguageContext.Provider>
  );
}

function AppContent() {
  const { language, setLanguage } = useContext(LanguageContext);
  const t = useT();
  const [initialSession] = useState(readSavedSession);
  const [session, setSession] = useState<GroupSession | null>(initialSession);
  const [screen, setScreen] = useState<Screen>(() => getInitialScreen(initialSession));
  const [screenNotice, setScreenNotice] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [activeMemberId, setActiveMemberId] = useState(() => {
    return initialSession?.members.find((member) => !member.preferencesSubmitted)?.id ?? '';
  });
  const [editingMemberId, setEditingMemberId] = useState('');
  const [preferenceIndex, setPreferenceIndex] = useState(0);
  const [picks, setPicks] = useState<Picks>(() => {
    return initialSession?.members.find((member) => !member.preferencesSubmitted)?.picks ?? { ...emptyPicks };
  });
  const [selectedLocation, setSelectedLocation] = useState<LocationSelection | null>(() => initialSession?.selectedLocation ?? null);
  const [locationQuery, setLocationQuery] = useState(() => initialSession?.selectedLocation?.source === 'manual' ? initialSession.selectedLocation.name : '');
  const [locationSearchState, setLocationSearchState] = useState<'idle' | 'loading' | 'error' | 'empty'>('idle');
  const [locationSearchMessage, setLocationSearchMessage] = useState('');
  const [locationResults, setLocationResults] = useState<LocationSearchResult[]>([]);
  const locationRequestId = useRef(0);
  const [places, setPlaces] = useState<GeoapifyPlace[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState('');
  const [placeCategoryFilter, setPlaceCategoryFilter] = useState<PlaceCategory | 'all'>('all');
  const [savedPlaces, setSavedPlaces] = useState<GeoapifyPlace[]>(readSavedPlaces);
  const [shortlistMode, setShortlistMode] = useState(false);
  const [toast, setToast] = useState('');
  const [activePlaceId, setActivePlaceId] = useState('');
  const recommendationRequestId = useRef(0);

  useEffect(() => {
    try {
      if (session) window.localStorage.setItem(sessionStorageKey, JSON.stringify(session));
      else window.localStorage.removeItem(sessionStorageKey);
    } catch (error) {
      console.error('Could not update the saved Plan B session.', error);
      setToast('This session could not be saved or cleared in this browser.');
    }
  }, [session]);

  useEffect(() => {
    try {
      window.localStorage.setItem(shortlistStorageKey, JSON.stringify(savedPlaces));
    } catch (error) {
      console.error('Could not save the Plan B shortlist.', error);
      setToast('Your shortlist could not be saved in this browser.');
    }
  }, [savedPlaces]);

  const activeMember = session?.members.find((member) => member.id === activeMemberId);
  const currentPreference = preferenceGroups[preferenceIndex];
  const rankedPlaces = selectedLocation
    ? rankPlaces(
      places,
      session?.members.filter((member) => member.preferencesSubmitted).map((member) => member.picks) ?? [],
      selectedLocation,
    )
    : places;
  const visiblePlaces = shortlistMode ? savedPlaces : rankedPlaces;
  const filteredPlaces = placeCategoryFilter === 'all'
    ? visiblePlaces
    : visiblePlaces.filter((place) => place.category === placeCategoryFilter);
  const currentStep = steps.findIndex((step) => step.id === (screen === 'turn' ? 'preferences' : screen));

  function changeScreen(next: Screen) {
    if (screen === 'location' && next !== 'location') locationRequestId.current += 1;
    setToast('');
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startGroup() {
    setSession(null);
    setParticipantName('');
    setActiveMemberId('');
    setEditingMemberId('');
    setSelectedLocation(null);
    setLocationQuery('');
    setLocationResults([]);
    setLocationSearchState('idle');
    setLocationSearchMessage('');
    setPlaces([]);
    setPlacesError('');
    setPlacesLoading(false);
    setPlaceCategoryFilter('all');
    setScreenNotice('');
    changeScreen('group');
  }

  function createGroup(name: string, participantCount: number, occasion: string) {
    setSession({ name: name.trim(), participantCount, occasion, selectedLocation: null, members: [] });
    setParticipantName('');
    changeScreen('turn');
  }

  function startParticipant() {
    if (!session || !participantName.trim()) return;
    const member = createMember(participantName, session.members.length);
    setSession({ ...session, members: [...session.members, member] });
    setActiveMemberId(member.id);
    setEditingMemberId('');
    setPicks({ ...emptyPicks });
    setPreferenceIndex(0);
    changeScreen('preferences');
  }

  function editMember(member: GroupMember) {
    setActiveMemberId(member.id);
    setEditingMemberId(member.id);
    setParticipantName(member.name);
    setPicks({ ...member.picks });
    setPreferenceIndex(0);
    changeScreen('preferences');
  }

  function togglePick(group: PreferenceGroup, label: string) {
    setPicks((current) => {
      const selected = current[group.key] ?? [];
      const updated = selected.includes(label)
        ? selected.filter((item) => item !== label)
        : group.key === 'categories' ? [...selected, label] : [label];
      if (group.key === 'budget') {
        return { ...current, budget: updated.filter((item) => !item.startsWith('Custom €')) };
      }
      return { ...current, [group.key]: updated };
    });
  }

  function setCustomBudget(value: string) {
    const amount = value.trim() ? Number(value) : NaN;
    setPicks((current) => ({
      ...current,
      budget: current.budget.filter((item) => !item.startsWith('Custom €') && !['Free', '€1–10', '€10–20', '€20+'].includes(item))
        .concat(Number.isFinite(amount) && amount >= 0 ? [`Custom €${amount}`] : []),
    }));
  }

  function advancePreference() {
    if (preferenceIndex < preferenceGroups.length - 1) {
      setPreferenceIndex((index) => index + 1);
      return;
    }
    if (!session || !activeMemberId) return;
    const updatedMembers = session.members.map((member) =>
      member.id === activeMemberId ? { ...member, picks, preferencesSubmitted: true } : member,
    );
    setSession({ ...session, members: updatedMembers });
    setEditingMemberId('');
    if (activeMemberId === editingMemberId) {
      setScreenNotice(`${activeMember?.name ?? 'Participant'}'s answers have been updated.`);
      changeScreen('overview');
      return;
    }
    if (updatedMembers.length < session.participantCount) {
      setParticipantName('');
      setActiveMemberId('');
      setScreenNotice(`${updatedMembers[updatedMembers.length - 1].name}'s preferences are saved. Pass the device to the next person.`);
      changeScreen('turn');
      return;
    }
    setScreenNotice('Everyone’s preferences are in. Choose a meet-up area, then review the group before finding your plan.');
    changeScreen('location');
  }

  function saveLocation(location: LocationSelection) {
    if (!location.name.trim() || !isAthensCoordinate(location.lat, location.lon)) {
      setLocationSearchState('error');
      setLocationSearchMessage('Select a valid Geoapify result within Athens, Greece.');
      return;
    }
    locationRequestId.current += 1;
    setSelectedLocation(location);
    setSession((current) => current ? { ...current, selectedLocation: location } : current);
    setLocationQuery(location.name);
    setLocationResults([]);
    setLocationSearchState('idle');
    setLocationSearchMessage('');
  }

  function updateLocationQuery(query: string) {
    locationRequestId.current += 1;
    setLocationQuery(query);
    setSelectedLocation(null);
    setSession((current) => current ? { ...current, selectedLocation: null } : current);
    setLocationResults([]);
    setLocationSearchState('idle');
    setLocationSearchMessage('');
  }

  async function searchForLocation(searchText = locationQuery) {
    const query = searchText.trim();
    if (!query) {
      setLocationSearchState('error');
      setLocationSearchMessage('Enter an Athens neighbourhood or area to search.');
      return;
    }
    const requestId = ++locationRequestId.current;
    setLocationQuery(query);
    setSelectedLocation(null);
    setSession((current) => current ? { ...current, selectedLocation: null } : current);
    setLocationSearchState('loading');
    setLocationSearchMessage('');
    setLocationResults([]);
    try {
      const results = await searchLocations(query, language);
      if (requestId !== locationRequestId.current) return;
      setLocationResults(results);
      setLocationSearchState(results.length ? 'idle' : 'empty');
      setLocationSearchMessage(results.length ? '' : 'No matching area found in Athens, Greece. Try another Athens neighbourhood.');
    } catch (error) {
      if (requestId !== locationRequestId.current) return;
      console.error('Could not search for a location.', error);
      setLocationSearchState('error');
      setLocationSearchMessage(error instanceof Error && !error.message.includes('Failed to fetch')
        ? error.message
        : 'Location search could not connect. Check your connection or try again later.');
    }
  }

  async function selectSuggestedArea(area: string) {
    const requestId = ++locationRequestId.current;
    setLocationQuery(area);
    setSelectedLocation(null);
    setSession((current) => current ? { ...current, selectedLocation: null } : current);
    setLocationResults([]);
    setLocationSearchState('loading');
    setLocationSearchMessage('');
    try {
      const result = await resolveSuggestedArea(area, language);
      if (requestId !== locationRequestId.current) return;
      saveLocation({ ...result, source: 'manual' });
    } catch (error) {
      if (requestId !== locationRequestId.current) return;
      console.error('Could not resolve a suggested Athens neighbourhood.', error);
      setLocationSearchState('error');
      setLocationSearchMessage(error instanceof Error
        ? error.message
        : 'The selected neighbourhood could not be verified. Try searching for it instead.');
    }
  }

  function toggleSaved(place: GeoapifyPlace) {
    const isSaved = savedPlaces.some((saved) => saved.id === place.id);
    setSavedPlaces((current) => isSaved
      ? current.filter((saved) => saved.id !== place.id)
      : [...current, place]);
    setToast(isSaved ? `${place.name} removed from your shortlist` : `${place.name} added to your shortlist`);
    window.setTimeout(() => setToast(''), 2400);
  }

  async function findOurPlan() {
    if (!selectedLocation) return;
    const requestId = ++recommendationRequestId.current;
    setPlaces([]);
    setPlacesLoading(true);
    setPlacesError('');
    setActivePlaceId('');
    setPlaceCategoryFilter('all');
    setShortlistMode(false);
    changeScreen('recommendations');
    try {
      const results = await fetchNearbyPlaces(selectedLocation.lat, selectedLocation.lon, language);
      if (requestId !== recommendationRequestId.current) return;
      setPlaces(results);
      setActivePlaceId(results[0]?.id ?? '');
    } catch (error) {
      if (requestId !== recommendationRequestId.current) return;
      console.error('Could not retrieve nearby Geoapify places.', error);
      setPlacesError(error instanceof Error && !error.message.includes('Failed to fetch')
        ? error.message
        : 'Nearby places could not be loaded. Check your connection and try again.');
    } finally {
      if (requestId === recommendationRequestId.current) setPlacesLoading(false);
    }
  }

  function retryPlaceSearch() {
    if (selectedLocation) void findOurPlan();
  }

  const previousLanguage = useRef(language);
  useEffect(() => {
    if (previousLanguage.current === language) return;
    previousLanguage.current = language;
    if (screen !== 'recommendations' || !selectedLocation) return;

    const requestId = ++recommendationRequestId.current;
    setPlacesLoading(true);
    setPlacesError('');
    void fetchNearbyPlaces(selectedLocation.lat, selectedLocation.lon, language)
      .then((results) => {
        if (requestId === recommendationRequestId.current) setPlaces(results);
      })
      .catch((error: unknown) => {
        if (requestId !== recommendationRequestId.current) return;
        console.error('Could not reload nearby Geoapify places in the selected language.', error);
        setPlacesError(error instanceof Error ? error.message : 'Nearby places could not be loaded. Check your connection and try again.');
      })
      .finally(() => {
        if (requestId === recommendationRequestId.current) setPlacesLoading(false);
      });
  }, [language]);

  function goBack() {
    if (screen === 'preferences' && preferenceIndex > 0) {
      setPreferenceIndex((index) => index - 1);
      return;
    }
    if (screen === 'preferences' && !editingMemberId && session && activeMemberId) {
      setSession({ ...session, members: session.members.filter((member) => member.id !== activeMemberId) });
      setActiveMemberId('');
      changeScreen('turn');
      return;
    }
    if (screen === 'location' && session) {
      const lastMember = [...session.members].reverse().find((member) => member.preferencesSubmitted);
      if (lastMember) {
        editMember(lastMember);
        return;
      }
    }
    const previous: Partial<Record<Screen, Screen>> = {
      group: 'welcome',
      turn: 'group',
      preferences: editingMemberId ? 'overview' : session?.members.length === 1 ? 'turn' : 'turn',
      location: 'preferences',
      overview: 'location',
      recommendations: 'overview',
    };
    if (previous[screen]) changeScreen(previous[screen]!);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand-lockup" onClick={() => changeScreen('welcome')} aria-label={t('Plan B home')}>
          <span className="brand-mark" aria-hidden="true"><span>B</span><ArrowDownLeft size={15} strokeWidth={3} /></span>
          <span className="brand-name">plan b<span>.</span></span>
        </button>
        <div className="topbar-center"><span className="live-dot" /> {t('Athens plans. One device. Everyone gets a turn.')}</div>
        <label className="language-picker">
          <span>{t('Language')}</span>
          <select aria-label={t('Language')} value={language} onChange={(event) => setLanguage(event.target.value === 'el' ? 'el' : 'en')}>
            <option value="en">{t('English')}</option>
            <option value="el">{t('Greek')}</option>
          </select>
        </label>
        {session && session.members.length > 0 && (
          <div className="avatar-stack" aria-label={`${session.members.length} ${t('participants')}`}>
            {session.members.map((member) => <span key={member.id} className={`mini-avatar mini-avatar-${member.color}`} title={member.name}>{member.initials}</span>)}
          </div>
        )}
      </header>

      <main className={`main-content screen-${screen}`}>
        {screen !== 'welcome' && (
          <div className="journey-bar">
            <button className="back-button" onClick={goBack} aria-label={t('Go back')}><ArrowLeft size={18} /></button>
            <div className="step-track" aria-label={t('Your planning progress')}>
              {steps.map((step, index) => (
                <button key={step.id} className={`step-item ${index === currentStep ? 'is-current' : ''} ${index < currentStep ? 'is-done' : ''}`} onClick={() => index < currentStep && step.id !== 'group' && changeScreen(step.id)} disabled={index >= currentStep || (step.id === 'group' && Boolean(session))} aria-current={index === currentStep ? 'step' : undefined}>
                  <span className="step-dot">{index < currentStep ? <Check size={12} /> : step.number}</span><span>{t(step.label)}</span>
                </button>
              ))}
            </div>
            <span className="journey-caption">{t('YOUR PLAN, YOUR WAY')}</span>
          </div>
        )}

        {screen === 'welcome' && <WelcomeScreen onCreate={startGroup} />}
        {screen === 'group' && <GroupCreationScreen onCreate={createGroup} />}
        {screen === 'turn' && session && (
          <ParticipantTurnScreen
            group={session}
            participantName={participantName}
            onNameChange={setParticipantName}
            onContinue={startParticipant}
            notice={screenNotice}
          />
        )}
        {screen === 'preferences' && currentPreference && activeMember && (
          <PreferencesScreen
            preference={currentPreference}
            index={preferenceIndex}
            picks={picks}
            participantName={activeMember.name}
            participantNumber={session?.members.findIndex((member) => member.id === activeMember.id) ?? 0}
            participantCount={session?.participantCount ?? 1}
            editing={Boolean(editingMemberId)}
            onToggle={togglePick}
            onCustomBudget={setCustomBudget}
            onNext={advancePreference}
          />
        )}
        {screen === 'location' && (
          <LocationScreen
            selectedLocation={selectedLocation}
            locationQuery={locationQuery}
            locationResults={locationResults}
            locationSearchState={locationSearchState}
            locationSearchMessage={locationSearchMessage}
            notice={screenNotice}
            onQueryChange={updateLocationQuery}
            onSearch={() => void searchForLocation()}
            onSuggestedArea={(area) => void selectSuggestedArea(area)}
            onSelectLocation={(result) => saveLocation({ ...result, source: 'manual' })}
            onContinue={() => changeScreen('overview')}
          />
        )}
        {screen === 'overview' && session && (
          <OverviewScreen
            group={session}
            location={selectedLocation?.name ?? ''}
            notice={screenNotice}
            onEdit={editMember}
            onContinue={findOurPlan}
          />
        )}
        {screen === 'recommendations' && selectedLocation && (
          <RecommendationsScreen
            location={selectedLocation}
            places={filteredPlaces}
            allPlaceCount={visiblePlaces.length}
            categoryFilter={placeCategoryFilter}
            loading={placesLoading}
            error={placesError}
            saved={savedPlaces.map((place) => place.id)}
            shortlistMode={shortlistMode}
            activePlaceId={activePlaceId}
            onCategoryFilterChange={setPlaceCategoryFilter}
            onSelectPlace={setActivePlaceId}
            onToggleSaved={toggleSaved}
            onShortlistModeChange={(mode) => {
              setShortlistMode(mode);
              setActivePlaceId((mode ? savedPlaces[0] : rankedPlaces[0])?.id ?? '');
              setPlaceCategoryFilter('all');
            }}
            onRetry={retryPlaceSearch}
          />
        )}
      </main>

      <footer className="site-footer">
        <span>{t('Plan B')} <span className="footer-spark">✳</span> {t('made for plans that bring everyone along.')}</span>
        <span>{t('Different plans. One good choice.')}</span>
      </footer>
      {toast && <div className="toast" role="status"><CheckCircle2 size={17} /> {t(toast)}</div>}
    </div>
  );
}

function ScreenHeading({ eyebrow, title, description, accent }: { eyebrow: string; title: ReactNode; description: string; accent: string }) {
  const t = useT();
  return <div className="screen-heading"><div className={`eyebrow eyebrow-${accent}`}><span className="eyebrow-star">✳</span> {t(eyebrow)}</div><h1>{title}</h1><p>{t(description)}</p></div>;
}

function WelcomeScreen({ onCreate }: { onCreate: () => void }) {
  const t = useT();
  return (
    <section className="welcome-layout">
      <div className="welcome-copy">
        <div className="welcome-kicker"><span className="kicker-star">✳</span> {t('ATHENS, GREECE · GOOD PLANS, ZERO GROUP CHAT SPIRALS')}</div>
        <h1>{t('Plan B – Find your next plan in Athens.')}</h1>
        <p className="welcome-description">{t("Discover places and activities in Athens that match your group's interests, budget and mood.")}</p>
        <div className="welcome-actions"><button className="button button-primary" onClick={onCreate}>{t('Make a plan')} <ArrowRight size={18} /></button></div>
        <div className="welcome-proof"><UsersRound size={20} /><span>{t('One shared device, with a private turn for everyone.')}</span></div>
      </div>
      <div className="welcome-art" aria-label={t('Illustration of friends bringing different preferences to a shared plan')}>
        <div className="art-scribble scribble-top">{t('one phone')}<br />{t('your whole crew')} ↗</div><div className="art-sunburst">✳</div>
        <div className="art-card art-card-back"><span className="art-card-label">{t('THE GROUP PICK')}</span><div className="art-food-row"><span>🍜</span><span>🌮</span><span>🥟</span></div><strong>{t('Everyone gets')}<br />{t('a little something.')}</strong><div className="art-match"><span>{t('PEOPLE, ONE PLAN')}</span><b>01</b></div></div>
        <div className="art-ticket"><span>{t('PLAN A')}</span><span>{t('meh.')}</span><span>×</span></div><div className="art-ticket ticket-good"><span>{t('PLAN B')}</span><span>{t('oh, yes.')}</span><Sparkles size={16} /></div>
        <div className="art-sticker">{t('everyone')}<br />{t('gets a turn')}</div><div className="art-scribble scribble-bottom">{t('your people')}<br />{t('1 actually good plan')}</div>
      </div>
      <div className="welcome-strip"><span><UsersRound size={16} /> {t('ONE SHARED DEVICE')}</span><span>{t('Budget · mood · time · the whole vibe')}</span><span>{t('ONE GOOD PLAN')} <ArrowRight size={15} /></span></div>
    </section>
  );
}

function GroupCreationScreen({ onCreate }: { onCreate: (name: string, count: number, occasion: string) => void }) {
  const t = useT();
  const [name, setName] = useState('Friday-ish crew');
  const [participantCount, setParticipantCount] = useState(4);
  const [occasion, setOccasion] = useState('Just because');
  return (
    <section className="content-page group-page">
      <ScreenHeading eyebrow="CREATE YOUR GROUP" accent="pink" title={<>{t('Your crew,')}<br /><span className="pink-text">{t('your rules.')}</span></>} description="Set up your shared-device plan. Then pass the screen around so everyone can add their preferences." />
      <div className="form-layout">
        <div className="form-panel">
          <label className="field-label" htmlFor="group-name">{t('WHAT SHOULD WE CALL YOUR GROUP?')}
            <input id="group-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder={t('e.g. Friday-ish crew')} maxLength={32} />
          </label>
          <label className="field-label participant-count-label" htmlFor="participant-count">{t('HOW MANY PEOPLE ARE PLANNING?')}
            <select id="participant-count" className="text-input participant-count-input" value={participantCount} onChange={(event) => setParticipantCount(Number(event.target.value))}>
              {Array.from({ length: 7 }, (_, index) => index + 2).map((count) => <option key={count} value={count}>{count} {t('people')}</option>)}
            </select>
          </label>
          <fieldset className="occasion-fieldset">
            <legend>{t('WHAT ARE WE CELEBRATING?')} <span>{t('(OR NOT)')}</span></legend>
            <div className="occasion-grid">{[
              { label: 'Just because', icon: Sparkles, color: 'lime' },
              { label: 'Birthday', icon: UsersRound, color: 'pink' },
              { label: 'Coffee catch-up', icon: Coffee, color: 'peach' },
              { label: 'After hours', icon: Wine, color: 'purple' },
            ].map(({ label, icon: Icon, color }) => <button key={label} type="button" className={`occasion-option ${occasion === label ? 'selected' : ''}`} onClick={() => setOccasion(label)} aria-pressed={occasion === label}><span className={`choice-icon choice-${color}`}><Icon size={19} /></span>{t(label)}{occasion === label && <Check size={15} className="occasion-check" />}</button>)}</div>
          </fieldset>
          <button className="button button-primary form-submit" onClick={() => onCreate(name, participantCount, occasion)} disabled={!name.trim()}>{t('Create group')} <ArrowRight size={18} /></button>
          <div className="form-note"><UsersRound size={15} /> {t('Everyone enters their own answers on this device.')}</div>
        </div>
        <aside className="group-aside"><span className="aside-doodle">✳</span><div className="aside-label">{t('YOUR CREW')} · {participantCount}</div><h2>{t('One device.')}<br />{t('Everyone gets')} <em>{t('a turn.')}</em></h2><p>{t('No invite links or group codes. Hand the same phone or computer to each person, one at a time.')}</p></aside>
      </div>
    </section>
  );
}

function ParticipantTurnScreen({ group, participantName, onNameChange, onContinue, notice }: { group: GroupSession; participantName: string; onNameChange: (name: string) => void; onContinue: () => void; notice: string }) {
  const t = useT();
  const personNumber = group.members.findIndex((member) => !member.preferencesSubmitted) >= 0
    ? group.members.findIndex((member) => !member.preferencesSubmitted) + 1
    : group.members.length + 1;
  return (
    <section className="content-page turn-page">
      <ScreenHeading eyebrow={`${t('PERSON')} ${personNumber} ${t('OF')} ${group.participantCount}`} accent="purple" title={<>{t('It’s your')} <span className="purple-text">{t('turn!')}</span></>} description={`${t('Welcome to')} ${group.name}. ${t('Add your name and tell us what kind of plan works for you.')}`} />
      {notice && <div className="flow-notice" role="status"><CheckCircle2 size={17} />{t(notice)}</div>}
      <div className="turn-card">
        <div className="turn-progress"><span style={{ width: `${((personNumber - 1) / group.participantCount) * 100}%` }} /></div>
        <div className="turn-count"><UsersRound size={17} /> {t('PERSON')} {personNumber} <span>{t('OF')} {group.participantCount}</span></div>
        <label className="field-label" htmlFor="participant-name">{t('YOUR NAME')}
          <input id="participant-name" className="text-input" value={participantName} onChange={(event) => onNameChange(event.target.value)} placeholder={t('Enter your name')} maxLength={32} onKeyDown={(event) => event.key === 'Enter' && participantName.trim() && onContinue()} />
        </label>
        <p className="one-device-note"><CheckCircle2 size={15} /> {t('Your answers stay on this device and are saved in this browser.')}</p>
        <button className="button button-primary form-submit" onClick={onContinue} disabled={!participantName.trim()}>{t('Start my preferences')} <ArrowRight size={18} /></button>
      </div>
    </section>
  );
}

function PreferencesScreen({ preference, index, picks, participantName, participantNumber, participantCount, editing, onToggle, onCustomBudget, onNext }: {
  preference: PreferenceGroup; index: number; picks: Picks; participantName: string; participantNumber: number; participantCount: number; editing: boolean;
  onToggle: (group: PreferenceGroup, label: string) => void; onCustomBudget: (value: string) => void; onNext: () => void;
}) {
  const t = useT();
  const selected = picks[preference.key] ?? [];
  const customBudget = selected.find((item) => item.startsWith('Custom €'))?.replace('Custom €', '') ?? '';
  return (
    <section className="content-page preferences-page">
      <div className="participant-step-label">{editing ? `${t('Editing')} ${participantName}${t('’s answers')}` : `${t('PERSON')} ${participantNumber + 1} ${t('OF')} ${participantCount} · ${participantName.toUpperCase()}`}</div>
      <div className="preference-intro">
        <ScreenHeading eyebrow={`${t('THE VIBE CHECK')} · ${String(index + 1).padStart(2, '0')} / ${preferenceGroups.length}`} accent="purple" title={t(preference.title)} description={preference.subtitle} />
        <div className="pref-side-note"><span className="note-asterisk">✳</span><span>{t('There are no wrong answers. Except “idk.”')}</span></div>
      </div>
      <div className="pref-progress"><span style={{ width: `${((index + 1) / preferenceGroups.length) * 100}%` }} /></div>
      <div className={`preference-options option-count-${preference.choices.length}`}>
        {preference.choices.map(({ label, icon: Icon, color }, choiceIndex) => {
          const isSelected = selected.includes(label);
          return <button key={label} className={`preference-option ${isSelected ? 'selected' : ''}`} onClick={() => onToggle(preference, label)} aria-pressed={isSelected} style={{ animationDelay: `${choiceIndex * 50}ms` }}><span className={`choice-icon choice-${color}`}>{Icon && <Icon size={21} strokeWidth={1.8} />}</span><span className="option-name">{t(label)}</span><span className="option-check">{isSelected && <Check size={13} strokeWidth={3} />}</span></button>;
        })}
      </div>
      {preference.key === 'budget' && <label className="custom-budget-field">{t('Or set a custom maximum per person (€)')}
        <input aria-label={t('Custom budget in euros')} type="number" min="0" max="1000" step="1" value={customBudget} onChange={(event) => onCustomBudget(event.target.value)} placeholder={t('e.g. 25')} />
      </label>}
      <div className="preferences-bottom"><span><span className="selection-dot" />{selected.length ? `${selected.length} ${t('picked')}` : t('Pick what feels right')}</span><button className="button button-primary" onClick={onNext}>{index === preferenceGroups.length - 1 ? editing ? t('Save changes') : t('Finish my turn') : t('Next')} <ArrowRight size={18} /></button></div>
      <div className="preference-footnote">{preference.key === 'categories' ? t('PICK AS MANY AS YOU LIKE') : t('WE’LL FIND THE SWEET SPOT TOGETHER')}</div>
    </section>
  );
}

function LocationScreen({ selectedLocation, locationQuery, locationResults, locationSearchState, locationSearchMessage, notice, onQueryChange, onSearch, onSuggestedArea, onSelectLocation, onContinue }: {
  selectedLocation: LocationSelection | null; locationQuery: string;
  locationResults: LocationSearchResult[]; locationSearchState: 'idle' | 'loading' | 'error' | 'empty'; locationSearchMessage: string;
  notice: string;
  onQueryChange: (query: string) => void; onSearch: () => void; onSuggestedArea: (area: string) => void;
  onSelectLocation: (location: LocationSearchResult) => void; onContinue: () => void;
}) {
  const t = useT();
  return (
    <section className="content-page location-page">
      <ScreenHeading eyebrow="ATHENS, GREECE" accent="purple" title={<>{t('Where’s the')} <span className="purple-text">{t('meet-up?')}</span></>} description="Search for an Athens neighbourhood, then select a real Geoapify result to set your meeting point." />
      {notice && <div className="flow-notice" role="status"><CheckCircle2 size={17} />{t(notice)}</div>}
      <div className="one-device-note location-device-note"><UsersRound size={15} /> {t('All participants use this device. No invites or cross-device syncing.')}</div>
      <div className="location-options athens-location-options">
        <article className={`location-option ${selectedLocation ? 'is-selected' : ''}`}>
          <div className="location-option-heading"><span className="location-option-icon icon-search"><Search size={19} /></span><div><h2>{t('Choose an Athens area')}</h2><p>{t('Search any neighbourhood in Athens, Greece.')}</p></div></div>
          <label className="location-search"><Search size={16} /><input value={locationQuery} onChange={(event) => onQueryChange(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && onSearch()} placeholder={t('e.g. Pangrati')} aria-label={t('Search an Athens neighbourhood')} maxLength={100} /></label>
          <p className="location-manual-help">{t('Choose a suggested neighbourhood for its central point, or search for a custom Athens area and select a result.')}</p>
          <div className="athens-suggestions" aria-label={t('Suggested Athens neighbourhoods')}>
            {suggestedAthensAreas.map((area) => <button key={area} type="button" onClick={() => onSuggestedArea(area)} disabled={locationSearchState === 'loading'}>{area}</button>)}
          </div>
          <button className="button button-secondary manual-location-button" onClick={onSearch} disabled={!locationQuery.trim() || locationSearchState === 'loading'}>{locationSearchState === 'loading' ? <LoaderCircle className="location-spinner" size={15} /> : <Search size={15} />}{locationSearchState === 'loading' ? t('Searching…') : t('Search Athens areas')}</button>
          {locationSearchMessage && <div className={`location-feedback ${locationSearchState === 'error' ? 'gps-error' : ''}`} role={locationSearchState === 'error' ? 'alert' : 'status'}>{locationSearchState === 'loading' && <LoaderCircle className="location-spinner" size={16} />}{t(locationSearchMessage)}</div>}
          {locationResults.length > 0 && <div className="location-result-list" aria-label={t('Athens location results')}>{locationResults.map((result) => <button key={result.id} className="location-result" onClick={() => onSelectLocation(result)}><MapPin size={15} /><span>{result.name}</span><ChevronRight size={15} /></button>)}</div>}
        </article>
      </div>
      {selectedLocation && <div className="selected-location-banner"><MapPin size={17} /><span><small>{t('Selected meet-up area')}</small><strong>{selectedLocation.name}</strong><em>{t('Central point verified by Geoapify in Athens, Greece')}</em></span><CheckCircle2 size={19} /></div>}
      <div className="location-bottom"><span><MapPin size={15} />{selectedLocation ? `${t('Selected')}: ${selectedLocation.name}` : t('Choose a location to continue.')}</span><button className="button button-primary" onClick={onContinue} disabled={!selectedLocation}>{t('Review your group')} <ArrowRight size={18} /></button></div>
      <div className="geocoding-attribution">{t('Location results provided by')} <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a></div>
    </section>
  );
}

function OverviewScreen({ group, location, notice, onEdit, onContinue }: { group: GroupSession; location: string; notice: string; onEdit: (member: GroupMember) => void; onContinue: () => void }) {
  const t = useT();
  return (
    <section className="content-page overview-page">
      <div className="overview-heading-row"><ScreenHeading eyebrow="SAME CREW, DIFFERENT VIBES" accent="peach" title={<><span className="peach-text">{group.name}</span> {t('lineup.')}</>} description="Everyone can review their answers before you find the group’s plan." /></div>
      {notice && <div className="flow-notice" role="status"><CheckCircle2 size={17} />{t(notice)}</div>}
      <div className="one-device-note"><UsersRound size={15} /> A shared-device group of {group.participantCount} · Meet-up area: {location}</div>
      <div className="member-grid">
        {group.members.map((member, index) => <article className={`member-card member-${member.color}`} key={member.id} style={{ animationDelay: `${index * 100}ms` }}>
          <div className="member-card-top"><div className={`member-avatar avatar-${member.color}`}>{member.initials}</div><span className="member-number">PERSON {index + 1} / {String(group.participantCount).padStart(2, '0')}</span></div>
          <h2>{member.name}</h2><p className="member-quote">{t('Preferences shared with the group.')}</p>
          <div className="member-tags"><span><Wallet size={13} />{member.picks.budget.map(t).join(', ') || t('Any budget')}</span><span><Clock3 size={13} />{member.picks.time.map(t).join(', ') || t('Any time')}</span><span><Sparkles size={13} />{member.picks.mood.map(t).join(', ') || t('Any mood')}</span><span><Heart size={13} />{member.picks.categories.map(t).join(', ') || t('Any activity')}</span><span><Navigation size={13} />{member.picks.distance.map(t).join(', ') || t('Any distance')}</span></div>
          <div className="member-card-bottom"><span>{t('HAS A POINT')}</span><button className="member-edit-button" onClick={() => onEdit(member)}>{t('Edit answers')} <ChevronRight size={14} /></button></div>
        </article>)}
      </div>
      <div className="group-insight"><div className="insight-icon"><UsersRound size={21} /></div><div><strong>{t('Different plans. One good choice.')}</strong><span>{t('Recommendations use real Geoapify places and coordinates. Budget, opening hours and exact activity duration are never guessed when a listing does not provide them.')}</span></div><span className="insight-spark">✳</span></div>
      <div className="overview-actions"><span>{t('READY WHEN YOUR WHOLE CREW IS.')}</span><button className="button button-primary" onClick={onContinue}>{t('Find our perfect plan')} <Sparkles size={17} /></button></div>
    </section>
  );
}

function RecommendationsScreen({ location, places, allPlaceCount, categoryFilter, loading, error, saved, shortlistMode, activePlaceId, onCategoryFilterChange, onSelectPlace, onToggleSaved, onShortlistModeChange, onRetry }: {
  location: LocationSelection;
  places: GeoapifyPlace[];
  allPlaceCount: number;
  categoryFilter: PlaceCategory | 'all';
  loading: boolean;
  error: string;
  saved: string[];
  shortlistMode: boolean;
  activePlaceId: string;
  onCategoryFilterChange: (category: PlaceCategory | 'all') => void;
  onSelectPlace: (placeId: string) => void;
  onToggleSaved: (place: GeoapifyPlace) => void;
  onShortlistModeChange: (shortlistMode: boolean) => void;
  onRetry: () => void;
}) {
  const t = useT();
  const categoryLabel = (label: string) => t(label);
  return (
    <section className="content-page recommendations-page">
      <div className="recommendation-heading-row"><ScreenHeading eyebrow="DRUMROLL, PLEASE" accent="lime" title={<>{t('Your kind of')} <span className="lime-text">{t('place.')}</span></>} description={`${t('Real Geoapify places and activities near')} ${location.name}. ${t('Place details depend on what is available in the listing.')}`} /><div className="match-stamp"><MapPin size={16} /><span>{t('REAL')}<br />{t('PLACES')}</span></div></div>
      <div className="real-data-note"><span className="best-match-star">✳</span><div><strong>{t('How these recommendations work')}</strong><span>{t('Recommendations are ranked by group interests, activity-category fit for mood and time, and distance. Budget affects ranking only when a reliable listing price is available. Exact activity duration is not inferred; missing prices, ratings, hours and photos are not invented.')}</span></div></div>
      <div className="recommendation-tabs" role="group" aria-label={t('Recommendation views')}>
      <button className={!shortlistMode ? 'is-active' : ''} onClick={() => onShortlistModeChange(false)} aria-pressed={!shortlistMode}>{t('Recommendations')}</button>
        <button className={shortlistMode ? 'is-active' : ''} onClick={() => onShortlistModeChange(true)} aria-pressed={shortlistMode}><Bookmark size={14} />{t('Shortlist')} ({shortlistMode ? allPlaceCount : saved.length})</button>
      </div>
      <div className="category-filters" aria-label={t('Filter places by category')}>
        <button className={categoryFilter === 'all' ? 'is-active' : ''} onClick={() => onCategoryFilterChange('all')} aria-pressed={categoryFilter === 'all'}>{t('All places')}</button>
        {placeCategories.map(({ id, label }) => <button key={id} className={categoryFilter === id ? 'is-active' : ''} onClick={() => onCategoryFilterChange(id)} aria-pressed={categoryFilter === id}>{categoryLabel(label)}</button>)}
      </div>
      {loading && <div className="places-feedback" role="status"><LoaderCircle className="location-spinner" size={20} />{t('Searching Geoapify for real places in Athens…')}</div>}
      {error && <div className="places-feedback places-error" role="alert"><span>{t(error)}</span><button className="button button-secondary" onClick={onRetry}>{t('Try again')}</button></div>}
      {!loading && !error && allPlaceCount === 0 && <div className="places-feedback" role="status"><MapPin size={20} />{t(shortlistMode ? 'No saved places yet. Save a recommendation to see it here.' : 'No businesses or activities were found within 2 km of this location. Try another Athens area.')}</div>}
      {!loading && !error && allPlaceCount > 0 && places.length === 0 && <div className="places-feedback" role="status">{t('No nearby places match this category filter. Choose another category to see more results.')}</div>}
      {allPlaceCount > 0 && <RealPlacesMap location={location} places={places} activePlaceId={activePlaceId} onSelectPlace={onSelectPlace} />}
      <div className="recommendation-list">{places.map((place, index) => <PlaceCard key={place.id} place={place} rank={index + 1} active={activePlaceId === place.id} saved={saved.includes(place.id)} onActivate={() => onSelectPlace(place.id)} onToggleSaved={onToggleSaved} />)}</div>
      <div className="recommendation-footer"><span><span className="tiny-live-dot" /> {t('REAL PLACE DATA · GEOAPIFY')}</span><button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>{t('Back to top')} <ArrowRight size={14} /></button></div>
    </section>
  );
}

function RealPlacesMap({ location, places, activePlaceId, onSelectPlace }: {
  location: LocationSelection; places: GeoapifyPlace[]; activePlaceId: string; onSelectPlace: (placeId: string) => void;
}) {
  const t = useT();
  const [tileError, setTileError] = useState(false);
  return (
    <section className="real-map-section" aria-label={`${t('Interactive map of real Geoapify places near')} ${location.name}`}>
      <div className="real-map-heading"><div><MapPin size={16} /><span>{t('REAL PLACES NEAR')}</span></div><span>{location.name}</span></div>
      <MapContainer key={`${location.lat},${location.lon}`} center={[location.lat, location.lon]} zoom={14} scrollWheelZoom={false} className="real-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · &copy; <a href="https://www.geoapify.com/">Geoapify</a>'
          url={geoapifyMapTileUrl()}
          eventHandlers={{ tileerror: () => setTileError(true) }}
        />
        <MapFocus places={places} activePlaceId={activePlaceId} />
        {places.map((place) => <Marker
          key={place.id}
          position={[place.lat, place.lon]}
          icon={placeMarkerIcon}
          eventHandlers={{ click: () => onSelectPlace(place.id) }}
        >
          <Popup>
            <strong>{place.name}</strong><br />
            {placeCategoryLabel(place.category, t)} · {place.address}
            <br /><a href={place.website || place.mapUrl} target="_blank" rel="noreferrer">{place.website ? t('Visit business website') : t('View on OpenStreetMap')}</a>
          </Popup>
        </Marker>)}
      </MapContainer>
      {tileError && <p className="map-tile-error" role="status">{t('Map tiles could not be loaded. The nearby listings are still available below.')}</p>}
    </section>
  );
}

function MapFocus({ places, activePlaceId }: { places: GeoapifyPlace[]; activePlaceId: string }) {
  const map = useMap();
  useEffect(() => {
    const activePlace = places.find((place) => place.id === activePlaceId);
    if (activePlace) map.panTo([activePlace.lat, activePlace.lon]);
  }, [activePlaceId, map, places]);
  return null;
}

function placeCategoryLabel(category: PlaceCategory, t: (text: string) => string) {
  return t(placeCategories.find((item) => item.id === category)?.label ?? 'Place');
}

function placeCategoryIcon(category: PlaceCategory) {
  if (category === 'cafe') return <Coffee size={16} />;
  if (category === 'restaurant') return <Utensils size={16} />;
  if (category === 'bar') return <Wine size={16} />;
  if (category === 'museum') return <Landmark size={16} />;
  if (category === 'attraction') return <MapPin size={16} />;
  if (category === 'shopping') return <ShoppingBag size={16} />;
  if (category === 'sport') return <Dumbbell size={16} />;
  if (category === 'park') return <Trees size={16} />;
  if (category === 'entertainment') return <Ticket size={16} />;
  return <Activity size={16} />;
}

function PlaceCard({ place, rank, active, saved, onActivate, onToggleSaved }: {
  place: GeoapifyPlace; rank: number; active: boolean; saved: boolean; onActivate: () => void; onToggleSaved: (place: GeoapifyPlace) => void;
}) {
  const t = useT();
  const [photoFailed, setPhotoFailed] = useState(false);
  const interestReason = place.interestParticipantCount
    ? place.interestMatchCount
      ? t(`Matches selected place interests for ${place.interestMatchCount} of ${place.interestParticipantCount} participants.`)
      : t('No selected place interests match this category.')
    : t('No place interests were selected.');
  const preferenceReason = place.preferenceParticipantCount
    ? place.preferenceMatchCount
      ? t(`Category fit for the mood or time preferences of ${place.preferenceMatchCount} of ${place.preferenceParticipantCount} participants.`)
      : t('No selected mood or time preferences match this category.')
    : t('No mood or time preference was selected.');
  const budgetReason = place.budgetPreferenceParticipantCount
    ? place.budgetParticipantCount
      ? t(`Budget fit based on the listed price for ${place.budgetMatchCount ?? 0} of ${place.budgetParticipantCount} participants.`)
      : t('Budget fit is unavailable because no reliable price is listed.')
    : t('No group budget was selected.');
  const categoryLabel = placeCategoryLabel(place.category, t);
  return (
    <article className={`activity-card real-place-card ${active ? 'venue-active' : ''}`}>
      <div
        className={`activity-image-wrap place-art place-art-${place.category}`}
      >
        {place.photoUrl && !photoFailed
          ? <img className="activity-image" src={place.photoUrl} alt={`${t('Photo of')} ${place.name}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} />
          : <div className="place-photo-fallback" role="img" aria-label={`${categoryLabel} ${t('placeholder')}; ${t('No verified photo for this business is available')}`}><span className="place-art-icon" aria-hidden="true">{placeCategoryIcon(place.category)}</span><span className="place-photo-placeholder">{t('No verified venue photo')}</span></div>}
        <span className="activity-rank">0{rank}</span>
      </div>
      <div className="activity-content">
        <div className="activity-category">{placeCategoryIcon(place.category)}{categoryLabel} · GEOAPIFY</div>
        <div className="activity-title-row"><h2>{place.name}</h2><button className={`save-button ${saved ? 'is-saved' : ''}`} onClick={() => onToggleSaved(place)} aria-label={saved ? `${t('Remove')} ${place.name} ${t('from shortlist')}` : `${t('Add')} ${place.name} ${t('to shortlist')}`} aria-pressed={saved}>{saved ? <Check size={17} /> : <Plus size={18} />}</button></div>
        <p className="activity-description">{place.description || t('No description supplied by the listing.')}</p>
        <div className="activity-meta">
          <span><MapPin size={15} />{place.address}<small> {t('address')}</small></span>
          <span>{Math.round(place.distanceKm * 100) / 100} km<small> {t('straight-line distance')}</small></span>
        </div>
        <div className="place-extra-details">
          <span><strong>{t('Price')}:</strong> {place.price || t('Price not listed')}</span>
          <span><strong>{t('Opening hours')}:</strong> {place.openingHours || t('Opening hours not listed')}</span>
          {place.rating !== undefined && <span><strong>{t('Rating')}:</strong> {place.rating.toFixed(1)}/5{place.ratingCount ? ` (${place.ratingCount} ${t('reviews')})` : ''}</span>}
        </div>
        <div className="activity-reason"><span className="reason-spark">✳</span><p><strong>{t('Group match')}</strong>{interestReason} {budgetReason} {preferenceReason}</p></div>
        <div className="place-card-actions"><button className="activity-cta" onClick={onActivate}>{t('Show on map')} <MapPin size={15} /></button><a className="osm-place-link" href={place.website || place.mapUrl} target="_blank" rel="noreferrer">{place.website ? t('Visit business website') : t('View on OpenStreetMap')} <ArrowRight size={14} /></a></div>
        <button className={`shortlist-action ${saved ? 'is-saved' : ''}`} onClick={() => onToggleSaved(place)} aria-pressed={saved}>{saved ? <Check size={16} /> : <Bookmark size={16} />}{saved ? t('Saved to shortlist') : t('Add to shortlist')}</button>
      </div>
    </article>
  );
}

export default App;
