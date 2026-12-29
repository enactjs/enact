/* global ResizeObserver */
/**
 * Unstyled scrollable hook and behaviors to be customized by a theme or application.
 *
 * @module ui/useScroll
 * @exports assignPropertiesOf
 * @exports constants
 * @exports useScroll
 * @exports useScrollBase
 * @private
 */

import classNames from 'classnames';
import {forward, forwardWithPrevent} from '@enact/core/handle';
import {is} from '@enact/core/keymap';
import {platform} from '@enact/core/platform'; // scrollMode 'native'
import Registry, {RegistryEvent} from '@enact/core/internal/Registry';
import {Job} from '@enact/core/util';
import clamp from 'ramda/src/clamp';
import {useCallback, use, useEffect, useLayoutEffect, useReducer, useRef, useState, RefObject} from 'react';
import warning from 'warning';

import {ResizeContext} from '../Resizable';
import ri from '../resolution';
import Touchable from '../Touchable';

import ScrollAnimator from './ScrollAnimator';
import {cancelScrollMotion, resolveScrollMotion, startNativeScroll} from './scrollMotion';
import utilDOM from './utilDOM';
import utilEvent from './utilEvent';

import css from './useScroll.module.less';
import {
	AnimationInfo,
	CustomScrollEvent, FlickEvent,
	LegacyWheelEvent,
	MutableScrollState, OverscrollEdge, OverscrollOrientation, ReachedEdgeInfo, ResolvedScrollMotion, ScrollBounds,
	ScrollToOptions,
	StartOptions,
	UseScrollProps
} from './useScroll.types';
import {Callback} from '../types';

const
	constants = {
		animationDuration: 1000,
		minAnimationDuration: 100,
		epsilon: 1,
		flickConfig: {maxDuration: null},
		isPageDown: is('pageDown'),
		isPageUp: is('pageUp'),
		nop: () => {},
		overscrollDefaultRatio: 0.5,
		overscrollTypeNone: 0,
		overscrollTypeHold: 1,
		overscrollTypeOnce: 2,
		overscrollTypeDone: 9,
		overscrollVelocityFactor: 300, // scrollMode 'native'
		paginationPageMultiplier: 0.66,
		scrollStopWaiting: 200,
		scrollWheelPageMultiplierForMaxPixel: 0.2 // The ratio of the maximum distance scrolled by wheel to the size of the viewport.
	},
	{
		animationDuration,
		minAnimationDuration,
		epsilon,
		flickConfig,
		isPageDown,
		isPageUp,
		overscrollDefaultRatio,
		overscrollTypeDone,
		overscrollTypeHold,
		overscrollTypeNone,
		overscrollTypeOnce,
		overscrollVelocityFactor,
		paginationPageMultiplier,
		scrollStopWaiting,
		scrollWheelPageMultiplierForMaxPixel
	} = constants;

const TouchableDiv = Touchable(({ref, ...rest}: {ref: RefObject<HTMLDivElement>}) => (<div {...rest} ref={ref} />));

const useForceUpdate = () => (useReducer(x => x + 1, 0));

/*
 * Rounds the target positions based on scroll direction, if Chrome version is > 120
 * Chrome 121+ introduced a new way to calculate target pixel position, based on the subunit value of target position
 *
 * @function
 * @param {Object} currentPosition		current scroll position
 * @param {Number} targetX				target X axis position
 * @param {Number} targetY				target Y axis position
 *
 * @returns {Object}
 * @memberof ui/useScroll
 * @private
 */
function roundTarget (currentPosition: CustomScrollEvent, targetX: number, targetY: number) {
	let roundedTargetX, roundedTargetY;

	if (currentPosition?.scrollPos && platform.chrome && platform.chrome > 120) {
		roundedTargetX = currentPosition?.scrollPos?.left < targetX ? Math.ceil(targetX) : Math.floor(targetX);
		roundedTargetY = currentPosition?.scrollPos?.top < targetY ? Math.ceil(targetY) : Math.floor(targetY);
	} else {
		roundedTargetX = targetX;
		roundedTargetY = targetY;
	}

	return {roundedTargetX, roundedTargetY};
}

/**
 * A custom hook that passes scrollable behavior information as its render prop.
 *
 * @class
 * @memberof ui/useScroll
 * @ui
 * @private
 */
