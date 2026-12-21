/**
 * The sleep button is optimistic: the duck dives before the server answers,
 * and goes back to where he was if it refuses. Pinned here: going back also
 * puts him back on his way, so a refusal in the middle of a way up
 * never leaves him stranded between two phases, frozen until a reload.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const putMascotToSleep = vi.fn();
const saveMascotLook = vi.fn();
vi.mock('./mascot.remote', () => ({
  putMascotToSleep: (args: unknown) => putMascotToSleep(args),
  saveMascotLook: (args: unknown) => saveMascotLook(args),
}));
const toastError = vi.fn();
vi.mock('svelte-sonner', () => ({ toast: { error: toastError } }));

const {
  MascotController,
  BACK_FROM_STAGE_MS,
  BETWEEN_LINES_MS,
  BUBBLE_MS,
  DIVE_MS,
  EMERGE_MS,
  GREETING_DELAY_MS,
  REJOICE_MS,
} = await import('./mascotController.svelte.ts');

/** A duck nobody dressed, as the server holds him. */
const UNDRESSED = {
  name: '',
  glasses: 'none',
  scarf: 'none',
  hair: 'tuft',
} as const;

function duck(asleep = false) {
  return new MascotController({
    talentId: 't1',
    asleep,
    choice: UNDRESSED,
    voice: () => ({}),
    tokens: () => ({}),
    arrival: [],
    invitation: () => null,
    today: '2026-11-24',
  });
}

/** An empty storage. */
function storage() {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}
// Node only defines these from v25 on, so a test reading the runtime's would
// pass on one machine and fail on CI's.
const openTab = () => vi.stubGlobal('sessionStorage', storage());
const openBrowser = () => vi.stubGlobal('localStorage', storage());

/** Lets the refused request's catch run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('MascotController, when the server refuses a sleep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    putMascotToSleep.mockRejectedValue(new Error('refused'));
  });
  afterEach(() => {
    vi.useRealTimers();
    putMascotToSleep.mockReset();
  });

  it('finishes the way up he was on', async () => {
    putMascotToSleep.mockResolvedValueOnce(undefined);
    const mascot = duck(true);
    mascot.setAsleep(false);
    await settle();
    expect(mascot.state).toBe('emerging');

    void mascot.setAsleep(true);
    await settle();
    expect(mascot.state).toBe('emerging');

    await vi.advanceTimersByTimeAsync(EMERGE_MS);
    expect(mascot.state).toBe('awake');
  });

  it('stays on the water when he was on it', async () => {
    const mascot = duck();
    void mascot.setAsleep(true);
    await settle();
    expect(mascot.state).toBe('awake');
    expect(mascot.asleep).toBe(false);

    // The dive the refusal interrupted never lands him under.
    await vi.advanceTimersByTimeAsync(DIVE_MS);
    expect(mascot.state).toBe('awake');
  });
});

/** Poked over and over, he answers every time: he no longer sulks. */
describe('MascotController, poked over and over', () => {
  it('answers every poke and never goes under', () => {
    const mascot = new MascotController({
      talentId: 't1',
      asleep: false,
      choice: UNDRESSED,
      voice: () => ({ poke: ['Coin !', 'Coin coin !'] }),
      tokens: () => ({}),
      arrival: [],
      invitation: () => null,
      today: '2026-11-24',
    });
    for (let i = 0; i < 30; i++) {
      mascot.poke();
      expect(mascot.bubble).not.toBeNull();
    }
    expect(mascot.state).toBe('awake');
  });
});

/**
 * Pressed quickly, the sleep button is saved in the order it was pressed
 * (#552): two presses sent at once could be stored in either order and wake
 * him on the next page.
 */
