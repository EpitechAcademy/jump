/**
 * The talent's EpiDuck while the app is open (#539): whether he is on the
 * water, what he is saying, where he was swimming. One per talent layout, made
 * in `(talent)/+layout.svelte` and handed down by context, so he outlives the
 * page: the header is drawn by each page and remounts on every navigation, and
 * a duck that forgot where he was would jump back to the start each time.
 *
 * Client state only. It is made per layout instance, never at module level,
 * because a module is shared by every request the server renders.
 *
 * What he says is the talent's lines for the day (`MascotVoice`, authored over
 * the admin API); a moment with none leaves him silent. Lines rotate by a key,
 * never at random, as every voice in Jump does (`pickLine`), so the first poke
 * of a day does not always open with the same one.
 *
 * Two ways to speak. A poke, a goodnight, a good morning and a badge the
 * talent asks about (`explain`) answer the talent at once, over whatever he
 * was saying. Everything else he has to say (what he
 * says on arrival, a reaction to what the talent just did, #540) waits its
 * turn in a queue, one bubble after the other, so a reaction never cuts a
 * greeting short. A celebration takes him to the middle of the screen
 * (`enterStage`), and the queue waits for him to come back. A celebration is
 * also the visit's greeting: once he has been on stage, he does not come back
 * to say hello as well.
 *
 * One thing he asks: what the talent thought of an event (#566). He leaves the
 * header for it as he does for a celebration, so there is still one of him,
 * and `MascotInvitation` draws him at the bottom of the screen until the
 * talent answers. He comes of his own accord once a day, on the home
 * (`offerInvitation`); after that the talent asks for it (`openInvitation`).
 *
 * How the talent dressed him is his state too (`choice`, `look`): the settings
 * change it here, so every duck on screen wears a choice the moment it is
 * made, and the server is sent each change in the order it was made
 * (`LatestSaver`, #552). Nothing reads his look off the page's data, which the
 * layout loads once and never again while the talent moves between pages.
 */

import { getContext, setContext } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import { toast } from 'svelte-sonner';
import { LatestSaver } from '#lib/latestSaver.svelte.ts';
import type { CollectedBadge } from '#lib/domain/badges.ts';
import type { FeedbackInvitation } from '#lib/domain/feedback.ts';
import { pickLine } from '#lib/domain/pickLine.ts';
import { typeset } from '#lib/domain/typography.ts';
import {
  MASCOT_MOMENTS,
  fillLine,
  type MascotBadgeMoment,
  sameMascotChoice,
  shownMascotLook,
  type MascotChoice,
  type MascotCue,
  type MascotLook,
  type MascotMomentKey,
  type MascotMood,
  type MascotTokenValues,
  type MascotVoice,
} from '#lib/domain/mascot.ts';
import {
  isAsleep,
  nextPhase,
  type MascotEvent,
  type MascotPhase,
} from './mascotPhase';
import { putMascotToSleep, saveMascotLook } from './mascot.remote';

/** How long a dive and a way up last: the mockup's 1.8s, or a fade. */
export const DIVE_MS = 1800;
export const EMERGE_MS = 1800;
const REDUCED_DIVE_MS = 200;
/** How long a bubble stays: enough to read a short line twice. */
export const BUBBLE_MS = 5000;
/** The breath between two queued lines, so the second reads as a new one. */
export const BETWEEN_LINES_MS = 600;
/** How long after arrival he greets: the page settles first. */
export const GREETING_DELAY_MS = 2000;
/**
 * How long he swims in the header between a celebration and his question. With
 * none, he touched the header and left it at once: the middle of the screen,
 * the header and its bottom corner in about a second, which read as a bounce
 * (QA, 08/12/2026).
 */
export const BACK_FROM_STAGE_MS = 4000;
/** How long he beams when he rejoices without a word (`rejoice`). */
export const REJOICE_MS = 1600;
/** Something he remembers having done, and what forgets it. */
type Mark = { key: string; keptBy: 'tab' | 'browser' };
/**
 * He already greeted this talent: once per visit, not on every page and not
 * again on a reload. Kept by the tab, which is what a visit is; losing it
 * (private window, blocked storage) only means one more hello.
 */
