# Authoritative Lore Files

Place authoritative world lore in this directory as Markdown (`.md`) files.
Files should be organized into universe directories and may use category
subdirectories:

```text
lore/
|-- ASOIAF/
|   |-- Characters/
|   |   |-- Stannis.md
|   |   `-- Davos.md
|   |-- Locations/
|   `-- Events/
|-- Runeterra/
|   |-- Champions/
|   |-- Regions/
|   `-- Events/
`-- shared-rules.md
```

The first directory segment is the universe identifier. Root-level Markdown
files have no universe identifier and are treated as shared lore.

Lore files are loaded when the application starts, searched by the lore
retrieval subsystem, and injected into normal gameplay prompts when relevant.

## Recommended Format

- Use one primary subject per file.
- Give files descriptive, readable names such as `silver-march.md`.
- Begin with a level-one heading (`#`) naming the subject.
- Use additional headings to organize locations, people, history, customs, or
  other facts.
- State facts directly and avoid writing instructions for the AI.
- Keep authoritative facts separate from campaign events or player actions.
- Use UTF-8 encoded Markdown.

Metadata blocks, aliases, embeddings, and vector-search fields are not
supported yet.

## Example

Create a file named `silver-march.md`:

```markdown
# The Silver March

The Silver March is an independent mountain realm governed by the Council of
Seven Lanterns. Its capital is High Aster, a fortified city built across three
stone bridges above the River Vael.

## Government

The Council of Seven Lanterns consists of seven elected representatives. Each
serves a nine-year term. The council appoints a First Lantern to conduct
diplomacy, but the First Lantern cannot declare war without five council votes.

## History

The realm was founded in 842 AR after miners and refugees defeated the Ashen
Regent at the Battle of Red Snow. The victory is commemorated every winter
during Lanternwake.

## Important Locations

### High Aster

High Aster is the capital and largest settlement. The Hall of Lanterns occupies
the central bridge.

### The Hollow Road

The Hollow Road is an abandoned trade route beneath Mount Vael. Its western
entrance was sealed by council decree in 917 AR.

## Cultural Facts

- Open flames are extinguished at sunset on the first night of Lanternwake.
- Silver March contracts are traditionally witnessed by three unrelated people.
- Deliberately breaking a sworn guest-right is considered a serious crime.
```

At startup, this file produces a lore entry containing:

- File name: `silver-march.md`
- Relative path: `silver-march.md`
- Universe identifier: none, because the file is at the lore root
- Category path: empty
- Full Markdown content
- Extracted headings such as `The Silver March`, `Government`, and `High Aster`

The path relative to this directory is the entry's stable identifier.

For universe-scoped lore, `ASOIAF/Characters/Stannis.md` produces:

- Universe identifier: `ASOIAF`
- Category path: `Characters`
- Stable identifier: `ASOIAF/Characters/Stannis.md`

README files at any depth are excluded from the lore catalog.

## Universe Scoping

During new-game world setup, the setup DM lists installed lore universes and
requires the player to explicitly select one or choose a custom world. When
universe folders are installed, setup does not complete until the model returns
a validated universe marker. Quick Start follows this world-selection step too.

Retrieval behavior is:

- Confirmed named universe: search that universe plus shared root lore.
- Confirmed custom world: search shared root lore only.
- Legacy or unconfirmed session: search all universes so lore is not silently
  excluded.
- Confirmed universe that is later removed: warn and search all universes as a
  safe fallback.

## Current Retrieval Behavior

Lore retrieval uses deterministic keyword matching. It does not inspect the
body text and does not use embeddings or vector search.

For a user query, the subsystem:

1. Converts the query to lowercase whole-word tokens.
2. Removes duplicate terms and common conversational stop words.
3. Extracts searchable tokens from each Markdown file name, without the `.md`
   extension.
4. Extracts searchable tokens from all Markdown headings in each file.
5. Scores exact, case-insensitive token matches:
   - Heading match: 2 points
   - File name match: 1 point
6. Counts each query token at most once in each field.
7. Excludes files with a score of zero.
8. Sorts by descending score, then by relative path for deterministic ties.
9. Returns only the requested top N entries.

For example, the query `Tell me about HIGH ASTER` becomes the keywords `high`
and `aster`. A file with a `High Aster` heading receives four points. A file
named `high-aster.md` receives two points. If both conditions are true, the
scores are added together.

Each result contains:

- The complete matched lore entry
- Its relevance score
- The query keywords that matched

## Model Context Injection

For normal gameplay messages, the application retrieves up to three ranked
lore files and formats them under:

```text
=== AUTHORITATIVE LORE ===

File: ASOIAF/Locations/Dragonstone.md
<full Markdown content>
```

The complete lore block has an 8,000-character budget, including its heading,
file labels, separators, and content. Files are considered in retrieval order,
so the highest-scoring entries are included first. Once another complete file
would exceed the budget, lower-ranked files are omitted. If the highest-ranked
file alone is too large, its content is truncated and marked with
`[LORE CONTENT TRUNCATED]`.

The prompt context hierarchy is:

1. User notes
2. Authoritative lore
3. Retrieved semantic memories
4. Story summary
5. The original user message

The original user message remains the final, unchanged text in the generated
request. This includes authenticated `OOC:` commands. Lore retrieval and
formatting failures are non-fatal and model generation continues without a lore
block.

For each normal gameplay request, the browser console reports the relative
paths of injected lore files and the total number of lore-block characters.
