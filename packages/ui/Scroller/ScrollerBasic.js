import EnactPropTypes from '@enact/core/internal/prop-types';
import {platform} from '@enact/core/platform';
import {checkPropTypes} from '@enact/core/util';
import classNames from 'classnames';
import PropTypes from 'prop-types';
import {useImperativeHandle, useLayoutEffect, useReducer, useRef} from 'react';

import css from './Scroller.module.less';

const createScrollerBasicHandle = () => {
	let currentProps = {};
	const setProps = (nextProps) => {
		currentProps = nextProps;
	};

	const scrollBounds = {
		clientWidth: 0,
		clientHeight: 0,
		scrollWidth: 0,
		scrollHeight: 0,
		maxLeft: 0,
		maxTop: 0
	};

	const scrollPos = {
		top: 0,
		left: 0
	};

	let scrollAnimationId = null;

	const handle = {
		get props () {
			return currentProps;
		},

		scrollBounds,
		scrollPos,

		get scrollAnimationId () {
			return scrollAnimationId;
		},

		set scrollAnimationId (id) {
			scrollAnimationId = id;
		},

		getScrollBounds () {
			return this.scrollBounds;
		},

		getRtlPositionX (x) {
			if (this.props.rtl) {
				return (platform.chrome < 85) ? this.scrollBounds.maxLeft - x : -x; // Chrome lower than 85 has a bug with RTL scrollLeft
			}
			return x;
		},

		// scrollMode 'translate'
		setScrollPosition (x, y) {
			const node = this.props.scrollContentRef.current;

			if (this.isVertical()) {
				node.scrollTop = y;
				this.scrollPos.top = y;
			}
			if (this.isHorizontal()) {
				node.scrollLeft = this.getRtlPositionX(x);
				this.scrollPos.left = x;
			}
		},

		// scrollMode 'native'
		scrollToPosition (left, top, behavior, repeat) {
			const node = this.props.scrollContentRef.current;
			const smoothBehavior = behavior === 'smooth';

			if (platform.chrome && smoothBehavior && repeat) {
				this.animateScroll(this.getRtlPositionX(left), top, node);
			} else {
				if (this.scrollAnimationId) {
					window.cancelAnimationFrame(this.scrollAnimationId);
					this.scrollAnimationId = null;
				}
				node.scrollTo({left: this.getRtlPositionX(left), top, behavior});
			}
		},

		/*
		 * Programmatically animates the native scroll position of `node` toward the target `left`/`top`
		 * offsets using `requestAnimationFrame`. It computes the scroll direction on each axis, then repeatedly
		 * calls `scrollBy` with a dynamic step (10% of remaining distance, minimum 8px) until the target is reached
		 * or 1s has elapsed. Used as a Chrome fallback when repeating a smooth scroll.
		 */
		animateScroll (left, top, node) {
			const directionX = Math.sign(left - node.scrollLeft);
			const directionY = Math.sign(top - node.scrollTop);
			const startTime = performance.now();

			const animateScroll = (currentTime) => {
				const elapsed = (currentTime - startTime) / 1000;
				const scrollLeft = directionX > 0 ? node.scrollLeft < left : node.scrollLeft > left;
				const scrollTop = directionY > 0 ? node.scrollTop < top : node.scrollTop > top;

				// Stop animating if the target is reached or 1s has elapsed since animation started
				if ((!scrollTop && !scrollLeft) || elapsed > 1) {
					// Fallback: if timed out before reaching target, jump there with smooth scroll
					if (elapsed > 1 && (node.scrollLeft !== left || node.scrollTop !== top)) {
						node.scrollTo({top, left, behavior: 'smooth'});
					}
					return;
				}

				// Clamp the step to the remaining distance so the final frame lands exactly on the target
				// instead of overshooting by up to the minimum step (8px), which would push a focused item
				// anchored to the start edge (e.g. `stickTo="start"`) past that edge and clip it.
				const remainingX = Math.abs(left - node.scrollLeft);
				const remainingY = Math.abs(top - node.scrollTop);
				const horizontalScrollFactor = Math.min(Math.max(remainingX * 0.1, 8), remainingX);
				const verticalScrollFactor = Math.min(Math.max(remainingY * 0.1, 8), remainingY);

				node.scrollBy({top: directionY * verticalScrollFactor, left: directionX * horizontalScrollFactor, behavior: 'instant'});
				this.scrollAnimationId = window.requestAnimationFrame(animateScroll);
			};

			this.scrollAnimationId = window.requestAnimationFrame(animateScroll);
		},

		// scrollMode 'native'
		didScroll (x, y) {
			this.scrollPos.left = x;
			this.scrollPos.top = y;
		},

		getNodePosition (node) {
			const
				{left: nodeLeft, top: nodeTop, height: nodeHeight, width: nodeWidth} = node.getBoundingClientRect(),
				{left: containerLeft, top: containerTop} = this.props.scrollContentRef.current.getBoundingClientRect(),
				{scrollLeft, scrollTop} = this.props.scrollContentRef.current,
				left = this.isHorizontal() ? (scrollLeft + nodeLeft - containerLeft) : null,
				top = this.isVertical() ? (scrollTop + nodeTop - containerTop) : null;

			return {
				left,
				top,
				width: nodeWidth,
				height: nodeHeight
			};
		},

		isVertical () {
			return (this.props.direction !== 'horizontal');
		},

		isHorizontal () {
			return (this.props.direction !== 'vertical');
		},

		calculateMetrics () {
			const
				{scrollBounds: bounds} = this,
				{scrollWidth, scrollHeight, clientWidth, clientHeight} = this.props.scrollContentRef.current;

			bounds.scrollWidth = scrollWidth;
			bounds.scrollHeight = scrollHeight;
			bounds.clientWidth = clientWidth;
			bounds.clientHeight = clientHeight;
			bounds.maxLeft = Math.max(0, scrollWidth - clientWidth);
			bounds.maxTop = Math.max(0, scrollHeight - clientHeight);
		},

		syncClientSize () {
			const node = this.props.scrollContentRef.current;

			if (!node) {
				return false;
			}

			const
				{clientWidth, clientHeight} = node,
				{scrollBounds: bounds} = this;

			if (clientWidth !== bounds.clientWidth || clientHeight !== bounds.clientHeight) {
				this.calculateMetrics();
				return true;
			}

			return false;
		}
	};

	return {handle, setProps};
};

