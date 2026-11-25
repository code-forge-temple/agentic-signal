export const BACKEND_PORT = 8000;

/** Where outside apps call workflow commands: POST /workflows/<command>. */
export const COMMANDS_PORT = 8001;

// A RAG collection's name when none is typed: the RAG node's default, and the server's for a request without one.
export const DEFAULT_RAG_COLLECTION = "rag_collection";

export const TRIPLE_BACKTICK = "```";

// No SVG: it's XML, so it goes as text, which a model can read. As an image, Ollama wouldn't take it.
export const IMAGE_FILE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "bmp", "webp"]);

/** Files known to be binary, carried as their bytes, for tools: a model sees only their names. */
export const BINARY_FILE_EXTENSIONS = new Set([
    // Documents
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
    // Archives
    "zip", "gz", "rar", "tar", "7z", "bz2", "xz",
    // Audio and video
    "mp3", "wav", "ogg", "flac", "m4a", "aac", "mp4", "mov", "avi", "mkv", "webm", "m2ts",
    // Images no model is sent as images
    "tif", "tiff", "heic", "ico", "psd",
    // Programs and data
    "exe", "dll", "so", "bin", "iso", "dmg", "apk", "jar", "wasm", "sqlite", "db",
]);

/**
 * Extensions a text type shares with a video one: TypeScript's and MPEG transport streams' (a .ts recording, an .mts
 * camcorder clip). The bytes decide (`fileKind` in utils.ts); a text one keeps its code block language below.
 */
export const TEXT_OR_VIDEO_EXTENSIONS = new Set(["ts", "mts"]);

/**
 * The text files the app reads, by extension, with the language of the code block a message puts each in. A file
 * whose extension is neither here nor in the image or binary lists (or that has none) is judged by its bytes
 * (`fileKind` in utils.ts).
 */
export const CODE_BLOCK_LANG_BY_EXTENSION: Record<string, string> = {
    // Plain text, logs and settings
    txt: "text",
    log: "text",
    env: "text",
    conf: "text",
    srt: "text",
    vtt: "text",
    gitignore: "text",
    dockerignore: "text",
    ini: "ini",
    cfg: "ini",
    editorconfig: "ini",
    properties: "properties",
    toml: "toml",
    yaml: "yaml",
    yml: "yaml",
    // Data
    json: "json",
    jsonc: "json",
    json5: "json",
    jsonl: "json",
    ndjson: "json",
    geojson: "json",
    csv: "csv",
    tsv: "text",
    xml: "xml",
    svg: "xml",
    sql: "sql",
    graphql: "graphql",
    gql: "graphql",
    proto: "protobuf",
    // Documents
    md: "markdown",
    markdown: "markdown",
    mdx: "markdown",
    rst: "text",
    tex: "latex",
    diff: "diff",
    patch: "diff",
    // Web
    html: "html",
    htm: "html",
    xhtml: "html",
    vue: "markup",
    svelte: "markup",
    css: "css",
    scss: "scss",
    sass: "sass",
    less: "less",
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "jsx",
    ts: "typescript",
    mts: "typescript",
    cts: "typescript",
    tsx: "tsx",
    // Scripts
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    fish: "bash",
    bat: "bat",
    cmd: "bat",
    ps1: "powershell",
    psm1: "powershell",
    // Programming languages
    py: "python",
    java: "java",
    c: "c",
    h: "c",
    cpp: "cpp",
    cc: "cpp",
    cxx: "cpp",
    hpp: "cpp",
    hh: "cpp",
    cs: "csharp",
    go: "go",
    rs: "rust",
    rb: "ruby",
    php: "php",
    kt: "kotlin",
    kts: "kotlin",
    swift: "swift",
    scala: "scala",
    dart: "dart",
    lua: "lua",
    pl: "perl",
    r: "r",
    jl: "julia",
    ex: "elixir",
    exs: "elixir",
    erl: "erlang",
    hs: "haskell",
    clj: "clojure",
    fs: "fsharp",
    vb: "vbnet",
    groovy: "groovy",
    gradle: "groovy",
};
