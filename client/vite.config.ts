import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'
import path from 'path'
import {BACKEND_PORT} from '../shared/constants';
import {readFileSync} from 'fs';
import {preprocessor} from "../plugins/preprocessor";
import {pdfjsData} from "../plugins/pdfjsData";


const pkg = JSON.parse(readFileSync(path.resolve(__dirname, '../package.json'), 'utf-8')) as { version: string };

function getBuildFlag (name: string): boolean {
    const envValue = process.env[name];

    if (envValue !== undefined) {
        return envValue === "true" || envValue === "1" || envValue === "yes";
    }

    const arg = process.argv.find(arg =>
        arg === name ||
        arg === `--${name}` ||
        arg.startsWith(`${name}=`) ||
        arg.startsWith(`--${name}=`)
    );

    if (!arg) {
        return false;
    }

    if (arg.includes("=")) {
        const value = arg.split("=")[1];

        return value === "true" || value === "1" || value === "yes";
    }

    return true;
}

// https://vite.dev/config/
// eslint-disable-next-line no-restricted-exports
export default defineConfig({
    define: {
        '__APP_VERSION__': JSON.stringify(pkg.version),
        // True only in the release workflow's build: GitHub Actions sets GITHUB_ACTIONS for every step.
        '__RELEASE_BUILD__': JSON.stringify(process.env.GITHUB_ACTIONS === "true"),
    },
    plugins: [
        preprocessor({
            defines: {
                LOGS: getBuildFlag("LOGS"),
            },
        }),
        pdfjsData(),
        react(),
        svgr({
            svgrOptions: {
                icon: true,
                exportType: 'default',
            },
            include: '**/*.svg',
        }),
    ],
    resolve: {
        preserveSymlinks: true,
        alias: {
            '@shared': path.resolve(__dirname, '../shared'),
        }
    },
    optimizeDeps: {
        // Imported only by the Math Tool's worker, where Vite doesn't look at startup: found at the first calculation, it
        // would reload the page in the middle of the run.
        include: ["@cortex-js/compute-engine"],
    },
    server: {
        host: '0.0.0.0',
        port: 8080,
        proxy: {
            // WebSockets too: the app's live connection (subscriptions) goes the same way as its requests,
            // so it reaches the backend from a browser on another computer as well.
            '/graphql': {target: `http://localhost:${BACKEND_PORT}`, ws: true}
        },
    }
})
