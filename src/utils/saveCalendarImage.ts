import html2canvas from "html2canvas";

const UNSUPPORTED_COLOR_FN_RE = /(?:color|oklch|oklab|lab|lch)\(/i;
const COLOR_FN_START_RE = /(?:color(?:-mix)?|oklch|oklab|lab|lch)\(/gi;
const SRGB_NUM = "([+-]?(?:\\d*\\.\\d+|\\d+)(?:e[+-]?\\d+)?)";
const SRGB_ALPHA = "(?:\\s*\\/\\s*([+-]?(?:\\d*\\.\\d+|\\d+)(?:e[+-]?\\d+)?%?))?";
const SRGB_COLOR_RE = new RegExp(
    `^color\\(\\s*srgb\\s+${SRGB_NUM}\\s+${SRGB_NUM}\\s+${SRGB_NUM}${SRGB_ALPHA}\\s*\\)$`,
    "i",
);

const COLOR_PROPERTIES: ReadonlyArray<readonly [keyof CSSStyleDeclaration, string]> = [
    ["backgroundColor", "background-color"],
    ["color", "color"],
    ["borderTopColor", "border-top-color"],
    ["borderRightColor", "border-right-color"],
    ["borderBottomColor", "border-bottom-color"],
    ["borderLeftColor", "border-left-color"],
];

let cachedCanvasCtx: CanvasRenderingContext2D | null | undefined;

function getColorConversionContext(): CanvasRenderingContext2D | null {
    if (cachedCanvasCtx !== undefined) {
        return cachedCanvasCtx;
    }
    try {
        if (typeof document === "undefined") {
            cachedCanvasCtx = null;
            return null;
        }
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        cachedCanvasCtx = canvas.getContext("2d", { willReadFrequently: true });
    } catch {
        cachedCanvasCtx = null;
    }
    return cachedCanvasCtx;
}

function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
}

function formatAlpha(alpha: number): number {
    return Number(clamp01(alpha).toFixed(4));
}

export function getEffectiveBackgroundColor(element: HTMLElement): string {
    let current: HTMLElement | null = element;
    while (current) {
        const bg = getComputedStyle(current).backgroundColor;
        if (
            bg &&
            bg !== "transparent" &&
            bg !== "rgba(0, 0, 0, 0)" &&
            !/^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.0+)?\s*\)$/i.test(bg)
        ) {
            return bg;
        }
        current = current.parentElement;
    }

    const fallback = getComputedStyle(document.documentElement)
        .getPropertyValue("--container-bg")
        .trim();
    return fallback || "#ffffff";
}

export function convertColorToRgba(colorStr: string): string {
    const trimmed = colorStr.trim();
    const srgbMatch = trimmed.match(SRGB_COLOR_RE);
    if (srgbMatch) {
        const r = Math.round(clamp01(parseFloat(srgbMatch[1])) * 255);
        const g = Math.round(clamp01(parseFloat(srgbMatch[2])) * 255);
        const b = Math.round(clamp01(parseFloat(srgbMatch[3])) * 255);
        const alphaRaw = srgbMatch[4];
        if (alphaRaw !== undefined) {
            const parsedAlpha = alphaRaw.endsWith("%")
                ? parseFloat(alphaRaw) / 100
                : parseFloat(alphaRaw);
            return `rgba(${r}, ${g}, ${b}, ${formatAlpha(parsedAlpha)})`;
        }
        return `rgb(${r}, ${g}, ${b})`;
    }

    if (!UNSUPPORTED_COLOR_FN_RE.test(trimmed)) {
        return colorStr;
    }

    try {
        const ctx = getColorConversionContext();
        if (!ctx) {
            return "transparent";
        }
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = "rgba(0, 0, 0, 0)";
        ctx.fillStyle = trimmed;
        ctx.fillRect(0, 0, 1, 1);
        const data = ctx.getImageData(0, 0, 1, 1).data;
        const alpha = Number((data[3] / 255).toFixed(4));
        return `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`;
    } catch {
        return "transparent";
    }
}

