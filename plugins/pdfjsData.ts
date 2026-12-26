/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {existsSync, readdirSync, readFileSync} from "fs";
import {createRequire} from "module";
import path from "path";
import type {Plugin} from "vite";


// The files pdf.js asks for while it reads a PDF, by its package's folder: character maps, stand-ins for fonts a PDF
// leaves out, and the decoders of scans. Without them a page comes out blank, with only a warning in the console.
// The licenses go along. Left out: the Liberation fonts, which are under the GPL (pdf.js takes the computer's own Arial or
// Helvetica first anyway), and the part of wasm/ for features the app doesn't use.
const FOLDERS: Record<string, RegExp> = {
    cmaps: /./,
    standard_fonts: /^(Foxit|LICENSE_FOXIT)/,
    wasm: /^(jbig2\.wasm|openjpeg\.wasm|LICENSE_(PDFJS_)?(JBIG2|OPENJPEG))$/,
};

/** Serves pdf.js's data files at `/pdfjs/<folder>/<file>` in development, and puts them there in the build. */
export function pdfjsData (): Plugin {
    const packageFolder = path.dirname(createRequire(path.resolve(__dirname, "../client/package.json")).resolve("pdfjs-dist/package.json"));
    const isData = (folder: string, file: string) => FOLDERS[folder]?.test(file) && existsSync(path.join(packageFolder, folder, file));

    return {
        name: "pdfjs-data",

        configureServer (server) {
            server.middlewares.use("/pdfjs", (request, response) => {
                const [, folder, file] = /^\/(\w+)\/([\w.-]+)$/.exec(request.url ?? "") ?? [];

                // Vite would answer a missing file with the app's page.
                if (!folder || !isData(folder, file)) {
                    response.statusCode = 404;
                    response.end();

                    return;
                }

                response.end(readFileSync(path.join(packageFolder, folder, file)));
            });
        },

        generateBundle () {
            for (const folder of Object.keys(FOLDERS)) {
                for (const file of readdirSync(path.join(packageFolder, folder)).filter(name => isData(folder, name))) {
                    this.emitFile({type: "asset", fileName: `pdfjs/${folder}/${file}`, source: readFileSync(path.join(packageFolder, folder, file))});
                }
            }
        },
    };
}