describe('MascotController, sleep and wake pressed in a row', () => {
  function heldSleeps() {
    const answers: { ok: () => void; refuse: () => void }[] = [];
    putMascotToSleep.mockImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          answers.push({ ok: resolve, refuse: () => reject(new Error('no')) });
        }),
    );
    return answers;
  }
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    putMascotToSleep.mockReset();
  });

  it('sends the second press only once the first is stored', async () => {
    const answers = heldSleeps();
    const mascot = duck();
    mascot.setAsleep(true);
    mascot.setAsleep(false);
    expect(putMascotToSleep).toHaveBeenCalledOnce();
    expect(putMascotToSleep).toHaveBeenLastCalledWith({ asleep: true });

    answers[0].ok();
    await settle();
    expect(putMascotToSleep).toHaveBeenCalledTimes(2);
    expect(putMascotToSleep).toHaveBeenLastCalledWith({ asleep: false });
    expect(mascot.asleep).toBe(false);
  });

  it('sends nothing more, and says nothing, when the presses come back to what is stored', async () => {
    const answers = heldSleeps();
    toastError.mockClear();
    const mascot = duck();
    mascot.setAsleep(true);
    mascot.setAsleep(false);
    mascot.setAsleep(true);

    answers[0].ok();
    await settle();
    expect(putMascotToSleep).toHaveBeenCalledOnce();
    expect(toastError).not.toHaveBeenCalled();
    expect(mascot.asleep).toBe(true);
  });

  it('goes back to sleep when the wake that followed a stored sleep is refused', async () => {
    const answers = heldSleeps();
    const mascot = duck();
    mascot.setAsleep(true);
    answers[0].ok();
    await vi.advanceTimersByTimeAsync(DIVE_MS);
    expect(mascot.state).toBe('under');

    mascot.setAsleep(false);
    answers[1].refuse();
    await settle();
    expect(mascot.state).toBe('under');
  });
});

/**
 * What he has to say waits its turn (#540): a reaction never cuts a greeting
 * short, a moment with no line is skipped rather than shown empty, and a
 * celebration holds the queue until he is back in the header.
 */
describe('MascotController, the lines that wait their turn', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function talkative() {
    return new MascotController({
      talentId: 't1',
      asleep: false,
      choice: UNDRESSED,
      voice: () => ({
        hello: ['Salut {prenom} !'],
        feedbackDone: ['Merci pour {evenement} !'],
        checkIn: [],
      }),
      tokens: () => ({ prenom: 'Lina' }),
      arrival: [],
      invitation: () => null,
      today: '2026-11-24',
    });
  }
  const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('says each line in turn, in order, with its mood', async () => {
    const mascot = talkative();
    mascot.react({ moment: 'hello' });
    mascot.react({ moment: 'checkIn' });
    mascot.react({
      moment: 'feedbackDone',
      tokens: { evenement: 'Coding Club' },
    });
    // Said typeset: the « ! » is bound to the word before it.
    expect(mascot.bubble).toMatchObject({
      text: 'Salut Lina\u00A0!',
      mood: 'calm',
    });

    await after(BUBBLE_MS + BETWEEN_LINES_MS);
    expect(mascot.bubble).toMatchObject({
      text: 'Merci pour Coding Club\u00A0!',
      mood: 'joy',
    });

    await after(BUBBLE_MS);
    expect(mascot.bubble).toBeNull();
  });

  it('keeps the queue while he is on stage, and resumes it after', async () => {
    const mascot = talkative();
    const leave = mascot.enterStage();
    mascot.react({ moment: 'hello' });
    await after(BUBBLE_MS);
    expect(mascot.bubble).toBeNull();

    leave();
    expect(mascot.onStage).toBe(false);
    expect(mascot.bubble).toMatchObject({ text: 'Salut Lina\u00A0!' });
  });

  it('remembers what his stage took, from one page to the next', () => {
    // The stage is remade with every page and he is not: where no mark is
    // written (an admin looking through the session), the same scene would
    // otherwise play on each page opened.
    const mascot = talkative();
    expect(mascot.celebrateOnce('badge:pionnier')).toBe(true);
    expect(mascot.celebrateOnce('badge:pionnier')).toBe(false);
    expect(mascot.celebrateOnce('badge:en-feu')).toBe(true);
    // Another talent's duck, or his own after a full load, knows nothing.
    expect(talkative().celebrateOnce('badge:pionnier')).toBe(true);
  });

  it('stays on the stage that holds him when the one before lets go', () => {
    // The talent left a page mid-celebration onto one with its own: the page
    // left behind letting go must not bring the header's duck back, nor its
    // queued lines, in the middle of the next page's scene.
    const mascot = talkative();
    const leftBehind = mascot.enterStage();
    const next = mascot.enterStage();
    mascot.react({ moment: 'hello' });

    leftBehind();
    expect(mascot.onStage).toBe(true);
    expect(mascot.bubble).toBeNull();

    next();
    expect(mascot.onStage).toBe(false);
    expect(mascot.bubble).toMatchObject({ text: 'Salut Lina\u00A0!' });
  });

  it('says nothing asleep, and keeps nothing for when he wakes', async () => {
    const mascot = talkative();
    putMascotToSleep.mockResolvedValue(undefined);
    void mascot.setAsleep(true);
    await after(DIVE_MS);
    mascot.react({ moment: 'hello' });

    void mascot.setAsleep(false);
    await after(EMERGE_MS + BUBBLE_MS + BETWEEN_LINES_MS);
    expect(mascot.bubble).toBeNull();
    putMascotToSleep.mockReset();
  });
});

