/** The commands of the command line as tools: what each takes, and the command it stands for. Same names, same words. */
import { isAbsolute } from 'node:path'
import { Change, only, PRESET_IDS, RESOLUTION_IDS, SAMPLES, SPEEDS } from '@storelit/core'
import { CINEMATICS as FILMS, FORMAT_IDS } from '@storelit/films'
import { kits, MOCKUPS, productTypes } from '@storelit/kits'
import { AssetPlatform } from '@storelit/schema'
import { z } from 'zod'
import { DESIGN, SKILL } from './cli'

export interface Tool {
  name: string
  title: string
  description: string
  input: z.ZodType<Record<string, unknown>>
  /** `input` as JSON Schema, for the agent. */
  schema: object
  /** Changes nothing. */
  reads?: boolean
  /** Writes over something that was there. */
  replaces?: boolean
  // biome-ignore lint/suspicious/noExplicitAny: each tool's own input, which was checked before
  command(given: any): string[]
  /** Said before a text result. */
  // biome-ignore lint/suspicious/noExplicitAny: as above
  preface?(given: any): string
}

export const INSTRUCTIONS = `Storelit makes store images, device mockups, from plain to photo-real, promo films with words and logo, and 3D product films from the user's own screenshots and recordings, on this computer. It holds the store rules, sizes, templates, devices and camera moves, so never draw images yourself.
Call "guide" before anything else: it says how to go from a request to finished files. In short: "list" projects or "create" one, "add" captures, a logo and the product's own drawings, "template_save" a design in its look, "set" it with the words, "preview" again and look, "check", "export". Mockups and films are kept for each device: name one by its address, "mockups" or "cinematics", a device and a preset, as in mockups/samsung-fold/under-leaves.
Storelit itself sends nothing anywhere; you see the previews, and so does whatever runs you. The user can open the same project in the editor by running storelit, and sees your changes there.`

const PREFACE = `You reach Storelit through its tools, so step 1 of the guide, installing it, is done. Where the guide shows a command, call the tool of that name with the same options:
- \`storelit preview Loam play-store --picture phone\` is "preview" with { "project": "Loam", "kits": ["play-store"], "picture": "phone" }. The pictures come back with the answer.
- \`storelit set Loam '{…}'\` is "set" with { "project": "Loam", "change": {…} }.
- \`storelit add Loam <files>\` is "add" with { "project": "Loam", "files": [full paths of files or folders] }.
- \`storelit template show design loud\` is "template_show" with { "kit": "design", "id": "loud" }, and \`template save\` is "template_save". They give and take the data itself, not a file.
- \`capture.md\`, \`design.md\`, \`changes.md\`, \`mockups.md\` and \`films.md\`: call "guide" with that file.
Long work, such as a film with traced light, answers with a job. Call "job" with its id until the result is there.

`

const schemaOf = (type: z.ZodType) => {
  const { $schema: _, ...schema } = z.toJSONSchema(type, {
    io: 'input',
    // That names are text goes without saying, and every session of an agent carries all of this.
    override({ jsonSchema: s }) {
      const names = s.propertyNames
      if (typeof names === 'object' && names.type === 'string' && Object.keys(names).length === 1)
        delete s.propertyNames
    },
  })
  return schema
}
const Project = z.string().min(1).describe('Name, id or folder of a project')
const Path = z.string().refine(isAbsolute, 'Give the full path, from the root.')
const KITS = [...kits.map((k) => k.id), MOCKUPS.id, FILMS] as string[] as [string, ...string[]]
/** One preset on one device. */
const Address = z
  .string()
  .regex(/^(mockups|cinematics)\/./, 'Give an address such as mockups/samsung-fold/under-leaves.')
const Kits = z
  .array(z.union([z.enum(KITS), Address]))
  .min(1)
  .describe('Ids of kits, or addresses')
/** For one run only: the project keeps its own. */
const forRun = {
  template: z.string().optional().describe('Another template or mockup for this run'),
  film: z.string().optional().describe('Another film for this run'),
  format: z
    .array(z.enum([...FORMAT_IDS, 'portrait']))
    .min(1)
    .optional()
    .describe('Shapes to make'),
}
/** How a film or realistic mockup is exported, for one run only. */
const quality = {
  quality: z
    .enum([...PRESET_IDS, 'custom', 'traced'])
    .optional()
    .describe(
      'For films and realistic mockups. "quick" takes seconds. "standard", "high" and "best" follow real light, each longer than the one before; a film takes minutes to hours. Without it, the project\'s own',
    ),
  samples: z
    .number()
    .int()
    .min(SAMPLES.least)
    .max(SAMPLES.most)
    .optional()
    .describe('Paths of light for each pixel. More are smoother and slower'),
  resolution: z
    .enum(RESOLUTION_IDS)
    .optional()
    .describe('4k has four times the pixels of 1080p, and takes four times as long'),
  fps: z.literal(SPEEDS).optional().describe('Frames a second of a film'),
}