function replaceUnsupportedColorFunctions(value: string): string {
    COLOR_FN_START_RE.lastIndex = 0;
    let result = "";
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = COLOR_FN_START_RE.exec(value)) !== null) {
        const fnStart = match.index;
        const openParenIndex = fnStart + match[0].length - 1;
        let depth = 1;
        let cursor = openParenIndex + 1;

        while (cursor < value.length && depth > 0) {
            if (value[cursor] === "(") {
                depth += 1;
            } else if (value[cursor] === ")") {
                depth -= 1;
            }
            cursor += 1;
        }

        if (depth === 0) {
            result += value.slice(lastIndex, fnStart);
            const fnExpr = value.slice(fnStart, cursor);
            result += convertColorToRgba(fnExpr);
            lastIndex = cursor;
            COLOR_FN_START_RE.lastIndex = cursor;
        }
    }

    if (lastIndex === 0) {
        return value;
    }
    return result + value.slice(lastIndex);
}

function lockElementDimensions(liveEl: HTMLElement, clonedEl: HTMLElement): void {
    const rect = liveEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
        clonedEl.style.setProperty("width", `${rect.width}px`, "important");
        clonedEl.style.setProperty("height", `${rect.height}px`, "important");
    }
}

export function sanitizeClonedTreeForHtml2Canvas(
    liveRoot: HTMLElement,
    clonedRoot: HTMLElement,
): void {
    lockElementDimensions(liveRoot, clonedRoot);

    const liveDirectChildren = liveRoot.children;
    const clonedDirectChildren = clonedRoot.children;
    if (liveDirectChildren.length === clonedDirectChildren.length) {
        for (let i = 0; i < liveDirectChildren.length; i += 1) {
            const liveChild = liveDirectChildren[i];
            const clonedChild = clonedDirectChildren[i];
            if (liveChild instanceof HTMLElement && clonedChild instanceof HTMLElement) {
                lockElementDimensions(liveChild, clonedChild);
            }
        }
    }

    const liveElements = [liveRoot, ...liveRoot.querySelectorAll("*")];
    const clonedElements = [clonedRoot, ...clonedRoot.querySelectorAll("*")];
    if (liveElements.length !== clonedElements.length) {
        return;
    }

    for (let i = 0; i < liveElements.length; i += 1) {
        const liveEl = liveElements[i];
        const clonedEl = clonedElements[i];
        if (!(liveEl instanceof HTMLElement) || !(clonedEl instanceof HTMLElement)) {
            continue;
        }

        const computed = getComputedStyle(liveEl);

        for (const [styleProp, cssProp] of COLOR_PROPERTIES) {
            const val = computed[styleProp];
            if (typeof val === "string" && UNSUPPORTED_COLOR_FN_RE.test(val)) {
                clonedEl.style.setProperty(cssProp, convertColorToRgba(val), "important");
            }
        }

        if (computed.boxShadow && UNSUPPORTED_COLOR_FN_RE.test(computed.boxShadow)) {
            clonedEl.style.setProperty(
                "box-shadow",
                replaceUnsupportedColorFunctions(computed.boxShadow),
                "important",
            );
        }

        if (computed.backgroundImage && UNSUPPORTED_COLOR_FN_RE.test(computed.backgroundImage)) {
            clonedEl.style.setProperty(
                "background-image",
                replaceUnsupportedColorFunctions(computed.backgroundImage),
                "important",
            );
        }
    }
}

export async function captureElementAsPng(
    element: HTMLElement,
    fileName: string,
): Promise<void> {
    const bgColor = convertColorToRgba(getEffectiveBackgroundColor(element));

    const canvas = await html2canvas(element, {
        backgroundColor: bgColor,
        logging: false,
        useCORS: true,
        scale: 2,
        onclone: (documentClone) => {
            const style = documentClone.createElement("style");
            style.innerHTML = `
                * {
                    animation: none !important;
                    transition: none !important;
                }
            `;
            documentClone.body.appendChild(style);

            const clonedRoot = element.id ? documentClone.getElementById(element.id) : null;
            if (clonedRoot) {
                sanitizeClonedTreeForHtml2Canvas(element, clonedRoot);
            }
        },
    });

    const image = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = image;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