/**
 * On arrival he says one line (#540): the first the PO wrote one for, and none
 * at all once a celebration has stood in for it.
 */
describe('MascotController, on arrival', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    openTab();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function arriving() {
    return new MascotController({
      talentId: 't1',
      asleep: false,
      choice: UNDRESSED,
      voice: () => ({
        hello: ['Salut {prenom} !'],
        eventTomorrow: ['Demain, {evenement} !'],
      }),
      tokens: () => ({ prenom: 'Lina' }),
      // `streak` has no live line: he passes over it.
      arrival: [
        { moment: 'streak', tokens: { serie: '7' } },
        { moment: 'eventTomorrow', tokens: { evenement: 'Coding Club' } },
        { moment: 'hello' },
      ],
      invitation: () => null,
      today: '2026-11-24',
    });
  }
  const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('says the first line he has, and only that one', async () => {
    const mascot = arriving();
    mascot.arrive();
    await after(GREETING_DELAY_MS);
    expect(mascot.bubble).toMatchObject({
      text: 'Demain, Coding Club\u00A0!',
    });

    await after(BUBBLE_MS + BETWEEN_LINES_MS + BUBBLE_MS);
    expect(mascot.bubble).toBeNull();
  });

  it('says nothing more when a celebration took him first', async () => {
    const mascot = arriving();
    mascot.arrive();
    mascot.enterStage()();
    await after(GREETING_DELAY_MS + BUBBLE_MS);
    expect(mascot.bubble).toBeNull();

    // Nor on the next page of the visit.
    const next = arriving();
    next.arrive();
    await after(GREETING_DELAY_MS);
    expect(next.bubble).toBeNull();
  });

  it('beams without a word when he rejoices', async () => {
    const mascot = arriving();
    mascot.rejoice();
    expect(mascot.joy).not.toBeNull();
    expect(mascot.bubble).toBeNull();
    expect(mascot.facingTalent).toBe(true);

    await after(REJOICE_MS);
    expect(mascot.joy).toBeNull();
  });
});

/**
 * How the talent dressed him (#552): worn at once, saved in the order it was
 * chosen, and back to what the server stored if it refuses. Sent one request
 * per click, a burst of choices once came back in another order and rolled the
 * duck back to an older look.
 */