const useScrollBase = (props: UseScrollProps) => {
	const
		{
			childProps,
			children,
			className,
			clientSize,
			assignProperties,
			dataSize,
			direction,
			getScrollMotion,
			horizontalScrollbar,
			horizontalScrollbarHandle,
			itemRenderer,
			noScrollByDrag,
			noScrollByWheel,
			overhang,
			overscrollEffectOn,
			pageScroll,
			role,
			rtl,
			scrollContainerRef,
			scrollContentHandle,
			scrollContentRef,
			scrollMode,
			setScrollContainerHandle,
			snapToCenter,
			spacing,
			spotlightContainerDisabled,
			verticalScrollbar,
			verticalScrollbarHandle,
			wrap,
			...rest
		} = props,
		scrollClasses = classNames(css.scroll, className);

	// The following props are the one having the same naming function in this scope.
	// So it is better to use props[propName]
	// instead of extracting it from the `props` and renaming it
	delete rest.addEventListeners;
	delete rest.applyOverscrollEffect;
	delete rest.cbScrollTo;
	delete rest.clearOverscrollEffect;
	delete rest.getScrollMotion;
	delete rest.handleResizeWindow;
	delete rest.itemSize;
	delete rest.itemSizes;
	delete rest.onFlick;
	delete rest.onKeyDown;
	delete rest.onMouseDown;
	delete rest.onScroll;
	delete rest.onScrollStart;
	delete rest.onScrollStop;
	delete rest.onWheel;
	delete rest.preventScroll; // scrollMode 'native'
	delete rest.removeEventListeners;
	delete rest.scrollStopOnScroll; // scrollMode 'native'
	delete rest.scrollTo;
	delete rest.start; // scrollMode 'native'
	delete rest.stop; // scrollMode 'translate'

	// Mutable value and Hooks

	const [, forceUpdate] = useForceUpdate();

	const context = use(ResizeContext);

	const [isHorizontalScrollbarVisible, setIsHorizontalScrollbarVisible] = useState(horizontalScrollbar === 'visible');
	const [isVerticalScrollbarVisible, setIsVerticalScrollbarVisible] = useState(verticalScrollbar === 'visible');
	const [riRatio, setRiRatio] = useState(ri.scale(1));
	const [originalItemSize, setOriginalItemSize] = useState(props.itemSize);
	const [itemSize, setItemSize] = useState(props.itemSize);
	const scaledItemSizesRef = useRef<number[] | null>(null);
	const scaledItemSizesSourceRef = useRef(props.itemSizes);

	if (scaledItemSizesSourceRef.current !== props.itemSizes) {
		scaledItemSizesRef.current = null;
		scaledItemSizesSourceRef.current = props.itemSizes;
	}

	const mutableRef = useRef<MutableScrollState>({
		overscrollEnabled: !!(props.applyOverscrollEffect),

		// Enable the early bail out of repeated scrolling to the same position
		animationInfo: null,
		scrollEndGraceTimer: null,

		resizeRegistry: null,

		// constants
		pixelPerLine: 39,
		scrollWheelMultiplierForDeltaPixel: 1.5, // The ratio of wheel 'delta' units to pixels scrolled.

		// status
		deferScrollTo: true,
		isScrollAnimationTargetAccumulated: false,
		rtl,

		// overscroll
		lastInputType: null,
		overscrollStatus: {
			horizontal: {
				before: {type: overscrollTypeNone, ratio: 0},
				after: {type: overscrollTypeNone, ratio: 0}
			},
			vertical: {
				before: {type: overscrollTypeNone, ratio: 0},
				after: {type: overscrollTypeNone, ratio: 0}
			}
		},

		// bounds info
		bounds: {
			clientWidth: 0,
			clientHeight: 0,
			scrollWidth: 0,
			scrollHeight: 0,
			maxTop: 0,
			maxLeft: 0
		},

		// wheel/drag/flick info
		wheelDirection: 0,
		isDragging: false,
		isTouching: false, // scrollMode 'native'

		// scroll info
		scrolling: false,
		scrollLeft: 0,
		scrollTop: 0,
		scrollToInfo: null,

		// scroll animator
		animator: null,

		// scroll status observer
		observerOnScroll: [],

		// non-declared-variable.
		accumulatedTargetX: 0,
		accumulatedTargetY: 0,
		flickTarget: null,
		dragStartX: 0,
		dragStartY: 0,
		scrollStopJob: null,

		prevState: {isHorizontalScrollbarVisible, isVerticalScrollbarVisible}
	});

	/* istanbul ignore next */
	const themeScrollContainerHandle = useRef({
		get animator () {
			return mutableRef.current.animator;
		},
		get bounds () {
			return mutableRef.current.bounds;
		},
		get isDragging () {
			return mutableRef.current.isDragging;
		},
		set isDragging (val) {
			mutableRef.current.isDragging = val;
		},
		get isScrollAnimationTargetAccumulated () {
			return mutableRef.current.isScrollAnimationTargetAccumulated;
		},
		set isScrollAnimationTargetAccumulated (val) {
			mutableRef.current.isScrollAnimationTargetAccumulated = val;
		},
		get lastInputType () {
			return mutableRef.current.lastInputType;
		},
		set lastInputType (val) {
			mutableRef.current.lastInputType = val;
		},
		get rtl () {
			return mutableRef.current.rtl;
		},
		get scrollBounds () {
			return getScrollBounds();
		},
		get scrollHeight () {
			return mutableRef.current.bounds.scrollHeight;
		},
		get scrolling () {
			return mutableRef.current.scrolling;
		},
		get scrollLeft () {
			return mutableRef.current.scrollLeft;
		},
		get scrollToInfo () {
			return mutableRef.current.scrollToInfo;
		},
		get scrollTop () {
			return mutableRef.current.scrollTop;
		},
		get wheelDirection () {
			return mutableRef.current.wheelDirection;
		},
		set wheelDirection (val) {
			mutableRef.current.wheelDirection = val;
		}
	});

	if ((originalItemSize || originalItemSize === 0 || props.itemSize || props.itemSize === 0) && (originalItemSize !== props.itemSize)) {
		setOriginalItemSize(props.itemSize);
		if (typeof props.itemSize === 'object' && typeof itemSize === 'object') {
			if ((ri.scale(1) / riRatio !== props.itemSize.minWidth / itemSize.minWidth) || (ri.scale(1) / riRatio !== props.itemSize.minHeight / itemSize.minHeight)) {
				setItemSize(props.itemSize);
			}
		} else if (typeof props.itemSize === 'number' && typeof itemSize === 'number') {
			if (ri.scale(1) / riRatio !== props.itemSize / itemSize) {
				setItemSize(props.itemSize);
			}
		}
	}

	if (mutableRef.current.animator == null) {
		mutableRef.current.animator = new ScrollAnimator();
	}

	if (mutableRef.current.rtl !== rtl) {
		mutableRef.current.rtl = rtl;
	}

	useLayoutEffect(() => {
		/* istanbul ignore next */
		if (setScrollContainerHandle) {
			Object.assign(themeScrollContainerHandle.current, {
				applyOverscrollEffect,
				calculateDistanceByWheel,
				canScrollHorizontally,
				canScrollVertically,
				checkAndApplyOverscrollEffect,
				getScrollBounds,
				scrollTo,
				scrollToAccumulatedTarget,
				setOverscrollStatus,
				showScrollbarTrack,
				start,
				startHidingScrollbarTrack,
				stop
			});
			setScrollContainerHandle(themeScrollContainerHandle.current);
		}
	});

	useLayoutEffect(() => {
		if (props.cbScrollTo) {
			props.cbScrollTo(scrollTo);
		}
	}, []); // eslint-disable-line react-hooks/exhaustive-deps

	useLayoutEffect(() => {
		const containerRef = scrollContainerRef?.current;
		if (!containerRef) {
			return;
		}
		if (typeof ResizeObserver === 'function') {
			let resizeObserver: ResizeObserver | null = new ResizeObserver(() => {
				if (scrollContentHandle?.current && scrollContentHandle.current.syncClientSize) {
					scrollContentHandle.current.syncClientSize();
				}
			});

			resizeObserver.observe(containerRef);

			return () => {
				if (resizeObserver) {
					resizeObserver.disconnect();
					resizeObserver = null;
				}
			};
		}
	}, []); // eslint-disable-line react-hooks/exhaustive-deps

	useLayoutEffect(() => {
		mutableRef.current.resizeRegistry.parent = context;

		// componentWillUnmount
		return () => {
			const state = mutableRef.current; // eslint-disable-line react-hooks/exhaustive-deps
			const {animator, resizeRegistry, scrolling, scrollStopJob} = state;

			cancelScrollMotion(state);
			resizeRegistry.parent = null;

			// Before call cancelAnimationFrame, you must send scrollStop Event.
			if (scrolling) {
				forwardScrollEvent('onScrollStop', getReachedEdgeInfo());
			}

			scrollStopJob?.stop();

			// scrollMode 'translate' [
			if (animator.isAnimating()) {
				animator.stop();
			}
			// scrollMode 'translate' ]
		};

	}, []); // eslint-disable-line react-hooks/exhaustive-deps

	useEffect(() => {
		addEventListeners();
		return () => {
			removeEventListeners();
		};
	});

	// scrollMode 'translate' [[
	// TODO: consider replacing forceUpdate() by storing bounds in state rather than a non-
	// state member.
	const enqueueForceUpdate = useCallback(() => {
		scrollContentHandle?.current.calculateMetrics(scrollContentHandle.current.props);
		forceUpdate();
	}, [forceUpdate, scrollContentHandle]);
	// scrollMode 'translate' ]]

	const scrollContentProps = props.itemRenderer ? // If the child component is a VirtualList
		{
			childProps,
			clientSize,
			dataSize,
			itemRenderer,
			itemSize,
			itemSizes: scaledItemSizesRef.current ?? props.itemSizes,
			overhang,
			pageScroll,
			spacing,
			wrap
		} :
		{children};

	function handleResizeWindow () {
		const propsHandleResizeWindow = props.handleResizeWindow;

		if (ri.scale(1) !== riRatio) {
			if (scrollContentProps.itemSize) {
				const ratio = ri.scale(1) / riRatio;
				if (typeof scrollContentProps.itemSize === 'object' && scrollContentProps.itemSize.minWidth && scrollContentProps.itemSize.minHeight) {
					scrollContentProps.itemSize = {
						...scrollContentProps.itemSize,
						minWidth: scrollContentProps.itemSize.minWidth * ratio,
						minHeight: scrollContentProps.itemSize.minHeight * ratio
					};
				} else {
					if (typeof scrollContentProps.itemSize === 'number') {
						scrollContentProps.itemSize *= ratio;
					}
					if (scrollContentProps.itemSizes && Array.isArray(scrollContentProps.itemSizes)) {
						scaledItemSizesRef.current = scrollContentProps.itemSizes.map((s: number) => s * ratio);
					}
				}
				setItemSize(scrollContentProps.itemSize);
			}
			setRiRatio(ri.scale(1));
		}

		// `handleSize` in `ui/resolution.ResolutionDecorator` should be executed first.
		setTimeout(() => {
			const handleResizeResult = propsHandleResizeWindow?.();

			if (handleResizeResult) {
				if (scrollMode === 'translate') {
					scrollTo({position: {x: 0, y: 0}, animate: false});
				} else {
					scrollContentHandle?.current.scrollToPosition(0, 0, 'instant');
				}
			}
			enqueueForceUpdate();
		});
	}

	// scrollMode 'translate' [[
	const handleResize = useCallback((ev: RegistryEvent) => {
		if (ev.action === 'invalidateBounds') {
			enqueueForceUpdate();
		}
	}, [enqueueForceUpdate]);
	// scrollMode 'translate' ]]

	if (mutableRef.current.resizeRegistry == null) {
		mutableRef.current.resizeRegistry = Registry.create(handleResize);
	}

	useLayoutEffect(() => {
		const ref = mutableRef.current;

		if (scrollMode === 'translate') {
			ref.scrollStopJob = new Job(doScrollStop, scrollStopWaiting);
		} else {
			ref.scrollStopJob = new Job(scrollStopOnScroll, scrollStopWaiting);
		}

		return () => {
			if (ref.scrolling) {
				ref.scrollStopJob?.run();
			}
			ref.scrollStopJob?.stop();
		};
	}, [direction, isHorizontalScrollbarVisible, isVerticalScrollbarVisible, rtl, scrollMode, spotlightContainerDisabled]); // eslint-disable-line react-hooks/exhaustive-deps

	useLayoutEffect(() => {
		const
			{hasDataSizeChanged} = scrollContentHandle?.current || {},
			{prevState, resizeRegistry, scrollToInfo} = mutableRef.current;

		// Need to sync calculated client size if it is different from the real size
		if (scrollContentHandle?.current.syncClientSize) {
			// If we actually synced, we need to reset scroll position.
			if (scrollContentHandle.current.syncClientSize()) {
				setScrollLeft(0);
				setScrollTop(0);
			}
		}

		clampScrollPosition(); // scrollMode 'translate'

		if (
			hasDataSizeChanged === false &&
			(isHorizontalScrollbarVisible && !prevState.isHorizontalScrollbarVisible || isVerticalScrollbarVisible && !prevState.isVerticalScrollbarVisible)
		) {
			mutableRef.current.deferScrollTo = false;
			updateScrollbarTrackSize();
		} else {
			updateScrollbars();
		}

		if (scrollToInfo !== null) {
			if (!mutableRef.current.deferScrollTo) {
				scrollTo(scrollToInfo);
			}
		}

		// publish container resize changes
		const horizontal = isHorizontalScrollbarVisible !== prevState.isHorizontalScrollbarVisible;
		const vertical = isVerticalScrollbarVisible !== prevState.isVerticalScrollbarVisible;
		if (horizontal || vertical) {
			resizeRegistry.notify({});
		}
	});

	// scrollMode 'translate' [[
	function clampScrollPosition () {
		const bounds = getScrollBounds();

		if (mutableRef.current.scrollTop > bounds.maxTop) {
			mutableRef.current.scrollTop = bounds.maxTop;
		}

		if (mutableRef.current.scrollLeft > bounds.maxLeft) {
			mutableRef.current.scrollLeft = bounds.maxLeft;
		}
	}
	// scrollMode 'translate' ]]

	// drag/flick event handlers

	function getRtlX (x: number) {
		return (rtl ? -x : x);
	}

	function onMouseDown (ev: MouseEvent) {
		if (snapToCenter) {
			ev.preventDefault();
		}

		if (forwardWithPrevent('onMouseDown', ev, props) && !snapToCenter) {
			stop();
		}
	}

	// scrollMode 'native' [[
	function onTouchStart () {
		mutableRef.current.isTouching = true;
	}
	// scrollMode 'native' ]]

	function onDragStart (ev: PointerEvent) {
		if (scrollMode === 'translate' ) {
			if (ev.type === 'dragstart') return;

			forward('onDragStart', ev, props);
			stop();
			mutableRef.current.isDragging = true;
			mutableRef.current.dragStartX = mutableRef.current.scrollLeft + getRtlX(ev.x);
			mutableRef.current.dragStartY = mutableRef.current.scrollTop + ev.y;
		} else {
			if (!mutableRef.current.isTouching) {
				stop();
				mutableRef.current.isDragging = true;
			}

			// these values are used also for touch inputs
			mutableRef.current.dragStartX = mutableRef.current.scrollLeft + getRtlX(ev.x);
			mutableRef.current.dragStartY = mutableRef.current.scrollTop + ev.y;
		}
	}

	function onDrag (ev: PointerEvent) {
		if (scrollMode === 'translate') {
			if (ev.type === 'drag') {
				return;
			}

			mutableRef.current.lastInputType = 'drag';

			forward('onDrag', ev, props);
			start({
				targetX: (direction === 'vertical') ? 0 : mutableRef.current.dragStartX - getRtlX(ev.x), // 'horizontal' or 'both'
				targetY: (direction === 'horizontal') ? 0 : mutableRef.current.dragStartY - ev.y, // 'vertical' or 'both'
				animate: false,
				overscrollEffect: overscrollEffectOn && overscrollEffectOn.drag
			});
		} else {
			const
				targetX = (direction === 'vertical') ? 0 : mutableRef.current.dragStartX - getRtlX(ev.x), // 'horizontal' or 'both'
				targetY = (direction === 'horizontal') ? 0 : mutableRef.current.dragStartY - ev.y; // 'vertical' or 'both'

			mutableRef.current.lastInputType = 'drag';

			if (!mutableRef.current.isTouching) {
				start({targetX, targetY, animate: false, overscrollEffect: overscrollEffectOn && overscrollEffectOn.drag});
			} else if (mutableRef.current.overscrollEnabled && overscrollEffectOn && overscrollEffectOn.drag) {
				checkAndApplyOverscrollEffectOnDrag(targetX, targetY, overscrollTypeHold);
			}
		}
	}

	function onDragEnd (ev: DragEvent) {
		if (scrollMode === 'translate') {
			if (ev.type === 'dragend') {
				return;
			}

			mutableRef.current.isDragging = false;

			forward('onDragEnd', ev, props);
			if (mutableRef.current.flickTarget) {
				const {targetX, targetY, duration} = mutableRef.current.flickTarget;

				mutableRef.current.lastInputType = 'drag';

				mutableRef.current.isScrollAnimationTargetAccumulated = false;
				start({targetX, targetY, duration, overscrollEffect: overscrollEffectOn && overscrollEffectOn.drag});
			} else {
				stop();
			}

			if (mutableRef.current.overscrollEnabled) { // not check overscrollEffectOn && overscrollEffectOn.drag for safety
				clearAllOverscrollEffects();
			}

			mutableRef.current.flickTarget = null;
		} else {
			mutableRef.current.isDragging = false;

			mutableRef.current.lastInputType = 'drag';

			if (mutableRef.current.flickTarget) {
				const {targetX, targetY} = mutableRef.current.flickTarget;

				if (!mutableRef.current.isTouching) {
					mutableRef.current.isScrollAnimationTargetAccumulated = false;
					start({targetX, targetY, overscrollEffect: overscrollEffectOn && overscrollEffectOn.drag});
				} else if (mutableRef.current.overscrollEnabled && overscrollEffectOn && overscrollEffectOn.drag) {
					checkAndApplyOverscrollEffectOnDrag(targetX, targetY, overscrollTypeOnce);
				}
			} else if (!mutableRef.current.isTouching) {
				stop();
			}

			if (mutableRef.current.overscrollEnabled) { // not check overscrollEffectOn && overscrollEffectOn.drag for safety
				clearAllOverscrollEffects();
			}

			mutableRef.current.isTouching = false;
			mutableRef.current.flickTarget = null;
		}
	}

	function onFlick (ev: FlickEvent) {
		const isVerticalFlick = ev.direction === 'vertical';

		if (scrollMode === 'translate' || !mutableRef.current.isTouching) { // except touch input in 'native' mode
			mutableRef.current.flickTarget = mutableRef.current.animator.simulate(
				mutableRef.current.scrollLeft,
				mutableRef.current.scrollTop,
				(direction !== 'vertical' && !isVerticalFlick) ? getRtlX(-ev.velocityX) : 0,
				(direction !== 'horizontal' && isVerticalFlick) ? -ev.velocityY : 0
			);
		} else if (mutableRef.current.overscrollEnabled && overscrollEffectOn && overscrollEffectOn.drag) { // overscroll is required on touch input in 'native' mode
			mutableRef.current.flickTarget = {
				targetX: mutableRef.current.scrollLeft + (!isVerticalFlick ? getRtlX(-ev.velocityX) : 0) * overscrollVelocityFactor, // 'horizontal' or 'both'
				targetY: mutableRef.current.scrollTop + (isVerticalFlick ? -ev.velocityY : 0) * overscrollVelocityFactor // 'vertical' or 'both'
			};
		}

		if (props.onFlick) {
			forward('onFlick', ev, props);
		}
	}

	function calculateDistanceByWheel (deltaMode: WheelEvent['deltaMode'], delta: number, maxPixel: number) {
		if (deltaMode === 0) {
			delta = clamp(-maxPixel, maxPixel, ri.scale(delta * mutableRef.current.scrollWheelMultiplierForDeltaPixel));
		} else if (deltaMode === 1) { // line; firefox
			delta = clamp(-maxPixel, maxPixel, ri.scale(delta * mutableRef.current.pixelPerLine * mutableRef.current.scrollWheelMultiplierForDeltaPixel));
		} else if (deltaMode === 2) { // page
			delta = delta < 0 ? -maxPixel : maxPixel;
		}

		return delta;
	}

	/*
	 * wheel event handler;
	 * - for horizontal scroll, supports wheel action on any children nodes since web engine cannot support this
	 * - for vertical scroll, supports wheel action on scrollbars only
	 */
	function onWheel (ev: LegacyWheelEvent) {
		if (mutableRef.current.isDragging) {
			ev.preventDefault();
			ev.stopPropagation();
		} else {
			const
				bounds = getScrollBounds(),
				canScrollH = canScrollHorizontally(bounds),
				canScrollV = canScrollVertically(bounds),
				eventDeltaMode = ev.deltaMode,
				eventDelta = ev.wheelDeltaY ? -ev.wheelDeltaY : ev.deltaY;
			let delta = 0;

			mutableRef.current.lastInputType = 'wheel';

			if (noScrollByWheel) {
				if (scrollMode === 'native' && canScrollV) {
					ev.preventDefault();
				}

				return;
			}

			if (snapToCenter) {
				if (scrollMode === 'native' && (canScrollV || canScrollH)) {
					ev.preventDefault();
					forward('onWheel', ev, props);
					return;
				}
			}

			if (scrollMode === 'translate') {
				if (canScrollV) {
					delta = calculateDistanceByWheel(eventDeltaMode, eventDelta, bounds.clientHeight * scrollWheelPageMultiplierForMaxPixel);
				} else if (canScrollH) {
					delta = calculateDistanceByWheel(eventDeltaMode, eventDelta, bounds.clientWidth * scrollWheelPageMultiplierForMaxPixel);
				}

				const dir = Math.sign(delta);

				if (dir !== mutableRef.current.wheelDirection) {
					mutableRef.current.isScrollAnimationTargetAccumulated = false;
					mutableRef.current.wheelDirection = dir;
				}

				forward('onWheel', {delta, horizontalScrollbarHandle, verticalScrollbarHandle}, props);

				if (delta !== 0) {
					scrollToAccumulatedTarget(delta, canScrollV, (overscrollEffectOn && overscrollEffectOn.wheel) || false);
					ev.preventDefault();
					ev.stopPropagation();
				}
			} else { // scrollMode 'native'
				const overscrollEffectRequired = mutableRef.current.overscrollEnabled && overscrollEffectOn && overscrollEffectOn.wheel;
				let needToHideScrollbarTrack = false;

				if (props.onWheel) {
					forward('onWheel', ev, props);
					return;
				}

				showScrollbarTrack(bounds);

				// FIXME This routine is a temporary support for horizontal wheel scroll.
				// FIXME If web engine supports horizontal wheel, this routine should be refined or removed.
				if (canScrollV) { // This routine handles wheel events on scrollbars for vertical scroll.
					if (eventDelta < 0 && mutableRef.current.scrollTop > 0 || eventDelta > 0 && mutableRef.current.scrollTop < bounds.maxTop) {
						// Not to check if ev.target is a descendant of a wrapped component which may have a lot of nodes in it.
						if (
							horizontalScrollbarHandle?.current && horizontalScrollbarHandle.current.getContainerRef && utilDOM.containsDangerously(horizontalScrollbarHandle.current.getContainerRef(), ev.target as HTMLElement) ||
							verticalScrollbarHandle?.current && verticalScrollbarHandle.current.getContainerRef && utilDOM.containsDangerously(verticalScrollbarHandle.current.getContainerRef(), ev.target as HTMLElement)
						) {
							delta = calculateDistanceByWheel(eventDeltaMode, eventDelta, bounds.clientHeight * scrollWheelPageMultiplierForMaxPixel);
							needToHideScrollbarTrack = !delta;

							ev.preventDefault();
						} else if (overscrollEffectRequired) {
							checkAndApplyOverscrollEffect('vertical', eventDelta > 0 ? 'after' : 'before', overscrollTypeOnce);
						}

						ev.stopPropagation();
					} else {
						if (overscrollEffectRequired && (eventDelta < 0 && mutableRef.current.scrollTop <= 0 || eventDelta > 0 && mutableRef.current.scrollTop >= bounds.maxTop)) {
							applyOverscrollEffect('vertical', eventDelta > 0 ? 'after' : 'before', overscrollTypeOnce);
						}

						needToHideScrollbarTrack = true;
					}
				} else if (canScrollH) { // this routine handles wheel events on any children for horizontal scroll.
					if (eventDelta < 0 && mutableRef.current.scrollLeft > 0 || eventDelta > 0 && mutableRef.current.scrollLeft < bounds.maxLeft) {
						delta = calculateDistanceByWheel(eventDeltaMode, eventDelta, bounds.clientWidth * scrollWheelPageMultiplierForMaxPixel);
						needToHideScrollbarTrack = !delta;

						ev.preventDefault();
						ev.stopPropagation();
					} else {
						if (overscrollEffectRequired && (eventDelta < 0 && mutableRef.current.scrollLeft <= 0 || eventDelta > 0 && mutableRef.current.scrollLeft >= bounds.maxLeft)) {
							applyOverscrollEffect('horizontal', eventDelta > 0 ? 'after' : 'before', overscrollTypeOnce);
						}

						needToHideScrollbarTrack = true;
					}
				}

				if (delta !== 0) {
					const dir = Math.sign(delta);

					// Not to accumulate scroll position if wheel direction is different from hold direction
					if (dir !== mutableRef.current.wheelDirection) {
						mutableRef.current.isScrollAnimationTargetAccumulated = false;
						mutableRef.current.wheelDirection = dir;
					}

					scrollToAccumulatedTarget(delta, canScrollV, (overscrollEffectOn && overscrollEffectOn.wheel) || false);
				}

				if (needToHideScrollbarTrack) {
					startHidingScrollbarTrack();
				}
			}
		}
	}

	// scrollMode 'translate' [[
	function scrollByPage (keyCode: number) {
		const
			bounds = getScrollBounds(),
			canScrollV = canScrollVertically(bounds),
			pageDistance = (isPageUp(keyCode) ? -1 : 1) * (canScrollV ? bounds.clientHeight : bounds.clientWidth) * paginationPageMultiplier;

		mutableRef.current.lastInputType = 'pageKey';

		scrollToAccumulatedTarget(pageDistance, canScrollV, overscrollEffectOn && overscrollEffectOn.pageKey || false);
	}
	// scrollMode 'translate' ]]

	// scrollMode 'native' [[
	/**
	 * Updates scroll position from a scroll event.
	 * Handles RTL adjustment and position updates.
	 *
	 * @param {Event} ev - Scroll event
	 * @private
	 */
	function updateScrollPosition (ev: Event) {
		const target = ev.target as HTMLElement | null;
		if (!target) return;

		let {scrollLeft, scrollTop} = target;

		const
			bounds = getScrollBounds(),
			canScrollH = canScrollHorizontally(bounds);

		if (rtl && canScrollH) {
			scrollLeft = (platform.chrome && platform.chrome < 85) ? bounds.maxLeft - scrollLeft : -scrollLeft;
		}

		if (scrollLeft !== mutableRef.current.scrollLeft) {
			setScrollLeft(scrollLeft);
		}
		if (scrollTop !== mutableRef.current.scrollTop) {
			setScrollTop(scrollTop);
		}

		if (scrollContentHandle?.current.didScroll) {
			scrollContentHandle.current.didScroll(mutableRef.current.scrollLeft, mutableRef.current.scrollTop);
		}
	}

	function onScroll (ev: Event) {
		// Track if we had a grace timer active before clearing it
		const hadGraceTimer = !!mutableRef.current.scrollEndGraceTimer;

		if (mutableRef.current.scrollEndGraceTimer) {
			clearTimeout(mutableRef.current.scrollEndGraceTimer);
			mutableRef.current.scrollEndGraceTimer = null;
		}

		if (!mutableRef.current.scrolling) {
			scrollStartOnScroll();
		}

		updateScrollPosition(ev);

		if (mutableRef.current.lastInputType === 'wheel' && !mutableRef.current.isScrollAnimationTargetAccumulated) {
			mutableRef.current.isScrollAnimationTargetAccumulated = true;
		}

		forwardScrollEvent('onScroll');

		if (!hadGraceTimer) {
			mutableRef.current.scrollStopJob?.start();
		}
	}

	/*
	 * Handler for scrollend event
	 */
	function onScrollEnd (ev: Event) {
		if (!mutableRef.current.scrolling || mutableRef.current.keyPressed || mutableRef.current.motionAnimating || scrollContentHandle?.current?.scrolling) {
			return;
		}

		updateScrollPosition(ev);

		// Stop the fallback timer since the native scrollend has fired
		mutableRef.current.scrollStopJob?.stop();

		// stop for non-accumulating scrolls (mouse/touch)
		if (!mutableRef.current.isScrollAnimationTargetAccumulated && !mutableRef.current.keyScroll) {
			scrollStopOnScroll();
			return;
		}

		// This prevents spamming onScrollStop during smooth scroll continuation
		if (mutableRef.current.scrollEndGraceTimer) {
			clearTimeout(mutableRef.current.scrollEndGraceTimer);
		}

		mutableRef.current.scrollEndGraceTimer = setTimeout(() => {
			mutableRef.current.scrollEndGraceTimer = null;
			mutableRef.current.keyScroll = false;
			scrollStopOnScroll();
		}, 100);
	}
	// scrollMode 'native' ]]

	function onKeyDown (ev: KeyboardEvent) {
		mutableRef.current.keyPressed = ev.repeat;

		if (scrollMode === 'translate') {
			if (props.onKeyDown) {
				forward('onKeyDown', ev, props);
			} else if ((isPageUp(ev.keyCode) || isPageDown(ev.keyCode))) {
				scrollByPage(ev.keyCode);
			}
		} else {
			props.preventScroll?.(ev);
			mutableRef.current.repeat = ev.repeat;

			const isArrowKey = mutableRef.current.lastInputType === 'arrowKey';
			const isPageKey = mutableRef.current.lastInputType === 'pageKey';

			if (ev.repeat && (isArrowKey || isPageKey)) return;
			forward('onKeyDown', ev, props);
		}
	}

	function onKeyUp (ev: Event) {
		mutableRef.current.keyPressed = false;
		mutableRef.current.keyScroll = true;
		forward('onKeyUp', ev, props);
	}

	function scrollToAccumulatedTarget (delta: number, vertical: boolean, overscrollEffect: boolean) {
		if (!mutableRef.current.isScrollAnimationTargetAccumulated) {
			mutableRef.current.accumulatedTargetX = mutableRef.current.scrollLeft;
			mutableRef.current.accumulatedTargetY = mutableRef.current.scrollTop;
			mutableRef.current.isScrollAnimationTargetAccumulated = true;
		}

		if (vertical) {
			mutableRef.current.accumulatedTargetY += delta;
		} else {
			mutableRef.current.accumulatedTargetX += delta;
		}

		start({targetX: mutableRef.current.accumulatedTargetX, targetY: mutableRef.current.accumulatedTargetY, overscrollEffect});
	}

	// overscroll effect

	function getEdgeFromPosition (position: number, maxPosition: number) {
		if (position <= 0) {
			return 'before';
		} else if (position >= maxPosition - epsilon) {
			return 'after';
		} else {
			return null;
		}
	}

	function setOverscrollStatus (orientation: OverscrollOrientation, edge: OverscrollEdge, overscrollEffectType: number, ratio: number) {
		const status = mutableRef.current.overscrollStatus[orientation][edge];
		status.type = overscrollEffectType;
		status.ratio = ratio;
	}

	function getOverscrollStatus (orientation: OverscrollOrientation, edge: OverscrollEdge) {
		return (mutableRef.current.overscrollStatus[orientation][edge]);
	}

	function calculateOverscrollRatio (orientation: OverscrollOrientation, position: number) {
		const
			bounds = getScrollBounds(),
			isVertical = (orientation === 'vertical'),
			baseSize = isVertical ? bounds.clientHeight : bounds.clientWidth,
			maxPos = bounds[isVertical ? 'maxTop' : 'maxLeft'];
		let overDistance;

		if (position < 0) {
			overDistance = -position;
		} else if (position > maxPos) {
			overDistance = position - maxPos;
		} else {
			return 0;
		}

		return Math.min(1, 2 * overDistance / baseSize);
	}

	function applyOverscrollEffect (orientation: OverscrollOrientation, edge: OverscrollEdge, overscrollEffectType: number, ratio = overscrollDefaultRatio) {
		props.applyOverscrollEffect?.(orientation, edge, overscrollEffectType, ratio);
		setOverscrollStatus(orientation, edge, overscrollEffectType === overscrollTypeOnce ? overscrollTypeDone : overscrollEffectType, ratio);
	}

	function checkAndApplyOverscrollEffect (orientation: OverscrollOrientation, edge: OverscrollEdge, overscrollEffectType: number, ratio = overscrollDefaultRatio) {
		const
			isVertical = (orientation === 'vertical'),
			curPos = isVertical ? mutableRef.current.scrollTop : mutableRef.current.scrollLeft,
			maxPos = getScrollBounds()[isVertical ? 'maxTop' : 'maxLeft'];

		if ((edge === 'before' && curPos <= 0) || (edge === 'after' && curPos >= maxPos - epsilon)) { // Already on the edge
			applyOverscrollEffect(orientation, edge, overscrollEffectType, ratio);
		} else {
			setOverscrollStatus(orientation, edge, overscrollEffectType, ratio);
		}
	}

	function clearOverscrollEffect (orientation: OverscrollOrientation, edge: OverscrollEdge) {
		if (getOverscrollStatus(orientation, edge).type !== overscrollTypeNone) {
			if (props.clearOverscrollEffect) {
				props.clearOverscrollEffect(orientation, edge);
			} else {
				applyOverscrollEffect(orientation, edge, overscrollTypeNone, 0);
			}
		}
	}

	function clearAllOverscrollEffects () {
		(['horizontal', 'vertical'] as const).forEach((orientation) => {
			(['before', 'after'] as const).forEach((edge) => {
				clearOverscrollEffect(orientation, edge);
			});
		});
	}

	function applyOverscrollEffectOnDrag (orientation: OverscrollOrientation, edge: OverscrollEdge | null, targetPosition: number, overscrollEffectType: number) {
		if (edge) {
			const
				oppositeEdge = edge === 'before' ? 'after' : 'before',
				ratio = calculateOverscrollRatio(orientation, targetPosition);

			applyOverscrollEffect(orientation, edge, overscrollEffectType, ratio);
			clearOverscrollEffect(orientation, oppositeEdge);
		} else {
			clearOverscrollEffect(orientation, 'before');
			clearOverscrollEffect(orientation, 'after');
		}
	}

	// scrollMode 'native' [[
	function checkAndApplyOverscrollEffectOnDrag (targetX: number, targetY: number, overscrollEffectType: number) {
		const bounds = getScrollBounds();

		if (canScrollHorizontally(bounds)) {
			applyOverscrollEffectOnDrag('horizontal', getEdgeFromPosition(targetX, bounds.maxLeft), targetX, overscrollEffectType);
		}

		if (canScrollVertically(bounds)) {
			applyOverscrollEffectOnDrag('vertical', getEdgeFromPosition(targetY, bounds.maxTop), targetY, overscrollEffectType);
		}
	}
	// scrollMode 'native' ]]

	function checkAndApplyOverscrollEffectOnScroll (orientation: OverscrollOrientation) {
		(['before', 'after'] as const).forEach((edge) => {
			const {ratio, type: overscrollEffectType} = getOverscrollStatus(orientation, edge);

			if (overscrollEffectType === overscrollTypeOnce) {
				checkAndApplyOverscrollEffect(orientation, edge, overscrollEffectType, ratio);
			}
		});
	}

	function checkAndApplyOverscrollEffectOnStart (orientation: OverscrollOrientation, edge: OverscrollEdge | null, targetPosition: number) {
		if (mutableRef.current.isDragging) {
			applyOverscrollEffectOnDrag(orientation, edge, targetPosition, overscrollTypeHold);
		} else if (edge) {
			checkAndApplyOverscrollEffect(orientation, edge, overscrollTypeOnce);
		}
	}

	// call scroll callbacks

	const addObserverOnScroll = useCallback((fn: Callback) => {
		const {observerOnScroll} = mutableRef.current;
		if (typeof fn === 'function' && !observerOnScroll.includes(fn)) {
			observerOnScroll.push(fn);
		}
	}, []);

	const removeObserverOnScroll = useCallback((fn: Callback) => {
		const {observerOnScroll} = mutableRef.current;
		const index = observerOnScroll.indexOf(fn);
		if (index !== -1) {
			observerOnScroll.splice(index, 1);
		}
	}, []);

	function forwardScrollEvent (type: string, reachedEdgeInfo?: ReachedEdgeInfo) {
		const data = {scrollLeft: mutableRef.current.scrollLeft, scrollTop: mutableRef.current.scrollTop, moreInfo: getMoreInfo(), reachedEdgeInfo};
		forward(type, data, props);
		if (type === 'onScroll') {
			mutableRef.current.observerOnScroll.forEach(fn => fn(data));
		}
	}

	// scrollMode 'native' [[
	// call scroll callbacks and update scrollbars for native scroll

	function scrollStartOnScroll () {
		mutableRef.current.scrolling = true;
		showScrollbarTrack(getScrollBounds());
		forwardScrollEvent('onScrollStart');
	}

	function scrollStopOnScroll () {
		if (props.scrollStopOnScroll) {
			props.scrollStopOnScroll();
		}
		if (mutableRef.current.overscrollEnabled && !mutableRef.current.isDragging) { // not check overscrollEffectOn && overscrollEffectOn for safety
			clearAllOverscrollEffects();
		}
		mutableRef.current.lastInputType = null;
		mutableRef.current.isScrollAnimationTargetAccumulated = false;
		mutableRef.current.scrolling = false;
		forwardScrollEvent('onScrollStop', getReachedEdgeInfo());
		startHidingScrollbarTrack();
	}
	// scrollMode 'native' ]]

	// update scroll position

	function setScrollLeft (value: number) {
		const bounds = getScrollBounds();

		mutableRef.current.scrollLeft = clamp(0, bounds.maxLeft, value);

		if (mutableRef.current.overscrollEnabled && overscrollEffectOn && mutableRef.current.lastInputType && overscrollEffectOn[mutableRef.current.lastInputType]) {
			checkAndApplyOverscrollEffectOnScroll('horizontal');
		}

		if (isHorizontalScrollbarVisible && horizontalScrollbarHandle) {
			updateScrollbarTrack(horizontalScrollbarHandle, bounds);
		}
	}

	function setScrollTop (value: number) {
		const bounds = getScrollBounds();

		mutableRef.current.scrollTop = clamp(0, bounds.maxTop, value);

		if (mutableRef.current.overscrollEnabled && overscrollEffectOn && mutableRef.current.lastInputType && overscrollEffectOn[mutableRef.current.lastInputType]) {
			checkAndApplyOverscrollEffectOnScroll('vertical');
		}

		if (isVerticalScrollbarVisible && verticalScrollbarHandle) {
			updateScrollbarTrack(verticalScrollbarHandle, bounds);
		}
	}

	function getReachedEdgeInfo () {
		const
			bounds = getScrollBounds(),
			reachedEdgeInfo = {bottom: false, left: false, right: false, top: false};

		if (canScrollHorizontally(bounds)) {
			const edge = getEdgeFromPosition(mutableRef.current.scrollLeft, bounds.maxLeft);

			if (edge) { // if edge is null, no need to check which edge is reached.
				if ((edge === 'before' && !rtl) || (edge === 'after' && rtl)) {
					reachedEdgeInfo.left = true;
				} else {
					reachedEdgeInfo.right = true;
				}
			}
		}

		if (canScrollVertically(bounds)) {
			const edge = getEdgeFromPosition(mutableRef.current.scrollTop, bounds.maxTop);

			if (edge === 'before') {
				reachedEdgeInfo.top = true;
			} else if (edge === 'after') {
				reachedEdgeInfo.bottom = true;
			}
		}

		return reachedEdgeInfo;
	}

	// scroll start/stop

	// scrollMode 'translate' [[
	function doScrollStop () {
		mutableRef.current.scrolling = false;
		forwardScrollEvent('onScrollStop', getReachedEdgeInfo());
	}
	// scrollMode 'translate' ]]

	function start ({targetX = 0, targetY = 0, animate = true, duration: requestedDuration, overscrollEffect = false}: StartOptions = {}) {
		const motion: ResolvedScrollMotion | null = animate ? resolveScrollMotion({
			duration: requestedDuration,
			keyPressed: mutableRef.current.keyPressed,
			repeat: mutableRef.current.repeat,
			getScrollMotion
		}) as ResolvedScrollMotion | null : null;

		const begin = (skipSameTarget: boolean) => {
			// An explicit duration (a flick) or a motion token is used as-is. The default
			// duration is still capped by the distance of the scroll.
			let duration = animationDuration;
			if (requestedDuration != null) duration = requestedDuration;
			else if (motion) duration = motion.duration;

			const
				{scrollLeft, scrollTop} = mutableRef.current,
				bounds = getScrollBounds(),
				{maxLeft, maxTop} = bounds,
				fixedDuration = requestedDuration != null || !!(motion && motion.duration > 0),
				shouldAnimate = animate && !(motion && motion.duration <= 0);

			// A motion scroll aims inside the range. A target past the end would reach the edge
			// early and then sit still for the rest of the duration. The requested target is kept
			// for the overscroll check, so a page key at the edge still bounces.
			let scrollTargetX = targetX;
			let scrollTargetY = targetY;
			if (motion) {
				scrollTargetX = clamp(0, maxLeft, targetX);
				scrollTargetY = clamp(0, maxTop, targetY);
			}

			if (Math.abs(maxLeft - scrollTargetX) < epsilon) {
				scrollTargetX = maxLeft;
			}

			if (Math.abs(maxTop - scrollTargetY) < epsilon) {
				scrollTargetY = maxTop;
			}

			const updatedAnimationInfo = scrollMode === 'translate' ?
				{
					sourceX: scrollLeft,
					sourceY: scrollTop,
					targetX: scrollTargetX,
					targetY: scrollTargetY,
					duration,
					fixedDuration,
					timingFunction: motion && motion.timingFunction
				} :
				{
					targetX: scrollTargetX,
					targetY: scrollTargetY
				};

			// Ignore only a repeat of the scroll already in progress. A new target replaces it,
			// so a 5-way or page key during the motion is not dropped.
			const previousAnimationInfo = mutableRef.current.animationInfo;
			const animating = (scrollMode === 'translate' && mutableRef.current.animator.isAnimating()) ||
				(scrollMode === 'native' && mutableRef.current.scrolling);

			if (
				!skipSameTarget &&
				animating &&
				previousAnimationInfo &&
				previousAnimationInfo.targetX === scrollTargetX &&
				previousAnimationInfo.targetY === scrollTargetY
			) {
				return;
			}

			mutableRef.current.animationInfo = updatedAnimationInfo;

			cancelScrollMotion(mutableRef.current);

			if (scrollMode === 'translate') {
				mutableRef.current.animator.stop();

				if (!mutableRef.current.scrolling) {
					mutableRef.current.scrolling = true;
					forwardScrollEvent('onScrollStart');
				}

				mutableRef.current.scrollStopJob?.stop();
			}

			const overscrollX = motion ? targetX : scrollTargetX;
			const overscrollY = motion ? targetY : scrollTargetY;

			if (mutableRef.current.overscrollEnabled && overscrollEffect) {
				if (scrollLeft !== overscrollX && canScrollHorizontally(bounds)) {
					checkAndApplyOverscrollEffectOnStart('horizontal', getEdgeFromPosition(overscrollX, maxLeft), overscrollX);
				}
				if (scrollTop !== overscrollY && canScrollVertically(bounds)) {
					checkAndApplyOverscrollEffectOnStart('vertical', getEdgeFromPosition(overscrollY, maxTop), overscrollY);
				}
			}

			if (scrollMode === 'translate') {
				showScrollbarTrack(bounds);
				if (scrollContentHandle?.current && scrollContentHandle.current.setScrollPositionTarget) {
					scrollContentHandle.current.setScrollPositionTarget(scrollTargetX, scrollTargetY);
				}

				if (shouldAnimate) {
					mutableRef.current.animator.animate(scrollAnimation(mutableRef.current.animationInfo));
				} else {
					scroll(scrollTargetX, scrollTargetY);
					stop();
				}
			} else if (scrollContentHandle?.current) { // scrollMode 'native'
				let {roundedTargetX, roundedTargetY} = roundTarget(scrollContentHandle.current, scrollTargetX, scrollTargetY);

				if (shouldAnimate && motion && motion.duration > 0) {
					scrollContentRef.current.lastInputType = mutableRef.current.lastInputType;
					startNativeScroll(mutableRef.current, {
						fromX: scrollLeft,
						fromY: scrollTop,
						toX: roundedTargetX,
						toY: roundedTargetY,
						duration: motion.duration,
						ease: motion.ease,
						scrollTo: (x: number, y: number) => {
							if (scrollContentHandle.current) {
								scrollContentHandle.current.scrollToPosition(x, y, 'instant');
							}
						}
					});
				} else if (shouldAnimate) {
					scrollContentRef.current.lastInputType = mutableRef.current.lastInputType;
					scrollContentHandle.current.scrollToPosition(roundedTargetX, roundedTargetY, 'smooth', mutableRef.current.repeat);
				} else {
					scrollContentHandle.current.scrollToPosition(roundedTargetX, roundedTargetY, 'instant');
				}

				if (props.start) {
					props.start(shouldAnimate);
				}
			}
		};

		// A token's delay is applied once, for both native and translate. Stop and unmount cancel it.
		if (motion && motion.delay > 0) {
			cancelScrollMotion(mutableRef.current);
			mutableRef.current.motionDelay = setTimeout(() => {
				mutableRef.current.motionDelay = null;
				begin(true);
			}, motion.delay);
			return;
		}

		begin(false);
	}

	// scrollMode 'translate' [[
	function scrollAnimation (animationInfo: AnimationInfo) {
		return (curTime: number) => {
			const
				{sourceX = 0, sourceY = 0, targetX, targetY, duration = animationDuration, fixedDuration, timingFunction} = animationInfo,
				bounds = getScrollBounds(),
				scrollAnimationDuration = mutableRef.current.keyPressed ? minAnimationDuration : duration,
				timing = timingFunction || mutableRef.current.animator.timingFunction;

			const dynamicScrollDuration = (target: number, source: number) => {
				const customDuration = Math.max(minAnimationDuration, Math.abs(target - source));
				if (mutableRef.current.keyPressed) return minAnimationDuration;
				return fixedDuration ? duration : Math.min(customDuration, duration);
			};

			if (scrollAnimationDuration && curTime < scrollAnimationDuration) {
				let
					toBeContinued = false,
					curTargetX = sourceX,
					curTargetY = sourceY;

				if (canScrollHorizontally(bounds)) {
					const scrollDuration = dynamicScrollDuration(sourceX, targetX);
					curTargetX = timing(sourceX, targetX, scrollDuration, curTime, mutableRef.current.keyPressed);

					if (Math.abs(curTargetX - targetX) < epsilon) {
						curTargetX = targetX;
					} else {
						toBeContinued = true;
					}
				}

				if (canScrollVertically(bounds)) {
					const scrollDuration = dynamicScrollDuration(sourceY, targetY);
					curTargetY = timing(sourceY, targetY, scrollDuration, curTime, mutableRef.current.keyPressed);

					if (Math.abs(curTargetY - targetY) < epsilon) {
						curTargetY = targetY;
					} else {
						toBeContinued = true;
					}
				}

				scroll(curTargetX, curTargetY);

				if (!toBeContinued) {
					stop();
				}
			} else {
				scroll(targetX, targetY);
				stop();
			}
		};
	}

	function scroll (left: number, top: number) {
		if (left !== mutableRef.current.scrollLeft) {
			setScrollLeft(left);
		}

		if (top !== mutableRef.current.scrollTop) {
			setScrollTop(top);
		}

		scrollContentHandle?.current.setScrollPosition(mutableRef.current.scrollLeft, mutableRef.current.scrollTop);
		forwardScrollEvent('onScroll');
	}
	// scrollMode 'translate' ]]

	function stopForTranslate () {
		mutableRef.current.animator.stop();
		mutableRef.current.lastInputType = null;
		mutableRef.current.isScrollAnimationTargetAccumulated = false;
		startHidingScrollbarTrack();

		if (mutableRef.current.overscrollEnabled && !mutableRef.current.isDragging) { // not check overscrollEffectOn && overscrollEffectOn for safety
			clearAllOverscrollEffects();
		}

		if (props.stop) {
			props.stop();
		}

		if (mutableRef.current.scrolling) {
			mutableRef.current.scrollStopJob?.start();
		}
	}

	function stopForNative () {
		scrollContentHandle?.current.scrollToPosition(
			mutableRef.current.scrollLeft + (rtl ? -0.1 : 0.1),
			mutableRef.current.scrollTop + 0.1,
			'instant'
		);
	}

	function stop () {
		cancelScrollMotion(mutableRef.current);

		if (scrollMode === 'translate') {
			stopForTranslate();
		} else {
			stopForNative();
		}
	}

	// scrollTo API

	function getPositionForScrollTo (opt: ScrollToOptions) {
		const
			bounds = getScrollBounds(),
			canScrollH = canScrollHorizontally(bounds),
			canScrollV = canScrollVertically(bounds);
		let
			itemPos,
			left = null,
			top = null;

		if (opt instanceof Object) {
			if (opt.position instanceof Object) {
				if (canScrollH) {
					// We need '!=' to check if opt.position.x is null or undefined
					left = opt.position.x != null ? opt.position.x : mutableRef.current.scrollLeft;
				} else {
					left = 0;
				}

				if (canScrollV) {
					// We need '!=' to check if opt.position.y is null or undefined
					top = opt.position.y != null ? opt.position.y : mutableRef.current.scrollTop;
				} else {
					top = 0;
				}
			} else if (typeof opt.align === 'string') {
				if (canScrollH) {
					if (opt.align.includes('left')) {
						left = 0;
					} else if (opt.align.includes('right')) {
						left = bounds.maxLeft;
					}
				}

				if (canScrollV) {
					if (opt.align.includes('top')) {
						top = 0;
					} else if (opt.align.includes('bottom')) {
						top = bounds.maxTop;
					}
				}
			} else {
				if (typeof opt.index === 'number' && typeof scrollContentHandle?.current.getItemPosition === 'function') {
					itemPos = scrollContentHandle.current.getItemPosition(opt.index, opt.stickTo, opt.offset, opt.disallowNegativeOffset);
				} else if (opt.node instanceof Object) {
					if (opt.node.nodeType === 1 && typeof scrollContentHandle?.current.getNodePosition === 'function') {
						itemPos = scrollContentHandle.current.getNodePosition(opt.node);
					}
				}

				if (itemPos) {
					if (canScrollH) {
						left = itemPos.left;
					}
					if (canScrollV) {
						top = itemPos.top;
					}
				}
			}
		}

		return {left, top};
	}

	function scrollTo (opt: ScrollToOptions) {
		if (!mutableRef.current.deferScrollTo) {
			const {left, top} = getPositionForScrollTo(opt);
			const targetX = (left !== null) ? left : mutableRef.current.scrollLeft;
			const targetY = (top !== null) ? top : mutableRef.current.scrollTop;

			if (props.scrollTo) {
				props.scrollTo(opt);
			}

			mutableRef.current.scrollToInfo = null;

			if (scrollMode === 'native' && scrollContentHandle?.current && scrollContentHandle.current.setScrollToPositionTarget) {
				scrollContentHandle.current.setScrollToPositionTarget(targetX, targetY);
			}

			start({
				targetX,
				targetY,
				animate: opt.animate
			});
		} else {
			mutableRef.current.scrollToInfo = opt;
		}
	}

	function canScrollHorizontally (bounds: ScrollBounds) {
		return (direction === 'horizontal' || direction === 'both') && (bounds.scrollWidth > bounds.clientWidth) && !isNaN(bounds.scrollWidth);
	}

	function canScrollVertically (bounds: ScrollBounds) {
		return (direction === 'vertical' || direction === 'both') && (bounds.scrollHeight > bounds.clientHeight) && !isNaN(bounds.scrollHeight);
	}

	// scroll bar

	function showScrollbarTrack (bounds: ScrollBounds) {
		if (isHorizontalScrollbarVisible && canScrollHorizontally(bounds) && horizontalScrollbarHandle?.current) {
			horizontalScrollbarHandle.current.showScrollbarTrack();
		}

		if (isVerticalScrollbarVisible && canScrollVertically(bounds) && verticalScrollbarHandle?.current) {
			verticalScrollbarHandle.current.showScrollbarTrack();
		}
	}

	function updateScrollbarTrack (scrollbarRef: RefObject<any>, bounds: ScrollBounds) {
		scrollbarRef.current.update({
			...bounds,
			scrollLeft: mutableRef.current.scrollLeft,
			scrollTop: mutableRef.current.scrollTop
		});
	}

	function startHidingScrollbarTrack () {
		if (isHorizontalScrollbarVisible && horizontalScrollbarHandle?.current) {
			horizontalScrollbarHandle.current.startHidingScrollbarTrack();
		}

		if (isVerticalScrollbarVisible && verticalScrollbarHandle?.current) {
			verticalScrollbarHandle.current.startHidingScrollbarTrack();
		}
	}

	function updateScrollbars () {
		const
			bounds = getScrollBounds(),
			canScrollH = canScrollHorizontally(bounds),
			canScrollV = canScrollVertically(bounds),
			curHorizontalScrollbarVisible = (horizontalScrollbar === 'auto') ? canScrollH : horizontalScrollbar === 'visible',
			curVerticalScrollbarVisible = (verticalScrollbar === 'auto') ? canScrollV : verticalScrollbar === 'visible';

		// determine if we should hide or show any scrollbars
		const
			isVisibilityChanged = (
				isHorizontalScrollbarVisible !== curHorizontalScrollbarVisible ||
				isVerticalScrollbarVisible !== curVerticalScrollbarVisible
			);

		if (isVisibilityChanged) {
			// one or both scrollbars have changed visibility
			setIsHorizontalScrollbarVisible(curHorizontalScrollbarVisible);
			setIsVerticalScrollbarVisible(curVerticalScrollbarVisible);
		} else {
			mutableRef.current.deferScrollTo = false;
			updateScrollbarTrackSize();
		}
	}

	function updateScrollbarTrackSize () {
		const
			bounds = getScrollBounds(),
			canScrollH = canScrollHorizontally(bounds),
			canScrollV = canScrollVertically(bounds),
			curHorizontalScrollbarVisible = (horizontalScrollbar === 'auto') ? canScrollH : horizontalScrollbar === 'visible',
			curVerticalScrollbarVisible = (verticalScrollbar === 'auto') ? canScrollV : verticalScrollbar === 'visible';

		if (curHorizontalScrollbarVisible || curVerticalScrollbarVisible) {
			// no visibility change but need to notify whichever scrollbars are visible of the
			// updated bounds and scroll position
			const updatedBounds = {
				...bounds,
				scrollLeft: mutableRef.current.scrollLeft,
				scrollTop: mutableRef.current.scrollTop
			};

			if (curHorizontalScrollbarVisible && horizontalScrollbarHandle?.current) {
				horizontalScrollbarHandle.current.update(updatedBounds);
			}

			if (curVerticalScrollbarVisible && verticalScrollbarHandle?.current) {
				verticalScrollbarHandle.current.update(updatedBounds);
			}

			return true;
		}

		return false;
	}

	// ref

	function getScrollBounds () {
		if (scrollContentHandle?.current && typeof scrollContentHandle.current.getScrollBounds === 'function') {
			return scrollContentHandle.current.getScrollBounds();
		}
	}

	function getMoreInfo () {
		if (scrollContentHandle?.current && typeof scrollContentHandle.current.getMoreInfo === 'function') {
			return scrollContentHandle.current.getMoreInfo();
		}
	}

	// FIXME setting event handlers directly to work on the V8 snapshot.
	function addEventListeners () {
		utilEvent('wheel').addEventListener(scrollContainerRef, onWheel);
		utilEvent('keydown').addEventListener(scrollContainerRef, onKeyDown);
		utilEvent('keyup').addEventListener(scrollContainerRef, onKeyUp);
		utilEvent('mousedown').addEventListener(scrollContainerRef, onMouseDown);

		// scrollMode 'native' [[
		if (scrollMode === 'native' && scrollContentRef.current) {
			utilEvent('scroll').addEventListener(scrollContentRef, onScroll, {passive: true});
			utilEvent('scrollend').addEventListener(scrollContentRef, onScrollEnd);
		}
		// scrollMode 'native' ]]

		if (props.addEventListeners) {
			props.addEventListeners(scrollContentRef);
		}

		if (window) {
			utilEvent('resize').addEventListener(window, handleResizeWindow);
		}
	}

	// FIXME setting event handlers directly to work on the V8 snapshot.
	function removeEventListeners () {
		utilEvent('wheel').removeEventListener(scrollContainerRef, onWheel);
		utilEvent('keydown').removeEventListener(scrollContainerRef, onKeyDown);
		utilEvent('keyup').removeEventListener(scrollContainerRef, onKeyUp);
		utilEvent('mousedown').removeEventListener(scrollContainerRef, onMouseDown);

		// scrollMode 'native' [[
		utilEvent('scroll').removeEventListener(scrollContentRef, onScroll, {passive: true});
		utilEvent('scrollend').removeEventListener(scrollContentRef, onScrollEnd);
		// scrollMode 'native' ]]

		if (props.removeEventListeners) {
			props.removeEventListeners(scrollContentRef);
		}

		utilEvent('resize').removeEventListener(window, handleResizeWindow);
	}

	// render

	// scrollMode 'translate' [[
	function handleScroll () {
		// Prevent scroll by focus.
		// VirtualList and VirtualGridList DO NOT receive `onscroll` event.
		// Only Scroller could get `onscroll` event.
		if (!mutableRef.current.animator.isAnimating() && scrollContentHandle?.current && scrollContentRef.current && scrollContentHandle.current.getRtlPositionX && !mutableRef.current.isDragging) {
			// For Scroller
			scrollContentRef.current.scrollTop = mutableRef.current.scrollTop;
			scrollContentRef.current.scrollLeft = scrollContentHandle.current.getRtlPositionX(mutableRef.current.scrollLeft);
		}
	}
	// scrollMode 'translate' ]]

	function scrollContainerContainsDangerously (target: HTMLElement) {
		if (scrollContainerRef) {
			return utilDOM.containsDangerously(scrollContainerRef, target);
		}

		return false;
	}

	assignProperties('scrollContainerProps', {
		...rest,
		className: [scrollClasses]
	});

	assignProperties('scrollInnerContainerProps', {
		className: [css.scrollInnerContainer]
	});

	assignProperties('scrollContentWrapperProps', {
		className: [css.scrollContentWrapper],
		...(!noScrollByDrag && {
			flickConfig,
			onDrag: onDrag,
			onDragEnd: onDragEnd,
			onDragStart: onDragStart,
			onFlick: onFlick,
			onTouchStart: scrollMode === 'native' ? onTouchStart : null // scrollMode 'native'
		})
	});

	assignProperties('scrollContentProps', {
		...scrollContentProps,
		cbScrollTo: scrollTo,
		className: [css.scrollFill],
		direction,
		get isHorizontalScrollbarVisible () {
			return isHorizontalScrollbarVisible;
		},
		get isVerticalScrollbarVisible () {
			return isVerticalScrollbarVisible;
		},
		onScroll: scrollMode === 'translate' ? handleScroll : null,
		role,
		rtl,
		scrollContainerContainsDangerously,
		scrollMode
	});

	assignProperties('verticalScrollbarProps', {
		clientSize,
		disabled: !isVerticalScrollbarVisible,
		rtl,
		vertical: true
	});

	assignProperties('horizontalScrollbarProps', {
		clientSize,
		corner: isVerticalScrollbarVisible,
		disabled: !isHorizontalScrollbarVisible,
		rtl,
		vertical: false
	});

	assignProperties('resizeContextProps', {
		value: mutableRef.current.resizeRegistry.register
	});

	mutableRef.current.deferScrollTo = true;

	mutableRef.current.prevState = {
		isHorizontalScrollbarVisible,
		isVerticalScrollbarVisible
	};

	return {
		isHorizontalScrollbarVisible,
		isVerticalScrollbarVisible,
		scrollContentWrapper: noScrollByDrag ? 'div' : TouchableDiv,
		scrollObserver: {addObserverOnScroll, removeObserverOnScroll}
	};
};

