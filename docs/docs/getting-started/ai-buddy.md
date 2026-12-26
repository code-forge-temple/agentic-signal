---
description: Chat with Agentic Signal's AI Buddy to build workflows, discuss the one you have open, run workflows as /commands, and send it or the commands files and images.
---

# AI Buddy

The **AI Buddy** is a chat assistant built into `Agentic Signal`. It runs on your own [Ollama](./configuration) models. It can build workflows for you, explain or change the one you have open, and run workflows as **commands**, such as `/research` or `/weather`.

Open it with the blue **AI Buddy** button at the left of the docks.

![AI Buddy chat](/img/ai-buddy-chat.webp)

## Moving, Resizing and Docking the Chat

Drag the chat by its header to move it. Its **−** shrinks it to the header, so you can see the workflow behind it, and **+** opens it again.

Drag the chat's edge to make it **wider**, for wide tables for example: its right edge, or its left one when it's docked on the right. It goes from the 500 pixels it opens with up to where the canvas keeps 600 beside it; double-click the edge to go back to 500. The width is kept, after a restart too. In a smaller window a widened chat narrows, so the canvas keeps its 600, and widens again with the window.

Drag it to the left or right edge of the window to **dock** it there. When the pointer reaches the edge, the column the chat will take is outlined: drop it there. Docked, the chat takes the window's full height, and the canvas, the docks, the layer switcher, dialogs and notices move aside, so it covers nothing. Docked left, the zoom controls stay in view; docked right, the minimap and the layer switcher do. A docked chat has no **−**, since there's nothing behind it to see.

- **To float it again**, drag its header away from the edge.
- **Closing the chat** frees its column. It docks on the same side when you open it again, after a restart too.
- **Docking needs a window at least 1,100 pixels wide**, so the canvas keeps 600. In a narrower window a docked chat floats, and docks again once the window is wide enough.

The workflow keeps its place on the canvas, so docking on the left moves it right, with the canvas's left edge.

## Choosing a Model

Pick a model in the chat's **Model** list. It leaves out embedding models, which can't chat. The AI Buddy works best with capable models: 31B parameters and up, such as `gemma4:31b`.

- The **⚠** next to the list warns when the chosen model's context window is smaller than the AI Buddy needs. The chat's tip shows the size it needs, which grows with the number of node types. The tip's **×** closes it, and the **ⓘ** left in its place opens it again. It also warns when the model is an Ollama cloud model: your messages, and any workflow or files in them, are then sent to Ollama's servers instead of staying on this machine.
- The **settings button** next to the list sets **Thinking**, **Temperature** and the **Context Window** for that model.

## Building and Changing Workflows