const GREETED: Mark = { key: 'epiduck:greeted', keptBy: 'tab' };
/**
 * He already came to ask this talent for feedback today, whatever the event:
 * answered « Plus tard », he does not ask again by himself that day. Kept by
 * the browser, since a day outlasts a tab: Jump reopened in another one the
 * same evening must not ask again.
 */
const INVITED: Mark = { key: 'epiduck:invited', keptBy: 'browser' };

/** A line he is saying in the header, drawn by `MascotBubble`. */
export type SpokenLine = { text: string; id: number; mood: MascotMood };

/**
 * What he is showing the talent: a line, or his joy without a word
 * (`rejoice`). One value, so his bubble, his joy and his turning to the
 * talent are all read off it and can never disagree: they were three states
 * kept in step by hand, and a calm line said over a joyful one left his joy
 * behind with no timer to end it, a duck beaming at the talent until a reload
 * (QA, 28/11/2026).
 */
type Expression = { id: number; mood: MascotMood; text: string | null };

/** A badge the talent clicked, and what the duck may say of it (#551). */
export type BadgeQuestion = {
  /** The badge's key: its lines rotate on it, click after click. */
  key: string;
  moment: MascotBadgeMoment;
  /** Its live lines for that moment, in the order they were written. */
  lines: readonly string[];
  /** What he says with no line: the badge's condition, the PO's sentence. */
  condition: string;
  tokens: MascotTokenValues;
};

/**
 * The question a badge of the collection asks him, in the state it is in for
 * this talent: the one place a `CollectedBadge` becomes what he answers, for
 * every surface that shows one.
 */
export function badgeQuestionOf(badge: CollectedBadge): BadgeQuestion {
  return {
    key: badge.key,
    moment: badge.earnedOn ? 'badgeEarned' : 'badgeToEarn',
    lines: badge.lines,
    condition: badge.condition,
    tokens: { badge: badge.label, date: badge.earnedOn ?? undefined },
  };
}

export type MascotControllerInit = {
  talentId: string;
  asleep: boolean;
  /** How the talent dressed him, as the server holds it. */
  choice: MascotChoice;
  /** Read each time he speaks, so a line written today arrives on next load. */
  voice: () => MascotVoice;
  /** The tokens his lines may cite; `{canard}` is his own name, added here. */
  tokens: () => MascotTokenValues;
  /**
   * What he may say when the talent arrives, best first (`arrivalCues`): he
   * says the first with a live line, once per visit.
   */
  arrival: MascotCue[];
  /** The feedback the talent still owes, if any: read each time it matters. */
  invitation: () => FeedbackInvitation | null;
  today: string;
};

