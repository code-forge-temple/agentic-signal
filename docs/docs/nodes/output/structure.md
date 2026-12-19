---
sidebar_position: 2
---

# Display 3D Structure Node

The **Display 3D Structure Node** shows a molecule in 3D that you can turn and zoom: AlphaFold DB's predicted model of a protein, a measured structure from the Protein Data Bank (PDB), or a small molecule's 3D model from PubChem.

![Display 3D Structure Node](/img/nodes/display-3d-structure-preview.webp)

## Input

The node takes the structure's ID, with its source:

```json
{"source": "alphafold", "id": "P01308", "name": "Insulin"}
```

| `source` | What it shows | `id` |
|----------|---------------|------|
| `alphafold` | AlphaFold DB's predicted model of a protein | a UniProt accession, such as `P01308` |
| `pdb` | a measured structure in the PDB | a 4-character PDB ID, such as `4INS` |
| `pubchem` | a small molecule's 3D model in PubChem | the compound's CID, a number, such as `2519` |

`source` is optional: each source's IDs have their own form, so without one the ID says where it is. `{"id": "4INS"}` is the PDB's, and so is the ID alone, `"4INS"`. A source you give wins: an ID that isn't in its form is an error, not looked for elsewhere. For a protein, a UniProt accession always shows AlphaFold DB's predicted model; a measured structure needs its own PDB ID.

`name` is optional too: the view shows the name the source gives the structure, so a wrong ID shows at once. The source and the ID can be written in any case.

Input in another form shows as the node's error in its logs, and goes back upstream as feedback with the expected format, so an [AI Data Processing Node](../ai/llm-process) before it can correct its output. **Settings** shows the expected format.

## The View

**Output**, highlighted once valid input has come, opens the view in a dialog you can maximize:

![The Display 3D Structure Node's view of insulin, AlphaFold DB's model](/img/nodes/display-3d-structure-view.webp)

- **the molecule:** AlphaFold DB's models are coloured by how confident the prediction is (pLDDT, in AlphaFold DB's four bands, with a legend under the view); PDB entries show each chain in its own colour, with the molecules bound to it as sticks and its lone ions, such as zinc or calcium, as balls in their element's colour; PubChem's models are balls and sticks coloured by element;
- **under it:** the structure's name as its source gives it (and the species, for AlphaFold DB), and a link to its page at the source. AlphaFold DB's models come under CC BY 4.0, which asks for that credit.

**Turn it:** drag on it. **Zoom:** the mouse wheel over it (or pinch on a touchpad), or the **+** and **−** buttons.

The node downloads the structure's file when you open the dialog, from AlphaFold DB, RCSB PDB or PubChem, and keeps it while the app is open: opening the dialog again, or showing the same structure in the AI Buddy, doesn't download it again.

The view needs WebGL, which the app's window and current browsers have.

## In the AI Buddy

The [AI Buddy](../../getting-started/ai-buddy#3d-structures) draws the same view in its chat: `/protein` and `/compound` show the molecule they found. A command of your own shows one when its workflow's Workflow Output returns this data wrapped as a structure card: `{"card": "structure", "data": {"source": "pdb", "id": "4INS"}}`. This node takes the data without the wrapper. The card's data is always an object, such as `{"id": "4INS"}`, never the ID alone: only this node takes that.

## Getting an ID

The [Protein 3D Structure workflow](/docs/workflows/data/protein-3d-structure) looks a protein up in UniProt and shows its structure: download it and press **Run**. The built-in `/protein` and `/compound` workflows (on the AI Buddy layer) work the same way: they search UniProt or PubChem with API Request nodes, then a JSON Reformatter builds the structure's data from the answer. UniProt lists whether AlphaFold DB has a model of a protein (its `AlphaFoldDB` cross-reference) and the PDB entries that hold it, each with its resolution.

## Troubleshooting

The dialog says why it shows no view:

- **The source has no such structure:** check the ID. PubChem has no 3D model of large or very flexible molecules, such as semaglutide.
- **Too large to draw here:** a structure file over 15 MB, as a large complex's (a ribosome) can be. The link under it opens the structure's page at the source.
- **Couldn't download the structure:** the source didn't answer, or answered with an error, given with the message. Opening the dialog again tries again.
