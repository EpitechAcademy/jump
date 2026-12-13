/**
 * The guard that makes a dead parameter fail a test instead of a conversation.
 *
 * This tier has one consumer, a language model, and it cannot read a cuid off a
 * screen. So a parameter no answer produces is not awkward, it is unusable - and
 * the failure is silent, because the operation is right there in the tool list and
 * refuses only when called with a value nobody could have. Two of those had
 * shipped: `ops_resolve_sync_errors.ids` (the operation is retired since),
 * which no read had ever fed, and an event id that for a leadership token
 * existed only for events already over.
 *
 * The per-tier clause is the whole point. A handle produced by a core-only answer
 * is not reachable from a leadership token, and that exact hole had already
 * happened once and been patched by hand rather than closed.
 */

import { describe, it, expect } from 'vitest';
import {
  ADMIN_API_OPERATIONS,
  ADMIN_API_OPERATION_NAMES,
  isOperationAllowedForTier,
  type AdminApiOperationName,
  type AdminApiTier,
} from './operations';
import {
  HANDLES,
  PARAM_HANDLES,
  handleDescribe,
  handleProvenanceFr,
  type HandleKind,
} from './handles';

const TIERS: AdminApiTier[] = ['core', 'leadership'];

/**
 * Every parameter in the catalogue that names no thing.
 *
 * Listed rather than detected, so adding a parameter is a decision about whether
 * it can be obtained. A heuristic on the name would have passed `errorType` and
 * failed `publicName`, which is backwards.
 */
const PARAMS_THAT_NAME_NOTHING = new Set([
  // Closed enums naming a facet of the catalogue, not a row: 'staff' or
  // 'talent', and one of the three workspaces. There is nothing to obtain
  // them from because they are spelled out in the parameter's own schema.
  'audience',
  'space',
  // Scope vocabularies: a closed list published by meta_scope and refused by
  // value in scope.ts, which is this same job already done for those two.
  'campus',
  'schoolYear',
  'compareTo',
  // Free values an admin types.
  'publicName',
  'cohortNoun',
  'startTime',
  'description',
  'reason',
  'label',
  'shortLabel',
  // The address of a CTFd instance, typed once when it is deployed, and its
  // supervisor code, copied from the instance.
  'baseUrl',
  'supervisorCode',
  // How an activity presents itself: a line and the addresses of pictures Jump
  // downloads. Authored, not picked from anything Jump holds.
  'cover',
  // How the subject catalogue files an activity: a level its own schema spells
  // out, and notions an admin writes. The domains it names are a handle.
  'level',
  'notions',
  // What a campus puts on its talents' home: its note, and its generic
  // invitation (the event it points at is an `eventId`, a handle).
  'markdown',
  'invitation',
  // What one event says on its talents' home at each stage, and its own sign-up
  // form: authored words and an address typed once, naming nothing Jump holds.
  'hero',
  'signupUrl',
  // A certificate design. Authored rather than picked from anywhere, which is the
  // whole point of the table it is stored in.
  'styleCss',
  'bodyHtml',
  // A closing question and the composition of a grid. Same case: authored, not
  // picked, which is the whole point of the bank they are stored in. The one
  // value here that DOES name something is the question key a section references,
  // and that one is a handle.
  'kind',
  'hint',
  'max',
  'maxLength',
  'placeholder',
  'notePlaceholder',
  'testimonial',
  'retired',
  'options',
  'sections',
  // A feedback form, written whole: its settings, its persona and the address of
  // the picture Jump downloads for it, and its questions. Authored, like a
  // closing grid; the section and option ids nested inside are handles, and are
  // returned by config_feedback_forms with the form they belong to.
  'title',
  'intro',
  'outro',
  'personaName',
  'personaIconUrl',
  'allowsAuthenticatedAccess',
  'allowsPublicAccess',
  'dashboardNudge',
  'questions',
  // An event category's colour, a #rrggbb an admin picks.
  'color',
  // A centre d'intérêt's emoji, and a campus's configuration: free values an
  // admin types, the new name of a campus, and the flag that removes one.
  'emoji',
  'rename',
  'externalName',
  'timezone',
  'departement',
  'contactAddress',
  'remove',
  // Flags, windows and sizes.
  'intervalMinutes',
  'enabled',
  'selfGuided',
  'archived',
  'text',
  'startsOn',
  'endsOn',
  'visible',
  'keyEvent',
  'receivesDigest',
  // A section's sub-options, keyed by the section, whose keys the schema itself
  // spells out: the section has to be in the same call's `modules` anyway.
  'moduleSettings',
  'shownByDefault',
  'attestsByDefault',
  'pageWidthPx',
  'pageHeightPx',
  'onlyUpcoming',
  'days',
  // An instant the caller picks; the digest's own comes from config_admin_digest.
  'since',
  'limit',
  'status',
  'state',
  'groupBy',
  // How to expand a synchronised campaign, and which synchronisation pass to
  // set: closed enums spelled out in their own schema, like 'audience' above.
  'mode',
  // A badge's words and drawing, authored rather than picked, and the
  // threshold and period of its rule. What the rule counts and narrows by are
  // handles.
  'condition',
  'group',
  'art',
  'threshold',
  'periodFrom',
  'periodTo',
  // Echoed back from the operation own dry run.
  'planDigest',
]);