export class MascotController {
  state = $state<MascotPhase>('awake');
  #expression = $state<Expression | null>(null);
  /** The line he is saying, if he is saying one. */
  bubble = $derived<SpokenLine | null>(
    this.#expression?.text == null
      ? null
      : {
          text: this.#expression.text,
          id: this.#expression.id,
          mood: this.#expression.mood,
        },
  );
  /**
   * He is beaming, eyes squeezed in joy: for as long as he says good news, or
   * for a moment when he rejoices without a word. An id, so the header hops
   * once per joy and not once per render.
   */
  joy = $derived(this.#expression?.mood === 'joy' ? this.#expression.id : null);
  /**
   * He is out of the header, drawn by a celebration in the middle of the
   * screen or by his invitation at the bottom of it (`enterStage`): the
   * header's duck steps out of sight meanwhile, so there is never two of him.
   */
  onStage = $state(false);
  /**
   * He is asking for feedback: he came by himself (`offered`), or the talent
   * called him back to it (`asked`), which is what may move their focus.
   */
  inviting = $state<'offered' | 'asked' | null>(null);
  /**
   * The talent called him back to his question and put it off again: he
   * leaves it there, and a tap is a game again, until the next full load.
   */
  #declined = $state(false);
  /** He holds a question a tap on him brings back (`openInvitation`). */
  hasQuestion = $derived.by(() => this.invitation !== null && !this.#declined);
  /** He stops and turns to the talent while he speaks or beams. */
  facingTalent = $derived(this.#expression !== null && this.state === 'awake');
  /**
   * Asleep, as the talent chose, which the sleep button shows: the choice,
   * not where he is. He is under the water for it, except for a moment to
   * answer what they asked (`explain`), and whatever ends that moment (his
   * answer said, a celebration taking him) sends him back under (`#settle`).
   * It was derived from where he is plus a flag for the answer, and only the
   * answer's timer cleared the flag: a celebration or a refused save that
   * cancelled the timer left him swimming with the button pressed.
   */
  asleep = $state(false);
  /** How the talent dressed him, an empty name being his own. */
  choice: MascotChoice;
  /** How he is drawn: the choice, with his own name if it was left empty. */
  look: MascotLook;
  /** A change of his look is on its way to the server. */
  savingLook: boolean;

  /**
   * Where the last header left him, in pixels from the window's left edge, so
   * the next one puts him back on the same spot even if its lane starts
   * elsewhere. Null until a header has drawn him.
   */
  x: number | null = null;
  facingLeft = false;
  /**
   * Where he was swimming to when the last page left, in the same window
   * coordinates, so the next one carries on toward it rather than picking a
   * new heading mid-stroke. Null when he was not under way.
   */
  heading: number | null = null;

  #init: MascotControllerInit;
  #pokeTurn = 0;
  /** How many times each badge was asked about, so its lines take turns. */
  #badgeTurns = new Map<string, number>();
  /** An answer he says once he is up, on the water and free. */
  #pendingAnswer: { text: string; mood: MascotMood } | null = null;
  #expressionId = 0;
  /** His marks, for when the browser refuses its storage. */
  #memory = new Map<string, string>();
  /** The arrival line, until it is said or a celebration takes its place. */
  #arrival: MascotCue | null = null;
  #arrivalTimer: ReturnType<typeof setTimeout> | undefined;
  /** The stage holding him, which alone may let him go (`enterStage`). */
  #stage: object | null = null;
  /** Lets him go back to the header once his invitation is answered. */
  #releaseInvitation: (() => void) | null = null;
  /** Told « Plus tard », he is on his way back (`declineInvitation`). */
  #leaving = false;
  /** He means to ask, once his wait is over and he is free. */
  #wantsToInvite = false;
  /** The wait before he may ask (`#waitToInvite`), undefined once it is over. */
  #inviteTimer: ReturnType<typeof setTimeout> | undefined;
  /** What his stage has taken already, by identity (`celebrateOnce`). */
  #celebrated = new Set<string>();
  #queue: MascotCue[] = [];
  /** Ends what he is showing: the one timer an expression has. */
  #expressionTimer: ReturnType<typeof setTimeout> | undefined;
  #nextTimer: ReturnType<typeof setTimeout> | undefined;
  #phaseTimer: ReturnType<typeof setTimeout> | undefined;
  #lookSaver: LatestSaver<MascotChoice>;
  #sleepSaver: LatestSaver<boolean>;
  /** Where he was when the presses being saved began, to go back to it. */
  #beforeSleepChange: MascotPhase = 'awake';

  constructor(init: MascotControllerInit) {
    this.#init = init;
    this.choice = $state.raw(init.choice);
    this.#lookSaver = new LatestSaver({
      saved: init.choice,
      save: (choice) => saveMascotLook(choice),
      onFailed: (saved, error) => {
        console.error('[mascot] look not saved:', error);
        this.choice = saved;
        toast.error("Ton canard n'a pas pu être enregistré. Réessaie.");
      },
      same: sameMascotChoice,
    });
    this.#sleepSaver = new LatestSaver({
      saved: init.asleep,
      save: (asleep) => putMascotToSleep({ asleep }),
      onFailed: (stored, error) => {
        console.error('[mascot] sleep not saved:', error);
        this.#sleepRefused(stored);
      },
    });
    this.look = $derived(shownMascotLook(this.choice));
    this.savingLook = $derived(this.#lookSaver.busy);
    this.asleep = init.asleep;
    if (init.asleep) this.state = 'under';
  }

