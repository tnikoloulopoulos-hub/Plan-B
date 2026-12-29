import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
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
  MapPin,
  ShoppingBag,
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
  areasMatch,
  athensAreas,
  businessListingIds,
  canonicalizeArea,
  generateRecommendations,
  type ActivitySuggestion,
} from './recommendations';
import { translate, type Language } from './i18n';

type Screen = 'welcome' | 'group' | 'turn' | 'preferences' | 'area' | 'overview' | 'recommendations';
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
const shortlistStorageKey = 'planb-shortlist-v2';
const languageStorageKey = 'planb-language-v1';
type GroupSession = {
  name: string;
  participantCount: number;
  occasion: string;
  selectedArea: string;
  members: GroupMember[];
};

const sessionStorageKey = 'planb-session-v2';
const memberColors = ['purple', 'pink', 'lime', 'peach'];
const emptyPicks: Picks = { budget: [], time: [], mood: [], categories: [] };
const steps: { id: Screen; label: string; number: string }[] = [
  { id: 'group', label: 'Your group', number: '01' },
  { id: 'area', label: 'Your area', number: '02' },
  { id: 'preferences', label: 'The vibe', number: '03' },
  { id: 'overview', label: 'Review', number: '04' },
  { id: 'recommendations', label: 'The plan', number: '05' },
];

function useT() {
  const { language } = useContext(LanguageContext);
  return (text: string) => translate(language, text);
}