Two keywords, typed anywhere in your message, change what the AI Buddy does (a third, `@attached-files`, sends [attached files](#attaching-files)):

<div className="fullWidthTable">

    | Keyword | What it does |
    |---------|--------------|
    | `@prepare-workflow` | Asks the AI Buddy to build a workflow. Its reply holds the workflow, with a **Load Workflow** button under it. |
    | `@current-workflow` | Puts the workflow of the layer you're looking at into your message, so you can ask about it or ask for changes. |

</div>

For example: *"@prepare-workflow fetch the weather for Paris every hour and chart the temperature"*, or *"what does @current-workflow do?"*.

**Load Workflow** loads the prepared workflow into the layer you're looking at when you press it, with the usual [load choices](./layers#loading-a-workflow). Typing `@` or `/` in the message box lists the keywords and commands to pick from.

The AI Buddy knows which models your Ollama has and what each can do, so it picks the models for a workflow's AI nodes from them: one that calls tools for a node with tools, one that reads images for images, an embedding model for a RAG node. It prefers a model on your computer to a cloud one, and says when it picks a cloud model. When none fits, it says what's missing, so you can pull one in **Settings → Ollama**.

## Attaching Files

Attach files with the **paperclip** left of the message box, by pasting them (a screenshot, for example), or by dropping them on the chat. They show above the message box until you remove them with their **×**. A file whose contents are already attached isn't added again, even under another name, and a notice says so; one with the same name but other contents is added with a number (image-2.png). Click a file to open it: an image full size, a text file's text (Markdown rendered, a CSV as a table), and for any other file its type and size. Any file can be attached, as in the [Data Source Node](../nodes/input/data-source).

A message sends the attached files only when it says `@attached-files`, so the same files can serve several messages:

```
what's wrong in @attached-files?
/analyze @attached-files and list the errors
```

In the text the AI Buddy or the command reads, `@attached-files` becomes "the attached file" (or files), and the files follow the text.

- **Sent to the AI Buddy:**
  - Text and code files go in as text, an SVG too, and so does a file with an unknown extension or none (a README) when its contents are text.
  - Images reach models that can read images, such as qwen3.5 or gemma3. For any other model they're left out, and the AI Buddy is told an image was there; a **⚠** above the message box says so as soon as you attach one.
  - Any other file (PDF, Office documents, audio, video, archives, ...) is only named: the chat has no tools to read it.
- **Sent to a command:** the workflow gets the files as an [outside app](./outside-apps) would send them. In the text, `@attached-files` reads "the attached files", but a command sent nothing else, like `/ask-files @attached-files`, gets the files with no text: there's no question in it. Images and text files go into the text, and any other file goes to its tools. A workflow with a [PDF Reader](../nodes/data/pdf-reader), such as `/medical-analysis`, reads the PDFs too. To see an image, the workflow's LLM node needs a model that reads images. With the command's message, the AI Buddy itself gets only their names, types and sizes, and answers from the command's result. If the command fails or you stop it, it gets the files whole, as no workflow read them.

Your message keeps a copy of the files it sent, so **Rewind & resend** sends the same ones. The model gets the whole conversation with every message, so a file you sent the AI Buddy goes with every later message too, and takes room in the context window. When you asked the AI Buddy about the files first and then ran the command it suggested, the command's message only names them, so the files go once, not twice. The AI Buddy keeps reading text files in your question, and images if its model reads images; a PDF or any other file was only named there too.

After a command you typed yourself, the AI Buddy hasn't seen the files. To ask it about them, send your question with `@attached-files`. Without it, the AI Buddy answers from the command's result, which may leave out what you're asking about.

## Commands

A **command** is a workflow the AI Buddy can run for you. Type `/` followed by its name and your input:

```
/weather will it rain in New York tomorrow?
/summarize https://agentic-signal.com
```

The AI Buddy runs the command's workflow on its own [AI Buddy layer](./layers#the-ai-buddy-layer). Then it answers from the result. Its reply holds:

1. the workflow's result, folded away, which you can open to see exactly what the workflow returned. A result that isn't plain text shows as indented JSON, up to its first 100,000 characters; a list of text and cards (an analysis with its chart, a report with its 3D structure) shows its text, then a line for each card in a small JSON block, as the model read them. A line under it says when it was cut there, and when it was too long for the model's context window, how much of it the model read;
2. its thinking, if the model thinks (if no answer comes after it, when the model stops at its token limit say, the reply says so);
3. its answer;
4. a card, when the result marks data as one: a chart, a 3D structure, a flight or earthquakes on a map (see [Charts from Commands](#charts-from-commands), [3D Structures](#3d-structures), [/flight](../commands#flight) and [/earthquake](../commands#earthquake)).

If a node in the workflow fails, the reply says which one. Switch to the AI Buddy layer and open that node's logs to see why. Closing the chat ends the conversation and empties the AI Buddy layer, so look before you close it.

### Built-in Commands

`Agentic Signal` comes with commands that need no API keys, from `/weather` and `/flight` to `/papers`, `/drug` and `/ask-files`. The [Commands](../commands) page says what each one does, with an example, where its data comes from and what it needs first.

### Your Own Commands

Any workflow can become a command:

1. Start it with a [Workflow Input Node](../nodes/input/workflow-input) and give the node a command name and a description.
2. End it with a [Workflow Output Node](../nodes/output/workflow-output).
3. Save it to your [workflows folder](./configuration#workflows).

It then appears in the `/` list. A saved workflow with the same command name as a built-in one replaces it. To change a built-in command, save its workflow from the AI Buddy layer and edit your copy.

The same workflows can be called by other programs too. See [Calling Workflows from Outside Apps](./outside-apps).

### Suggested Commands

When one of the commands fits what you asked, the AI Buddy may end its reply by suggesting it, with **Run** and **Skip** buttons. Nothing runs until you press **Run**.

A suggestion can pass on files you sent with `@attached-files`, to a command whose description says it reads files (such as `/medical-analysis`). The suggestion then shows them under its **Run** line, and **Run** sends the files of your latest message that sent some, whatever is attached at that moment. The AI Buddy still reads text files in your earlier message, and images if its model reads images; the command's message only names them.

## Charts

The AI Buddy draws line charts in the chat, the same way a [Display Chart Node](../nodes/output/chart) does. Each is a card, laid out like the [flight](../commands#flight) and [3D structure](#3d-structures) cards: the chart on top, then its title, a chip for each line (one the data doesn't name is "Line 1", "Line 2"…; click a chip to hide or show its line), and whether a command or the conversation gave it. **Open large** (the arrows at its top right) shows it in a dialog you can maximize. In the chat's smaller charts, the points of a long series have no dots, so the lines stay readable; all the data is still drawn, and hovering shows the nearest point's value. Lines without colours of their own get colours spread evenly round the colour wheel.

### Charts from Commands

A command's result draws a chart under the AI Buddy's answer, once the answer is complete, when its workflow marks the chart data as a **chart card**:

```json
{"card": "chart", "data": {"labels": ["Mon", "Tue", "Wed"], "datasets": [{"label": "Close", "data": [230.5, 228.1, 231.9]}]}}
```

`data` takes any format a [Display Chart Node](../nodes/output/chart) reads: Chart.js data, labels with one data list (`{"labels": [...], "data": [...]}`), a list of numbers, or a list of points. A line the data doesn't name is named after the command, such as "/stock".

The chat checks the whole result and, when the result is a list (such as an [Async Data Aggregator](../nodes/data/async-data-aggregator)'s output), each item in it. It doesn't look inside items any deeper than that. Only a marked card is drawn: chart data without the `card` wrapper stays data, and so does a `card` the chat doesn't know, such as another API's `{"card": "visa", ...}`. A chart card whose data isn't in a form the chart reads leaves a muted line under the answer saying so.

To make your own command draw a chart, have the JSON Reformatter that builds the chart data put it in a card, `{"card": "chart", "data": ...}`. To return it with text, such as an analysis an LLM node writes, join the two with an Async Data Aggregator before the [Workflow Output](../nodes/output/workflow-output). [Outside apps](./outside-apps) get the result unchanged, card included: the chart is only how the chat shows it.

The AI Buddy still reads the chart data, so you can ask about its values afterwards. Cards go after the rest of the result, so if the result is too long for the model's context window, the cut drops numbers rather than the text. The chart itself always shows all the data. The AI Buddy is told the chart is already drawn, so it doesn't list every value.

### Asking for a Chart

Ask the AI Buddy for a chart or a plot of numbers from the conversation, such as values you gave it or a command's results, and it draws one in its reply. It may also draw one unasked, when a series of numbers reads better as a chart. It's told to use only numbers from the conversation, never invented ones.

The AI Buddy writes the chart as a `chart` block of JSON, which the chat draws in its place. While the reply is still coming in, the block shows **Drawing chart…**. A block the chat can't read as a chart shows as code, under **Couldn't draw this chart**. Smaller models make this mistake more often.

## 3D Structures

`/protein` and `/compound` show the molecule they found in 3D, under the answer:

- **a protein:** AlphaFold DB's predicted model when it has one, coloured by how confident the prediction is (pLDDT, in AlphaFold DB's four bands, with a legend under the view); otherwise the measured structure in the PDB with the best resolution, each chain in its own colour, with the molecules bound to it as sticks and its lone ions, such as insulin's zinc or calmodulin's calcium, as balls in their element's colour;
- **a compound:** PubChem's 3D model, as balls and sticks coloured by element. PubChem has none for large or very flexible molecules, such as semaglutide: `/compound` then shows none, and a card the AI Buddy writes for one says so.

The card is laid out like the flight card: the 3D view on top, then the structure's name as its source gives it, not as the command or the AI Buddy wrote it, so a wrong ID shows at once. At the bottom, a reminder of how to move it and a link to its page at the source: AlphaFold DB's models come under CC BY 4.0, which asks for that credit.

- **Turn it:** drag on it. **Zoom:** the mouse wheel over it, with or without Ctrl (or pinch on a touchpad), or its **+** and **−** buttons. With the pointer over a card, the wheel zooms the molecule rather than scrolling the chat.
- **Open large** (the arrows at its top right) opens it in a dialog you can maximize, starting from the card's angle. There it zooms the same way.
- The card downloads its file from AlphaFold DB, RCSB PDB or PubChem the first time it's shown, and keeps it while the app is open: a rewound command or a card scrolled back into view doesn't download it again. The model never reads the file, only a line saying the view is drawn.
- A view draws only while it's on screen. Scrolled away, it keeps a still picture of how you left it and frees the graphics card; back on screen, it carries on from the same angle. A minimised AI Buddy keeps the pictures too. At most 8 views draw at once.
- A structure file over 15 MB, as a large complex's (a ribosome) can be, is too large to draw here: the card says so, with the link to its page at the source.
- It needs WebGL, which the app's window and current browsers have.

You can also ask the AI Buddy to show a structure whose ID is in the conversation, such as a PDB entry a command's result names or an ID you type: "show me PDB entry 4INS". It writes a `structure` block, which the chat draws in its place:

```structure
{"source": "pdb", "id": "4INS"}
```

`source` is `alphafold` with a UniProt accession (`P01308`), `pdb` with a 4-character PDB ID, or `pubchem` with a compound's CID (`2519`). It can be left out: each source's IDs have their own form. The AI Buddy is told never to write an ID from memory: without one in the conversation, it suggests `/protein` or `/compound`. While the reply is still coming in, the block shows **Drawing 3D structure…**; one the chat can't read shows as code, under **Couldn't draw this 3D structure**.

To make your own command show a structure, have its workflow return `{"card": "structure", "data": {"source": "pdb", "id": "4INS", "name": "Insulin"}}`, alone or in a list with text, as for [a chart](#charts-from-commands). `name` is what the model reads; the card shows the source's own. In a workflow, the [Display 3D Structure Node](../nodes/output/structure) shows the same view from the same data, without the `card` wrapper.

## Math

Math written in LaTeX, the notation scientists use, shows as formulas in the chat and in the thinking fold: `$x^2$` or `\(x^2\)` within a line, `$$…$$` or `\[…\]` on lines of their own for a formula set apart. A dollar sign that can't start or end a formula, such as a price's in "from $5 to $10", stays as it is, and so does everything in code. A formula wider than the chat scrolls sideways.

## Message Buttons

Next to each message:

- **Delete** (the bin) removes that message. On a reply that is still coming in, or a command that is still running, it stops it first.
- **Share** (under the bin) copies the conversation up to and including that message, to paste into a document, an email or another chat. Each message comes under **You** or **AI Buddy**, in Markdown, with a line between messages, and a message that sent files names them. Command results, thinking, model changes and a reply still coming in are left out.
- **Rewind & resend** (the arrow under Share, on your own messages) removes everything after the message and sends it again, to the model selected now. Use it to retry an answer, or to ask the same thing of another model. A command message runs its command again. The button is unavailable while a reply or command is still running.
