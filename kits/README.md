# The format of a kit

A kit is a folder with the material a company gives to the engine. The engine knows nothing about any
company: everything about the domain is in here.

```
kits/<kit-name>/
  brief.json      what the training has to achieve (required)
  *.md            the sources: any company document, in Markdown (at least one)
```

## brief.json

The result of the short interview that starts every training. Keys are in Italian, like the code:

| key | what it contains |
|---|---|
| `azienda` | company name, one line |
| `titolo` | working title of the training |
| `per_chi` | who takes it (role, time in the company, intern or employee) |
| `obiettivo` | what they must be able to do at the end that they cannot do today |
| `errori_da_allenare` | the typical mistakes of new people, with what they cost |
| `tempo` | how much time there is, and on what device |
| `misura` | how the company will know that it worked |
| `formato_preferito` | `null` (the engine chooses) or a free suggestion |
| `note` | anything else |

## The sources

Markdown files, written the way the company would write them: untidy, with rules scattered and repeated. This
is on purpose: the engine has to extract the rules from real documents, not from a tidy list. File names do not
matter, contents do. A typical kit has: who we are, who does what, the management system (screens, fields, what
it blocks, what it warns about, what it lets you get wrong), the tasks of the first week, the house vocabulary.

Companies, people and customers in the kits are made up.

## The kits

| kit | company | status |
|---|---|---|
| `wholesaler` | Company X Supplies, electrical wholesaler | runs end to end with recorded answers |
| `security` | Company Z Systems: scams by email, by phone and in person, and what to do afterwards | the 3D game “One of those days”, written with Claude Opus 5.6 in `web/gioco/` |
| `ai-tools` | Company Y, communications agency: using AI well and staying up to date | written, not generated yet |

The free trial (fake model) has recorded answers for `wholesaler` only: the other kits need real models.