/**
 * An unstyled base scroller component.
 *
 * @class ScrollerBasic
 * @memberof ui/Scroller
 * @ui
 * @public
 */
const ScrollerBasic = (componentProps) => {
	checkPropTypes(ScrollerBasic, componentProps);

	const {
		ref,
		className,
		direction,
		isVerticalScrollbarVisible,
		scrollContentRef,
		style,
		...rest
	} = componentProps;
	const apiRef = useRef(null);

	if (apiRef.current == null) {
		apiRef.current = createScrollerBasicHandle();
	}

	const prevVerticalScrollbarVisibleRef = useRef(isVerticalScrollbarVisible);
	const [, forceUpdate] = useReducer(x => x + 1, 0);

	useLayoutEffect(() => {
		const nextProps = {...componentProps};
		delete nextProps.ref;
		apiRef.current.setProps(nextProps);
		apiRef.current.handle.calculateMetrics();

		// Scrollbar insertion can change client size after the first measurement.
		if (isVerticalScrollbarVisible && !prevVerticalScrollbarVisibleRef.current) {
			forceUpdate();
		}
		prevVerticalScrollbarVisibleRef.current = isVerticalScrollbarVisible;
	});

	useImperativeHandle(ref, () => apiRef.current.handle, []);

	const mergedStyle = Object.assign({}, style, {
		overflowX: direction !== 'vertical' ? 'auto' : 'hidden',
		overflowY: direction !== 'horizontal' ? 'auto' : 'hidden'
	});

	// Props used here are destructured above; the rest of the non-DOM props are only read through the handle
	// (`handle.props`) or by `useScroll`, so they are removed before spreading onto the DOM node.
	delete rest.cbScrollTo;
	delete rest.isHorizontalScrollbarVisible;
	delete rest.rtl;
	delete rest.scrollContainerContainsDangerously;
	delete rest.scrollMode;
	delete rest.setThemeScrollContentHandle;

	return (
		<div
			{...rest}
			className={classNames(className, css.scroller)}
			ref={scrollContentRef}
			style={mergedStyle}
		/>
	);
};

ScrollerBasic.displayName = 'ui:ScrollerBasic';

ScrollerBasic.propTypes = /** @lends ui/Scroller.ScrollerBasic.prototype */ {
	children: PropTypes.node.isRequired,

	/**
	 * Callback method of scrollTo.
	 * Normally, `useScroll` should set this value.
	 *
	 * @type {Function}
	 * @private
	 */
	cbScrollTo: PropTypes.func,

	/**
	 * Direction of the scroller.
	 *
	 * Valid values are:
	 * * `'both'`,
	 * * `'horizontal'`, and
	 * * `'vertical'`.
	 *
	 * @type {String}
	 * @default 'both'
	 * @public
	 */
	direction: PropTypes.oneOf(['both', 'horizontal', 'vertical']),

	/**
	 * Prop to check context value if Scrollbar exists or not.
	 *
	 * @type {Boolean}
	 * @private
	 */
	isVerticalScrollbarVisible: PropTypes.bool,

	/**
	 * `true` if RTL, `false` if LTR.
	 *
	 * @type {Boolean}
	 * @private
	 */
	rtl: PropTypes.bool,

	/**
	 * Ref for scroll content
	 *
	 * @type {Object|Function}
	 * @private
	 */
	scrollContentRef: EnactPropTypes.ref
};

export default ScrollerBasic;
export {
	ScrollerBasic
};
