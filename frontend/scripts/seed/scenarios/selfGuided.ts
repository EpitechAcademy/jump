/**
 * The subjects « en autonomie » walked, placed (#584).
 *
 * A self-guided subject is offered to whoever is at a running event that
 * offers activities, besides that event's own, and the walk is pinned to the
 * event the talent entered during. No draw places one: the feature has no
 * production figure yet to draw from (`PROFILE.md` measures the event's own
 * subjects only), and a state with no measure is placed, never drawn
 * (`.claude/rules/seed.md`). So two talents, one per state the screens tell
 * apart:
 *
 *   - at an event under way, the day's subject done and a self-guided one
 *     started: the hero's list offers it again with « Continuer » beside one
 *     never opened, and « Mon parcours » draws the started one only;
 *   - after a Coding Club weeks ago, the day's subject done and a self-guided
 *     one finished: no hero list any more, the walk and its XP still under that
 *     club in « Mon parcours ».
 *
 * Everybody else walks only the subjects their events offer
 * (`activites-faites`), and the stage under way offers a self-guided subject
 * as its own (`bandeau-accueil`), so the three kinds of walk sit side by side.
 * `assert/reachability.ts` holds every self-guided walk to what
 * `enterWorkshop` could have written.
 *
 * Runs last, after `canard`, so the names it draws move no talent placed
 * before it.
 */

import { EVENT_CATEGORY } from '../catalog/eventCategories';
import { workshopSpec } from '../catalog/workshops';
import type { Scenario } from './types';
import { SHOWN_TO_TALENTS, persona } from './helpers';

/** Every step of `slug`'s path, validated. */
const allSteps = (slug: string) => workshopSpec(slug).stepValues.length;

export const selfGuided: Scenario = {
  name: 'sujets-en-autonomie',
  summary:
    'Deux talents qui ont fait le sujet du jour puis un sujet en autonomie : l’une pendant un camp en cours, sujet commencé ; l’autre après un Coding Club fini, sujet terminé.',
  run(world) {
    const { clock } = world.ctx;
    const paris = world.campus('Paris');
    const accounts: { role: string; email: string; note: string }[] = [];

    // ── Pendant : le sujet du jour fini, un sujet en autonomie commencé ────
    // From yesterday to tomorrow, as `bandeau-accueil` runs its own: under
    // way at any hour of the anchor, whatever its weekday.
    const camp = world.addEvent({
      ...SHOWN_TO_TALENTS,
      key: 'autonomie-camp-en-cours',
      titre: `${paris.name}-${clock.dateKey(clock.days(-1))}-CampAutonomie`,
      publicName: 'Camp d’hiver',
      cohortNoun: 'participant',
      categoryKey: EVENT_CATEGORY.CAMP,
      campus: paris,
      days: [clock.days(-1), clock.days(0), clock.days(1)],
      startMinutes: 10 * 60,
      workshops: [{ slug: 'babel-ship' }],
    });
    const ahead = persona(world, {
      prenom: 'Jade',
      nom: 'Autonomie',
      campus: paris,
      events: [camp],
    });
    world.enterWorkshop({
      talent: ahead,
      event: camp,
      slug: 'babel-ship',
      solvedSteps: allSteps('babel-ship'),
      at: clock.at(-1, 10, 15),
      celebrated: true,
    });
    world.enterWorkshop({
      talent: ahead,
      event: camp,
      slug: 'rayban',
      solvedSteps: 3,
      at: clock.at(-1, 14, 30),
      celebrated: true,
    });
    accounts.push({
      role: 'talent (sujet en autonomie commencé)',
      email: ahead.email,
      note: 'camp en cours, BabelShip fini puis RayBan commencé en autonomie : « J’ai déjà fait ce sujet » propose RayBan (« Continuer ») et Santa Shooter (« Commencer ») ; « Mon parcours » montre BabelShip et RayBan, pas Santa Shooter',
    });

    // ── Après : un sujet en autonomie fini, sous son Coding Club passé ─────
    const club = world.addEvent({
      ...SHOWN_TO_TALENTS,
      key: 'autonomie-club-passe',
      titre: `${paris.name}-${clock.dateKey(clock.days(-21))}-CodingClub`,
      publicName: 'Coding Club',
      cohortNoun: 'participant',
      categoryKey: EVENT_CATEGORY.CODING_CLUB,
      campus: paris,
      days: [clock.days(-21)],
      startMinutes: 14 * 60,
      workshops: [{ slug: 'pacman-ia' }],
    });
    const done = persona(world, {
      prenom: 'Lou',
      nom: 'Rattrapage',
      campus: paris,
      events: [club],
    });
    world.enterWorkshop({
      talent: done,
      event: club,
      slug: 'pacman-ia',
      solvedSteps: allSteps('pacman-ia'),
      at: clock.at(-21, 14, 20),
      celebrated: true,
    });
    world.enterWorkshop({
      talent: done,
      event: club,
      slug: 'santa-shooter',
      solvedSteps: allSteps('santa-shooter'),
      at: clock.at(-21, 16, 5),
      celebrated: true,
    });
    accounts.push({
      role: 'talent (sujet en autonomie fini)',
      email: done.email,
      note: 'Coding Club fini il y a trois semaines, Pacman IA puis Santa Shooter en autonomie, finis tous les deux : plus de liste sur l’accueil, Santa Shooter et ses XP restent sous ce club dans « Mon parcours »',
    });

    world.ctx.manifest.push({
      scenario: selfGuided.name,
      summary: selfGuided.summary,
      covers: [
        'un sujet en autonomie commencé pendant un événement en cours, à côté d’un autre jamais ouvert',
        'un sujet en autonomie fini sous un événement passé, ses XP comptés sur cet événement',
      ],
      accounts,
    });
  },
};
