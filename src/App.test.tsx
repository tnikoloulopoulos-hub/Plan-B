import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { businessListings } from './recommendations';

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function createGroup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /make a plan/i }));
  await user.clear(screen.getByLabelText(/what should we call your group/i));
  await user.type(screen.getByLabelText(/what should we call your group/i), 'Friday crew');
  await user.selectOptions(screen.getByLabelText(/how many people are planning/i), '2');
  await user.click(screen.getByRole('button', { name: 'Birthday' }));
  await user.click(screen.getByRole('button', { name: /^create group$/i }));
}

async function chooseArea(user: ReturnType<typeof userEvent.setup>, area: string, continueLabel: RegExp) {
  const areas = screen.getByRole('combobox', { name: /areas in the business dataset/i });
  await user.selectOptions(areas, area);
  await user.click(screen.getByRole('button', { name: continueLabel }));
}

async function submitPreferences(user: ReturnType<typeof userEvent.setup>, name: string, budget: string, time: string, mood: string) {
  await user.type(screen.getByLabelText(/^your name$/i), name);
  await user.click(screen.getByRole('button', { name: /start my preferences/i }));
  const answers = [budget, time, mood, 'Bars & nightlife'];
  for (const [index, answer] of answers.entries()) {
    await user.click(screen.getByRole('button', { name: answer }));
    await user.click(screen.getByRole('button', { name: index === answers.length - 1 ? /finish my turn/i : /^next$/i }));
  }
}

function expectVisibleListingsBelongTo(area: string) {
  const expectedRecords = businessListings.filter((record) => record.area === area && record.sourceCategory === 'Μπαρ / ποτό');
  const cards = screen.getAllByRole('article');
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    const record = expectedRecords.find((candidate) => card.textContent?.includes(candidate.name));
    expect(record).toBeDefined();
    expect(card.textContent).toContain(area);
    expect(card.textContent).toContain(record!.details);
    expect(card.textContent).toContain('Bars & nightlife');
  }
}

describe('Plan B dataset-backed planning journey', () => {
  it('collects occasion, selects an area before preferences, and shows real listings from three chosen areas', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Plan B – Find your next plan in Athens.' })).toBeTruthy();
    await createGroup(user);

    expect(screen.getByRole('heading', { name: 'Which area of Athens would you like to go out in?' })).toBeTruthy();
    const areas = screen.getByRole('combobox', { name: /areas in the business dataset/i }) as HTMLSelectElement;
    expect(areas.options).toHaveLength(34);
    expect(areas.value).toBe('');
    expect([...areas.options].some((option) => option.value === 'Κουκάκι')).toBe(true);
    expect(screen.queryByText(/travel distance|kilometres|χιλιόμετρα/i)).toBeNull();
    const progress = screen.getByLabelText('Your planning progress');
    expect([...progress.querySelectorAll('.step-item')].map((step) => step.textContent?.replace(/\s/g, ''))).toEqual([
      'Yourgroup',
      '02Yourarea',
      '03Thevibe',
      '04Review',
      '05Theplan',
    ]);

    await user.selectOptions(areas, 'Μοσχάτο');
    await user.click(screen.getByRole('button', { name: /continue to participant preferences/i }));

    expect(screen.getByRole('heading', { name: /it’s your turn/i })).toBeTruthy();
    await submitPreferences(user, 'Alex', '€10–20', '1 hour', 'Social');
    await submitPreferences(user, 'Riley', 'Free', '2 hours', 'Adventurous');
    expect(screen.getByRole('heading', { name: /friday crew lineup/i })).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('planb-session-v2') ?? '{}').occasion).toBe('Birthday');
    expect(JSON.parse(window.localStorage.getItem('planb-session-v2') ?? '{}').selectedDistanceKm).toBeUndefined();

    await user.click(screen.getByRole('button', { name: /find our perfect plan/i }));
    expect(screen.getByRole('heading', { name: 'L.Draft Beer Street' })).toBeTruthy();
    expectVisibleListingsBelongTo('Μοσχάτο');
    expect(screen.getByText(/budget cannot be applied as a reliable filter/i)).toBeTruthy();
    expect(screen.queryByText(/travel distance|kilometres|χιλιόμετρα/i)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Café catch-up' })).toBeNull();
    expect(screen.queryByRole('region', { name: /map/i })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getAllByRole('article')[0].classList.contains('is-featured')).toBe(true);

    const listingCard = screen.getAllByRole('article')
      .find((card) => card.textContent?.includes('L.Draft Beer Street'));
    expect(listingCard).toBeDefined();
    expect(listingCard?.querySelector('details.editorial-details')).not.toBeNull();
    await user.click(within(listingCard!).getByText('Explore dataset details'));
    expect(listingCard?.textContent).toContain(
      businessListings.find((record) => record.name === 'L.Draft Beer Street')?.details,
    );

    await user.click(screen.getByRole('button', { name: /your area/i }));
    await chooseArea(user, 'Παγκράτι', /review your group/i);
    await user.click(screen.getByRole('button', { name: /find our perfect plan/i }));
    expect(screen.getByRole('heading', { name: 'Magdalena Aperitivo' })).toBeTruthy();
    expectVisibleListingsBelongTo('Παγκράτι');

    await user.click(screen.getByRole('button', { name: /your area/i }));
    await chooseArea(user, 'Κουκάκι', /review your group/i);
    await user.click(screen.getByRole('button', { name: /find our perfect plan/i }));
    expect(screen.getByRole('heading', { name: 'Tiki Bar Athens' })).toBeTruthy();
    expectVisibleListingsBelongTo('Κουκάκι');

    await user.click(screen.getByRole('button', { name: /add tiki bar athens to shortlist/i }));
    expect(JSON.parse(window.localStorage.getItem('planb-shortlist-v2') ?? '[]')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /shortlist \(1\)/i }));
    expectVisibleListingsBelongTo('Κουκάκι');
  });

  it('continues from Greek area selection directly to participant input without a distance step', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'el');
    await user.click(screen.getByRole('button', { name: 'Φτιάξτε ένα σχέδιο' }));
    await user.click(screen.getByRole('button', { name: 'Δημιουργία παρέας' }));

    expect(screen.getByRole('heading', { name: 'Σε ποια περιοχή της Αθήνας θέλετε να βγείτε;' })).toBeTruthy();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Περιοχές στο αρχείο επιχειρήσεων' }), 'Μοσχάτο');
    expect(screen.queryByText(/χιλιόμετρα|distance|km/i)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Συνέχεια στις προτιμήσεις συμμετεχόντων' }));
    expect(screen.getByRole('heading', { name: /είναι η σειρά σου/i })).toBeTruthy();
    await user.type(screen.getByLabelText('ΤΟ ΟΝΟΜΑ ΣΟΥ'), 'Alex');
    await user.click(screen.getByRole('button', { name: 'Έναρξη προτιμήσεων' }));
    expect(screen.getByRole('heading', { name: 'Πόσα θέλουμε να ξοδέψουμε;' })).toBeTruthy();
  });
});