  get reducedMotion(): boolean {
    return prefersReducedMotion.current;
  }

  /** The feedback the talent still owes, if any. */
  get invitation(): FeedbackInvitation | null {
    return this.#init.invitation();
  }

  /**
   * The talent tapped him: he answers, each tap with the next line, however
   * many in a row. Playing with him is what he is there for.
   */
  poke(): void {
    if (this.state !== 'awake' || this.onStage) return;
    const lines = this.#init.voice().poke ?? [];
    if (lines.length === 0) return;
    const start = lines.indexOf(
      pickLine(lines, `${this.#init.talentId}:${this.#init.today}`),
    );
    this.#say(lines[(start + this.#pokeTurn++) % lines.length], 'poke');
  }

  /**
   * The talent clicked a badge in their collection (#551): he says what it
   * is, at once, over whatever he was saying, as he answers a poke. One of
   * the badge's lines for the state it is in, taking turns click after click,
   * or its condition when the PO wrote none.
   *
   * Asleep, he still answers: the talent asked him something, and sleep
   * quiets what he does of his own accord, never his answer to what the
   * talent did. He comes up, says it, and goes back under, and the stored
   * preference is never touched. On his way up, he says it once he is on the
   * water. On stage, the question goes unanswered: the stage is a
   * celebration with its own words, and nothing waits behind it, not even a
   * question asked just before it began (`enterStage`). Asking for feedback,
   * he drops his question for the talent's.
   */
  explain(question: BadgeQuestion): void {
    this.postponeInvitation();
    if (this.onStage) return;
    const answer = {
      text: this.badgeLineFor(question),
      mood: MASCOT_MOMENTS[question.moment].mood,
    };
    if (this.state === 'awake') {
      this.#show(answer.text, answer.mood);
      return;
    }
    this.#pendingAnswer = answer;
    this.#dispatch('wake');
  }

  /**
   * What he says of a badge, its tokens filled: one of the badge's lines for
   * the state it is in, or its condition when the PO wrote none, so he always
   * has something to say of a badge. The lines take turns each time one is
   * asked for, whoever asks, so a badge is never explained twice running with
   * the same words.
   */
  badgeLineFor(question: BadgeQuestion): string {
    const { lines, key } = question;
    if (lines.length === 0) {
      return this.#spoken(question.condition, question.tokens);
    }
    const turn = this.#badgeTurns.get(key) ?? 0;
    this.#badgeTurns.set(key, turn + 1);
    const start = lines.indexOf(
      pickLine(lines, `${this.#init.talentId}:${this.#init.today}:${key}`),
    );
    return this.#spoken(lines[(start + turn) % lines.length], question.tokens);
  }

  /**
   * The settings changed how he looks: worn at once wherever he is drawn, and
   * saved behind any change still on its way. Refused, he goes back to the
   * last look the server stored.
   */
  choose(change: Partial<MascotChoice>): void {
    const next = { ...this.choice, ...change };
    if (sameMascotChoice(next, this.choice)) return;
    this.choice = next;
    this.#lookSaver.push(next);
  }