describe('MascotController, the look the talent chooses', () => {
  /** Holds every save until the test answers it. */
  function heldSaves() {
    const answers: { ok: () => void; refuse: () => void }[] = [];
    saveMascotLook.mockImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          answers.push({ ok: resolve, refuse: () => reject(new Error('no')) });
        }),
    );
    return answers;
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  afterEach(() => {
    saveMascotLook.mockReset();
    toastError.mockReset();
  });

  it('wears a choice at once, with his own name until he is given one', () => {
    heldSaves();
    const mascot = duck();
    mascot.choose({ hair: 'beanie' });
    expect(mascot.look).toEqual({
      name: 'EpiDuck',
      glasses: 'none',
      scarf: 'none',
      hair: 'beanie',
    });
    expect(mascot.savingLook).toBe(true);
  });

  it('saves a burst of choices in order, ending on the last one', async () => {
    const answers = heldSaves();
    const mascot = duck();
    mascot.choose({ scarf: 'pink' });
    mascot.choose({ scarf: 'green' });
    mascot.choose({ hair: 'beanie' });
    expect(saveMascotLook).toHaveBeenCalledOnce();

    answers[0].ok();
    await flush();
    expect(saveMascotLook).toHaveBeenCalledTimes(2);
    expect(saveMascotLook).toHaveBeenLastCalledWith({
      ...UNDRESSED,
      scarf: 'green',
      hair: 'beanie',
    });

    answers[1].ok();
    await flush();
    expect(mascot.savingLook).toBe(false);
    expect(mascot.choice).toEqual({
      ...UNDRESSED,
      scarf: 'green',
      hair: 'beanie',
    });
  });

  it('sends nothing for the choice he already wears', () => {
    heldSaves();
    duck().choose({ hair: 'tuft' });
    expect(saveMascotLook).not.toHaveBeenCalled();
  });

  it('goes back to the last look stored when the server refuses', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const answers = heldSaves();
    const mascot = duck();
    mascot.choose({ glasses: 'sun' });
    answers[0].ok();
    await flush();
    mascot.choose({ glasses: 'geek' });
    answers[1].refuse();
    await flush();

    expect(mascot.choice).toEqual({ ...UNDRESSED, glasses: 'sun' });
    expect(toastError).toHaveBeenCalledOnce();
    // The toast says it failed; the console keeps why, for whoever reads a report.
    expect(logged).toHaveBeenCalledWith(
      '[mascot] look not saved:',
      new Error('no'),
    );
    logged.mockRestore();
  });

  it('answers to the name the talent gave him', () => {
    heldSaves();
    const mascot = new MascotController({
      talentId: 't1',
      asleep: false,
      choice: UNDRESSED,
      voice: () => ({ poke: ['Coin, je suis {canard} !'] }),
      tokens: () => ({}),
      arrival: [],
      invitation: () => null,
      today: '2026-11-24',
    });
    mascot.choose({ name: 'Gaston' });
    mascot.poke();
    expect(mascot.bubble?.text).toBe('Coin, je suis Gaston\u00A0!');
  });
});

/**
 * A badge the talent clicks in their collection (#551): he answers it, as he
 * answers a poke, and even asleep, since it is the talent asking. Pinned here:
 * the answer, its turns and its stand-in, and that asleep he comes up to say
 * it and goes back under without the talent's choice being saved again.
 */