const paramsOf = (name: AdminApiOperationName) =>
  Object.keys(ADMIN_API_OPERATIONS[name].schema.shape);

/** A parameter's own `.describe()`, which is the other half of what it declares. */
const describedAs = (name: AdminApiOperationName, param: string): string => {
  const shape = ADMIN_API_OPERATIONS[name].schema.shape as Record<
    string,
    { description?: string }
  >;
  return shape[param]?.description ?? '';
};

describe('every parameter is classified', () => {
  it('is either a declared handle or listed as naming nothing', () => {
    const unclassified: string[] = [];
    for (const name of ADMIN_API_OPERATION_NAMES) {
      for (const param of paramsOf(name)) {
        if (PARAM_HANDLES[param]) continue;
        if (PARAMS_THAT_NAME_NOTHING.has(param)) continue;
        unclassified.push(`${name}.${param}`);
      }
    }
    // A new parameter lands here on purpose: decide whether something returns it,
    // then add it to PARAM_HANDLES or to PARAMS_THAT_NAME_NOTHING.
    expect(unclassified).toEqual([]);
  });

  it('declares no handle for a parameter no operation takes', () => {
    const used = new Set(ADMIN_API_OPERATION_NAMES.flatMap(paramsOf));
    const orphanParams = Object.keys(PARAM_HANDLES).filter(
      (param) => !used.has(param),
    );
    expect(orphanParams).toEqual([]);
  });
});

/**
 * A parameter declares its handle TWICE - once in `PARAM_HANDLES`, once in the
 * `handleDescribe()` embedded in its own `.describe()` - and nothing compared
 * them.
 *
 * That is the hole this closes, and it had shipped: `stats_closing_question`
 * named its parameter `question`, described it with the closing bank's handle,
 * and inherited the feedback form's from the map, because the map is keyed by
 * parameter name across the whole catalogue. Neither half looked wrong on its
 * own. The visible consequence was in the catalogue's discovery answer (since
 * retired, the parameter descriptions carry the same provenance): it published
 * a read that needed a value only `stats_feedback_results` hands out, so the
 * model went and fetched the wrong one. The refusal that followed named the right producers - after the
 * call was spent, and counted as a refusal in `ops_api_usage`.
 *
 * Only parameters that embed a generated sentence are checked. A parameter may
 * legitimately carry a handle and describe itself in its own words instead
 * (`modules` enumerates the section keys, which is more useful than naming their
 * provenance); what it may not do is claim one handle's provenance while the map
 * claims another's.
 */
function describeMismatches(
  paramHandles: Record<string, HandleKind>,
): string[] {
  const kinds = Object.keys(HANDLES) as HandleKind[];
  const mismatches: string[] = [];
  for (const name of ADMIN_API_OPERATION_NAMES) {
    for (const param of paramsOf(name)) {
      const description = describedAs(name, param);
      const claimed = kinds.filter((kind) =>
        description.includes(handleDescribe(kind)),
      );
      if (claimed.length === 0) continue;
      const declared = paramHandles[param];
      if (declared && claimed.includes(declared)) continue;
      mismatches.push(
        `${name}.${param} describes ${claimed.join('/')} but PARAM_HANDLES says ${declared ?? 'nothing'}`,
      );
    }
  }
  return mismatches;
}

describe('a parameter declares one handle, not two', () => {
  it('maps every parameter to the handle its own describe names', () => {
    expect(describeMismatches(PARAM_HANDLES)).toEqual([]);
  });

  // Proof the check bites, in the exact shape that shipped: two operations
  // spelling two different things the same way.
  it('reports a parameter whose map entry and describe disagree', () => {
    const doctored = { ...PARAM_HANDLES, questionKey: 'questionKey' as const };

    const mismatches = describeMismatches(doctored);

    expect(mismatches.length).toBeGreaterThan(0);
    expect(
      mismatches.some((m) => m.includes('stats_closing_question.questionKey')),
    ).toBe(true);
  });
});