const assignPropertiesOf = (instance: Record<string, any>) => (name: string, properties: Record<string, any>) => {
	if (!instance[name]) {
		instance[name] = {};
	}

	if (typeof properties === 'object') {
		for (const property in properties) {
			if (property === 'className') {
				warning(
					Array.isArray(properties.className),
					'Unsupported other types for `className` prop except Array'
				);

				instance[name].className = classNames(instance[name].className, properties.className);
			} else {
				warning(
					!instance[name][property],
					'Unsupported to push value in the same ' + property + ' prop.'
				);

				// Override the previous value.
				instance[name][property] = properties[property];
			}
		}
	}
};

const useScroll = (props: Partial<UseScrollProps>): Partial<UseScrollProps> => {
	// Mutable value

	const scrollContainerRef = useRef({});
	const scrollContentHandle = useRef({});
	const scrollContentRef = useRef({});
	const itemRefs = useRef([]);
	const horizontalScrollbarHandle = useRef({});
	const verticalScrollbarHandle = useRef({});

	// Hooks

	const
		collectionOfProperties = {},
		assignProperties = assignPropertiesOf(collectionOfProperties);

	const {
		scrollContentWrapper,
		isHorizontalScrollbarVisible,
		isVerticalScrollbarVisible
	} = useScrollBase({
		...props,
		assignProperties,
		horizontalScrollbarHandle,
		scrollContainerRef,
		scrollContentHandle,
		scrollContentRef,
		verticalScrollbarHandle
	});

	assignProperties('scrollContainerProps', {ref: scrollContainerRef}); // eslint-disable-line react-hooks/refs
	assignProperties('scrollContentProps', { // eslint-disable-line react-hooks/refs
		...(props.itemRenderer ? {itemRefs} : {}),
		scrollContentRef
	});
	assignProperties('verticalScrollbarProps', {scrollbarHandle: verticalScrollbarHandle}); // eslint-disable-line react-hooks/refs
	assignProperties('horizontalScrollbarProps', {scrollbarHandle: horizontalScrollbarHandle}); // eslint-disable-line react-hooks/refs

	// Return

	return {
		...collectionOfProperties,
		scrollContentWrapper,
		scrollContentHandle,
		isHorizontalScrollbarVisible,
		isVerticalScrollbarVisible
	};
};

export default useScroll;
export {
	assignPropertiesOf,
	constants,
	roundTarget,
	useScroll,
	useScrollBase
};
