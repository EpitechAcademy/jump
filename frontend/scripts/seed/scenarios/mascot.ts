/**
 * Talents who dressed their EpiDuck (#539), and talents he has something to
 * react to on the anchor day (#540).
 *
 * Every other talent keeps the duck it was given, which is what production
 * will look like for a long while, so the accessories, a name and a duck put
 * to sleep exist only where they are placed. Four talents carry every
 * accessory between them, one renamed duck and one asleep, so the header, the
 * settings card and the questionnaire avatar each have something to draw.
 *
 * A reaction needs its moment to fall on the day the seed is opened, which a
 * drawn dataset almost never does: a run of days reaching a milestone on the
 * anchor, another reaching the badge of the run, and a level reached that the
 * duck has not celebrated yet (the seed marks every other level as already
 * seen, as production's migration did). Opened on another day than `--today`,
 * the runs are no longer on their day. Badges are the other way round: every
 * award is owed its announcement, as on the day it shipped (#556), and one
 * talent, who came on the anchor, has been told of theirs.
 *
 * Feedback he asks for (#566) needs an event that ended in the last fourteen
 * days with a form switched on, which the drawn events never carry: one stage
 * that ended the day before the anchor holds an ordinary duck, one asleep, and
 * the one with a level to celebrate first, and a talent back after weeks
 * away, whom he welcomes back before he asks (#593).
 *
 * It runs after the levels, so the draws it takes move nothing before it.
 */

import { WELCOME_XP_BONUS } from '../../../src/lib/domain/xp';
import { dateKeyToDbDate } from '../../../src/lib/domain/eventPresence';
import { addDossier } from '../factories/onboarding';
import { grantReward } from '../factories/engagement';
import type {
  MascotGlasses,
  MascotHair,
  MascotScarf,
} from '../../../src/lib/domain/mascot';
import { EVENT_CATEGORY } from '../catalog/eventCategories';
import { EVENT_MODULES } from '../../../src/lib/domain/eventModules';
import { STAGE_FORM_SLUG } from '../catalog/feedbackForms';
import { SF_STATUSES, type TalentRef } from '../world';
import type { Scenario } from './types';

type Dressed = {
  nom: string;
  name: string | null;
  glasses: MascotGlasses;
  scarf: MascotScarf;
  hair: MascotHair;
  asleep: boolean;
  /** He has a stage just over to ask about (#566). */
  asks?: boolean;
};

const DRESSED: readonly Dressed[] = [
  {
    nom: 'Canard Gaston',
    name: 'Gaston',
    glasses: 'round',
    scarf: 'red',
    hair: 'crest',
    asleep: false,
    asks: true,
  },
  {
    nom: 'Canard Soleil',
    name: null,
    glasses: 'sun',
    scarf: 'green',
    hair: 'fringe',
    asleep: false,
  },
  {
    nom: 'Canard Endormi',
    name: 'Plume',
    glasses: 'geek',
    scarf: 'orange',
    hair: 'beanie',
    asleep: true,
    asks: true,
  },
  {
    nom: 'Canard Rose',
    name: null,
    glasses: 'none',
    scarf: 'pink',
    hair: 'tuft',
    asleep: false,
  },
];

