import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type SwipeDirection = "left" | "right" | null;

export interface UseHorizontalSwipeOptions {
    onSwipeLeft?: () => void;
    onSwipeRight?: () => void;
    minDistance?: number;
    directionRatio?: number;
    disabled?: boolean;
    animateTransition?: boolean;
    resistance?: number;
    enableWheel?: boolean;
    enableMouseDrag?: boolean;
}

export interface HorizontalSwipeHandlers {
    onTouchStart: React.TouchEventHandler<HTMLElement>;
    onTouchMove: React.TouchEventHandler<HTMLElement>;
    onTouchEnd: React.TouchEventHandler<HTMLElement>;
    onTouchCancel: React.TouchEventHandler<HTMLElement>;
    onWheel?: React.WheelEventHandler<HTMLElement>;
    onPointerDown?: React.PointerEventHandler<HTMLElement>;
    onPointerMove?: React.PointerEventHandler<HTMLElement>;
    onPointerUp?: React.PointerEventHandler<HTMLElement>;
    onPointerCancel?: React.PointerEventHandler<HTMLElement>;
    onClickCapture?: React.MouseEventHandler<HTMLElement>;
}

export interface UseHorizontalSwipeResult extends HorizontalSwipeHandlers {
    dragOffset: number;
    isDragging: boolean;
    swipeDirection: SwipeDirection;
    swipeNonce: number;
    settlingDirection: SwipeDirection;
    isTransitioning: boolean;
    containerWidth: number;
    triggerSlide: (direction: "left" | "right") => void;
    handlers: HorizontalSwipeHandlers;
}

interface TouchPoint {
    x: number;
    y: number;
}

const MAX_DRAG_OFFSET = 140;
const DRAG_RESISTANCE = 0.65;
const DRAG_ACTIVATION_PX = 10;
const DRAG_DIRECTION_RATIO = 1.2;
const SETTLE_DURATION_MS = 260;
const SNAP_BACK_DURATION_MS = 220;

const WHEEL_COMMIT_THRESHOLD = 80;
const WHEEL_GESTURE_END_MS = 70;
const WHEEL_INERTIA_COOLDOWN_MS = 550;
const WHEEL_INERTIA_GAP_MS = 140;
const WHEEL_DIRECTION_RATIO = 1.3;
const WHEEL_MIN_DELTA_X = 1;

const MOUSE_DRAG_ACTIVATION_PX = 12;
const MOUSE_DRAG_DIRECTION_RATIO = 1.2;
const MOUSE_DRAG_RESISTANCE = 0.45;
const MOUSE_MAX_DRAG_OFFSET = 120;
const SUPPRESS_CLICK_MS = 300;

function prefersReducedMotion(): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function measureElementWidth(el: HTMLElement | null): number {
    if (!el) return 0;
    if (el.clientWidth > 0) return el.clientWidth;
    if (typeof el.getBoundingClientRect === "function") {
        const rectWidth = el.getBoundingClientRect().width;
        if (rectWidth > 0) return rectWidth;
    }
    return 0;
}

function isInteractiveFormTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

function isInsideHorizontalScrollContainer(
    target: EventTarget | null,
    boundary: HTMLElement | null,
): boolean {
    if (!(target instanceof Element)) return false;
    let node: Element | null = target;
    while (node && node !== boundary) {
        if (node instanceof HTMLElement && node.scrollWidth > node.clientWidth + 1) {
            const overflowX =
                typeof window !== "undefined" && typeof window.getComputedStyle === "function"
                    ? window.getComputedStyle(node).overflowX
                    : "";
            if (overflowX === "auto" || overflowX === "scroll") {
                return true;
            }
        }
        node = node.parentElement;
    }
    return false;
}