describe('MascotController, asked about a badge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    putMascotToSleep.mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    putMascotToSleep.mockReset();
  });

  const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  function sleepy(asleep: boolean) {
    return new MascotController({
      talentId: 't1',
      asleep,
      choice: UNDRESSED,
      voice: () => ({
        poke: ['Coin !'],
        sleep: ['Bonne nuit !'],
        wake: ['Bonjour !'],
      }),
      tokens: () => ({ prenom: 'Lina' }),
      arrival: [],
      invitation: () => null,
      today: '2026-11-24',
    });
  }

  const addict = {
    key: 'addict',
    moment: 'badgeEarned',
    lines: ['Accro depuis {date}, {prenom} !', 'Cinq clubs !'],
    condition: 'Venir à 5 Coding Clubs',
    tokens: { badge: 'Addict', date: 'mars 2026' },
  } as const;

  it('answers at once, with joy for a badge earned, its lines taking turns', () => {
    const mascot = sleepy(false);
    mascot.explain(addict);
    const first = mascot.bubble!.text;
    expect(mascot.bubble!.mood).toBe('joy');
    mascot.explain(addict);
    expect(mascot.bubble!.text).not.toBe(first);
    expect([first, mascot.bubble!.text].sort()).toEqual(
      ['Accro depuis mars 2026, Lina !', 'Cinq clubs !'].sort(),
    );
  });

  // A calm line said over a joyful one left his joy behind, with no timer to
  // end it: he beamed at the talent, stopped, until a reload (QA, 28/11/2026).
  it('lets his joy go with the line that brought it', async () => {
    const mascot = sleepy(false);
    mascot.explain(addict);
    expect(mascot.joy).not.toBeNull();
    mascot.poke();
    expect(mascot.bubble?.mood).toBe('calm');
    expect(mascot.joy).toBeNull();

    await after(BUBBLE_MS);
    expect(mascot.bubble).toBeNull();
    expect(mascot.facingTalent).toBe(false);
  });

  it("says the badge's condition when the PO wrote no line", () => {
    const mascot = sleepy(false);
    mascot.explain({ ...addict, moment: 'badgeToEarn', lines: [] });
    expect(mascot.bubble).toMatchObject({
      text: 'Venir à 5 Coding Clubs',
      mood: 'calm',
    });
  });

  it('comes up from his sleep to answer, then goes back under, saving nothing', async () => {
    const mascot = sleepy(true);
    mascot.explain(addict);
    expect(mascot.asleep).toBe(true);
    expect(mascot.state).toBe('emerging');

    await after(EMERGE_MS);
    expect(mascot.state).toBe('awake');
    expect(mascot.bubble?.mood).toBe('joy');
    expect(mascot.asleep).toBe(true);

    await after(BUBBLE_MS + DIVE_MS);
    expect(mascot.bubble).toBeNull();
    expect(mascot.state).toBe('under');
    expect(putMascotToSleep).not.toHaveBeenCalled();
  });

  // The answer's timer was the only thing that sent him back: a celebration
  // cancelling it left him swimming with the sleep button pressed, deaf to
  // every reaction, until the next press stored "awake" over the talent's
  // choice (review of #557).
  it('goes back under once a celebration that took him mid-answer lets go', async () => {
    const mascot = sleepy(true);
    mascot.explain(addict);
    await after(EMERGE_MS);
    expect(mascot.bubble).not.toBeNull();

    const release = mascot.enterStage();
    expect(mascot.asleep).toBe(true);
    release();
    await after(DIVE_MS);
    expect(mascot.state).toBe('under');
    expect(mascot.asleep).toBe(true);
    expect(putMascotToSleep).not.toHaveBeenCalled();
  });

  it('leaves the question unanswered when a celebration takes him on his way up', async () => {
    const mascot = sleepy(true);
    mascot.explain(addict);
    const release = mascot.enterStage();
    await after(EMERGE_MS);
    expect(mascot.bubble).toBeNull();

    release();
    await after(DIVE_MS);
    expect(mascot.state).toBe('under');
  });

  it('stays up, as the server says, when a sleep is refused while he answers', async () => {
    let refuse = () => {};
    putMascotToSleep.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          refuse = () => reject(new Error('refused'));
        }),
    );
    const mascot = sleepy(false);
    mascot.setAsleep(true);
    await after(DIVE_MS);
    mascot.explain(addict);
    await after(EMERGE_MS);
    expect(mascot.bubble?.mood).toBe('joy');

    refuse();
    await after(0);
    expect(mascot.asleep).toBe(false);
    await after(BUBBLE_MS + DIVE_MS);
    expect(mascot.state).toBe('awake');
    expect(mascot.asleep).toBe(false);
  });

  // He is already facing the talent: a good morning would cut the answer
  // short to greet someone he never left (review of #557).
  it('stays up, still answering, when woken while answering', async () => {
    const mascot = sleepy(true);
    mascot.explain(addict);
    await after(EMERGE_MS);
    const answer = mascot.bubble?.text;
    void mascot.setAsleep(false);
    expect(mascot.bubble?.text).toBe(answer);
    await after(BUBBLE_MS + DIVE_MS);
    expect(mascot.state).toBe('awake');
    expect(putMascotToSleep).toHaveBeenCalledWith({ asleep: false });
  });

  // Turned round mid-dive to answer, he came up still saying goodnight, and
  // only the answer, once up, replaced it (#593).
  it('drops his goodnight when he turns round to answer a badge', async () => {
    const mascot = sleepy(false);
    void mascot.setAsleep(true);
    expect(mascot.bubble?.text).toMatch(/^Bonne nuit/);
    await after(DIVE_MS / 2);

    mascot.explain(addict);
    expect(mascot.state).toBe('emerging');
    expect(mascot.bubble).toBeNull();

    await after(EMERGE_MS);
    expect(mascot.state).toBe('awake');
    expect(mascot.bubble?.mood).toBe('joy');
  });

  // The header's duck is out of sight while the stage holds him: a goodnight
  // said there reached a screen reader in the middle of the scene (#594).
  it('says nothing in the header while he is on stage, and still goes to sleep', async () => {
    const mascot = sleepy(false);
    const release = mascot.enterStage();
    void mascot.setAsleep(true);
    expect(mascot.bubble).toBeNull();
    expect(mascot.asleep).toBe(true);

    release();
    await after(DIVE_MS);
    expect(mascot.state).toBe('under');
    expect(putMascotToSleep).toHaveBeenCalledWith({ asleep: true });
  });

  it('says good morning when woken from under the water', () => {
    const mascot = sleepy(true);
    void mascot.setAsleep(false);
    expect(mascot.state).toBe('emerging');
    expect(mascot.bubble?.text).toMatch(/^Bonjour/);
  });

  // Asleep is the talent's choice: up only to answer, he does not hop for
  // what the page already thanked them for, and the answer runs its time.
  it('keeps answering when a questionnaire he hosted is sent meanwhile', async () => {
    const mascot = sleepy(true);
    mascot.explain(addict);
    await after(EMERGE_MS);
    const answer = mascot.bubble?.text;
    mascot.rejoice();
    await after(REJOICE_MS);
    expect(mascot.bubble?.text).toBe(answer);
    expect(mascot.state).toBe('awake');
  });
});