  /**
   * The sleep button: optimistic, saved in the order it was pressed
   * (`LatestSaver`, #552), and put back if the server refuses. He says
   * goodnight or good morning as he goes, and only if he goes: woken while
   * up to answer, or on his way up to, he stays where he is and the answer
   * stays his, never cut short by a good morning to a talent he is already
   * facing. Asking for feedback, he goes back to the header first: that is
   * where he dives and comes up.
   */
  setAsleep(asleep: boolean): void {
    if (asleep === this.asleep) return;
    this.postponeInvitation();
    this.asleep = asleep;
    if (!this.#sleepSaver.busy) this.#beforeSleepChange = this.state;
    if (this.#dispatch(asleep ? 'sleep' : 'wake')) {
      this.#sayMoment(asleep ? 'sleep' : 'wake');
    }
    this.#sleepSaver.push(asleep);
  }

  /**
   * The server refused the last press: back to what it stored, and on his way
   * again. Where he was before the presses, when that is what it stored, so a
   * dive or a way up he was in the middle of ends as it would have and
   * a refused request never leaves him stranded between two phases.
   */
  #sleepRefused(stored: boolean): void {
    this.asleep = stored;
    this.#quiet();
    const before = this.#beforeSleepChange;
    if (isAsleep(before) === stored) this.#enter(before);
    else this.#dispatch(stored ? 'sleep' : 'wake');
    toast.error(
      stored
        ? "Ton canard n'a pas pu se réveiller. Réessaie dans un instant."
        : "Ton canard n'a pas pu s'endormir. Réessaie dans un instant.",
    );
  }

