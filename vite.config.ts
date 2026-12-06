import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { viteStaticCopy } from "vite-plugin-static-copy";
import fs from "fs";
import path from "path";
import {
    transformNationalHolidays,
    transformEuropeYearModule,
    transformSchoolHolidayCountries,
} from "./src/utils/filterNationalHolidays";

export function filterNationalHolidaysPlugin(): Plugin {
    return {
        name: "filter-national-holidays",
        enforce: "pre",
        transform(code, id) {
            return (
                transformSchoolHolidayCountries(code, id, fs, path) ??
                transformEuropeYearModule(code, id, fs, path) ??
                transformNationalHolidays(code, id)
            );
        },
    };
}

function freeEditionHtmlPlugin(): Plugin {
    const freeDesc =
        "Free interactive European Public Holidays Calendar for 2026 and 2027. Compare bank holidays and national public holidays across up to 4 European countries, find long weekends, and print or export PNG calendars.";
    const freeKeywords =
        "public holidays, holiday calendar, european holiday calendar, 2026 public holidays, public holidays 2027, holiday calendar 2026, 2027 holiday calendar, bank holidays calendar, compare public holidays, printable holiday calendar, free printable calendar, long weekends";
    const freeWebAppJsonLd = `<script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "Public Holidays Calendar",
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "Any",
      "browser": "Requires JavaScript. Requires HTML5.",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "description": "${freeDesc}",
      "keywords": "${freeKeywords}"
    }
    </script>`;
    const freeFaqJsonLd = `<script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "How do I compare public holidays across multiple countries?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Use the country filter above the calendar or pick a regional preset to select up to 4 European countries. Holidays for all chosen countries appear side-by-side in both Year and Month views."
          }
        },
        {
          "@type": "Question",
          "name": "How does the long weekend and bridge day finder work?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Enable Highlight long holidays in the country filter bar to automatically highlight any 3 or more consecutive non-working days (public holidays combined with adjacent weekends) in color-coded streaks per country."
          }
        },
        {
          "@type": "Question",
          "name": "Can I print the calendar or save it as an image?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes. Use your browser's print dialog for print-optimized A4 layouts or click Save as Image to export a PNG."
          }
        }
      ]
    }
    </script>`;
    const freeRootFallback = `<div id="root">
      <main style="max-width:960px;margin:2rem auto;padding:1.5rem;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#1f2937;">
        <h1>Public Holidays Calendar 2026 &amp; 2027</h1>
        <p>Free interactive European holiday calendar for comparing national public holidays, bank holidays, and long weekends across up to 4 European countries.</p>
        <ul>
          <li><strong>Multi-Country Public Holiday Comparison:</strong> Compare holidays across up to 4 European countries side-by-side in year and month views.</li>
          <li><strong>Long Weekend &amp; Bridge Day Finder:</strong> Automatically highlight 3+ day long holiday streaks and extended weekends.</li>
          <li><strong>Printable &amp; Exportable Calendars:</strong> Print clean A4 layouts or export high-resolution PNG images.</li>
        </ul>
      </main>
    </div>`;

    return {
        name: "free-edition-index-html",
        transformIndexHtml(html) {
            let result = html;
            result = result.replace(
                /<meta name="description" content="[^"]*"\s*\/>/,
                `<meta name="description" content="${freeDesc}" />`
            );
            result = result.replace(
                /<meta name="keywords" content="[^"]*"\s*\/>/,
                `<meta name="keywords" content="${freeKeywords}" />`
            );
            result = result.replace(
                /<meta property="og:description" content="[^"]*"\s*\/>/,
                `<meta property="og:description" content="${freeDesc}" />`
            );
            result = result.replace(
                /<meta name="twitter:description" content="[^"]*"\s*\/>/,
                `<meta name="twitter:description" content="${freeDesc}" />`
            );
            result = result.replace(
                /<script type="application\/ld\+json">(?:(?!<\/script>)[\s\S])*?"@type":\s*"WebApplication"[\s\S]*?<\/script>/,
                freeWebAppJsonLd
            );
            result = result.replace(
                /<script type="application\/ld\+json">(?:(?!<\/script>)[\s\S])*?"@type":\s*"FAQPage"[\s\S]*?<\/script>/,
                freeFaqJsonLd
            );
            result = result.replace(
                /<div id="root">[\s\S]*?<\/div>/,
                freeRootFallback
            );
            return result;
        },
    };
}

export default ({ mode }: { mode: string }) => {
    const env = loadEnv(mode, process.cwd());

    const APP_EDITION =
        (process.env.APP_EDITION || env.APP_EDITION || env.VITE_APP_EDITION) === "extended"
            ? "extended"
            : "free";
    const ROOT_BASE_NAME =
        process.env.APP_BASE_NAME || env.APP_BASE_NAME || env.VITE_APP_BASE_NAME || "PublicHolidays";
    const EXTENDED_SUBPATH =
        process.env.APP_EXTENDED_SUBPATH || env.APP_EXTENDED_SUBPATH || "extended";
    const EFFECTIVE_BASE_NAME =
        APP_EDITION === "extended" ? `${ROOT_BASE_NAME}/${EXTENDED_SUBPATH}` : ROOT_BASE_NAME;
    const EXTENDED_BASE_NAME = `${ROOT_BASE_NAME}/${EXTENDED_SUBPATH}`;

    const plugins: Plugin[] = [
        filterNationalHolidaysPlugin(),
        react(),
    ];

    if (APP_EDITION === "free") {
        plugins.push(
            freeEditionHtmlPlugin(),
            ...(viteStaticCopy({
                targets: [
                    {
                        src: "./src/assets/404.html",
                        dest: "../"
                    },
                ]
            }) as Plugin[]),
            {
                name: "replace-app-base-name",
                apply: "build",
                enforce: "post",
                closeBundle() {
                    const targets = [
                        path.join(process.cwd(), "dist/404.html"),
                        path.join(process.cwd(), "dist", ROOT_BASE_NAME, "404.html"),
                    ];
                    for (const filePath of targets) {
                        if (fs.existsSync(filePath)) {
                            let content = fs.readFileSync(filePath, "utf-8");
                            content = content.replace(/APP_BASE_NAME_PLACEHOLDER/g, ROOT_BASE_NAME);
                            content = content.replace(/APP_EXTENDED_BASE_PLACEHOLDER/g, EXTENDED_BASE_NAME);
                            fs.writeFileSync(filePath, content, "utf-8");
                        }
                    }
                }
            }
        );
    }

    return defineConfig({
        plugins,
        define: {
            "process.env.APP_BASE_NAME": JSON.stringify(EFFECTIVE_BASE_NAME),
            __APP_BASE_NAME__: JSON.stringify(EFFECTIVE_BASE_NAME),
            __APP_EDITION__: JSON.stringify(APP_EDITION),
        },
        base: `/${EFFECTIVE_BASE_NAME}/`,
        publicDir: "./src/assets",
        build: {
            outDir: `./dist/${EFFECTIVE_BASE_NAME}`,
            emptyOutDir: true,
        },
    });
};