/**
 * He asks for the feedback the talent owes (#566): by himself once a day, never
 * over a celebration or a welcome back, and never leaving the header without a
 * duck once it is over.
 */
describe('MascotController, asking for feedback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    openBrowser();
    openTab();
    putMascotToSleep.mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    putMascotToSleep.mockReset();
  });

  function owed({
    asleep = false,
    away = false,
  }: { asleep?: boolean; away?: boolean } = {}) {
    return new MascotController({
      talentId: 't1',
      asleep,
      choice: UNDRESSED,
      voice: () => ({
        hello: ['Salut'],
        away: ['Te revoilà'],
        poke: ['Coin'],
        feedbackDone: ['Merci'],
      }),
      tokens: () => ({}),
      arrival: [{ moment: away ? 'away' : 'hello' }],
      invitation: () => ({ eventName: 'Coding Club', href: '/feedback/e/f' }),
      today: '2026-12-08',
    });
  }
  const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('asks in place of the greeting, once a day', async () => {
    const mascot = owed();
    mascot.arrive();
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    expect(mascot.inviting).toBe('offered');
    expect(mascot.onStage).toBe(true);

    mascot.postponeInvitation();
    expect(mascot.onStage).toBe(false);
    expect(mascot.bubble).toBeNull();

    // Nor after a full load, in a tab opened since.
    openTab();
    for (const later of [mascot, owed()]) {
      later.offerInvitation();
      await after(GREETING_DELAY_MS);
      expect(later.inviting).toBeNull();
    }

    mascot.openInvitation();
    expect(mascot.inviting).toBe('asked');
  });

  it('drops for the visit a question called for and put off again', async () => {
    const mascot = owed();
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    mascot.declineInvitation()();
    expect(mascot.hasQuestion).toBe(true);

    // Leaving the page is no answer.
    mascot.openInvitation();
    mascot.postponeInvitation();
    expect(mascot.hasQuestion).toBe(true);

    mascot.openInvitation();
    mascot.declineInvitation()();
    expect(mascot.hasQuestion).toBe(false);
  });

  it('welcomes a talent back before he asks', async () => {
    const mascot = owed({ away: true });
    mascot.arrive();
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    expect(mascot.bubble).toMatchObject({ text: 'Te revoilà' });
    expect(mascot.inviting).toBeNull();

    await after(BUBBLE_MS + BETWEEN_LINES_MS);
    expect(mascot.inviting).toBe('offered');
  });

  /** When to offer for his wait to end in the breath after a first bubble. */
  const ENDING_IN_THE_BREATH =
    BUBBLE_MS + BETWEEN_LINES_MS / 2 - GREETING_DELAY_MS;

  // The PO's scenario (#593): back after weeks on another page, the talent
  // pokes him, and the home is opened so that his wait ends in the breath
  // after the poke's answer. He asked there, and the welcome back queued
  // behind the answer was dropped with the greeting, never said.
  it('welcomes a talent back first, even when his wait ends between two lines', async () => {
    const mascot = owed({ away: true });
    mascot.arrive();
    mascot.poke();
    await after(ENDING_IN_THE_BREATH);
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    expect(mascot.inviting).toBeNull();

    await after(BETWEEN_LINES_MS);
    expect(mascot.bubble).toMatchObject({ text: 'Te revoilà' });
    expect(mascot.inviting).toBeNull();

    await after(BUBBLE_MS + BETWEEN_LINES_MS);
    expect(mascot.inviting).toBe('offered');
  });

  it('says every line still waiting before he asks', async () => {
    const mascot = owed();
    mascot.react({ moment: 'hello' });
    mascot.react({ moment: 'feedbackDone' });
    await after(ENDING_IN_THE_BREATH);
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS + BETWEEN_LINES_MS);
    expect(mascot.bubble).toMatchObject({ text: 'Merci' });
    expect(mascot.inviting).toBeNull();

    await after(BUBBLE_MS + BETWEEN_LINES_MS);
    expect(mascot.inviting).toBe('offered');
  });

  // Asleep, he greets nobody: a welcome back held for him would have held his
  // question back for good.
  it('asks a talent back all the same when he sleeps', async () => {
    const mascot = owed({ asleep: true, away: true });
    mascot.arrive();
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    expect(mascot.inviting).toBe('offered');
  });

  it('asks all the same when put to sleep before his welcome back', async () => {
    const mascot = owed({ away: true });
    mascot.arrive();
    void mascot.setAsleep(true);
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    expect(mascot.state).toBe('under');
    expect(mascot.inviting).toBe('offered');
  });

  it('never comes to a page the talent has left', async () => {
    const mascot = owed();
    mascot.offerInvitation()();
    await after(GREETING_DELAY_MS);
    expect(mascot.inviting).toBeNull();
  });

  it.each([{ asleep: false }, { asleep: true }])(
    'waits for a celebration, and comes back after one that cut in: %o',
    async ({ asleep }) => {
      const mascot = owed({ asleep });
      mascot.offerInvitation();
      const first = mascot.enterStage();
      await after(GREETING_DELAY_MS);
      expect(mascot.inviting).toBeNull();
      first();
      // Back in the header a while first, never straight off the stage.
      await after(BACK_FROM_STAGE_MS - 1);
      expect(mascot.inviting).toBeNull();
      await after(1);
      expect(mascot.inviting).toBe('offered');

      const second = mascot.enterStage();
      expect(mascot.inviting).toBeNull();
      second();
      await after(BACK_FROM_STAGE_MS);
      expect(mascot.inviting).toBe('offered');

      mascot.postponeInvitation();
      expect(mascot.onStage).toBe(false);
      expect(mascot.asleep).toBe(asleep);
      expect(mascot.state).toBe(asleep ? 'under' : 'awake');
    },
  );

  it('keeps « Plus tard » when a celebration takes him on his way back', async () => {
    const mascot = owed();
    mascot.offerInvitation();
    await after(GREETING_DELAY_MS);
    const land = mascot.declineInvitation();
    const release = mascot.enterStage();
    land();
    expect(mascot.onStage).toBe(true);
    release();
    await after(BACK_FROM_STAGE_MS);
    expect(mascot.inviting).toBeNull();

    // Landing late takes nothing from a question called for since.
    mascot.openInvitation();
    land();
    expect(mascot.inviting).toBe('asked');
  });

  it('swims first after a celebration shorter than his wait', async () => {
    const mascot = owed();
    mascot.offerInvitation();
    const release = mascot.enterStage();
    await after(GREETING_DELAY_MS - 1);
    release();
    await after(BACK_FROM_STAGE_MS - 1);
    expect(mascot.inviting).toBeNull();
    await after(1);
    expect(mascot.inviting).toBe('offered');
  });

  it('drops his question for the talent: a badge clicked, a goodnight', async () => {
    const mascot = owed();
    mascot.openInvitation();
    mascot.explain({
      key: 'b',
      moment: 'badgeEarned',
      lines: [],
      condition: 'Venir',
      tokens: {},
    });
    expect(mascot.inviting).toBeNull();
    expect(mascot.bubble).toMatchObject({ text: 'Venir' });

    mascot.openInvitation();
    mascot.setAsleep(true);
    expect(mascot.onStage).toBe(false);
    await after(DIVE_MS);
    expect(mascot.state).toBe('under');
    expect(mascot.inviting).toBeNull();
  });
});