  /**
   * What he says when the talent arrives, as the mockup has him greet: once
   * per visit, never on each page change, where by the third click it would
   * be noise. One line, the first of `arrival` the PO gave a live line to, so
   * a silent moment hands over to the next. Queued after the page settles,
   * like any other line. Asleep, he greets nobody: a greeting is his own
   * accord, which sleep quiets, and one held for a duck who never wakes would
   * hold his question back too (`#inviteIfFree`).
   */
  arrive(): void {
    if (this.#recalls(GREETED, this.#init.talentId)) return;
    this.#remember(GREETED, this.#init.talentId);
    if (this.asleep) return;
    const cue = this.#init.arrival.find((c) => this.lineFor(c) !== null);
    if (!cue) return;
    this.#arrival = cue;
    this.#arrivalTimer = setTimeout(() => this.react(cue), GREETING_DELAY_MS);
  }

  /**
   * The home offers him the chance to ask for the feedback the talent owes:
   * he comes once the page has settled and he is free, at most once a day.
   * A celebration goes first, and a line already waiting too.
   *
   * It stands in for the visit's greeting, but for the welcome back, which he
   * says before he asks: a talent away for weeks is welcomed, not handed a
   * form. Whatever else he still has to say goes first too, however his wait
   * and his lines fall (`#inviteIfFree`). Asleep, he comes all the same and
   * the sleep stays: the question is the team's, which he carries, not a whim
   * of his.
   *
   * Hands back what withdraws the offer, for a page left before he came.
   */
  offerInvitation(): () => void {
    if (!this.invitation || this.#recalls(INVITED, this.#invitedMark())) {
      return () => {};
    }
    if (this.#arrival?.moment !== 'away') this.#dropArrival();
    this.#wantsToInvite = true;
    this.#waitToInvite(GREETING_DELAY_MS);
    return () => this.withdrawInvitation();
  }

  /** The talent taps him while he holds a question: he comes and asks it. */
  openInvitation(): void {
    if (!this.invitation || this.onStage) return;
    this.#invite('asked');
  }

  /**
   * His question is put off or taken up: he goes back to the header, and does
   * not ask again by himself today. Does nothing when he was not asking.
   */
  postponeInvitation(): void {
    if (!this.inviting) return;
    this.withdrawInvitation();
    this.inviting = null;
    const release = this.#releaseInvitation;
    this.#releaseInvitation = null;
    release?.();
  }

  /**
   * « Plus tard ». Said to a question he came with, it keeps it at hand; said
   * to one the talent called for, it is dropped for the visit.
   *
   * Heard at once, and hands back what puts him in the header again, for once
   * he has flown there: a celebration that takes him on the way does not bring
   * back a question already answered. Does nothing once he has left another
   * way, even if he is asking again since.
   */
  declineInvitation(): () => void {
    if (this.inviting === 'asked') this.#declined = true;
    this.#leaving = true;
    const release = this.#releaseInvitation;
    return () => {
      if (this.#releaseInvitation === release) this.postponeInvitation();
    };
  }

  /**
   * He no longer means to come and ask: the page he would have asked on is
   * left. One he is already asking is put off instead (`postponeInvitation`).
   */
  withdrawInvitation(): void {
    clearTimeout(this.#inviteTimer);
    this.#inviteTimer = undefined;
    this.#wantsToInvite = false;
  }

  /** He asks in `ms` at the earliest, in place of any wait under way. */
  #waitToInvite(ms: number): void {
    clearTimeout(this.#inviteTimer);
    this.#inviteTimer = setTimeout(() => {
      this.#inviteTimer = undefined;
      this.#inviteIfFree();
    }, ms);
  }

  #invitedMark(): string {
    return `${this.#init.talentId}:${this.#init.today}`;
  }

  /**
   * He asks if he meant to and nothing holds him: where the talent left him,
   * on the water, or under it when he sleeps, with nothing left to say. A
   * line still waiting, the welcome back above all, is said first: asking in
   * the breath between two lines took him to the stage, which dropped the
   * welcome back for good (#593). `#next` comes back here once the queue is
   * empty.
   */
  #inviteIfFree(): void {
    if (!this.#wantsToInvite || this.#inviteTimer || !this.invitation) return;
    if (this.#expression || this.onStage) return;
    if (this.#arrival || this.#queue.length > 0) return;
    if (this.state !== (this.asleep ? 'under' : 'awake')) return;
    this.#invite('offered');
  }

  #invite(how: 'offered' | 'asked'): void {
    this.withdrawInvitation();
    this.#remember(INVITED, this.#invitedMark());
    this.#releaseInvitation = this.enterStage();
    this.#leaving = false;
    this.inviting = how;
  }

  /**
   * Something the talent did or is about to do, said in its turn after
   * whatever he is saying. Asleep, he says nothing, and nothing waits for him
   * to wake: the talent put him to sleep to have quiet.
   */
  react(cue: MascotCue): void {
    if (this.asleep) return;
    this.#queue.push(cue);
    this.#next();
  }

  /**
   * A hop of joy and no word: what he does when the page has already said it
   * in his name (a questionnaire he hosted thanks the talent itself, and a
   * second thanks from the header would be the same voice twice). Not while
   * he is out of sight, asleep or on stage. Over whatever he was saying, as a
   * poke answers, and what is queued waits for it.
   */
  rejoice(): void {
    // Asleep is the talent's choice, not where he is: up only to answer
    // them (`explain`), he is still asleep, and a hop would cut the answer.
    if (this.asleep || this.state !== 'awake' || this.onStage) return;
    this.#express({ text: null, mood: 'joy' }, REJOICE_MS);
  }

  /**
   * The line `cue` is said with today, its tokens filled, or null when the
   * moment has no live line: what a page that draws him itself (a scene, the
   * welcome screen, the émargement) puts in his bubble.
   */
  lineFor(cue: MascotCue): string | null {
    const lines = this.#init.voice()[cue.moment] ?? [];
    if (lines.length === 0) return null;
    const line = pickLine(lines, `${this.#init.talentId}:${this.#init.today}`);
    return this.#spoken(line, cue.tokens);
  }

  /**
   * True the first time `key`, a celebration's identity, is handed to his
   * stage. He remembers rather than the stage, which is remade with every
   * page: the mark on the server is what keeps a celebration from playing
   * twice, and where none is written (an admin looking through the talent's
   * session) or one failed to land, a stage that forgot replayed the same
   * scene on every page opened. Forgotten with him, at the next full load:
   * what is still owed then plays again.
   */
  celebrateOnce(key: string): boolean {
    if (this.#celebrated.has(key)) return false;
    this.#celebrated.add(key);
    return true;
  }

  /**
   * A celebration, or his invitation, takes him: the header's duck steps out
   * of sight, and what he was saying there waits until he is back. The celebration is the
   * visit's greeting: an arrival line not yet said is dropped, and none is
   * said on a later page of the visit. Coming back from a party to say hello
   * read as a duck who had not been there.
   *
   * Hands back what lets him go, which only the stage holding him can do, and
   * only once: a stage that took him over from another (the talent navigated
   * mid-celebration onto a page with its own) keeps him until it is done,
   * whenever the page left behind lets go. A celebration that takes him from
   * his invitation suspends it: he comes back to it afterwards, once he has
   * swum a little (`BACK_FROM_STAGE_MS`), unless he was told « Plus tard ».
   */
  enterStage(): () => void {
    if (this.inviting) {
      this.inviting = null;
      this.#releaseInvitation = null;
      this.#wantsToInvite = !this.#leaving;
    }
    const stage = {};
    this.#stage = stage;
    this.onStage = true;
    clearTimeout(this.#nextTimer);
    this.#dropArrival();
    this.#quiet();
    // A question he was on his way up to answer goes unanswered (`explain`).
    this.#pendingAnswer = null;
    return () => {
      if (this.#stage !== stage) return;
      this.#stage = null;
      this.onStage = false;
      if (this.#wantsToInvite) this.#waitToInvite(BACK_FROM_STAGE_MS);
      this.#settle();
    };
  }

  /** No greeting is said this visit, not even one already waiting. */
  #dropArrival(): void {
    clearTimeout(this.#arrivalTimer);
    this.#queue = this.#queue.filter((cue) => cue !== this.#arrival);
    this.#arrival = null;
    this.#remember(GREETED, this.#init.talentId);
  }

  /**
   * He is free, with nothing to show. On the water: back under if that is what
   * the talent chose (he was only up to answer them), on to the next queued
   * line otherwise. Under it: on to the question he meant to ask, if any.
   * Every end of what held him comes here, so none of them can leave him up
   * with the sleep button pressed.
   */
  #settle(): void {
    if (this.state === 'under') return this.#inviteIfFree();
    if (this.#expression || this.onStage || this.state !== 'awake') return;
    if (this.asleep) this.#dispatch('sleep');
    else this.#next();
  }

  /**
   * The next queued line, once he is on the water, free and in sight, or the
   * question he meant to ask once none is left.
   */
  #next(): void {
    if (this.#expression || this.onStage) return;
    if (this.state !== 'awake') return;
    clearTimeout(this.#nextTimer);
    const cue = this.#queue.shift();
    if (!cue) return this.#inviteIfFree();
    if (cue === this.#arrival) this.#arrival = null;
    const text = this.lineFor(cue);
    // A moment with no line is silence: on to the next one.
    if (text === null) return this.#next();
    this.#show(text, MASCOT_MOMENTS[cue.moment].mood);
  }

  /** Whether `mark` was last left with `value`. */
  #recalls(mark: Mark, value: string): boolean {
    if (this.#memory.get(mark.key) === value) return true;
    try {
      return storageOf(mark).getItem(mark.key) === value;
    } catch {
      return false;
    }
  }

  #remember(mark: Mark, value: string): void {
    this.#memory.set(mark.key, value);
    try {
      storageOf(mark).setItem(mark.key, value);
    } catch {
      // Storage refused: he forgets at the next load, which is harmless.
    }
  }

  #sayMoment(moment: MascotMomentKey): void {
    const text = this.lineFor({ moment });
    if (text !== null) this.#show(text, MASCOT_MOMENTS[moment].mood);
  }

  #say(line: string, moment: MascotMomentKey): void {
    this.#show(this.#spoken(line), MASCOT_MOMENTS[moment].mood);
  }

  /**
   * A line as he says it: its tokens filled, then typeset (`typeset`), so a
   * « ! » or a « : » never wraps alone onto the next line of his bubble. The
   * PO types ordinary spaces; the binding is display-only, never stored.
   */
  #spoken(line: string, tokens?: MascotTokenValues): string {
    return typeset(
      fillLine(line, {
        ...this.#init.tokens(),
        canard: this.look.name,
        ...tokens,
      }),
    );
  }

  #show(text: string, mood: MascotMood): void {
    this.#express({ text, mood }, BUBBLE_MS);
  }

  /**
   * Shows `shown` over whatever he was showing, for `ms`. Nothing while he is
   * out of the header: his duck there is out of sight, and its words would
   * still reach a screen reader in the middle of the scene (#594). What moved
   * him still moves him; only the words go.
   */
  #express(shown: Omit<Expression, 'id'>, ms: number): void {
    if (this.onStage) return;
    clearTimeout(this.#expressionTimer);
    this.#expression = { ...shown, id: ++this.#expressionId };
    this.#expressionTimer = setTimeout(() => {
      this.#quiet();
      // Up only to answer: back to the sleep the talent chose, at once. Awake
      // by choice: a breath, then the next line.
      if (this.asleep) this.#settle();
      else this.#nextTimer = setTimeout(() => this.#next(), BETWEEN_LINES_MS);
    }, ms);
  }

  #quiet(): void {
    clearTimeout(this.#expressionTimer);
    this.#expression = null;
  }

  /** Moves him, if the event moves him at all, and says whether it did. */
  #dispatch(event: MascotEvent): boolean {
    const next = nextPhase(this.state, event);
    if (next === this.state) return false;
    this.#enter(next);
    return true;
  }

