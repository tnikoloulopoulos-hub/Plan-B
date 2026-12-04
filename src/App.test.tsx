import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function createGroup(user: ReturnType<typeof userEvent.setup>, participantCount = 2) {
  await user.click(screen.getByRole('button', { name: /make a plan/i }));
  await user.clear(screen.getByLabelText(/what should we call your group/i));
  await user.type(screen.getByLabelText(/what should we call your group/i), 'Friday crew');
  expect((screen.getByLabelText(/how many people are planning/i) as HTMLSelectElement).value).toBe('4');
  expect(screen.getByLabelText(/how many people are planning/i).querySelectorAll('option')).toHaveLength(7);
  await user.selectOptions(screen.getByLabelText(/how many people are planning/i), String(participantCount));
  await user.click(screen.getByRole('button', { name: /^create group$/i }));
}

async function submitPreferences(user: ReturnType<typeof userEvent.setup>, answers: string[]) {
  const preferenceOrder = ['budget', 'time', 'mood', 'categories', 'distance'];
  for (const [index, answer] of answers.entries()) {
    await user.click(screen.getByRole('button', { name: answer }));
    await user.click(screen.getByRole('button', { name: index === preferenceOrder.length - 1 ? /finish my turn/i : /^next$/i }));
  }
}

async function completeSharedDeviceGroup(user: ReturnType<typeof userEvent.setup>) {
  await createGroup(user);
  expect(screen.getByText(/PERSON 1 OF 2/i)).toBeTruthy();
  await user.type(screen.getByLabelText(/^your name$/i), 'Alex');
  await user.click(screen.getByRole('button', { name: /start my preferences/i }));
  await submitPreferences(user, ['€10–20', '1 hour', 'Chill', 'Cafés', 'Walkable']);

  expect(screen.getByText(/PERSON 2 OF 2/i)).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain("Alex's preferences are saved");
  await user.type(screen.getByLabelText(/^your name$/i), 'Riley');
  await user.click(screen.getByRole('button', { name: /start my preferences/i }));
  await submitPreferences(user, ['Free', '30 minutes', 'Adventurous', 'Restaurants', 'Up to 5 km']);
}

