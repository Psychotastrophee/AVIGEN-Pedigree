import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { commonAncestors, inbreedingCoefficient, pedigreeCompleteness } from '@avigen/shared';
import { prisma } from '../lib/db.js';
import { publicWhere, safeBird } from '../routes/birds.js';
import { birdRequestInput, createBirdRequest } from '../routes/requests.js';
import { simulate } from '../genetics/engine.js';

type Viewer = Express.Request['authUser'];

/** Something the chat widget should show besides text (a status chip, a confirmation). */
export type ToolEvent =
  | { type: 'tool'; name: string; label: string }
  | { type: 'request'; id: string; birdName: string; duplicate: boolean };

type ToolDef = {
  definition: Anthropic.Beta.BetaTool;
  label: string;
  input: z.ZodTypeAny;
  run: (input: never, viewer: Viewer, emit: (e: ToolEvent) => void) => Promise<unknown>;
};

/** Public, verified birds plus the visitor's own records — the same rule the website uses. */
const visibleTo = (viewer: Viewer): Prisma.BirdWhereInput =>
  viewer ? { OR: [publicWhere, { ownerId: viewer.id }] } : publicWhere;

const link = (id: string) => `/birds/${id}`;
const brief = (b: {
  id: string;
  name: string;
  ringNumber: string;
  sex: string;
  country: string | null;
  loft: string | null;
  color: string | null;
  fatherId?: string | null;
  motherId?: string | null;
}) => ({
  id: b.id,
  name: b.name,
  ringNumber: b.ringNumber,
  sex: b.sex,
  country: b.country,
  loft: b.loft,
  color: b.color,
  hasRecordedParents: !!(b.fatherId || b.motherId),
  url: link(b.id),
});

const searchInput = z.object({
  query: z.string().trim().max(100).optional(),
  sex: z.enum(['MALE', 'FEMALE', 'UNKNOWN']).optional(),
  country: z.string().trim().max(100).optional(),
  limit: z.number().int().min(1).max(20).optional(),
});
const birdIdInput = z.object({ bird_id: z.string().min(1).max(64) });
const pedigreeInput = z.object({
  bird_id: z.string().min(1).max(64),
  generations: z.number().int().min(1).max(5).optional(),
});
const pairingInput = z.object({
  rule_key: z.enum(['recessive-red', 'dilute']),
  sire_genotype: z.string().max(10),
  dam_genotype: z.string().max(10),
});
const requestInput = z.object({
  bird_name: z.string().max(120),
  ring_number: z.string().max(100).optional(),
  details: z.string().max(2000).optional(),
  contact_email: z.string().max(180).optional(),
});