export function useHorizontalSwipe({
    onSwipeLeft,
    onSwipeRight,
    minDistance = 50,
    directionRatio = 1.5,
    disabled = false,
    animateTransition = false,
    resistance,
    enableWheel = false,
    enableMouseDrag = false,
}: UseHorizontalSwipeOptions): UseHorizontalSwipeResult {
    const startPointRef = useRef<TouchPoint | null>(null);
    const lastPointRef = useRef<TouchPoint | null>(null);
    const isHorizontalDragRef = useRef(false);
    const containerWidthRef = useRef(0);
    const settlingDirectionRef = useRef<SwipeDirection>(null);
    const settlingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const snapBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const wheelAccumRef = useRef(0);
    const wheelPeakDeltaRef = useRef(0);
    const wheelCooldownUntilRef = useRef(-Infinity);
    const wheelLastEventTsRef = useRef(-Infinity);
    const wheelEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pointerStartRef = useRef<TouchPoint | null>(null);
    const pointerLastRef = useRef<TouchPoint | null>(null);
    const pointerIdRef = useRef<number | null>(null);
    const isPointerDragRef = useRef(false);
    const suppressClickRef = useRef(false);
    const suppressClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onSwipeLeftRef = useRef(onSwipeLeft);
    const onSwipeRightRef = useRef(onSwipeRight);

    onSwipeLeftRef.current = onSwipeLeft;
    onSwipeRightRef.current = onSwipeRight;

    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [swipeDirection, setSwipeDirection] = useState<SwipeDirection>(null);
    const [swipeNonce, setSwipeNonce] = useState(0);
    const [settlingDirection, setSettlingDirection] = useState<SwipeDirection>(null);
    const [isSnappingBack, setIsSnappingBack] = useState(false);
    const [containerWidth, setContainerWidth] = useState(0);

    const computeClampedDragOffset = useCallback(
        (
            dx: number,
            target: HTMLElement,
            defaultResistance: number,
            defaultMaxOffset: number,
        ): number => {
            const activeResistance = resistance ?? (animateTransition ? 1 : defaultResistance);
            let maxOffset = defaultMaxOffset;
            if (animateTransition) {
                const measured = containerWidthRef.current || measureElementWidth(target);
                if (measured > 0 && containerWidthRef.current !== measured) {
                    containerWidthRef.current = measured;
                    setContainerWidth(measured);
                }
                const fallbackWidth =
                    typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 400;
                maxOffset = measured > 0 ? measured : fallbackWidth;
            }
            const resisted = Math.round(dx * activeResistance);
            return Math.max(-maxOffset, Math.min(maxOffset, resisted));
        },
        [animateTransition, resistance],
    );

    const clearSuppressClickTimer = useCallback(() => {
        if (suppressClickTimerRef.current !== null) {
            clearTimeout(suppressClickTimerRef.current);
            suppressClickTimerRef.current = null;
        }
    }, []);

    const scheduleSuppressClick = useCallback(() => {
        clearSuppressClickTimer();
        suppressClickRef.current = true;
        suppressClickTimerRef.current = setTimeout(() => {
            suppressClickTimerRef.current = null;
            suppressClickRef.current = false;
        }, SUPPRESS_CLICK_MS);
    }, [clearSuppressClickTimer]);

    const clearSnapBackTimer = useCallback(() => {
        if (snapBackTimerRef.current !== null) {
            clearTimeout(snapBackTimerRef.current);
            snapBackTimerRef.current = null;
        }
    }, []);

    const clearSettlingTimer = useCallback(() => {
        if (settlingTimerRef.current !== null) {
            clearTimeout(settlingTimerRef.current);
            settlingTimerRef.current = null;
        }
    }, []);

    const clearWheelEndTimer = useCallback(() => {
        if (wheelEndTimerRef.current !== null) {
            clearTimeout(wheelEndTimerRef.current);
            wheelEndTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            clearSettlingTimer();
            clearSnapBackTimer();
            clearSuppressClickTimer();
            clearWheelEndTimer();
        };
    }, [clearSettlingTimer, clearSnapBackTimer, clearSuppressClickTimer, clearWheelEndTimer]);

    const resetDrag = useCallback(() => {
        isHorizontalDragRef.current = false;
        setIsDragging(false);
        setDragOffset(0);
    }, []);

    const startSnapBack = useCallback(() => {
        clearSnapBackTimer();
        if (!animateTransition || prefersReducedMotion()) {
            setIsSnappingBack(false);
            return;
        }
        setIsSnappingBack(true);
        snapBackTimerRef.current = setTimeout(() => {
            snapBackTimerRef.current = null;
            setIsSnappingBack(false);
        }, SNAP_BACK_DURATION_MS);
    }, [animateTransition, clearSnapBackTimer]);

    const commitDirection = useCallback((dir: "left" | "right") => {
        setSwipeDirection(dir);
        setSwipeNonce((n) => n + 1);
        if (dir === "left") {
            onSwipeLeftRef.current?.();
        } else {
            onSwipeRightRef.current?.();
        }
    }, []);

    const startSettle = useCallback(
        (dir: "left" | "right") => {
            clearSnapBackTimer();
            setIsSnappingBack(false);
            isHorizontalDragRef.current = false;
            setIsDragging(false);
            setDragOffset(0);

            if (!animateTransition || prefersReducedMotion()) {
                settlingDirectionRef.current = null;
                setSettlingDirection(null);
                commitDirection(dir);
                return;
            }

            clearSettlingTimer();
            settlingDirectionRef.current = dir;
            setSettlingDirection(dir);
            settlingTimerRef.current = setTimeout(() => {
                settlingTimerRef.current = null;
                settlingDirectionRef.current = null;
                setSettlingDirection(null);
                setDragOffset(0);
                commitDirection(dir);
            }, SETTLE_DURATION_MS);
        },
        [animateTransition, clearSettlingTimer, clearSnapBackTimer, commitDirection],
    );

    const triggerSlide = useCallback(
        (direction: "left" | "right") => {
            if (disabled || settlingTimerRef.current !== null) return;
            startSettle(direction);
        },
        [disabled, startSettle],
    );

    const commitWheelGesture = useCallback(
        (totalDx: number) => {
            clearWheelEndTimer();
            wheelAccumRef.current = 0;
            wheelPeakDeltaRef.current = 0;
            wheelCooldownUntilRef.current = Date.now() + WHEEL_INERTIA_COOLDOWN_MS;
            triggerSlide(totalDx > 0 ? "left" : "right");
        },
        [clearWheelEndTimer, triggerSlide],
    );

    const onTouchStart = useCallback<React.TouchEventHandler<HTMLElement>>(
        (e) => {
            if (settlingTimerRef.current !== null) {
                return;
            }
            if (disabled || e.touches.length !== 1) {
                startPointRef.current = null;
                lastPointRef.current = null;
                resetDrag();
                return;
            }
            if (
                isInteractiveFormTarget(e.target) ||
                isInsideHorizontalScrollContainer(e.target, e.currentTarget)
            ) {
                startPointRef.current = null;
                lastPointRef.current = null;
                resetDrag();
                return;
            }
            clearSnapBackTimer();
            setIsSnappingBack(false);

            const measured = measureElementWidth(e.currentTarget);
            if (measured > 0) {
                containerWidthRef.current = measured;
                setContainerWidth(measured);
            }

            const touch = e.touches[0];
            const pt = { x: touch.clientX, y: touch.clientY };
            startPointRef.current = pt;
            lastPointRef.current = pt;
            isHorizontalDragRef.current = false;
        },
        [clearSnapBackTimer, disabled, resetDrag],
    );

    const onTouchMove = useCallback<React.TouchEventHandler<HTMLElement>>(
        (e) => {
            if (disabled || !startPointRef.current || e.touches.length !== 1) return;
            const touch = e.touches[0];
            const dx = touch.clientX - startPointRef.current.x;
            const dy = touch.clientY - startPointRef.current.y;
            lastPointRef.current = { x: touch.clientX, y: touch.clientY };

            if (!isHorizontalDragRef.current) {
                if (
                    Math.abs(dx) > DRAG_ACTIVATION_PX &&
                    Math.abs(dx) > Math.abs(dy) * DRAG_DIRECTION_RATIO
                ) {
                    isHorizontalDragRef.current = true;
                }
            }

            if (isHorizontalDragRef.current) {
                const clamped = computeClampedDragOffset(
                    dx,
                    e.currentTarget,
                    DRAG_RESISTANCE,
                    MAX_DRAG_OFFSET,
                );
                setIsDragging(true);
                setDragOffset(clamped);
            }
        },
        [computeClampedDragOffset, disabled],
    );

    const onTouchEnd = useCallback<React.TouchEventHandler<HTMLElement>>(
        (e) => {
            const start = startPointRef.current;
            const wasDragging = isHorizontalDragRef.current;
            startPointRef.current = null;
            const fallbackLast = lastPointRef.current;
            lastPointRef.current = null;

            if (disabled || !start) {
                resetDrag();
                return;
            }

            const endTouch = e.changedTouches && e.changedTouches.length > 0 ? e.changedTouches[0] : null;
            const endX = endTouch ? endTouch.clientX : fallbackLast?.x;
            const endY = endTouch ? endTouch.clientY : fallbackLast?.y;
            if (endX === undefined || endY === undefined) {
                resetDrag();
                if (wasDragging) startSnapBack();
                return;
            }

            const dx = endX - start.x;
            const dy = endY - start.y;

            if (Math.abs(dx) >= minDistance && Math.abs(dx) > Math.abs(dy) * directionRatio) {
                startSettle(dx < 0 ? "left" : "right");
            } else {
                resetDrag();
                if (wasDragging) {
                    startSnapBack();
                }
            }
        },
        [disabled, minDistance, directionRatio, resetDrag, startSettle, startSnapBack],
    );

    const onTouchCancel = useCallback<React.TouchEventHandler<HTMLElement>>(() => {
        const wasDragging = isHorizontalDragRef.current;
        startPointRef.current = null;
        lastPointRef.current = null;
        resetDrag();
        if (wasDragging) {
            startSnapBack();
        }
    }, [resetDrag, startSnapBack]);

    const onWheel = useCallback<React.WheelEventHandler<HTMLElement>>(
        (e) => {
            if (!enableWheel || disabled) {
                return;
            }
            if (
                isInteractiveFormTarget(e.target) ||
                isInsideHorizontalScrollContainer(e.target, e.currentTarget)
            ) {
                return;
            }
            const absX = Math.abs(e.deltaX);
            const absY = Math.abs(e.deltaY);
            if (absX <= absY * WHEEL_DIRECTION_RATIO || absX < WHEEL_MIN_DELTA_X) {
                return;
            }

            const now = Date.now();
            if (settlingTimerRef.current !== null || settlingDirectionRef.current !== null) {
                wheelLastEventTsRef.current = now;
                wheelCooldownUntilRef.current = now + WHEEL_INERTIA_COOLDOWN_MS;
                return;
            }

            if (now < wheelCooldownUntilRef.current) {
                if (now - wheelLastEventTsRef.current < WHEEL_INERTIA_GAP_MS) {
                    wheelLastEventTsRef.current = now;
                    wheelCooldownUntilRef.current = now + WHEEL_INERTIA_COOLDOWN_MS;
                    return;
                }
                wheelCooldownUntilRef.current = -Infinity;
            }

            if (wheelEndTimerRef.current === null) {
                wheelAccumRef.current = 0;
                wheelPeakDeltaRef.current = 0;
                const measured = measureElementWidth(e.currentTarget);
                containerWidthRef.current = measured;
                if (measured > 0) {
                    setContainerWidth(measured);
                }
            }

            clearSnapBackTimer();
            setIsSnappingBack(false);

            wheelLastEventTsRef.current = now;
            wheelPeakDeltaRef.current = Math.max(wheelPeakDeltaRef.current, absX);
            wheelAccumRef.current += e.deltaX;

            const clampedOffset = computeClampedDragOffset(
                -wheelAccumRef.current,
                e.currentTarget,
                DRAG_RESISTANCE,
                MAX_DRAG_OFFSET,
            );
            setIsDragging(true);
            setDragOffset(clampedOffset);

            const fallbackWidth =
                typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 400;
            const effectiveWidth =
                containerWidthRef.current > 0 ? containerWidthRef.current : fallbackWidth;
            const autoCommitDist = Math.max(
                WHEEL_COMMIT_THRESHOLD,
                Math.min(effectiveWidth * 0.55, 320),
            );
            const absAccum = Math.abs(wheelAccumRef.current);
            const isDeceleratingFlick =
                absAccum >= WHEEL_COMMIT_THRESHOLD &&
                wheelPeakDeltaRef.current >= 20 &&
                absX <= Math.min(12, wheelPeakDeltaRef.current * 0.35);

            if (absAccum >= autoCommitDist || isDeceleratingFlick) {
                commitWheelGesture(wheelAccumRef.current);
                return;
            }

            const shouldPreserveTimer =
                absAccum >= WHEEL_COMMIT_THRESHOLD &&
                absX < 3 &&
                wheelEndTimerRef.current !== null;

            if (!shouldPreserveTimer) {
                clearWheelEndTimer();
                wheelEndTimerRef.current = setTimeout(() => {
                    wheelEndTimerRef.current = null;
                    const totalDx = wheelAccumRef.current;
                    wheelAccumRef.current = 0;
                    wheelPeakDeltaRef.current = 0;

                    if (Math.abs(totalDx) >= WHEEL_COMMIT_THRESHOLD) {
                        commitWheelGesture(totalDx);
                    } else {
                        resetDrag();
                        startSnapBack();
                    }
                }, WHEEL_GESTURE_END_MS);
            }
        },
        [
            clearSnapBackTimer,
            clearWheelEndTimer,
            commitWheelGesture,
            computeClampedDragOffset,
            disabled,
            enableWheel,
            resetDrag,
            startSnapBack,
        ],
    );

    const releaseMousePointerCapture = useCallback(
        (target: HTMLElement, pointerId: number | null) => {
            if (
                pointerId !== null &&
                pointerId !== undefined &&
                typeof target.hasPointerCapture === "function"
            ) {
                try {
                    if (target.hasPointerCapture(pointerId)) {
                        target.releasePointerCapture(pointerId);
                    }
                } catch {
                    // Ignore synthetic events without active pointer capture
                }
            }
        },
        [],
    );

    const onPointerDown = useCallback<React.PointerEventHandler<HTMLElement>>(
        (e) => {
            if (
                !enableMouseDrag ||
                disabled ||
                settlingTimerRef.current !== null ||
                settlingDirectionRef.current !== null
            ) {
                return;
            }
            if (e.pointerType !== "mouse" || e.button !== 0) return;
            if (
                isInteractiveFormTarget(e.target) ||
                isInsideHorizontalScrollContainer(e.target, e.currentTarget)
            ) {
                pointerStartRef.current = null;
                pointerLastRef.current = null;
                pointerIdRef.current = null;
                isPointerDragRef.current = false;
                return;
            }
            clearSnapBackTimer();
            setIsSnappingBack(false);
            clearSuppressClickTimer();
            suppressClickRef.current = false;

            const measured = measureElementWidth(e.currentTarget);
            if (measured > 0) {
                containerWidthRef.current = measured;
                setContainerWidth(measured);
            }

            const pt = { x: e.clientX, y: e.clientY };
            pointerStartRef.current = pt;
            pointerLastRef.current = pt;
            pointerIdRef.current = e.pointerId ?? null;
            isPointerDragRef.current = false;
        },
        [clearSnapBackTimer, clearSuppressClickTimer, disabled, enableMouseDrag],
    );

    const onPointerMove = useCallback<React.PointerEventHandler<HTMLElement>>(
        (e) => {
            if (
                !enableMouseDrag ||
                disabled ||
                settlingTimerRef.current !== null ||
                settlingDirectionRef.current !== null ||
                e.pointerType !== "mouse" ||
                !pointerStartRef.current
            ) {
                return;
            }
            if (
                pointerIdRef.current !== null &&
                e.pointerId !== undefined &&
                e.pointerId !== pointerIdRef.current
            ) {
                return;
            }

            const dx = e.clientX - pointerStartRef.current.x;
            const dy = e.clientY - pointerStartRef.current.y;
            pointerLastRef.current = { x: e.clientX, y: e.clientY };

            if (!isPointerDragRef.current) {
                if (
                    Math.abs(dx) > MOUSE_DRAG_ACTIVATION_PX &&
                    Math.abs(dx) > Math.abs(dy) * MOUSE_DRAG_DIRECTION_RATIO
                ) {
                    isPointerDragRef.current = true;
                    if (
                        e.pointerId !== undefined &&
                        typeof e.currentTarget.setPointerCapture === "function"
                    ) {
                        try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                            // Ignore synthetic events without active pointer
                        }
                    }
                }
            }

            if (isPointerDragRef.current) {
                const clamped = computeClampedDragOffset(
                    dx,
                    e.currentTarget,
                    MOUSE_DRAG_RESISTANCE,
                    MOUSE_MAX_DRAG_OFFSET,
                );
                setIsDragging(true);
                setDragOffset(clamped);
            }
        },
        [computeClampedDragOffset, disabled, enableMouseDrag],
    );

    const onPointerUp = useCallback<React.PointerEventHandler<HTMLElement>>(
        (e) => {
            if (!enableMouseDrag || e.pointerType !== "mouse") return;
            if (
                pointerIdRef.current !== null &&
                e.pointerId !== undefined &&
                e.pointerId !== pointerIdRef.current
            ) {
                return;
            }

            const start = pointerStartRef.current;
            const fallbackLast = pointerLastRef.current;
            const wasDragging = isPointerDragRef.current;
            const activePointerId = pointerIdRef.current;

            pointerStartRef.current = null;
            pointerLastRef.current = null;
            pointerIdRef.current = null;
            isPointerDragRef.current = false;

            releaseMousePointerCapture(e.currentTarget, activePointerId);

            if (disabled || !start) {
                resetDrag();
                return;
            }

            const endX = Number.isFinite(e.clientX) ? e.clientX : fallbackLast?.x;
            const endY = Number.isFinite(e.clientY) ? e.clientY : fallbackLast?.y;
            if (endX === undefined || endY === undefined) {
                resetDrag();
                return;
            }

            const dx = endX - start.x;
            const dy = endY - start.y;

            if (wasDragging) {
                scheduleSuppressClick();
            }

            if (Math.abs(dx) >= minDistance && Math.abs(dx) > Math.abs(dy) * directionRatio) {
                startSettle(dx < 0 ? "left" : "right");
            } else {
                resetDrag();
                if (wasDragging) {
                    startSnapBack();
                }
            }
        },
        [
            directionRatio,
            disabled,
            enableMouseDrag,
            minDistance,
            releaseMousePointerCapture,
            resetDrag,
            scheduleSuppressClick,
            startSettle,
            startSnapBack,
        ],
    );

    const onPointerCancel = useCallback<React.PointerEventHandler<HTMLElement>>(
        (e) => {
            if (!enableMouseDrag || e.pointerType !== "mouse") return;
            const wasDragging = isPointerDragRef.current;
            const activePointerId = pointerIdRef.current;
            pointerStartRef.current = null;
            pointerLastRef.current = null;
            pointerIdRef.current = null;
            isPointerDragRef.current = false;
            releaseMousePointerCapture(e.currentTarget, activePointerId);
            resetDrag();
            if (wasDragging) {
                startSnapBack();
            }
        },
        [enableMouseDrag, releaseMousePointerCapture, resetDrag, startSnapBack],
    );

    const onClickCapture = useCallback<React.MouseEventHandler<HTMLElement>>(
        (e) => {
            if (!enableMouseDrag) return;
            if (suppressClickRef.current) {
                suppressClickRef.current = false;
                clearSuppressClickTimer();
                e.preventDefault();
                e.stopPropagation();
            }
        },
        [clearSuppressClickTimer, enableMouseDrag],
    );

    const handlers = useMemo<HorizontalSwipeHandlers>(() => {
        const base: HorizontalSwipeHandlers = {
            onTouchStart,
            onTouchMove,
            onTouchEnd,
            onTouchCancel,
        };
        if (enableWheel) {
            base.onWheel = onWheel;
        }
        if (enableMouseDrag) {
            base.onPointerDown = onPointerDown;
            base.onPointerMove = onPointerMove;
            base.onPointerUp = onPointerUp;
            base.onPointerCancel = onPointerCancel;
            base.onClickCapture = onClickCapture;
        }
        return base;
    }, [
        enableMouseDrag,
        enableWheel,
        onClickCapture,
        onPointerCancel,
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onTouchCancel,
        onTouchEnd,
        onTouchMove,
        onTouchStart,
        onWheel,
    ]);

    const isTransitioning = settlingDirection !== null || isSnappingBack;

    return useMemo(() => {
        const result: HorizontalSwipeHandlers = { ...handlers };
        // Keep metadata non-enumerable so `{...swipe}` spreads only DOM event handlers cleanly
        Object.defineProperties(result, {
            dragOffset: { value: dragOffset, enumerable: false, configurable: true },
            isDragging: { value: isDragging, enumerable: false, configurable: true },
            swipeDirection: { value: swipeDirection, enumerable: false, configurable: true },
            swipeNonce: { value: swipeNonce, enumerable: false, configurable: true },
            settlingDirection: { value: settlingDirection, enumerable: false, configurable: true },
            isTransitioning: { value: isTransitioning, enumerable: false, configurable: true },
            containerWidth: { value: containerWidth, enumerable: false, configurable: true },
            triggerSlide: { value: triggerSlide, enumerable: false, configurable: true },
            handlers: { value: handlers, enumerable: false, configurable: true },
        });
        return result as UseHorizontalSwipeResult;
    }, [
        handlers,
        dragOffset,
        isDragging,
        swipeDirection,
        swipeNonce,
        settlingDirection,
        isTransitioning,
        containerWidth,
        triggerSlide,
    ]);
}