/**
 * The reachability check, written over an injected registry so it can be run
 * against a doctored one. A guard whose own logic is never exercised passes
 * forever, including after somebody breaks it, and that is the exact failure mode
 * it exists to prevent.
 */
function holesIn(handles: typeof HANDLES): string[] {
  const holes: string[] = [];
  for (const name of ADMIN_API_OPERATION_NAMES) {
    const operation = ADMIN_API_OPERATIONS[name];
    for (const param of paramsOf(name)) {
      const kind = PARAM_HANDLES[param];
      if (!kind) continue;
      const handle = handles[kind];
      if (handle.unobtainable) continue;

      for (const tier of TIERS) {
        if (!isOperationAllowedForTier(operation, tier)) continue;
        const reachable = handle.producedBy.some(({ operation: producer }) => {
          const read = ADMIN_API_OPERATIONS[producer];
          return read.kind === 'read' && isOperationAllowedForTier(read, tier);
        });
        if (!reachable) holes.push(`${name}.${param} (${kind}) for ${tier}`);
      }
    }
  }
  return holes;
}

describe('every handle is obtainable by whoever needs it', () => {
  it('has a producing read in each tier that can call the consumer', () => {
    expect(holesIn(HANDLES)).toEqual([]);
  });

  // Proof the check bites. Keeping only `ops_emargement_coverage`, which is
  // core-only and returns a subset of events, is the shape of the hole that
  // shipped, where the parameter looked reachable because something did return
  // it.
  it('reports a hole when the only producers left are core-only or partial', () => {
    const doctored = {
      ...HANDLES,
      eventId: {
        ...HANDLES.eventId,
        producedBy: HANDLES.eventId.producedBy.filter(
          (p) => p.operation === 'ops_emargement_coverage',
        ),
      },
    };

    const holes = holesIn(doctored);

    expect(holes.length).toBeGreaterThan(0);
    // Core keeps a producer; leadership loses its last one.
    expect(holes.every((hole) => hole.endsWith('for leadership'))).toBe(true);
    expect(holes.some((hole) => hole.includes('stats_feedback_results'))).toBe(
      true,
    );
  });

  it('reports a hole when a handle has no producer and no stated reason', () => {
    const doctored = {
      ...HANDLES,
      eventId: { ...HANDLES.eventId, producedBy: [] },
    };

    expect(holesIn(doctored).length).toBeGreaterThan(0);
  });

  it('names a real read as producer, never a write', () => {
    for (const [kind, handle] of Object.entries(HANDLES) as [
      HandleKind,
      (typeof HANDLES)[HandleKind],
    ][]) {
      for (const { operation } of handle.producedBy) {
        expect(
          ADMIN_API_OPERATIONS[operation],
          `${kind}: unknown producer ${operation}`,
        ).toBeDefined();
        expect(
          ADMIN_API_OPERATIONS[operation].kind,
          `${kind}: ${operation} is a write, so it cannot be how a caller discovers a value`,
        ).toBe('read');
      }
    }
  });

  // An unobtainable handle is a defensible design - it is what keeps
  // ops_reset_closing from letting a model pick a victim - but it has to be a
  // decision somebody wrote down, because an oversight reads exactly the same.
  it('explains, in both languages, any handle nothing returns', () => {
    for (const [kind, handle] of Object.entries(HANDLES) as [
      HandleKind,
      (typeof HANDLES)[HandleKind],
    ][]) {
      if (handle.producedBy.length > 0) {
        expect(handle.unobtainable, `${kind} has producers`).toBeUndefined();
        continue;
      }
      expect(handle.unobtainable?.why, `${kind}`).toBeTruthy();
      expect(handle.unobtainable?.frSentence, `${kind}`).toBeTruthy();
    }
  });
});

/**
 * Which partial producers a parameter has to name, derived from the catalogue:
 * those a tier can call when that tier, holding a consumer, can call no producer
 * returning all of them. The registry declares the answer (`soleSource`) because
 * the sentences are built while the catalogue is, so this is what keeps the
 * declaration true, both ways: a missing flag points a leadership token at a
 * read it cannot call, a needless one puts a slice back on every parameter.
 */
