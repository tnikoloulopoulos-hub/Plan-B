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
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function createGroup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /make a plan/i }));
  await user.clear(screen.getByLabelText(/what should we call your group/i));
  await user.type(screen.getByLabelText(/what should we call your group/i), 'Friday crew');
  await user.selectOptions(screen.getByLabelText(/how many people are planning/i), '2');
  await user.click(screen.getByRole('button', { name: /^create group$/i }));
}

async function submitPreferences(user: ReturnType<typeof userEvent.setup>, budget: string, time: string, mood: string, category: string) {
  const answers = [budget, time, mood, category];
  for (const [index, answer] of answers.entries()) {
    await user.click(screen.getByRole('button', { name: answer }));
    await user.click(screen.getByRole('button', { name: index === answers.length - 1 ? /finish my turn|ολοκλήρωση/i : /^next$|^επόμενο$/i }));
  }
}

async function completeGroup(user: ReturnType<typeof userEvent.setup>) {
  await createGroup(user);
  await user.type(screen.getByLabelText(/^your name$/i), 'Alex');
  await user.click(screen.getByRole('button', { name: /start my preferences/i }));
  await submitPreferences(user, '€10–20', '1 hour', 'Chill', 'Cafés');

  await user.type(screen.getByLabelText(/^your name$/i), 'Riley');
  await user.click(screen.getByRole('button', { name: /start my preferences/i }));
  await submitPreferences(user, 'Free', '30 minutes', 'Adventurous', 'Restaurants');
}

describe('Plan B group planning journey', () => {
  it('collects preferences, accepts a typed area, and generates group recommendations', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Plan B – Find your next plan in Athens.' })).toBeTruthy();
    await completeGroup(user);

    expect(screen.getByRole('heading', { name: /which area of athens would you prefer/i })).toBeTruthy();
    expect(screen.getByText('Which area of Athens would you prefer for your outing?')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /type an athens area/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pangrati' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Syntagma' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kolonaki' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Koukaki' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Exarchia' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gazi' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Monastiraki' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Marousi' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nea Smyrni' })).toBeTruthy();
    expect((screen.getByRole('button', { name: /review your group/i }) as HTMLButtonElement).disabled).toBe(true);

    const areaInput = screen.getByRole('textbox', { name: /type an athens area/i });
    await user.type(areaInput, '  Petralona  ');
    await user.click(screen.getByRole('button', { name: /use this area/i }));
    expect(screen.getByText('Petralona')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /review your group/i }));

    expect(screen.getByRole('heading', { name: /friday crew lineup/i })).toBeTruthy();
    expect(screen.getByText(/Preferred outing area: Petralona/)).toBeTruthy();
    expect(screen.queryByText(/km|distance/i)).toBeNull();
    await user.click(screen.getByRole('button', { name: /find our perfect plan/i }));

    expect(screen.getByRole('heading', { name: /your kind of outing/i })).toBeTruthy();
    expect(screen.getByText('Activity ideas for Petralona.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Café catch-up' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Share a neighborhood meal' })).toBeTruthy();
    expect(screen.getAllByText(/2 of 2 participants have matching preferences/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('region', { name: /map/i })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Restaurants' }));
    expect(screen.queryByRole('heading', { name: 'Café catch-up' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Share a neighborhood meal' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /add share a neighborhood meal to shortlist/i }));
    expect(screen.getByRole('status').textContent).toContain('Share a neighborhood meal added to your shortlist');
    expect(JSON.parse(window.localStorage.getItem('planb-shortlist-v2') ?? '[]')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /shortlist \(1\)/i }));
    expect(screen.getByRole('heading', { name: 'Share a neighborhood meal' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /remove share a neighborhood meal from shortlist/i }));
    expect(JSON.parse(window.localStorage.getItem('planb-shortlist-v2') ?? '[]')).toHaveLength(0);
    expect(screen.getByText(/No saved ideas yet/i)).toBeTruthy();
  });

  it('allows selecting one of the suggested areas and preserves Greek language', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'el');
    await user.click(screen.getByRole('button', { name: 'Φτιάξτε ένα σχέδιο' }));
    await user.clear(screen.getByLabelText('ΠΩΣ ΘΑ ΟΝΟΜΑΣΟΥΜΕ ΤΗΝ ΠΑΡΕΑ;'));
    await user.type(screen.getByLabelText('ΠΩΣ ΘΑ ΟΝΟΜΑΣΟΥΜΕ ΤΗΝ ΠΑΡΕΑ;'), 'Παρέα');
    await user.selectOptions(screen.getByLabelText('ΠΟΣΑ ΑΤΟΜΑ ΘΑ ΣΧΕΔΙΑΣΟΥΝ;'), '2');
    await user.click(screen.getByRole('button', { name: 'Δημιουργία παρέας' }));

    await user.type(screen.getByLabelText('ΤΟ ΟΝΟΜΑ ΣΟΥ'), 'Νίκη');
    await user.click(screen.getByRole('button', { name: 'Έναρξη προτιμήσεων' }));
    expect(screen.getByRole('heading', { name: 'Πόσα θέλουμε να ξοδέψουμε;' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /χλμ|distance/i })).toBeNull();
    await submitPreferences(user, '€10–20', '1 ώρα', 'Χαλαρά', 'Καφέ');

    await user.type(screen.getByLabelText('ΤΟ ΟΝΟΜΑ ΣΟΥ'), 'Γιώργος');
    await user.click(screen.getByRole('button', { name: 'Έναρξη προτιμήσεων' }));
    await submitPreferences(user, 'Δωρεάν', '30 λεπτά', 'Περιπέτεια', 'Εστιατόρια');
    expect(screen.getByText('Επιλέξτε ή πληκτρολογήστε την περιοχή της Αθήνας όπου θα ήθελε να βγει η παρέα σας.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Pangrati' }));
    expect(screen.getByText('ΕΠΙΛΕΓΜΕΝΗ ΠΕΡΙΟΧΗ ΕΞΟΔΟΥ')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Έλεγχος παρέας' }));
    await user.click(screen.getByRole('button', { name: 'Βρείτε την ιδανική πρόταση' }));

    expect(screen.getByRole('heading', { name: 'Η έξοδος που σας ταιριάζει.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Καφές και κουβέντα' })).toBeTruthy();
    expect(screen.getByText('Βρείτε ένα χαλαρό καφέ για καφέ και κουβέντα.')).toBeTruthy();
    expect(document.documentElement.lang).toBe('el');
  });

  it('keeps recommendations tied to the selected category and group preference data', async () => {
    const user = userEvent.setup();
    render(<App />);
    await completeGroup(user);
    await user.click(screen.getByRole('button', { name: 'Kolonaki' }));
    await user.click(screen.getByRole('button', { name: /review your group/i }));
    expect(within(screen.getByRole('status')).getByText(/preferences are in/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /find our perfect plan/i }));

    expect(screen.getByText('Activity ideas for Kolonaki.')).toBeTruthy();
    const session = JSON.parse(window.localStorage.getItem('planb-session-v2') ?? '{}');
    expect(session.selectedArea).toBe('Kolonaki');
    expect(session.members[0].picks).not.toHaveProperty('distance');
  });
});