function readSavedSuggestions(): ActivitySuggestion[] {
  try {
    const stored = window.localStorage.getItem(shortlistStorageKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((suggestion): suggestion is ActivitySuggestion => {
      if (typeof suggestion !== 'object' || suggestion === null) return false;
      return 'id' in suggestion && typeof suggestion.id === 'string' &&
        businessListingIds.has(suggestion.id) &&
        'title' in suggestion && typeof suggestion.title === 'string' &&
        'description' in suggestion && typeof suggestion.description === 'string' &&
        'area' in suggestion && typeof suggestion.area === 'string' &&
        'source' in suggestion && typeof suggestion.source === 'string' &&
        'category' in suggestion && placeCategories.some((category) => category.id === suggestion.category) &&
        'matchedParticipants' in suggestion && typeof suggestion.matchedParticipants === 'number' &&
        'participantCount' in suggestion && typeof suggestion.participantCount === 'number' &&
        (!('interestProbability' in suggestion) || typeof suggestion.interestProbability === 'number');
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
      const saved = parsed as {
        name: string;
        participantCount: number;
        occasion?: unknown;
        members: GroupMember[];
        selectedArea?: unknown;
        selectedLocation?: unknown;
      };
      const legacyArea = typeof saved.selectedLocation === 'object' && saved.selectedLocation !== null &&
        'name' in saved.selectedLocation && typeof saved.selectedLocation.name === 'string'
        ? saved.selectedLocation.name
        : '';
      return {
        name: saved.name,
        participantCount: saved.participantCount,
        occasion: typeof saved.occasion === 'string' ? saved.occasion : '',
        selectedArea: canonicalizeArea(typeof saved.selectedArea === 'string' ? saved.selectedArea : legacyArea),
        members: saved.members.map((member) => ({
          ...member,
          picks: {
            budget: member.picks?.budget ?? [],
            time: member.picks?.time ?? [],
            mood: member.picks?.mood ?? [],
            categories: member.picks?.categories ?? [],
          },
        })),
      };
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
  if (!session.selectedArea.trim()) return 'area';
  if (session.members.some((member) => !member.preferencesSubmitted)) return 'preferences';
  if (session.members.length >= session.participantCount) return 'overview';
  return 'turn';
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
  const [selectedArea, setSelectedArea] = useState(() => initialSession?.selectedArea ?? '');
  const [placeCategoryFilter, setPlaceCategoryFilter] = useState<PlaceCategory | 'all'>('all');
  const [savedSuggestions, setSavedSuggestions] = useState<ActivitySuggestion[]>(readSavedSuggestions);
  const [shortlistMode, setShortlistMode] = useState(false);
  const [toast, setToast] = useState('');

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
      window.localStorage.setItem(shortlistStorageKey, JSON.stringify(savedSuggestions));
    } catch (error) {
      console.error('Could not save the Plan B shortlist.', error);
      setToast('Your shortlist could not be saved in this browser.');
    }
  }, [savedSuggestions]);

  const activeMember = session?.members.find((member) => member.id === activeMemberId);
  const currentPreference = preferenceGroups[preferenceIndex];
  const groupRecommendations = session && selectedArea.trim()
    ? generateRecommendations(
      {
        groupSize: session.participantCount,
        occasion: session.occasion,
        members: session.members.filter((member) => member.preferencesSubmitted).map((member) => member.picks),
      },
      selectedArea,
    )
    : [];
  const areaScopedSavedSuggestions = selectedArea.trim()
    ? savedSuggestions.filter((suggestion) => areasMatch(suggestion.area, selectedArea))
    : [];
  const visibleRecommendations = shortlistMode ? areaScopedSavedSuggestions : groupRecommendations;
  const filteredRecommendations = placeCategoryFilter === 'all'
    ? visibleRecommendations
    : visibleRecommendations.filter((suggestion) => suggestion.category === placeCategoryFilter);
  const currentStep = steps.findIndex((step) => step.id === (screen === 'turn' ? 'preferences' : screen));

  function changeScreen(next: Screen) {
    setToast('');
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startGroup() {
    setSession(null);
    setParticipantName('');
    setActiveMemberId('');
    setEditingMemberId('');
    setSelectedArea('');
    setPlaceCategoryFilter('all');
    setScreenNotice('');
    changeScreen('group');
  }

  function createGroup(name: string, participantCount: number, occasion: string) {
    setSession({ name: name.trim(), participantCount, occasion, selectedArea: '', members: [] });
    setParticipantName('');
    setSelectedArea('');
    changeScreen('area');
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
      if (group.key === 'budget') {
        const presets = selected.filter((item) => !item.startsWith('Custom €'));
        const custom = selected.filter((item) => item.startsWith('Custom €'));
        const updatedPresets = presets.includes(label) ? presets.filter((item) => item !== label) : [label];
        return { ...current, budget: [...updatedPresets, ...custom] };
      }
      const updated = selected.includes(label)
        ? selected.filter((item) => item !== label)
        : group.key === 'categories' ? [...selected, label] : [label];
      return { ...current, [group.key]: updated };
    });
  }

  function setCustomBudget(value: string) {
    const amount = value.trim() ? Number(value) : NaN;
    setPicks((current) => ({
      ...current,
      budget: current.budget.filter((item) => !item.startsWith('Custom €'))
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
    setScreenNotice('Everyone’s preferences are in. Review the group before finding your plan.');
    changeScreen('overview');
  }

  function chooseArea(area: string) {
    const canonicalArea = canonicalizeArea(area);
    if (!canonicalArea) return;
    setSelectedArea(canonicalArea);
    setSession((current) => current ? { ...current, selectedArea: canonicalArea } : current);
  }

  function toggleSaved(suggestion: ActivitySuggestion) {
    const isSaved = savedSuggestions.some((saved) => saved.id === suggestion.id);
    setSavedSuggestions((current) => isSaved
      ? current.filter((saved) => saved.id !== suggestion.id)
      : [...current, suggestion]);
    setToast(isSaved ? `${suggestion.title} removed from your shortlist` : `${suggestion.title} added to your shortlist`);
    window.setTimeout(() => setToast(''), 2400);
  }

  function findOurPlan() {
    if (!selectedArea.trim()) return;
    setPlaceCategoryFilter('all');
    setShortlistMode(false);
    changeScreen('recommendations');
  }

  function continueAfterAreaSelection() {
    if (!session || !athensAreas.includes(selectedArea)) return;
    const pendingMember = session.members.find((member) => !member.preferencesSubmitted);
    if (pendingMember) {
      if (activeMemberId !== pendingMember.id) {
        setPicks({ ...pendingMember.picks });
        setPreferenceIndex(0);
      }
      setActiveMemberId(pendingMember.id);
      setEditingMemberId('');
      changeScreen('preferences');
      return;
    }
    const allPreferencesSubmitted = session.members.length >= session.participantCount &&
      session.members.every((member) => member.preferencesSubmitted);
    changeScreen(allPreferencesSubmitted ? 'overview' : 'turn');
  }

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
    const previous: Partial<Record<Screen, Screen>> = {
      group: 'welcome',
      turn: 'area',
      preferences: editingMemberId ? 'overview' : 'turn',
      area: session?.members.length ? 'overview' : 'group',
      overview: 'preferences',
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
        {screen === 'area' && (
          <AreaSelectionScreen
            selectedArea={selectedArea}
            notice={screenNotice}
            continueLabel={session && session.members.length >= session.participantCount &&
              session.members.every((member) => member.preferencesSubmitted)
              ? 'Review your group'
              : 'Continue to participant preferences'}
            onSelectArea={chooseArea}
            onContinue={continueAfterAreaSelection}
          />
        )}
        {screen === 'overview' && session && (
          <OverviewScreen
            group={session}
            area={selectedArea}
            notice={screenNotice}
            onEdit={editMember}
            onContinue={findOurPlan}
          />
        )}
        {screen === 'recommendations' && selectedArea && (
          <RecommendationsScreen
            area={selectedArea}
            suggestions={filteredRecommendations}
            allSuggestionCount={visibleRecommendations.length}
            categoryFilter={placeCategoryFilter}
            saved={savedSuggestions.map((suggestion) => suggestion.id)}
            shortlistMode={shortlistMode}
            onCategoryFilterChange={setPlaceCategoryFilter}
            onToggleSaved={toggleSaved}
            onShortlistModeChange={(mode) => {
              setShortlistMode(mode);
              setPlaceCategoryFilter('all');
            }}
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
        <p className="welcome-description">{t("Discover outing ideas in Athens that match your group's interests, budget and mood.")}</p>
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
              {Array.from({ length: 4 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count} {t('people')}</option>)}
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
      {preference.key === 'budget' && <label className="custom-budget-field">{t('Set a maximum per person (€)')}
        <input aria-label={t('Custom budget in euros')} type="number" min="0" max="1000" step="1" value={customBudget} onChange={(event) => onCustomBudget(event.target.value)} placeholder={t('e.g. 25')} />
      </label>}
      <div className="preferences-bottom"><span><span className="selection-dot" />{selected.length ? `${selected.length} ${t('picked')}` : t('Pick what feels right')}</span><button className="button button-primary" onClick={onNext}>{index === preferenceGroups.length - 1 ? editing ? t('Save changes') : t('Finish my turn') : t('Next')} <ArrowRight size={18} /></button></div>
      <div className="preference-footnote">{preference.key === 'categories' ? t('PICK AS MANY AS YOU LIKE') : t('WE’LL FIND THE SWEET SPOT TOGETHER')}</div>
    </section>
  );
}

function AreaSelectionScreen({ selectedArea, notice, continueLabel, onSelectArea, onContinue }: {
  selectedArea: string;
  notice: string;
  continueLabel: string;
  onSelectArea: (area: string) => void;
  onContinue: () => void;
}) {
  const t = useT();
  return (
    <section className="content-page area-page">
      <ScreenHeading eyebrow="ATHENS, GREECE" accent="purple" title={t('Which area of Athens would you like to go out in?')} description={t('Select one of the Athens areas listed in the business dataset.')} />
      {notice && <div className="flow-notice" role="status"><CheckCircle2 size={17} />{t(notice)}</div>}
      <div className="one-device-note area-device-note"><UsersRound size={15} /> {t('All participants use this device. No invites or cross-device syncing.')}</div>
      <div className="area-options">
        <article className={`area-option ${selectedArea ? 'is-selected' : ''}`}>
          <div className="area-option-heading"><span className="area-option-icon icon-search"><MapPin size={19} /></span><div><h2>{t('Choose an Athens area')}</h2><p>{t('Your area choice controls which dataset listings can appear.')}</p></div></div>
          <label className="dataset-area-picker"><span>{t('Areas in the business dataset')}</span><select aria-label={t('Areas in the business dataset')} value={selectedArea} onChange={(event) => onSelectArea(event.target.value)}><option value="">{t('Select an area')}</option>{athensAreas.map((area) => <option key={area} value={area}>{area}</option>)}</select></label>
        </article>
      </div>
      {selectedArea && <div className="selected-area-banner"><MapPin size={17} /><span><small>{t('Selected outing area')}</small><strong>{selectedArea}</strong></span><CheckCircle2 size={19} /></div>}
      <div className="area-bottom"><span><MapPin size={15} />{selectedArea ? `${t('Selected')}: ${selectedArea}` : t('Select an area to continue.')}</span><button className="button button-primary" onClick={onContinue} disabled={!athensAreas.includes(selectedArea)}>{t(continueLabel)} <ArrowRight size={18} /></button></div>
    </section>
  );
}

function OverviewScreen({ group, area, notice, onEdit, onContinue }: { group: GroupSession; area: string; notice: string; onEdit: (member: GroupMember) => void; onContinue: () => void }) {
  const t = useT();
  return (
    <section className="content-page overview-page">
      <div className="overview-heading-row"><ScreenHeading eyebrow="SAME CREW, DIFFERENT VIBES" accent="peach" title={<><span className="peach-text">{group.name}</span> {t('lineup.')}</>} description="Everyone can review their answers before you find the group’s plan." /></div>
      {notice && <div className="flow-notice" role="status"><CheckCircle2 size={17} />{t(notice)}</div>}
      <div className="one-device-note"><UsersRound size={15} /> {t('A shared-device group of')} {group.participantCount} · {t('Preferred outing area')}: {area}</div>
      <div className="member-grid">
        {group.members.map((member, index) => <article className={`member-card member-${member.color}`} key={member.id} style={{ animationDelay: `${index * 100}ms` }}>
          <div className="member-card-top"><div className={`member-avatar avatar-${member.color}`}>{member.initials}</div><span className="member-number">PERSON {index + 1} / {String(group.participantCount).padStart(2, '0')}</span></div>
          <h2>{member.name}</h2><p className="member-quote">{t('Preferences shared with the group.')}</p>
          <div className="member-tags"><span><Wallet size={13} />{member.picks.budget.map(t).join(', ') || t('Any budget')}</span><span><Clock3 size={13} />{member.picks.time.map(t).join(', ') || t('Any time')}</span><span><Sparkles size={13} />{member.picks.mood.map(t).join(', ') || t('Any mood')}</span><span><Heart size={13} />{member.picks.categories.map(t).join(', ') || t('Any activity')}</span></div>
          <div className="member-card-bottom"><span>{t('HAS A POINT')}</span><button className="member-edit-button" onClick={() => onEdit(member)}>{t('Edit answers')} <ChevronRight size={14} /></button></div>
        </article>)}
      </div>
      <div className="group-insight"><div className="insight-icon"><UsersRound size={21} /></div><div><strong>{t('Different plans. One good choice.')}</strong><span>{t('Your group’s interests, mood, budget, available time, and preferred area shape the activity ideas.')}</span></div><span className="insight-spark">✳</span></div>
      <div className="overview-actions"><span>{t('READY WHEN YOUR WHOLE CREW IS.')}</span><button className="button button-primary" onClick={onContinue}>{t('Find our perfect plan')} <Sparkles size={17} /></button></div>
    </section>
  );
}

function RecommendationsScreen({ area, suggestions, allSuggestionCount, categoryFilter, saved, shortlistMode, onCategoryFilterChange, onToggleSaved, onShortlistModeChange }: {
  area: string;
  suggestions: ActivitySuggestion[];
  allSuggestionCount: number;
  categoryFilter: PlaceCategory | 'all';
  saved: string[];
  shortlistMode: boolean;
  onCategoryFilterChange: (category: PlaceCategory | 'all') => void;
  onToggleSaved: (suggestion: ActivitySuggestion) => void;
  onShortlistModeChange: (shortlistMode: boolean) => void;
}) {
  const t = useT();
  const categoryLabel = (label: string) => t(label);
  return (
    <section className="content-page recommendations-page">
      <div className="recommendation-heading-row"><ScreenHeading eyebrow="DRUMROLL, PLEASE" accent="lime" title={<>{t('Your kind of')} <span className="lime-text">{t('outing.')}</span></>} description={`${t('Businesses and activities in')} ${area}.`} /><div className="match-stamp"><MapPin size={16} /><span>{t('YOUR')}<br />{t('AREA')}</span></div></div>
      <div className="editorial-intro"><span className="editorial-intro-mark" aria-hidden="true">✳</span><div><strong>{t('A considered edit of Athens')}</strong><p>{t('K-NN estimates interest from the group profile and synthetic training interactions. Only real businesses in the selected area and chosen categories are eligible. The venue dataset has no prices or schedules, so budget and time shape the estimate but cannot hard-filter individual listings.')}</p></div><span className="editorial-intro-area">{area}</span></div>
      <div className="recommendation-tabs" role="group" aria-label={t('Recommendation views')}>
        <button className={!shortlistMode ? 'is-active' : ''} onClick={() => onShortlistModeChange(false)} aria-pressed={!shortlistMode}>{t('Recommendations')}</button>
        <button className={shortlistMode ? 'is-active' : ''} onClick={() => onShortlistModeChange(true)} aria-pressed={shortlistMode}><Bookmark size={14} />{t('Shortlist')} ({shortlistMode ? allSuggestionCount : saved.length})</button>
      </div>
      <div className="category-filters" aria-label={t('Filter business listings by category')}>
        <button className={categoryFilter === 'all' ? 'is-active' : ''} onClick={() => onCategoryFilterChange('all')} aria-pressed={categoryFilter === 'all'}>{t('All listings')}</button>
        {placeCategories.map(({ id, label }) => <button key={id} className={categoryFilter === id ? 'is-active' : ''} onClick={() => onCategoryFilterChange(id)} aria-pressed={categoryFilter === id}>{categoryLabel(label)}</button>)}
      </div>
      {allSuggestionCount > 0 && suggestions.length === 0 && <div className="idea-feedback" role="status">{t('No listings match this category. Choose another category to see more.')}</div>}
      {allSuggestionCount === 0 && <div className="idea-feedback" role="status">{t(shortlistMode ? 'No saved listings for this area yet.' : 'No dataset listings match this area and the group’s selected interests.')}</div>}
      <div className="recommendation-list">{suggestions.map((suggestion, index) => <SuggestionCard key={suggestion.id} suggestion={suggestion} rank={index + 1} saved={saved.includes(suggestion.id)} onToggleSaved={onToggleSaved} />)}</div>
      <div className="recommendation-footer"><span><span className="tiny-live-dot" /> {t('LISTINGS FOR')} {area.toUpperCase()}</span><button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>{t('Back to top')} <ArrowRight size={14} /></button></div>
    </section>
  );
}

function activityCategoryIcon(category: PlaceCategory) {
  if (category === 'cafe') return <Coffee size={16} />;
  if (category === 'restaurant') return <Utensils size={16} />;
  if (category === 'bar') return <Wine size={16} />;
  if (category === 'museum') return <Landmark size={16} />;
  if (category === 'attraction') return <MapPin size={16} />;
  if (category === 'shopping') return <ShoppingBag size={16} />;
  if (category === 'sport') return <Dumbbell size={16} />;
  if (category === 'park') return <Trees size={16} />;
  if (category === 'brunch') return <Coffee size={16} />;
  if (category === 'entertainment') return <Ticket size={16} />;
  return <Activity size={16} />;
}

function SuggestionCard({ suggestion, rank, saved, onToggleSaved }: {
  suggestion: ActivitySuggestion; rank: number; saved: boolean; onToggleSaved: (suggestion: ActivitySuggestion) => void;
}) {
  const t = useT();
  const categoryLabel = t(placeCategories.find((item) => item.id === suggestion.category)?.label ?? 'Activity');
  const rankLabel = String(rank).padStart(2, '0');
  return (
    <article className={`activity-card idea-card ${rank === 1 ? 'is-featured' : ''}`}>
      <div className={`idea-art-wrap idea-art idea-art-${suggestion.category}`} aria-hidden="true">
        <span className="art-edition">PLAN B <i>·</i> {t('Athens guide').toUpperCase()}</span>
        <span className="idea-art-icon">{activityCategoryIcon(suggestion.category)}</span>
        <span className="art-area-label">{suggestion.area}</span>
        <span className="activity-rank">{rankLabel}</span>
      </div>
      <div className="activity-content">
        <div className="editorial-card-kicker">
          <div className="activity-category">{activityCategoryIcon(suggestion.category)}{categoryLabel}</div>
          <span>{t('Athens')} · {rankLabel}</span>
        </div>
        <div className="activity-title-row">
          <h2>{t(suggestion.title)}</h2>
          <button className={`editorial-save ${saved ? 'is-saved' : ''}`} onClick={() => onToggleSaved(suggestion)} aria-label={saved ? `${t('Remove')} ${t(suggestion.title)} ${t('from shortlist')}` : `${t('Add')} ${t(suggestion.title)} ${t('to shortlist')}`} aria-pressed={saved}>
            {saved ? <Check size={17} /> : <Bookmark size={17} />}
            <span>{saved ? t('Saved') : t('Save')}</span>
          </button>
        </div>
        <p className="activity-area"><MapPin size={15} />{suggestion.area}</p>
        {suggestion.description.trim() && (
          <details className="editorial-details">
            <summary>{t('Explore dataset details')} <ChevronRight size={15} /></summary>
            <p>{t(suggestion.description)}</p>
          </details>
        )}
        {typeof suggestion.interestProbability === 'number' && (
          <div className="model-likelihood">
            <div><span>{t('K-NN interest estimate')}</span><strong>{Math.round(suggestion.interestProbability * 100)}%</strong></div>
            <span className="model-likelihood-track" aria-hidden="true"><span style={{ width: `${Math.round(suggestion.interestProbability * 100)}%` }} /></span>
          </div>
        )}
        <div className="activity-reason"><span className="reason-spark">✳</span><p><strong>{t('Interest match')}</strong>{t(`${suggestion.matchedParticipants} of ${suggestion.participantCount} participants have matching interests.`)}</p></div>
      </div>
    </article>
  );
}

export default App;