function soleSourceMismatches(handles: typeof HANDLES): string[] {
  const mismatches: string[] = [];
  for (const kind of Object.keys(handles) as HandleKind[]) {
    const handle = handles[kind];
    if (handle.unobtainable) continue;

    const consumers = ADMIN_API_OPERATION_NAMES.filter((name) =>
      paramsOf(name).some((param) => PARAM_HANDLES[param] === kind),
    );
    const needed = new Map<AdminApiOperationName, AdminApiTier>();
    for (const tier of TIERS) {
      if (
        !consumers.some((name) =>
          isOperationAllowedForTier(ADMIN_API_OPERATIONS[name], tier),
        )
      )
        continue;
      const callable = handle.producedBy.filter(({ operation }) =>
        isOperationAllowedForTier(ADMIN_API_OPERATIONS[operation], tier),
      );
      if (callable.some((p) => !p.covers)) continue;
      for (const p of callable)
        if (!needed.has(p.operation)) needed.set(p.operation, tier);
    }

    for (const p of handle.producedBy) {
      const tier = needed.get(p.operation);
      if (tier && !p.soleSource)
        mismatches.push(
          `${kind}: ${p.operation} is the only source ${tier} can call, so it must be soleSource`,
        );
      if (!tier && p.soleSource)
        mismatches.push(
          `${kind}: ${p.operation} is soleSource but every tier holding a consumer has a full source`,
        );
    }
  }
  return mismatches;
}

describe('what the registry generates', () => {
  it('flags exactly the partial producers some tier depends on', () => {
    expect(soleSourceMismatches(HANDLES)).toEqual([]);
  });

  // Proof the check bites, both ways, on the case the flag exists for: the
  // closing question key, whose catalogue read a leadership token cannot call.
  it('reports a missing flag and a needless one', () => {
    const unflagged = {
      ...HANDLES,
      closingQuestionKey: {
        ...HANDLES.closingQuestionKey,
        producedBy: HANDLES.closingQuestionKey.producedBy.map(
          ({ soleSource: _, ...p }) => p,
        ),
      },
    };
    expect(soleSourceMismatches(unflagged)).toEqual([
      'closingQuestionKey: stats_closing_insights is the only source leadership can call, so it must be soleSource',
    ]);

    const overflagged = {
      ...HANDLES,
      eventId: {
        ...HANDLES.eventId,
        producedBy: HANDLES.eventId.producedBy.map((p) => ({
          ...p,
          soleSource: true as const,
        })),
      },
    };
    expect(
      soleSourceMismatches(overflagged).some((m) =>
        m.startsWith('eventId: ops_emargement_coverage is soleSource'),
      ),
    ).toBe(true);
  });

  it('names the full sources, and a slice only where a tier has nothing else', () => {
    expect(handleDescribe('eventId')).toBe(
      'Event id. Returned by: config_events, stats_events.',
    );
    const closing = handleDescribe('closingQuestionKey');
    expect(closing).toContain('config_closing_questions');
    expect(closing).toContain(
      'stats_closing_insights (only the questions the grids in scope actually ask',
    );
  });

  // The failure this replaces: three refusals naming three different subsets, and
  // none of them naming the operation that actually covered the common case.
  it('names the same producers in the French refusal as in the describe', () => {
    for (const kind of Object.keys(HANDLES) as HandleKind[]) {
      if (HANDLES[kind].unobtainable) continue;
      const fr = handleProvenanceFr(kind);
      const en = handleDescribe(kind);
      for (const { operation } of HANDLES[kind].producedBy) {
        expect(fr.includes(operation), `${kind}: ${operation}`).toBe(
          en.includes(operation),
        );
      }
    }
  });

  it('answers in French for a handle nothing returns, without naming an operation', () => {
    const fr = handleProvenanceFr('closingId');
    expect(fr).toContain('page des closings');
    expect(fr).not.toContain('ops_');
  });

  /**
   * The sentence is assembled, so its participle has to agree with a noun the
   * registry chooses. Half of them are feminine ("clés"), and a wrong agreement
   * is caught by nothing: it is only read, in French, by an admin being told
   * where a value comes from.
   */
  it('agrees with the gender of the noun it was given', () => {
    // "Les clés de question de closing sont RENVOYÉES par…"
    expect(handleProvenanceFr('closingQuestionKey')).toContain(
      'clés de question de closing sont renvoyées',
    );
    // "Les identifiants d'événement sont RENVOYÉS par…"
    expect(handleProvenanceFr('eventId')).toContain(
      "identifiants d'événement sont renvoyés",
    );
  });
});
