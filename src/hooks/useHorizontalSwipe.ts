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
}

export interface HorizontalSwipeHandlers {
    onTouchStart: React.TouchEventHandler<HTMLElement>;
    onTouchMove: React.TouchEventHandler<HTMLElement>;
    onTouchEnd: React.TouchEventHandler<HTMLElement>;
    onTouchCancel: React.TouchEventHandler<HTMLElement>;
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
}: UseHorizontalSwipeOptions): UseHorizontalSwipeResult {
    const startPointRef = useRef<TouchPoint | null>(null);
    const lastPointRef = useRef<TouchPoint | null>(null);
    const isHorizontalDragRef = useRef(false);
    const containerWidthRef = useRef(0);
    const settlingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const snapBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

    const effectiveResistance = resistance ?? (animateTransition ? 1 : DRAG_RESISTANCE);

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

    useEffect(() => {
        return () => {
            clearSettlingTimer();
            clearSnapBackTimer();
        };
    }, [clearSettlingTimer, clearSnapBackTimer]);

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
                setSettlingDirection(null);
                commitDirection(dir);
                return;
            }

            clearSettlingTimer();
            setSettlingDirection(dir);
            settlingTimerRef.current = setTimeout(() => {
                settlingTimerRef.current = null;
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
                let maxOffset = MAX_DRAG_OFFSET;
                if (animateTransition) {
                    const measured = containerWidthRef.current || measureElementWidth(e.currentTarget);
                    if (measured > 0 && containerWidthRef.current !== measured) {
                        containerWidthRef.current = measured;
                        setContainerWidth(measured);
                    }
                    const fallbackWidth =
                        typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 400;
                    maxOffset = measured > 0 ? measured : fallbackWidth;
                }
                const resisted = Math.round(dx * effectiveResistance);
                const clamped = Math.max(-maxOffset, Math.min(maxOffset, resisted));
                setIsDragging(true);
                setDragOffset(clamped);
            }
        },
        [animateTransition, disabled, effectiveResistance],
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

    const handlers = useMemo<HorizontalSwipeHandlers>(
        () => ({
            onTouchStart,
            onTouchMove,
            onTouchEnd,
            onTouchCancel,
        }),
        [onTouchStart, onTouchMove, onTouchEnd, onTouchCancel],
    );

    const isTransitioning = settlingDirection !== null || isSnappingBack;

    return useMemo(() => {
        const result: HorizontalSwipeHandlers = {
            onTouchStart,
            onTouchMove,
            onTouchEnd,
            onTouchCancel,
        };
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
        onTouchStart,
        onTouchMove,
        onTouchEnd,
        onTouchCancel,
        dragOffset,
        isDragging,
        swipeDirection,
        swipeNonce,
        settlingDirection,
        isTransitioning,
        containerWidth,
        triggerSlide,
        handlers,
    ]);
}