describe('Plan B shared-device group journey', () => {
  it('creates a group and collects participant preferences one person at a time', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Plan B – Find your next plan in Athens.' })).toBeTruthy();
    expect(screen.getByText("Discover places and activities in Athens that match your group's interests, budget and mood.")).toBeTruthy();

    await completeSharedDeviceGroup(user);
    expect(screen.getByRole('status').textContent).toContain('Everyone’s preferences are in');
    expect(screen.queryByRole('button', { name: /join a group|invite friends|share invitation/i })).toBeNull();
    expect(window.localStorage.getItem('planb-session-v2')).toContain('"participantCount":2');

    vi.stubEnv('VITE_GEOAPIFY_API_KEY', 'test-geoapify-key');
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.pathname === '/v1/geocode/search') {
        return Promise.resolve(new Response(JSON.stringify({ results: [
          {
            place_id: 'pangrati-business',
            name: 'Pangrati Cafe',
            formatted: 'Pangrati Cafe, Athens, Greece',
            lat: 37.968,
            lon: 23.746,
            country_code: 'gr',
            state: 'Attica',
            result_type: 'building',
          },
          {
            place_id: 'athens-neighbourhood-1',
            name: 'Συνοικία Παγκρατίου',
            other_names: { _place_name: 'Παγκράτι' },
            suburb: 'Συνοικία Παγκρατίου',
            city: 'Δήμος Αθηναίων',
            district: '2η Κοινότητα Αθηνών',
            formatted: 'Pangrati, Athens, Greece',
            lat: 37.969,
            lon: 23.747,
            country_code: 'gr',
            result_type: 'suburb',
          },
        ] }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }

      return Promise.resolve(new Response(JSON.stringify({ features: [
        { properties: {
          place_id: 'test-cafe-1',
          name: 'Test Geoapify Cafe',
          lat: 37.970,
          lon: 23.748,
          categories: ['catering.cafe', 'catering.cafe.coffee_shop'],
          formatted: 'Example Street 1, Athens, Greece',
        } },
        { properties: {
          place_id: 'test-restaurant-2',
          name: 'Test Geoapify Restaurant',
          lat: 37.971,
          lon: 23.749,
          categories: ['catering.restaurant'],
          formatted: 'Example Street 2, Athens, Greece',
          datasource: { raw: { rating: 4.7, review_count: 63 } },
        } },
      ] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    vi.stubGlobal('fetch', fetchMock);
    await user.type(screen.getByRole('textbox', { name: /search an athens neighbourhood/i }), '  Pangrati  ');
    await user.click(screen.getByRole('button', { name: /search Athens areas/i }));
    await user.click(await screen.findByRole('button', { name: /Pangrati, Athens, Greece/i }));
    expect(screen.getByText('Pangrati, Athens, Greece')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /review your group/i }));
    expect(screen.getByRole('heading', { name: /Friday crew lineup/i })).toBeTruthy();
    expect(screen.getByText('Alex')).toBeTruthy();
    expect(screen.getByText('Riley')).toBeTruthy();

    await user.click(screen.getAllByRole('button', { name: /edit answers/i })[1]);
    expect(screen.getByText(/Editing Riley’s answers/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '€10–20' }));
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    await user.click(screen.getByRole('button', { name: '1 hour' }));
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    await user.click(screen.getByRole('button', { name: 'Chill' }));
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    await user.click(screen.getByRole('button', { name: 'Restaurants' }));
    await user.click(screen.getByRole('button', { name: 'Cafés' }));
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(screen.getByRole('status').textContent).toContain("Riley's answers have been updated");
    expect(within(screen.getAllByRole('article')[1]).getByText(/Cafés/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /find our perfect plan/i }));

    expect(await screen.findByRole('heading', { name: 'Test Geoapify Cafe' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Test Geoapify Restaurant' })).toBeTruthy();
    expect(screen.getByText(/Matches selected place interests for 2 of 2 participants/)).toBeTruthy();
    expect(screen.getAllByText(/Budget fit is unavailable because no reliable price is listed/).length).toBeGreaterThan(0);
    expect(screen.getByText(/4\.7\/5 \(63 reviews\)/)).toBeTruthy();
    const map = screen.getByRole('region', { name: /interactive map of real Geoapify places/i });
    expect(map.querySelectorAll('.leaflet-marker-icon')).toHaveLength(2);
    expect(map.textContent).toContain('OpenStreetMap contributors');
    expect(map.textContent).toContain('Geoapify');
    expect(screen.getAllByRole('link', { name: /View on OpenStreetMap/i })).toHaveLength(2);
    expect(screen.getAllByRole('img', { name: /no verified photo for this business is available/i })).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const geocodeUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(geocodeUrl.origin).toBe('https://api.geoapify.com');
    expect(geocodeUrl.searchParams.get('text')).toBe('Pangrati, Athens, Greece');
    expect(geocodeUrl.searchParams.get('filter')).toContain('rect:');
    expect(geocodeUrl.searchParams.get('apiKey')).toBe('test-geoapify-key');
    const placesUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(placesUrl.pathname).toBe('/v2/places');
    expect(placesUrl.searchParams.get('filter')).toBe('circle:23.747,37.969,2000');
    expect(placesUrl.searchParams.get('limit')).toBe('25');
    expect(placesUrl.searchParams.get('categories')).toContain('catering.cafe');
    expect(placesUrl.searchParams.get('categories')).toContain('entertainment');
    await user.click(screen.getByRole('button', { name: 'Restaurants' }));
    expect(screen.queryByRole('heading', { name: 'Test Geoapify Cafe' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Test Geoapify Restaurant' })).toBeTruthy();
    const saveButton = screen.getByRole('button', { name: /add test geoapify restaurant to shortlist/i });
    await user.click(saveButton);
    expect(screen.getByRole('status').textContent).toContain('Test Geoapify Restaurant added to your shortlist');
    expect(JSON.parse(window.localStorage.getItem('planb-shortlist-v1') ?? '[]')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /shortlist \(1\)/i }));
    expect(screen.getByRole('heading', { name: 'Test Geoapify Restaurant' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /remove test geoapify restaurant from shortlist/i }));
    expect(JSON.parse(window.localStorage.getItem('planb-shortlist-v1') ?? '[]')).toHaveLength(0);
    expect(screen.getByText(/No saved places yet/i)).toBeTruthy();
  }, 15000);

  it('switches the shared-device journey into Greek', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'el');
    expect(screen.getByRole('button', { name: 'Φτιάξτε ένα σχέδιο' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Φτιάξτε ένα σχέδιο' }));
    expect(screen.getByLabelText('ΠΩΣ ΘΑ ΟΝΟΜΑΣΟΥΜΕ ΤΗΝ ΠΑΡΕΑ;')).toBeTruthy();
    await user.clear(screen.getByLabelText('ΠΩΣ ΘΑ ΟΝΟΜΑΣΟΥΜΕ ΤΗΝ ΠΑΡΕΑ;'));
    await user.type(screen.getByLabelText('ΠΩΣ ΘΑ ΟΝΟΜΑΣΟΥΜΕ ΤΗΝ ΠΑΡΕΑ;'), 'Παρέα');
    await user.selectOptions(screen.getByLabelText('ΠΟΣΑ ΑΤΟΜΑ ΘΑ ΣΧΕΔΙΑΣΟΥΝ;'), '2');
    await user.click(screen.getByRole('button', { name: 'Δημιουργία παρέας' }));
    expect(screen.getByRole('heading', { name: 'Είναι η σειρά σου!' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('el');
    await user.type(screen.getByLabelText('ΤΟ ΟΝΟΜΑ ΣΟΥ'), 'Νίκη');
    await user.click(screen.getByRole('button', { name: 'Έναρξη προτιμήσεων' }));
    expect(screen.getByRole('heading', { name: 'Πόσα θέλουμε να ξοδέψουμε;' })).toBeTruthy();
    await user.type(screen.getByLabelText('Προσαρμοσμένο ποσό σε ευρώ'), '27');
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    expect(screen.getByRole('heading', { name: 'Πόσο χρόνο έχετε;' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '30 λεπτά' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    expect(screen.getByRole('heading', { name: 'Ποια είναι η διάθεση;' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Χαλαρά' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    expect(screen.getByRole('button', { name: 'Καφέ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Εστιατόρια' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Μπαρ και νυχτερινή ζωή' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Μουσεία και πολιτισμός' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Αξιοθέατα' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Καφέ' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    await user.click(screen.getByRole('button', { name: 'Σε κοντινή απόσταση' }));
    await user.click(screen.getByRole('button', { name: 'Ολοκλήρωση' }));

    await user.type(screen.getByLabelText('ΤΟ ΟΝΟΜΑ ΣΟΥ'), 'Γιώργος');
    await user.click(screen.getByRole('button', { name: 'Έναρξη προτιμήσεων' }));
    await user.click(screen.getByRole('button', { name: '€20+' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    await user.click(screen.getByRole('button', { name: '2 ώρες' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    await user.click(screen.getByRole('button', { name: 'Κοινωνικά' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    await user.click(screen.getByRole('button', { name: 'Μπαρ και νυχτερινή ζωή' }));
    await user.click(screen.getByRole('button', { name: 'Επόμενο' }));
    await user.click(screen.getByRole('button', { name: 'Έως 5 χλμ.' }));
    await user.click(screen.getByRole('button', { name: 'Ολοκλήρωση' }));

    vi.stubEnv('VITE_GEOAPIFY_API_KEY', 'test-geoapify-key');
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.pathname === '/v1/geocode/search') {
        return Promise.resolve(new Response(JSON.stringify({ results: [{
          place_id: 'athens-neighbourhood-el',
          name: 'Παγκράτι',
          suburb: 'Παγκράτι',
          formatted: 'Pangrati, Athens, Greece',
          lat: 37.969,
          lon: 23.747,
          country_code: 'gr',
          state: 'Attica',
          result_type: 'suburb',
        }] }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      return Promise.resolve(new Response(JSON.stringify({ features: [{
        properties: {
          place_id: 'greek-test-cafe',
          name: 'Greek test cafe',
          lat: 37.97,
          lon: 23.748,
          categories: ['catering.cafe'],
          formatted: 'Example Street 1, Athens, Greece',
          price: '€12',
          datasource: { raw: { rating: 4.7, review_count: 20 } },
        },
      }] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    vi.stubGlobal('fetch', fetchMock);
    await user.click(screen.getByRole('button', { name: 'Pangrati' }));
    expect(await screen.findByText('Κεντρικό σημείο επαληθευμένο από το Geoapify στην Αθήνα, Ελλάδα')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Έλεγχος παρέας' }));
    await user.click(screen.getByRole('button', { name: 'Βρείτε την ιδανική πρόταση' }));

    expect(await screen.findByRole('heading', { name: 'Greek test cafe' })).toBeTruthy();
    expect(screen.getByText('Αξιολόγηση:')).toBeTruthy();
    expect(screen.getByText(/4\.7\/5 \(20 αξιολογήσεις\)/)).toBeTruthy();
    expect(screen.getByText(/Η αναφερόμενη τιμή ταιριάζει στον προϋπολογισμό 2 από 2 ατόμων/)).toBeTruthy();
    const saveButton = screen.getByRole('button', { name: /Προσθήκη Greek test cafe/ });
    await user.click(saveButton);
    expect(screen.getByRole('status').textContent).toContain('Το Greek test cafe προστέθηκε στη λίστα σας');
    await user.click(screen.getByRole('button', { name: /Αποθηκευμένα \(1\)/ }));
    await user.click(screen.getByRole('button', { name: /Αφαίρεση Greek test cafe/ }));
    expect(screen.getByText('Δεν υπάρχουν αποθηκευμένα μέρη. Αποθηκεύστε μια πρόταση για να εμφανιστεί εδώ.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 30000);

  it('requires a manual Athens-area selection and does not offer browser GPS', async () => {
    const user = userEvent.setup();
    render(<App />);
    await completeSharedDeviceGroup(user);
    expect(screen.getAllByText(/Athens, Greece/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: /search an athens neighbourhood/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pangrati' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Syntagma' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Galatsi' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /use my current location/i })).toBeNull();
    expect((screen.getByRole('button', { name: /review your group/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('selects one verified central result for a suggested neighbourhood', async () => {
    const user = userEvent.setup();
    render(<App />);
    await completeSharedDeviceGroup(user);

    vi.stubEnv('VITE_GEOAPIFY_API_KEY', 'test-geoapify-key');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: [
      {
        place_id: 'syntagma-central',
        name: 'Syntagma',
        suburb: 'Syntagma',
        formatted: 'Syntagma, Vasilissis Amalias, Athens, Greece',
        lat: 37.9755,
        lon: 23.73567,
        country_code: 'gr',
        state: 'Attica',
        result_type: 'suburb',
      },
      {
        place_id: 'syntagma-street',
        formatted: 'Syntagma, Vasilissis Sofias, Athens, Greece',
        lat: 37.97563,
        lon: 23.73967,
        country_code: 'gr',
        state: 'Attica',
      },
    ] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await user.click(screen.getByRole('button', { name: 'Syntagma' }));
    expect(await screen.findByText('Syntagma, Athens, Greece')).toBeTruthy();
    expect(document.querySelector('.location-result-list')).toBeNull();
    expect(screen.getByText('Central point verified by Geoapify in Athens, Greece')).toBeTruthy();
    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.searchParams.get('limit')).toBe('10');
    expect(requestUrl.searchParams.get('text')).toBe('Syntagma, Athens, Greece');
  }, 15000);

  it('rejects Geoapify search results outside Athens, Greece', async () => {
    const user = userEvent.setup();
    render(<App />);
    await completeSharedDeviceGroup(user);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: [{
      place_id: 'outside-athens',
      formatted: 'Thessaloniki, Greece',
      lat: 40.6401,
      lon: 22.9444,
      country_code: 'gr',
      state: 'Central Macedonia',
    }] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubEnv('VITE_GEOAPIFY_API_KEY', 'test-geoapify-key');
    vi.stubGlobal('fetch', fetchMock);
    await user.type(screen.getByRole('textbox', { name: /search an athens neighbourhood/i }), 'Thessaloniki');
    await user.click(screen.getByRole('button', { name: /search Athens areas/i }));
    expect(await screen.findByText(/No matching area found in Athens, Greece/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: /review your group/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