  /**
   * Puts him in a phase and schedules the end of whatever movement it is: the
   * one way a phase is entered, so none is ever left without what ends it.
   * The controller owns the timing rather than the header's animation, so he
   * still lands somewhere on a page that draws no header.
   */
  #enter(next: MascotPhase): void {
    this.state = next;
    clearTimeout(this.#phaseTimer);
    // On his way up, whatever he said going down is not his to say: turned
    // round mid-dive to answer a badge, he came up still saying « Bonne nuit »
    // (#593). What he comes up to say is said on the way or once up.
    if (next === 'emerging') this.#quiet();
    if (next === 'awake' && this.#pendingAnswer) {
      const { text, mood } = this.#pendingAnswer;
      this.#pendingAnswer = null;
      this.#show(text, mood);
    }
    if (next === 'awake') this.#settle();
    if (isAsleep(next)) {
      // The greeting goes with the rest of what he meant to say, so nothing
      // is left owed to hold his question back (`#inviteIfFree`).
      this.#dropArrival();
      this.#queue = [];
      // Sent to sleep before he was up to answer: the question is gone with him.
      this.#pendingAnswer = null;
    }
    const dive = this.reducedMotion ? REDUCED_DIVE_MS : DIVE_MS;
    const emerge = this.reducedMotion ? REDUCED_DIVE_MS : EMERGE_MS;
    if (next === 'diving') {
      this.#phaseTimer = setTimeout(() => this.#dispatch('dove'), dive);
    } else if (next === 'emerging') {
      this.#phaseTimer = setTimeout(() => this.#dispatch('emerged'), emerge);
    } else if (next === 'under') {
      // Asleep: the goodnight leaves with him.
      this.#quiet();
      this.#settle();
    }
  }
}

/** Where `mark` is kept. Throws where the browser refuses its storage. */
function storageOf(mark: Mark): Storage {
  return mark.keptBy === 'tab' ? sessionStorage : localStorage;
}

const KEY = Symbol('epiduck');

type MascotGetter = () => MascotController | null;

/** Hands the talent's duck down, as a getter: he appears on sign-in. */
export function provideMascot(get: MascotGetter): void {
  setContext(KEY, get);
}

/**
 * The talent's duck, read through the getter so a caller deriving from it
 * follows a sign-in. Null outside the talent space and before sign-in.
 */
export function useMascot(): MascotGetter {
  return getContext<MascotGetter | undefined>(KEY) ?? (() => null);
}
