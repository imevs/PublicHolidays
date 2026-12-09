/* global require, process, window, global */
process.env.APP_EDITION = process.env.APP_EDITION || "extended";
require("@testing-library/jest-dom");

if (typeof window !== "undefined" && typeof window.PointerEvent === "undefined") {
    class MockPointerEvent extends window.MouseEvent {
        constructor(type, params = {}) {
            super(type, params);
            this.pointerId = params.pointerId ?? 0;
            this.pointerType = params.pointerType ?? "";
            this.isPrimary = params.isPrimary ?? true;
        }
    }
    window.PointerEvent = MockPointerEvent;
    global.PointerEvent = MockPointerEvent;
}