export const mascot: Scenario = {
  name: 'canard',
  summary:
    'Quatre talents qui ont habillé leur EpiDuck (chaque accessoire, un canard renommé, un canard endormi), deux à qui il a quelque chose à fêter, quatre à qui il demande leur avis sur un stage qui vient de finir, dont un revenu après des semaines, un à qui il a déjà annoncé ses badges et un qui obtient un badge de série en venant.',
  run(world) {
    const { clock } = world.ctx;
    const campus = [...world.campuses.values()][0]!;
    const accounts: { role: string; email: string; note: string }[] = [];

    /** A talent past the dossier, the app open to them. */
    function dossierTalent(nom: string, filedOffset = -30) {
      const talent = world.addTalent({
        nom,
        niveau: '2nde',
        campus,
        index: world.nextTalentIndex(),
      });
      addDossier(world, {
        talent,
        schoolYear: clock.schoolYear,
        stopAt: null,
        parentCoSigned: true,
        imageRights: 'accepted',
        filedOffset,
      });
      return talent;
    }

    const asked = world.addEvent({
      key: 'canard-avis',
      titre: `${campus.name}-${clock.dateKey(clock.days(-2))}-StageAvis`,
      publicName: 'Stage de troisième',
      cohortNoun: 'stagiaire',
      categoryKey: EVENT_CATEGORY.STAGE_TROISIEME,
      campus,
      days: [clock.days(-2), clock.days(-1)],
      startMinutes: 10 * 60,
      devActivated: true,
      modules: [EVENT_MODULES.BILAN],
      feedbackFormId: world.feedbackForms.get(STAGE_FORM_SLUG)?.id ?? null,
    });
    world.reserveEvent(asked);
    /** Enrols a talent on it, with no draw taken. */
    const askFeedbackOf = (talent: TalentRef) =>
      world.enrol(asked, talent, { sfMemberStatus: SF_STATUSES.confirmed });

    for (const dressed of DRESSED) {
      const talent = dossierTalent(dressed.nom);
      Object.assign(world.talentRow(talent.id), {
        mascotName: dressed.name,
        mascotGlasses: dressed.glasses,
        mascotScarf: dressed.scarf,
        mascotHair: dressed.hair,
        mascotAsleepAt: dressed.asleep ? clock.days(-2) : null,
      });
      if (dressed.asks) askFeedbackOf(talent);
      accounts.push({
        role: 'talent (canard habillé)',
        email: talent.email,
        note: [
          dressed.name ? `canard « ${dressed.name} »` : 'canard « EpiDuck »',
          `lunettes ${dressed.glasses}, écharpe ${dressed.scarf}, coiffure ${dressed.hair}`,
          dressed.asleep ? 'endormi' : null,
          dressed.asks
            ? 'demande son avis sur un stage fini la veille, une fois ses badges annoncés'
            : null,
        ]
          .filter(Boolean)
          .join(', '),
      });
    }

    // The day before the anchor closed a run of two days, so the anchor's
    // first visit makes it three, a milestone, and short of any badge on the
    // run of days: the greeting is the milestone's, with no badge announced
    // on his stage in its place.
    const regular = dossierTalent('Canard Fidèle');
    Object.assign(world.talentRow(regular.id), {
      streakDays: 2,
      streakLastDay: dateKeyToDbDate(clock.dateKey(clock.days(-1))),
      streakPreviousDay: dateKeyToDbDate(clock.dateKey(clock.days(-2))),
    });
    accounts.push({
      role: 'talent (série de jours)',
      email: regular.email,
      note: '3 jours d’affilée à sa première visite du jour : le canard le remarque',
    });

    // A run of four days closed the day before: the anchor's first visit
    // makes it five and earns the badge of the run, which the duck announces
    // on his stage like any other, with the badges this talent already held
    // (#556). The award is the application's own, made by that visit, so
    // nothing of it is seeded.
    const assiduous = dossierTalent('Canard Assidu');
    Object.assign(world.talentRow(assiduous.id), {
      streakDays: 4,
      streakLastDay: dateKeyToDbDate(clock.dateKey(clock.days(-1))),
      streakPreviousDay: dateKeyToDbDate(clock.dateKey(clock.days(-2))),
    });
    accounts.push({
      role: 'talent (badge de série à obtenir)',
      email: assiduous.email,
      note: '5 jours d’affilée à sa première visite du jour : il obtient « En Feu », que le canard lui annonce sur sa scène',
    });

    // Past Maker's threshold with the level last celebrated at nothing: the
    // home plays the level scene once.
    const climber = dossierTalent('Canard Grimpeur');
    world.grantXp({
      talent: climber,
      source: 'onboarding',
      sourceId: climber.id,
      amount: WELCOME_XP_BONUS,
      at: clock.days(-30),
    });
    grantReward(world, climber, 'ctf_shell_2026', 2600 - WELCOME_XP_BONUS);
    world.talentRow(climber.id).levelCelebratedXp = WELCOME_XP_BONUS;
    askFeedbackOf(climber);
    accounts.push({
      role: 'talent (niveau à fêter)',
      email: climber.email,
      note: '2 600 XP, niveau Maker pas encore fêté : la scène du canard à l’accueil, puis il demande son avis',
    });

    // Came to the stage without opening Jump, and last opened it two months
    // ago, on the day of the first login: the anchor's first visit is a
    // welcome back, which the duck says before he asks about the stage
    // (#593). A run of one that started on the first login holds no day
    // before it, as the dossier factory writes it.
    const returning = dossierTalent('Canard Revenant', -60);
    const lastVisit = clock.days(-61);
    Object.assign(world.talentRow(returning.id), {
      lastActiveAt: lastVisit,
      streakDays: 1,
      streakLastDay: dateKeyToDbDate(clock.dateKey(lastVisit)),
      streakPreviousDay: null,
    });
    askFeedbackOf(returning);
    accounts.push({
      role: 'talent (de retour après des semaines)',
      email: returning.email,
      note: 'dernière visite il y a deux mois : le canard lui dit « Te revoilà » avant de demander son avis sur le stage fini la veille',
    });

    // Came on the anchor, a first day back after the last visit the dossier
    // gave them: the only talent the duck has already told of their badges
    // (`seedBadges` marks them, through the application's writer). Every
    // other holder is still owed the scene, as on the day it ships (#556).
    const collector = dossierTalent('Canard Collectionneur');
    world.grantXp({
      talent: collector,
      source: 'onboarding',
      sourceId: collector.id,
      amount: WELCOME_XP_BONUS,
      at: clock.days(-30),
    });
    const collectorRow = world.talentRow(collector.id);
    Object.assign(collectorRow, {
      lastActiveAt: clock.today,
      streakDays: 1,
      streakPreviousDay: collectorRow.streakLastDay,
      streakLastDay: dateKeyToDbDate(clock.dateKey(clock.today)),
    });
    accounts.push({
      role: 'talent (badges déjà annoncés)',
      email: collector.email,
      note: 'venu le jour d’ancrage : ses badges lui ont été annoncés, rien ne rejoue',
    });

    world.ctx.manifest.push({
      scenario: mascot.name,
      summary: mascot.summary,
      campus: campus.name,
      covers: [
        'le canard habillé dans l’en-tête et dans les paramètres',
        'un canard renommé qui anime les questionnaires',
        'un canard endormi sur toutes les pages',
        'un palier de série remarqué à l’arrivée',
        'un niveau fêté sur la scène du canard',
        'le canard qui demande un avis : éveillé, endormi, après une fête',
        'le canard qui accueille un talent de retour avant de demander son avis',
        'des badges déjà annoncés, quand ceux de tous les autres talents sont dus',
        'un badge de série obtenu à la visite, annoncé sur la scène du canard',
      ],
      accounts,
    });
  },
};