export type SwipeSlideStyles = {
    readonly [key: string]: string;
};

/**
 * Alternates between A/B slide-in animation classes on each committed swipe
 * so consecutive swipes in the same direction re-trigger CSS keyframe animations.
 */
export function useSwipeSlideClass(
    swipe: Pick<UseHorizontalSwipeResult, "isDragging" | "swipeDirection" | "swipeNonce">,
    styles: SwipeSlideStyles,
): {
    slideClassName: string;
    clearSlideAnimation: () => void;
} {
    const [swipeAnim, setSwipeAnim] = useState<{
        direction: "left" | "right";
        nonce: number;
    } | null>(null);

    useEffect(() => {
        if (swipe.isDragging) {
            setSwipeAnim(null);
        }
    }, [swipe.isDragging]);

    useEffect(() => {
        if (swipe.swipeNonce > 0 && swipe.swipeDirection) {
            setSwipeAnim({
                direction: swipe.swipeDirection,
                nonce: swipe.swipeNonce,
            });
        }
    }, [swipe.swipeNonce, swipe.swipeDirection]);

    const clearSlideAnimation = useCallback(() => {
        setSwipeAnim(null);
    }, []);

    const slideClassName = swipeAnim
        ? swipeAnim.direction === "left"
            ? (swipeAnim.nonce % 2 === 1 ? styles.slideInFromRightA : styles.slideInFromRightB) ?? ""
            : (swipeAnim.nonce % 2 === 1 ? styles.slideInFromLeftA : styles.slideInFromLeftB) ?? ""
        : "";

    return { slideClassName, clearSlideAnimation };
}