/** Options as the command line takes them. Written with "=", so that a value may begin with a dash. */
const options = (given: Record<string, unknown>, ...names: string[]) =>
  names.flatMap((name) => {
    const value = given[name]
    if (value === undefined || value === false) return []
    if (value === true) return [`--${name}`]
    return (Array.isArray(value) ? value : [value]).map((v) => `--${name}=${v}`)
  })

function tool<T extends z.ZodRawShape>(
  shape: T,
  rest: Omit<Tool, 'input' | 'schema' | 'command' | 'preface'> & {
    command(given: z.output<z.ZodObject<T>>): string[]
    preface?(given: z.output<z.ZodObject<T>>): string
  },
): Tool {
  const input = only(shape)
  return { ...rest, input: input as unknown as Tool['input'], schema: schemaOf(input) }
}

export const tools = (): Tool[] => [
  tool(
    { file: z.enum(Object.keys(SKILL) as [string, ...string[]]).optional() },
    {
      name: 'guide',
      title: 'Read the guide',
      description:
        'How to work with Storelit, from a request to finished files. Read it first. Without a file it is the whole way in short; capture.md is about taking screenshots, design.md about a look from the design of the product itself, changes.md about everything "set" can change, mockups.md about pictures of devices, films.md about films.',
      reads: true,
      command: ({ file }) => ['skill', '--', ...(file ? [file] : [])],
      preface: ({ file }) => (file && file !== 'SKILL.md' ? '' : PREFACE),
    },
  ),
  tool(
    {
      what: z.enum(['projects', 'types', 'kits', 'templates', 'films', 'devices', 'fonts', 'looks', 'sets', 'things']),
      kit: z.enum(KITS).optional().describe('For templates: the kit they belong to'),
    },
    {
      name: 'list',
      title: 'List what there is',
      description:
        'The projects there are, or what can be chosen: product types, kits with their pictures and sizes, templates of a kit (for "mockups" the mockups), films, devices, fonts, looks, and the photographed sets and things for a design.',
      reads: true,
      command: ({ what, kit }) => ['list', '--', what, ...(kit ? [kit] : [])],
    },
  ),
  tool(
    {
      name: z.string().trim().min(1).describe('Name of the product, as its users see it'),
      type: z
        .array(z.enum(productTypes.map((t) => t.id) as [string, ...string[]]))
        .min(1)
        .describe('Everything it ships as'),
      tagline: z.string().optional().describe('What it does, in one line'),
      folder: Path.optional().describe('Where to keep it. Usually left out'),
    },
    {
      name: 'create',
      title: 'Make a project',
      description:
        'Makes a project for a product. One product has one project, for all its stores, mockups and films: look with "list" first.',
      command: (g) => ['create', ...options(g, 'type', 'tagline', 'folder'), '--', g.name],
    },
  ),
  tool(
    {
      project: Project,
      files: z.array(Path).min(1).describe('Full paths of files or folders'),
      platform: AssetPlatform.optional().describe('If the product has both an Android and an iOS app'),
      as: z
        .enum(['logo', 'screenshot', 'recording', 'art'])
        .optional()
        .describe(
          "What they are, if guessed wrong. art is the product's own material, such as an illustration or icon",
        ),
      device: z.string().optional().describe('Id of their device, such as samsung-fold, if their size does not tell'),
    },
    {
      name: 'add',
      title: 'Bring in captures and a logo',
      description:
        "Copies screenshots, recordings and a logo into a project and finds out what each is. A file named like one that is there takes its place. The user's own files are not touched.",
      command: (g) => ['add', ...options(g, 'platform', 'as', 'device'), '--', g.project, ...g.files],
    },
  ),
  tool(
    {
      project: Project,
      capture: z.string().min(1).describe('Name of a capture in the project'),
      places: z
        .array(z.tuple([z.number(), z.number(), z.number(), z.number()]))
        .min(1)
        .describe('x, y, width and height of each card or button, in pixels of the capture'),
      round: z.number().nonnegative().optional().describe('How round its corners are, in pixels, if found out wrong'),
      name: z.string().optional().describe('A name for it, with one place'),
    },
    {
      name: 'cut',
      title: 'Lift cards off a capture',
      description:
        'Makes pictures of parts of a capture, with clean round corners. Templates show them larger, above their place on the device.',
      command: (g) => [
        'cut',
        ...options(g, 'round', 'name'),
        '--',
        g.project,
        g.capture,
        ...g.places.map((p) => p.join(',')),
      ],
    },
  ),
  tool(
    {
      project: Project,
      address: z.string().optional().describe('Whole, or its first one or two parts'),
      scene: z.string().optional().describe('Of a film: adds the limits in it'),
    },
    {
      name: 'show',
      title: 'Show a project, or a preset in it',
      description:
        'What is in a project: colours, logo, captures, headlines, and its kits. With an address: devices, the presets for one, or all that can be changed in a preset.',
      reads: true,
      command: (g) => ['show', ...options(g, 'scene'), '--', g.project, ...(g.address ? [g.address] : [])],
    },
  ),
  tool(
    {
      project: Project,
      address: Address.optional().describe('The change is then about that preset on that device alone'),
      // With an address it names the devices of that preset, which only the project knows.
      change: z.record(z.string(), z.unknown()).meta({ ...schemaOf(Change), additionalProperties: true }),
    },
    {
      name: 'set',
      title: 'Change a project',
      description:
        'Changes words, colours, templates, layers, mockups, films. With an address it takes what "show" gives, as in {"phone": {"fold": 130}} or in a film {"keys": {"close.end": {"phone": {"turn": 20}}}}. Give only what changes. Wrong names are refused, with the right ones. All of it is in changes.md.',
      replaces: true,
      command: ({ project, address, change }) => [
        'set',
        '--',
        project,
        ...(address ? [address] : []),
        JSON.stringify(change),
      ],
    },
  ),
  tool(
    { project: Project, kits: Kits, ...forRun },
    {
      name: 'check',
      title: 'Check before exporting',
      description:
        'What an export would write, what is missing, which store rules apply, and the names of every word, screen and layer for "set". For a realistic mockup also how each screen is seen, and what is wrong with it.',
      reads: true,
      command: (g) => ['check', ...options(g, 'template', 'film', 'format'), '--', g.project, ...g.kits],
    },
  ),
  tool(
    {
      project: Project,
      kits: Kits,
      all: z.boolean().optional().describe('Every template, mockup or film, to choose from'),
      picture: z.string().optional().describe('Id of one kind of picture, drawn larger. The ids are in "check"'),
      still: z
        .number()
        .nonnegative()
        .optional()
        .describe(
          'A second of a film: draws that one frame exactly as the export will, in the quality given beside it, and says how long the whole export takes',
        ),
      ...forRun,
      ...quality,
    },
    {
      name: 'preview',
      title: 'Look at the pictures',
      description:
        'Draws what an export would write and gives it back as pictures. Look before exporting, and after every change. One kit at a time is seen best: the more there is in one answer, the smaller it gets.',
      command: (g) => [
        'preview',
        ...options(g, 'all', 'picture', 'template', 'film', 'format', 'still', ...Object.keys(quality)),
        '--',
        g.project,
        ...g.kits,
      ],
    },
  ),
  tool(
    {
      project: Project,
      kits: Kits,
      ...forRun,
      ...quality,
      still: z.number().nonnegative().optional().describe('A second of the film, to get one picture of it and no film'),
    },
    {
      name: 'export',
      title: 'Write the files',
      description:
        "Writes the finished files into the project's folder, in the exact sizes, checked against the store's rules, and gives their paths. An export of a store kit replaces its last one.",
      replaces: true,
      command: (g) => [
        'export',
        ...options(g, 'template', 'film', 'format', ...Object.keys(quality), 'still'),
        '--',
        g.project,
        ...g.kits,
      ],
    },
  ),
  tool(
    { kit: z.enum([...KITS, DESIGN]), id: z.string() },
    {
      name: 'template_show',
      title: 'Show a template',
      description:
        'The data to write your own from: a design (kit "design"), which gives a template for every kit, or one template, mockup or film ("cinematics").',
      reads: true,
      command: ({ kit, id }) => ['template', '--', 'show', kit, id],
    },
  ),
  tool(
    {
      template: z
        .record(z.string(), z.unknown())
        .describe('Like what "template_show" gives, with an id that begins with my-'),
    },
    {
      name: 'template_save',
      title: 'Save a template',
      description:
        'Keeps a design, template, mockup or film of your own. One with the same id is replaced. design.md says how to make a design from the look of the product.',
      replaces: true,
      command: ({ template }) => ['template', '--', 'save', JSON.stringify(template)],
    },
  ),
  tool(
    {},
    {
      name: 'doctor',
      title: 'See what draws here',
      description:
        'Which browser draws, hidden, and whether 3D, traced light and MP4 films work on this computer. For when drawing fails.',
      reads: true,
      command: () => ['doctor'],
    },
  ),
  tool(
    { id: z.string(), stop: z.boolean().optional().describe('Ends the work instead of waiting for it') },
    {
      name: 'job',
      title: 'Wait for long work',
      description:
        'Waits for work that an earlier answer called a job, and gives its result or how far it is. Call it again until the result is there.',
      // Not a command: the server answers it.
      command: () => [],
    },
  ),
]