const TOOLS: Record<string, ToolDef> = {
  search_birds: {
    label: 'Searching the directory',
    input: searchInput,
    definition: {
      name: 'search_birds',
      description:
        'Search the AVIGEN bird directory. Matches the query against bird names, ring numbers, former names, lofts and bloodlines (partial and case-insensitive). Returns at most `limit` birds with their record URL, plus the total number of matches. Use this before saying a bird is not in the directory; try a shorter query or the ring number alone if the first search finds nothing.',
      input_schema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Name, ring number, loft or bloodline text. Omit to list recent birds.',
          },
          sex: { type: 'string', enum: ['MALE', 'FEMALE', 'UNKNOWN'] },
          country: { type: 'string', description: 'Country name, for example "Belgium".' },
          limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Default 8.' },
        },
        additionalProperties: false,
      },
    },
    run: async (input: z.infer<typeof searchInput>, viewer) => {
      const and: Prisma.BirdWhereInput[] = [visibleTo(viewer)];
      if (input.query)
        and.push({
          OR: [
            { name: { contains: input.query, mode: 'insensitive' as const } },
            { ringNumber: { contains: input.query, mode: 'insensitive' as const } },
            { loft: { contains: input.query, mode: 'insensitive' as const } },
            { bloodline: { contains: input.query, mode: 'insensitive' as const } },
            {
              aliases: { some: { name: { contains: input.query, mode: 'insensitive' as const } } },
            },
          ],
        });
      if (input.sex) and.push({ sex: input.sex });
      if (input.country)
        and.push({ country: { contains: input.country, mode: 'insensitive' as const } });
      const where = { AND: and };
      const [total, birds] = await Promise.all([
        prisma.bird.count({ where }),
        prisma.bird.findMany({
          where,
          take: input.limit ?? 8,
          orderBy: [{ updatedAt: 'desc' }],
        }),
      ]);
      return { total, birds: birds.map(brief) };
    },
  },

  get_bird: {
    label: 'Reading the bird’s record',
    input: birdIdInput,
    definition: {
      name: 'get_bird',
      description:
        'Get the full record for one bird by its id (from search_birds or a record URL): identity, colour, loft, notes, parents, recorded offspring, race results, recorded genotypes and the source pages it was transcribed from.',
      input_schema: {
        type: 'object',
        properties: { bird_id: { type: 'string' } },
        required: ['bird_id'],
        additionalProperties: false,
      },
    },
    run: async ({ bird_id }: z.infer<typeof birdIdInput>, viewer) => {
      const bird = await prisma.bird.findUnique({
        where: { id: bird_id },
        include: {
          species: true,
          aliases: true,
          father: true,
          mother: true,
          raceResults: true,
          genotypes: true,
          sources: { select: { page: true, fileName: true, sourceNote: true } },
          fatherOf: { where: visibleTo(viewer), take: 10 },
          motherOf: { where: visibleTo(viewer), take: 10 },
        },
      });
      if (!bird || !safeBird(viewer, bird)) return { error: 'No visible bird has that id.' };
      const parent = (p: typeof bird.father) =>
        p && safeBird(viewer, p) ? { id: p.id, name: p.name, ringNumber: p.ringNumber } : null;
      return {
        ...brief(bird),
        species: bird.species.name,
        formerNames: bird.aliases.map((a) => a.name),
        pattern: bird.pattern,
        breed: bird.breed,
        bloodline: bird.bloodline,
        region: bird.region,
        birthYear: bird.birthYear,
        hatchDate: bird.hatchDate,
        notes: bird.notes?.slice(0, 1500) ?? null,
        verificationStatus: bird.verificationStatus,
        ownedByVisitor: !!viewer && bird.ownerId === viewer.id,
        father: parent(bird.father),
        mother: parent(bird.mother),
        offspring: [...bird.fatherOf, ...bird.motherOf].map(brief),
        raceResults: bird.raceResults.map((r) => ({
          event: r.eventName,
          position: r.position,
          entrants: r.totalEntrants,
          distanceKm: r.distanceKm,
          date: r.date,
          notes: r.notes,
        })),
        genotypes: bird.genotypes.map((g) => ({
          rule: g.ruleKey,
          genotype: g.genotype,
          verified: g.verified,
        })),
        sources: bird.sources,
        pedigreeUrl: `${link(bird.id)}/pedigree`,
      };
    },
  },

  get_pedigree: {
    label: 'Tracing the pedigree',
    input: pedigreeInput,
    definition: {
      name: 'get_pedigree',
      description:
        'Trace a bird’s recorded ancestors. Returns each known ancestor with its position (for example "sire’s dam"), the inbreeding coefficient (COI) computed from the loaded ancestry, common ancestors that appear on both sides, and how complete each generation is. COI is a lower bound: unknown ancestors count as unrelated.',
      input_schema: {
        type: 'object',
        properties: {
          bird_id: { type: 'string' },
          generations: {
            type: 'integer',
            minimum: 1,
            maximum: 5,
            description: 'Generations of ancestors to list. Default 3.',
          },
        },
        required: ['bird_id'],
        additionalProperties: false,
      },
    },
    run: async (input: z.infer<typeof pedigreeInput>, viewer) => {
      const root = await prisma.bird.findUnique({ where: { id: input.bird_id } });
      if (!root || !safeBird(viewer, root)) return { error: 'No visible bird has that id.' };
      const listed = input.generations ?? 3;
      const loadDepth = 8; // deeper than listed so the COI sees more common ancestors
      const byId = new Map([[root.id, root]]);
      let frontier = [root];
      for (let g = 1; g <= loadDepth && frontier.length; g++) {
        const ids = [
          ...new Set(frontier.flatMap((b) => [b.fatherId, b.motherId]).filter(Boolean)),
        ].filter((id): id is string => !!id && !byId.has(id));
        const parents = ids.length
          ? await prisma.bird.findMany({ where: { id: { in: ids } } })
          : [];
        frontier = parents.filter((p) => safeBird(viewer, p));
        for (const p of frontier) byId.set(p.id, p);
      }
      const nodes = [...byId.values()];
      const ancestors: Array<{ generation: number; position: string } & ReturnType<typeof brief>> =
        [];
      const walk = (id: string | null, generation: number, position: string) => {
        if (!id || generation > listed) return;
        const bird = byId.get(id);
        if (!bird) return;
        ancestors.push({ generation, position, ...brief(bird) });
        walk(bird.fatherId, generation + 1, `${position}’s sire`);
        walk(bird.motherId, generation + 1, `${position}’s dam`);
      };
      walk(root.fatherId, 1, 'sire');
      walk(root.motherId, 1, 'dam');
      const coi = inbreedingCoefficient(root.id, nodes);
      const completeness = pedigreeCompleteness(root.id, nodes, listed);
      return {
        bird: brief(root),
        ancestors,
        inbreedingCoefficientPercent: Math.round(coi * 10000) / 100,
        commonAncestors: commonAncestors(root.id, nodes).map((id) => {
          const b = byId.get(id)!;
          return { id, name: b.name, ringNumber: b.ringNumber, url: link(id) };
        }),
        completeness: completeness.byGeneration.map((g) => ({
          generation: g.generation,
          known: g.known,
          of: g.slots,
        })),
        chartUrl: `${link(root.id)}/pedigree`,
      };
    },
  },

  list_my_birds: {
    label: 'Opening your loft',
    input: z.object({}),
    definition: {
      name: 'list_my_birds',
      description:
        'List the birds the signed-in visitor has added to their own loft, including private drafts and records awaiting review. Returns an error if the visitor is not signed in.',
      input_schema: { type: 'object', properties: {}, additionalProperties: false },
    },
    run: async (_input: Record<string, never>, viewer) => {
      if (!viewer) return { error: 'The visitor is not signed in.' };
      const birds = await prisma.bird.findMany({
        where: { ownerId: viewer.id },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      });
      return {
        total: birds.length,
        birds: birds.map((b) => ({
          ...brief(b),
          visibility: b.visibility,
          verificationStatus: b.verificationStatus,
        })),
      };
    },
  },

  predict_pairing: {
    label: 'Running the pairing lab',
    input: pairingInput,
    definition: {
      name: 'predict_pairing',
      description:
        'Predict offspring for one gene using AVIGEN’s pairing lab. Two genes are modelled: "recessive-red" (autosomal; genotypes E/E, E/e, e/e for both parents) and "dilute" (Z-linked; sire D/D, D/d or d/d; hen D/W or d/W). Genotypes must be known — a visible colour alone does not reveal carrier status.',
      input_schema: {
        type: 'object',
        properties: {
          rule_key: { type: 'string', enum: ['recessive-red', 'dilute'] },
          sire_genotype: { type: 'string' },
          dam_genotype: { type: 'string' },
        },
        required: ['rule_key', 'sire_genotype', 'dam_genotype'],
        additionalProperties: false,
      },
    },
    run: async (input: z.infer<typeof pairingInput>) => {
      const rule = await prisma.geneticRule.findUnique({ where: { ruleKey: input.rule_key } });
      if (!rule?.enabled) return { error: 'That inheritance rule is switched off on this site.' };
      return simulate(input.rule_key, input.sire_genotype, input.dam_genotype);
    },
  },

  submit_bird_request: {
    label: 'Sending your request',
    input: requestInput,
    definition: {
      name: 'submit_bird_request',
      description:
        'Send the AVIGEN team a request to add a bird that is not in the directory. Only call this after you have searched and not found the bird, and after the visitor has said yes to sending the request. Visitors who are not signed in must give an email address so the team can reply.',
      input_schema: {
        type: 'object',
        properties: {
          bird_name: { type: 'string' },
          ring_number: { type: 'string' },
          details: {
            type: 'string',
            description: 'Anything that helps find the bird: loft, breeder, country, parents.',
          },
          contact_email: { type: 'string' },
        },
        required: ['bird_name'],
        additionalProperties: false,
      },
    },
    run: async (input: z.infer<typeof requestInput>, viewer, emit) => {
      const parsed = birdRequestInput.safeParse({
        birdName: input.bird_name,
        ringNumber: input.ring_number,
        details: input.details,
        contactEmail: input.contact_email,
      });
      if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join(' ') };
      try {
        const { request, duplicate } = await createBirdRequest(parsed.data, viewer, 'ASSISTANT');
        emit({ type: 'request', id: request.id, birdName: request.birdName, duplicate });
        return { submitted: true, duplicate, requestId: request.id, status: request.status };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'The request could not be saved.' };
      }
    },
  },
};

export const toolDefinitions: Anthropic.Beta.BetaTool[] = Object.values(TOOLS).map((t) => ({
  ...t.definition,
  // Stream tool arguments as they are generated; inputs are validated below before running.
  eager_input_streaming: true,
}));

/** Validates the model's arguments, then runs the tool. Never throws: errors go back to the model. */
export async function runTool(
  name: string,
  rawInput: unknown,
  viewer: Viewer,
  emit: (e: ToolEvent) => void,
): Promise<{ content: string; isError: boolean }> {
  const tool = TOOLS[name];
  if (!tool) return { content: `Unknown tool ${name}.`, isError: true };
  const parsed = tool.input.safeParse(rawInput ?? {});
  if (!parsed.success)
    return {
      content: JSON.stringify({ INVALID_INPUT: parsed.error.issues.map((i) => i.message) }),
      isError: true,
    };
  emit({ type: 'tool', name, label: tool.label });
  try {
    const result = (await tool.run(parsed.data as never, viewer, emit)) as { error?: string };
    return { content: JSON.stringify(result), isError: !!result?.error };
  } catch (err) {
    console.error('[assistant-tool]', name, err);
    return { content: 'The tool failed unexpectedly.', isError: true };
  }
}
