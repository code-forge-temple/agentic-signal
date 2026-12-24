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
- **Sent to a command:** the workflow gets the files as an [outside app](./outside-apps) would send them. In the text, `@attached-files` reads "the attached files", but a command sent nothing else, like `/ask-files @attached-files`, gets the files with no text: there's no question in it. Images and text files go into the text, and any other file goes to its tools. To see an image, the workflow's LLM node needs a model that reads images. With the command's message, the AI Buddy itself gets only their names, types and sizes, and answers from the command's result. If the command fails or you stop it, it gets the files whole, as no workflow read them.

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
4. a card, when the result marks data as one: a chart, a 3D structure, a flight or earthquakes on a map (see [Charts from Commands](#charts-from-commands), [3D Structures](#3d-structures), [About /flight](#about-flight) and [About /earthquake](#about-earthquake)).

If a node in the workflow fails, the reply says which one. Switch to the AI Buddy layer and open that node's logs to see why. Closing the chat ends the conversation and empties the AI Buddy layer, so look before you close it.

### Built-in Commands

These come with `Agentic Signal` and need no API keys:

<div className="fullWidthTable">

    | Command | What it does |
    |---------|--------------|
    | `/research` | Research a topic on the web and report back, with sources. |
    | `/summarize` | Summarize a web page: give its URL, optionally with a question about it. |
    | `/weather` | Weather now and for the next 7 days anywhere, e.g. "will it rain in New York tomorrow?". Data: Open-Meteo. |
    | `/flight` | Where a flight is now and when it should land, on a map, e.g. "where is BA117?": its route, takeoff time, altitude, speed and distance left, and its usual times. Data: adsbdb, adsb.fi, OpenSky, Open-Meteo, a DuckDuckGo search. |
    | `/earthquake` | Recent earthquakes on a map, worldwide or near a place, e.g. "any earthquakes near Tokyo this week?": how many there were and the five strongest, each linked to its page. Data: USGS worldwide, EMSC near a place, Open-Meteo to find the place. See [About /earthquake](#about-earthquake). |
    | `/crypto` | Analyse a cryptocurrency (e.g. bitcoin or SOL): its last 100 days on Coinbase plus the news, ending in BUY / SELL / HOLD with a confidence. Not financial advice. |
    | `/convert` | Convert money between currencies, e.g. "100 USD to EUR", at the European Central Bank's daily reference rates. |
    | `/holidays` | Public holidays of a country, e.g. "holidays in the United States 2026". Data: Nager.Date. |
    | `/papers` | Papers on a topic in any field (physics, computer science, economics, medicine…), e.g. "transformers for weather forecasting since 2023": the 8 most relevant (or the newest, if you ask), each with its abstract, citations and a link. Data: OpenAlex, about 100 searches a day without a key. See [About /papers](#about-papers). |
    | `/biomedical-papers` | Papers in biology and medicine on a topic, e.g. "latest evidence on semaglutide and heart failure": the 8 most relevant (or the newest, if you ask), each with its abstract and a link. Data: Europe PMC, which includes PubMed and life-science preprints. |
    | `/trials` | Clinical trials for a condition, e.g. "recruiting asthma trials in Germany" or "phase 3 Alzheimer's": the first 10, with their phase, status, countries and sponsor, each linked to its page. Data: ClinicalTrials.gov. |
    | `/drug` | What a medicine's US label says (uses, warnings, dosage, interactions) and its most reported side effects, e.g. "warnings for ibuprofen". For a medicine without a US label, only the side effects reported with it, if any. Data: openFDA. Not medical advice. |
    | `/protein` | What a gene or protein does, e.g. "what does TP53 do?": its function, where it works in the cell, the diseases linked to it, and links to its 3D structure in AlphaFold DB and the PDB, with a [3D view](#3d-structures) of it under the answer. Human unless you name another species. Data: UniProt, AlphaFold DB, the PDB. |
    | `/compound` | A chemical compound, e.g. "caffeine" or "what is the formula of aspirin?": a short description, its formula, weight, structure (SMILES), chemical name and other properties, with a [3D view](#3d-structures) of the molecule under the answer when PubChem has one. Data: PubChem. |
    | `/medical-analysis` | Read a medical image (an X-ray, say) or a lab report you attach, e.g. "/medical-analysis does @attached-files show any issues?", with MedGemma. It runs on `medgemma1.5:4b`: pull it in **Settings → Ollama** first. For education only, not medical advice. See [About /medical-analysis](#about-medical-analysis). |
    | `/ask-files` | Store text or Markdown files you attach, then ask about them, e.g. "/ask-files @attached-files when do I land?": it answers from the passages that match, naming each one's file. Later questions need no files. It needs Weaviate and `nomic-embed-text`: see [About /ask-files](#about-ask-files). |

</div>

#### About `/papers`

OpenAlex lists every registered scholarly work, so a result can be a preprint (marked as not peer-reviewed), a conference paper or a book chapter as well as a journal article. Retracted works are left out. For biology and medicine, `/biomedical-papers` searches Europe PMC, which has no daily limit.

Without a key, OpenAlex allows about 100 searches a day, shared by everyone on your network (it counts them per IP address). When they're used up, `/papers` fails with OpenAlex's error until midnight UTC. A free key gives you about 1,000 a day of your own:
1. Create an account at [openalex.org](https://openalex.org) and copy your key from **Settings → API key** there.
2. Save it in **Settings → Credentials** here, for example as `openAlexKey`.
3. Save the `/papers` workflow from the AI Buddy layer (see [Your Own Commands](#your-own-commands)). In its first [JSON Reformatter](../nodes/data/json-reformatter), add this line to the object it builds, next to `"dataType": "json"`:

    ```
    "headers": {"Authorization": "Bearer {{openAlexKey}}"},
    ```

The key is filled in only when the request is sent, so it stays out of the workflow file.

#### About `/medical-analysis`

`medgemma1.5:4b` is a small model, and its readings aren't very accurate:
- the same X-ray can get a different reading on each run;
- findings can be missed or made up;
- several images in one message can get mixed up, so attach one scan at a time.

To make up for it, the command splits the work:
- the models see each image under a name made of its number (image-1.jpg, image-2.png…), not its own file name, which can mislead MedGemma (it described a hand X-ray named "left knee.jpg" as a knee); the report gives each file its own name back;
- a first MedGemma node says what each file is; then the scans go to one that reads them, and the lab reports to one that copies their values, so each sees only its own files;
- the workflow itself checks each lab value against its reference range, and lists the values out of range and within range in its report, so MedGemma can't mix them up. Results that aren't a plain number, such as Negative or 2+, are listed as not checked;
- a last MedGemma node only explains: it sums up each scan and says what each value out of range can mean. The AI Buddy then answers your question from this report.

The report also names each scan or lab report that couldn't be read, and says when explanations are missing. An [outside app](./outside-apps) that calls the command gets only the report: a question sent with the files isn't answered in it.

If your computer can run it, the bigger `medgemma2:26b` should give better results. It's an 18 GB download, needs about 19 GB of graphics memory and reads images too. To switch:
1. Save the command's workflow from the AI Buddy layer (see [Your Own Commands](#your-own-commands)).
2. Pick the new model in each of its four [AI Data Processing Nodes](../nodes/ai/llm-process).

The small `medgemma2:e4b` (a 6.6 GB download) isn't a better `medgemma1.5:4b`: in [Google's tests](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card) it answers medical questions better, but reads chest X-rays, skin images and tissue slides worse. If you want to try it, pick it only in the last of the four nodes, the one that explains, and keep `medgemma1.5:4b` in the others.

With the bigger model you can also make the workflow much simpler, with a single MedGemma node: Workflow Input → AI Data Processing → Workflow Output. Give that node a prompt that asks it to read the files and answer the question.

#### About `/ask-files`

`/ask-files` stores the files you send it in a [RAG](../nodes/ai/rag) collection named `ask-files`, then answers from the passages closest to your question:

```
/ask-files @attached-files When do I land, and when can I check in?
/ask-files Until when can I cancel the hotel for a full refund?
```

Before its first run:
1. Start Weaviate, the database that keeps the passages: see [Weaviate Setup](./weaviate-setup). The command looks for it at `http://localhost:9090`.
2. Pull `nomic-embed-text` in **Settings → Ollama**. It turns the text into the vectors the search compares.

Without Weaviate, the command fails with "RAG retrieval failed: Could not reach the Weaviate server at http://localhost:9090", followed by the reason the connection failed.

Good to know:
- What it stores stays in the collection, for later chats too. A file sent again under the same name is skipped when its contents are the same, and its passages are replaced when they changed. Remove the old version from the chat before you attach the new one, or both are stored (the new one as notes-2.md, say).
- Every file goes into the same collection, so an answer can come from any file you stored before. To start over, delete `ask-files` in the collection list (🔍) of a RAG node on one of your layers.
- Only text files are stored (Markdown, plain text, code, CSV…), not PDFs, Office documents or images.
- It splits your question into tasks, one for each document and item it involves, and each task searches the files for the 6 passages closest to its own query (with a model that can call tools; with any other, it answers in one step from the 6 passages closest to your question). It never reads whole files, so it isn't made for summaries. To summarize a file, attach it and ask the AI Buddy.
- With files and no question, it only stores them and says so.
- To use a Weaviate elsewhere, another collection or another embedding model, save the command's workflow from the AI Buddy layer (see [Your Own Commands](#your-own-commands)) and change its [RAG Node](../nodes/ai/rag).

#### About `/flight`

`/flight` takes a flight number or a callsign (`BA117`, `BA 117` or `BAW117`) and shows a flight card under the answer: a map with the shortest route between the two airports (dashed) and, for a flight in the air, the path it has flown so far and the plane where it is now; then its status, route, times and figures.

- **Where the data comes from:** adsbdb gives the route and the airports; adsb.fi's open data, where the plane is now and which aircraft it is; OpenSky, its track since takeoff; Open-Meteo, the airports' time zones; a DuckDuckGo search, its usual times. None needs a key. adsb.fi's data is for personal, non-commercial use, and the card credits it with a link, as its terms ask.
- **Usual times:** an [AI Data Processing Node](../nodes/ai/llm-process) searches DuckDuckGo with its tool, as `/research` does, and keeps only times the results state for that flight number. So `/flight` needs a chat model that can use tools, and a browser window opens for a moment while it searches. The card marks these times "from a web search": search results can be weeks old, and timetables change.
- **Times** are local at each airport, or in your own time zone when an airport's isn't known; the card's footer says which. The landing time is an estimate, the distance left divided by the ground speed now, so it's often a few minutes early: planes slow down to land.
- **A flight that isn't in the air:** with its usual times and the airports' time zones, the card says whether it hasn't taken off yet, has probably landed, or is usually flying by now but no receiver sees it (it may be late, or out of range). Without usual times it says only that it isn't in the air: free flight data has no timetable.
- **Coverage:** adsb.fi sees only planes within reach of its volunteers' receivers, so one over an ocean or a remote area may not show for a while. The card then shows where and when it was last seen; if at its speed then it would have landed by now, it says the flight has probably landed.
- **Limits:** without an account, OpenSky allows 400 requests a day, and adsb.fi about one a second. When one of the services is down or turns a request away, `/flight` fails and names the step.

#### About `/earthquake`

`/earthquake` shows recent earthquakes on a map under the answer: worldwide, or around the place you name (`/earthquake Tokyo`, "any quakes near Anchorage this month?", "M5+ near Wellington this week"). Each quake is a circle, as large as its magnitude and coloured by how recent it is: the past hour, day or week, or older. The quakes appear one by one, in the order they happened, with soft waves from the stronger ones (all at once if your system is set to reduce motion). Under the map: how many there were, and the five strongest, each linked to its page at the source, with when it was (in your time zone, and how long before the check), how deep, and how far from the place. Hover a circle to see its details. **Open large** (the arrows at the map's top right) shows the card in a dialog you can maximize, the map filling it.

- **Where the data comes from:** worldwide, the catalogue of USGS (the US Geological Survey); near a place, that of EMSC (the European-Mediterranean Seismological Centre), which also lists the smaller quakes outside the US that USGS lists only from about magnitude 4. Open-Meteo finds the place. None needs a key. EMSC's data comes under CC BY 4.0, and the card credits it with a link, as the licence asks.
- **What it looks for:** an [AI Data Processing Node](../nodes/ai/llm-process) reads the place, the smallest magnitude and the number of days from your message, so any chat model works; it needs no tools. Unless you say otherwise: worldwide, magnitude 4.5 and up over the past 7 days; near a place, magnitude 2.5 and up within 300 km over the past 7 days. It looks back a year at most, and draws the 500 strongest quakes at most: the card says when there were more.
- **The place:** the card names the place it found with its state and country, so a wrong match shows. Open-Meteo knows cities and towns best. So for something larger, such as California, Turkey or Sumatra, the AI node picks a main city in it, and the card says that the 300 km around that city may not cover all of the area: name another city there to see another part of it. A place Open-Meteo doesn't know stops the command, naming it.
- **PAGER alerts and tsunami marks (worldwide only):** USGS's PAGER alert is its estimate of the deaths and losses a quake causes, from green, the least, to yellow, orange and red. Its tsunami mark means only that a large quake at sea has tsunami information at [tsunami.gov](https://www.tsunami.gov/): it isn't a warning, nor a sign there was a tsunami. EMSC has neither.
- **What the AI Buddy reads:** a few lines about the quakes, never the whole list: how many there were, the strongest, the latest and the nearest, and any PAGER alert above green or tsunami mark.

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

The AI Buddy draws line charts in the chat, the same way a [Display Chart Node](../nodes/output/chart) does. Each is a card, laid out like the [flight](#about-flight) and [3D structure](#3d-structures) cards: the chart on top, then its title, a chip for each line (one the data doesn't name is "Line 1", "Line 2"…; click a chip to hide or show its line), and whether a command or the conversation gave it. **Open large** (the arrows at its top right) shows it in a dialog you can maximize. In the chat's smaller charts, the points of a long series have no dots, so the lines stay readable; all the data is still drawn, and hovering shows the nearest point's value. Lines without colours of their own get colours spread evenly round the colour wheel.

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