export interface SwipeTrackState {
    showPrev: boolean;
    showNext: boolean;
    trackTransform: string;
    trackTransition: string;
}

/**
 * Computes carousel track transform/transition and lazy prev/next pane visibility
 * for side-by-side animated swipe transitions, keeping the dragged side mounted
 * through snap-back animations.
 */
export function useSwipeTrackState(
    swipe: Pick<UseHorizontalSwipeResult, "isDragging" | "isTransitioning" | "dragOffset" | "settlingDirection">,
): SwipeTrackState {
    const lastDragSideRef = useRef<"prev" | "next" | null>(null);

    if (swipe.settlingDirection === "right" || swipe.dragOffset > 0) {
        lastDragSideRef.current = "prev";
    } else if (swipe.settlingDirection === "left" || swipe.dragOffset < 0) {
        lastDragSideRef.current = "next";
    } else if (!swipe.isDragging && !swipe.isTransitioning) {
        lastDragSideRef.current = null;
    }

    const showAdjacent = swipe.isDragging || swipe.isTransitioning;
    const showPrev =
        showAdjacent &&
        (swipe.settlingDirection === "right" ||
            swipe.dragOffset > 0 ||
            (swipe.dragOffset === 0 && lastDragSideRef.current === "prev"));
    const showNext =
        showAdjacent &&
        (swipe.settlingDirection === "left" ||
            swipe.dragOffset < 0 ||
            (swipe.dragOffset === 0 && lastDragSideRef.current === "next"));

    const trackTransform = swipe.isDragging
        ? `translateX(${swipe.dragOffset}px)`
        : swipe.settlingDirection === "left"
            ? "translateX(-100%)"
            : swipe.settlingDirection === "right"
                ? "translateX(100%)"
                : "translateX(0)";

    const trackTransition = swipe.isDragging
        ? "none"
        : swipe.settlingDirection !== null
            ? "transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)"
            : swipe.isTransitioning
                ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)"
                : "none";

    return { showPrev, showNext, trackTransform, trackTransition };
}
