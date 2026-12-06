import {
    convertColorToRgba,
    getEffectiveBackgroundColor,
    sanitizeClonedTreeForHtml2Canvas,
} from "../utils/saveCalendarImage.ts";

describe("saveCalendarImage", () => {
    afterEach(() => {
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        document.documentElement.style.removeProperty("--container-bg");
    });

    describe("getEffectiveBackgroundColor", () => {
        it("skips transparent capture container and resolves themed ancestor background", () => {
            const themedParent = document.createElement("div");
            themedParent.style.backgroundColor = "rgb(15, 23, 42)";

            const captureContainer = document.createElement("div");
            captureContainer.id = "calendar-grid-capture-container";
            captureContainer.style.backgroundColor = "rgba(0, 0, 0, 0)";

            themedParent.appendChild(captureContainer);
            document.body.appendChild(themedParent);

            expect(getEffectiveBackgroundColor(captureContainer)).toBe("rgb(15, 23, 42)");
        });

        it("falls back to --container-bg CSS variable or #ffffff when all ancestors are transparent", () => {
            const wrapper = document.createElement("div");
            const target = document.createElement("div");
            wrapper.appendChild(target);
            document.body.appendChild(wrapper);

            document.documentElement.style.setProperty("--container-bg", "#1e293b");
            expect(getEffectiveBackgroundColor(target)).toBe("#1e293b");

            document.documentElement.style.removeProperty("--container-bg");
            expect(getEffectiveBackgroundColor(target)).toBe("#ffffff");
        });
    });

    describe("convertColorToRgba", () => {
        it("converts color(srgb r g b / a) with float alpha", () => {
            expect(convertColorToRgba("color(srgb 1 0.5 0 / 0.42)")).toBe("rgba(255, 128, 0, 0.42)");
        });

        it("converts color(srgb r g b) without alpha to rgb()", () => {
            expect(convertColorToRgba("color(srgb 0.2 0.4 0.6)")).toBe("rgb(51, 102, 153)");
        });

        it("converts color(srgb r g b / a%) with percentage alpha", () => {
            expect(convertColorToRgba("color(srgb 0.2 0.4 0.6 / 42%)")).toBe("rgba(51, 102, 153, 0.42)");
        });

        it("clamps out-of-range sRGB channels to 0..255", () => {
            expect(convertColorToRgba("color(srgb 1.5 -0.2 0.5)")).toBe("rgb(255, 0, 128)");
        });

        it("passes standard rgb() colors through unchanged", () => {
            expect(convertColorToRgba("rgb(12, 34, 56)")).toBe("rgb(12, 34, 56)");
        });
    });

    describe("sanitizeClonedTreeForHtml2Canvas", () => {
        it("converts color(srgb ...) computed backgroundColor and boxShadow into rgba() inline styles on cloned elements", () => {
            const liveRoot = document.createElement("div");
            liveRoot.id = "calendar-grid-capture-container";
            const liveChild = document.createElement("div");
            liveChild.className = "day-cell";
            liveRoot.appendChild(liveChild);

            const clonedRoot = liveRoot.cloneNode(true) as HTMLElement;
            const clonedChild = clonedRoot.firstElementChild as HTMLElement;

            const originalGetComputedStyle = window.getComputedStyle;
            jest.spyOn(window, "getComputedStyle").mockImplementation((el: Element) => {
                if (el === liveChild) {
                    return {
                        backgroundColor: "color(srgb 1 0.5 0 / 0.42)",
                        color: "rgb(17, 24, 39)",
                        borderTopColor: "color(srgb 0.2 0.4 0.6)",
                        borderRightColor: "rgb(0, 0, 0)",
                        borderBottomColor: "rgb(0, 0, 0)",
                        borderLeftColor: "rgb(0, 0, 0)",
                        boxShadow: "inset 0 3px 0 color(srgb 0.2 0.4 0.6 / 42%)",
                        backgroundImage: "linear-gradient(90deg, color(srgb 1 0 0 / 0.5) 0%, transparent 100%)",
                    } as unknown as CSSStyleDeclaration;
                }
                return originalGetComputedStyle(el);
            });

            sanitizeClonedTreeForHtml2Canvas(liveRoot, clonedRoot);

            expect(clonedChild.style.getPropertyValue("background-color")).toBe("rgba(255, 128, 0, 0.42)");
            expect(clonedChild.style.getPropertyPriority("background-color")).toBe("important");
            expect(clonedChild.style.getPropertyValue("border-top-color")).toBe("rgb(51, 102, 153)");
            expect(clonedChild.style.getPropertyValue("box-shadow")).toBe("inset 0 3px 0 rgba(51, 102, 153, 0.42)");
            expect(clonedChild.style.getPropertyPriority("box-shadow")).toBe("important");
            expect(clonedChild.style.getPropertyValue("background-image")).toBe(
                "linear-gradient(90deg, rgba(255, 0, 0, 0.5) 0%, transparent 100%)",
            );
        });

        it("locks pixel width and height on clonedRoot and direct children with non-zero bounding rects", () => {
            const liveRoot = document.createElement("div");
            const liveChild = document.createElement("div");
            liveRoot.appendChild(liveChild);
            const clonedRoot = liveRoot.cloneNode(true) as HTMLElement;
            const clonedChild = clonedRoot.firstElementChild as HTMLElement;

            jest.spyOn(liveRoot, "getBoundingClientRect").mockReturnValue({
                width: 390,
                height: 612,
                top: 0,
                left: 0,
                bottom: 612,
                right: 390,
                x: 0,
                y: 0,
                toJSON: () => ({}),
            });
            jest.spyOn(liveChild, "getBoundingClientRect").mockReturnValue({
                width: 374,
                height: 520,
                top: 0,
                left: 0,
                bottom: 520,
                right: 374,
                x: 0,
                y: 0,
                toJSON: () => ({}),
            });

            sanitizeClonedTreeForHtml2Canvas(liveRoot, clonedRoot);

            expect(clonedRoot.style.getPropertyValue("width")).toBe("390px");
            expect(clonedRoot.style.getPropertyValue("height")).toBe("612px");
            expect(clonedChild.style.getPropertyValue("width")).toBe("374px");
            expect(clonedChild.style.getPropertyValue("height")).toBe("520px");
        });
    });
});
