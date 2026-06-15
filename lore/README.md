# Authoritative Lore Files

Place authoritative world lore in this directory as Markdown (`.md`) files.
Files may also be organized into subdirectories.

Lore files are loaded when the application starts. During Phase 1, they are
cataloged only and are not injected into model prompts.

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
- Full Markdown content
- Extracted headings such as `The Silver March`, `Government`, and `High Aster`

The path relative to this directory is the entry's stable identifier. For
example, `regions/silver-march.md` has the identifier
`regions/silver-march.md`.
