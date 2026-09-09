/* global ResizeObserver */

import {on, off} from '@enact/core/dispatcher';
import {forward} from '@enact/core/handle';
import hoc from '@enact/core/hoc';
import type {RegistryController} from '@enact/core/internal/Registry';
import {is} from '@enact/core/keymap';
import {checkPropTypes, Job, shallowEqual} from '@enact/core/util';
import {isRtlText} from '@enact/i18n/util';
import PropTypes from 'prop-types';
import {PureComponent} from 'react';
import {flushSync} from 'react-dom';
import warning from 'warning';

import {scale} from '../resolution';
import {ResizeContext} from '../Resizable';

import MarqueeBase from './MarqueeBase';
import type {MarqueeControllerContextValue} from './MarqueeController';
import {MarqueeControllerContext} from './MarqueeController';
import {mergeCss} from './utils';
import {cloneContentInto, measureNode, prefersReducedMotion, round2} from './verticalMeasure';

import componentCss from './Marquee.module.less';

// The minimum number of milliseconds to wait before resetting the marquee position after it finishes.
const MINIMUM_MARQUEE_RESET_DELAY = 40;

/**
 * Default configuration parameters for {@link ui/Marquee.MarqueeDecorator}
 *
 * @type {Object}
 * @memberof ui/Marquee.MarqueeDecorator
 * @hocconfig
 */
const defaultConfig = {
	/**
	 * Property containing the callback to stop the animation when `marqueeOn` is `'focus'`
	 *
	 * @type {String}
	 * @default 'onBlur'
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	blur: 'onBlur',

	/**
	 * The base marquee component wrapping the content.
	 *
	 * @type {Component}
	 * @default ui/Marquee.Marquee
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	component: MarqueeBase,

	/**
	 * Customizes the component by mapping the supplied collection of CSS class names to the
	 * corresponding internal elements and states of this component.
	 *
	 * The following classes are supported:
	 *
	 * * `marquee` - The root component class
	 * * `animate` - Applied to the inner content node when the text is animating
	 * * `content` - The content node of a vertical marquee
	 * * `spacing` - The spacing node used between the repeated content
	 * * `text` - The inner content node
	 * * `vertical` - The root modifier for a vertical marquee
	 * * `willAnimate` - Applied to the inner content node shortly before animation
	 *
	 * @type {Object}
	 * @default null
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	css: null,

	/**
	 * Property containing the callback to start the animation when `marqueeOn` is `'hover'`
	 *
	 * @type {String}
	 * @default 'onMouseEnter'
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	enter: 'onMouseEnter',

	/**
	 * Property containing the callback to start the animation when `marqueeOn` is `'focus'`
	 *
	 * @type {String}
	 * @default 'onFocus'
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	focus: 'onFocus',

	/**
	* Invalidate the distance if any property (like 'inline') changes.
	* Expects an array of props which on change trigger invalidateMetrics.
	*
	* @type {String[]}
	* @default ['remeasure']
	* @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	*/
	invalidateProps: ['remeasure'],

	/**
	 * Property containing the callback to stop the animation when `marqueeOn` is `'hover'`
	 *
	 * @type {String}
	 * @default 'onMouseLeave'
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	leave: 'onMouseLeave',

	/**
	 * A function that determines the text directionality of a string.
	 *
	 * Returns:
	 * * `'rtl'` if the text should marquee to the right
	 * * `'ltr'` if the text should marquee to the left
	 *
	 * @type {Function}
	 * @kind member
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	marqueeDirection: (str: string) => isRtlText(str) ? 'rtl' : 'ltr',

	/**
	 * Direction the marquee scrolls.
	 *
	 * `'vertical'` scrolls overflowing wrapped text by its laid-out block height.
	 * `'horizontal'` is the single-line marquee.
	 *
	 * This is a config option rather than a prop so a wrapped component can keep its own
	 * `orientation` prop.
	 *
	 * @type {('horizontal'|'vertical')}
	 * @default 'horizontal'
	 * @memberof ui/Marquee.MarqueeDecorator.defaultConfig
	 */
	orientation: 'horizontal'
};

/*
 * Checks whether any of the invalidateProps has changed or not
 *
 * @param {String[]} propList An array of invalidateProps
 * @param {Object} prev Previous props
 * @param {Object} next Next props
 * @returns {Boolean} `true` if any of the props changed
 * @private
 */
const didPropChange = (propList: string[], prev: Record<string, any>, next: Record<string, any>) => {
	const hasPropsChanged = propList.map((i: string) => prev[i] !== next[i]);
	return hasPropsChanged.indexOf(true) !== -1;
};

/*
 * There's only one timer shared for Marquee so we need to keep track of what we may be using it
 * for. We may need to clean up certain things as we move among states.
 */
const TimerState = {
	CLEAR: 0,				// No timers pending
	START_PENDING: 1,		// A start request is pending
	RESET_PENDING: 2,		// Marquee finished, waiting for reset delay
	SYNCSTART_PENDING: 3	// Waiting to alert Controller that we want to start marqueeing
};

/**
 * A higher-order component that provides marquee functionalities.
 *
 * Note: This HoC passes additional properties to the wrapped component and wraps the `children`
 * prop with an additional component necessary for rendering the marquee.
 *
 * @class MarqueeDecorator
 * @memberof ui/Marquee
 * @hoc
 * @public
 */
const MarqueeDecorator = hoc(defaultConfig, (config, Wrapped) => {
	const {blur, component: MarqueeComponent, css, enter, focus, invalidateProps, leave, marqueeDirection, orientation} = config;
	const vertical = orientation === 'vertical';

	// Generate functions to forward events to containers
	const forwardBlur = forward(blur);
	const forwardFocus = forward(focus);
	const forwardEnter = forward(enter);
	const forwardLeave = forward(leave);

	const determineTextDirection = (node: any, rtl: any, forceDirection: any) => {
		// Text directionality is a function of locale direction (rtl), content (node.textContent),
		// and props (forceDirection) in increasing order of significance.
		if (forceDirection) {
			rtl = forceDirection === 'locale' ? rtl : forceDirection === 'rtl';
		} else if (node) {
			rtl = marqueeDirection(node.textContent) === 'rtl';
		}

		return rtl;
	};

	return class extends PureComponent<Record<string, any>, Record<string, any>> {
		// This class is generated inside a `hoc()` factory from framework-internal config (blur,
		// enter, focus, css, invalidateProps, etc.) and mixes a large, loosely-shaped set of
		// instance fields (timers, DOM node caches, measurement state) with its React props/state.
		// An index signature keeps the class itself honest about that dynamism without requiring a
		// bespoke interface for every internal field, while its public `propTypes` above remain the
		// authoritative, precisely-typed contract consumers see.
		static displayName = 'ui:MarqueeDecorator';

		static propTypes = /** @lends ui/Marquee.MarqueeDecorator.prototype */ {
			/**
			 * Text alignment value of the marquee. Valid values are `'left'`, `'right'` and `'center'`.
			 *
			 * @type {String}
			 * @public
			 */
			alignment: PropTypes.oneOf(['left', 'right', 'center']),

			/**
			 * Children to be marqueed
			 *
			 * @type {Node}
			 * @public
			 */
			children: PropTypes.node,

			/**
			 * Customizes the marquee's internal elements.
			 *
			 * The following classes are supported:
			 *
			 * * `marquee` - The root component class
			 * * `animate` - Applied to the inner content node when the text is animating
			 * * `content` - The content node of a vertical marquee
			 * * `spacing` - The spacing node used between the repeated content
			 * * `text` - The inner content node
			 * * `vertical` - The root modifier for a vertical marquee
			 * * `willAnimate` - Applied to the inner content node shortly before animation
			 *
			 * An app class is appended to the class from
			 * {@link ui/Marquee.MarqueeDecorator.defaultConfig.css}.
			 *
			 * When the decorator wraps a component, such as a `Button`, that component also receives
			 * `css` to style itself. Because the same map is merged into the marquee, a `marquee`,
			 * `text`, `animate`, `spacing` or `willAnimate` class in it also applies to the marquee's
			 * internal elements.
			 *
			 * @type {Object}
			 * @public
			 */
			css: PropTypes.object,

			/**
			 * Passed through to the wrapped component.
			 *
			 * Does not affect Marquee behavior except that components that are `marqueeOn="focus"`
			 * will be treated as if they were `marqueeOn="hover"`, to allow disabled (and thus,
			 * unfocusable) components to marquee.
			 *
			 * @type {Boolean}
			 * @public
			 */
			disabled: PropTypes.bool,

			/**
			 * Forces the `direction` of the marquee.
			 *
			 * Valid values are `'rtl'`, `'ltr'`, and `'locale'`. This includes non-text elements as well.
			 * The default behavior, if this prop is unset, is to evaluate the text content for
			 * directionality using {@link i18n/util.isRtlText}.
			 *
			 * If `'locale'`, the `direction` is determined by the locale, same as {@link ui/Marquee.MarqueeDecorator.rtl}.
			 * In other words, it will not consider the text content for determining the direction.
			 *
			 * @type {String}
			 * @public
			 */
			forceDirection: PropTypes.oneOf(['rtl', 'ltr', 'locale']),

			/**
			 * The current locale as a
			 * {@link https://tools.ietf.org/html/rfc5646|BCP 47 language tag}.
			 *
			 * @type {String}
			 * @public
			 */
			locale: PropTypes.string,

			/**
			 * Number of milliseconds to wait before starting marquee when `marqueeOn` is `'hover'` or
			 * `'focus'` or before restarting any marquee.
			 *
			 * @type {Number}
			 * @default 1000
			 * @public
			 */
			marqueeDelay: PropTypes.number,

			/**
			 * Disables all marquee behavior and removes supporting markup.
			 *
			 * @type {Boolean}
			 */
			marqueeDisabled: PropTypes.bool,

			/**
			 * Number of text lines that stay visible when the decorator is configured with
			 * `orientation: 'vertical'`.
			 *
			 * @type {Number}
			 * @default 3
			 * @public
			 */
			marqueeMaxLines: PropTypes.number,

			/**
			 * Determines what triggers the marquee to start its animation.
			 *
			 * @type {('focus'|'hover'|'render')}
			 * @default 'focus'
			 * @public
			 */
			marqueeOn: PropTypes.oneOf(['focus', 'hover', 'render']),

			/**
			 * Number of milliseconds to wait before starting marquee the first time.
			 *
			 * Has no effect if `marqueeOn` is not `'render'`
			 *
			 * @type {Number}
			 * @default 1000
			 * @public
			 */
			marqueeOnRenderDelay: PropTypes.number,

			/**
			 * Number of milliseconds to wait before resetting the marquee position after it
			 * finishes.
			 *
			 * A minimum of 40 milliseconds is enforced.
			 *
			 * @type {Number}
			 * @default 1000
			 * @public
			 */
			marqueeResetDelay: PropTypes.number,

			/**
			 * Amount of spacing between the instances of the content when animating.
			 *
			 * May either be a number indicating the number of pixels or a string indicating the
			 * percentage relative to the width of the component.
			 *
			 * *Note:* When using a number, the value should be based on 1920x1080 display and
			 * will be scaled automatically for the current resolution using {@link ui/resolution}.
			 *
			 * @type {String | Number}
			 * @default '50%'
			 * @public
			 */
			marqueeSpacing: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),

			/**
			 * Rate of marquee measured in pixels/second.
			 *
			 * @type {Number}
			 * @default 60
			 * @public
			 */
			marqueeSpeed: PropTypes.number,

			/**
			 * Used to signal for a remeasurement inside of marquee.
			 *
			 * The value must change for the remeasurement to take place. The value
			 * type is `any` because it does not matter. It is only used to check for changes.
			 *
			 * @private
			 */
			remeasure: PropTypes.any,

			/**
			 * Indicates the text directionality of the current locale is right-to-left
			 *
			 * @type {String}
			 * @public
			 */
			rtl: PropTypes.bool
		};

		static defaultProps = {
			marqueeDelay: 1000,
			marqueeMaxLines: 3,
			marqueeOn: 'focus',
			marqueeOnRenderDelay: 1000,
			marqueeResetDelay: 1000,
			marqueeSpacing: '50%',
			marqueeSpeed: 60
		};

		static contextType = MarqueeControllerContext;

		constructor (props: Record<string, any>) {
			super(props);

			checkPropTypes(this, props);

			this.state = {
				animating: false,
				overflow: 'ellipsis',
				promoted: false,
				rtl: determineTextDirection(null, props.rtl, props.forceDirection)
			};
			this.sync = false;
			this.timerState = TimerState.CLEAR;
			this.distance = null;
			this.contentFits = null;
			this.resizeRegistry = null;
			this.resizeObserver = null;
			this.hasStartedRender = false;
			this.clipHeight = 0;
			this.measuredLayout = null;
			this.measurer = null;
			this.duplicateNode = null;
			this.removeFonts = null;
		}

		componentDidMount () {
			if (this.context && this.context.register) {
				this.sync = true;
				this.context.register(this, {
					restart: this.restart,
					start: this.start,
					stop: this.stop
				});
			}

			this.validateTextDirection();
			if (typeof ResizeObserver === 'function' && this.node) {
				this.resizeObserver = new ResizeObserver(() => {
					this.handleResize();
				});
				this.resizeObserver.observe(this.node);
			}

			if (this.isVertical()) {
				this.watchFonts();
			}

			if (this.props.marqueeOn === 'render') {
				if (!this.props.marqueeDisabled) {
					this.hasStartedRender = true;
				}
				this.startAnimation(this.props.marqueeOnRenderDelay);
			}
			on('keydown', this.handlePointerHide, document);
		}

		componentDidUpdate (prevProps: Record<string, any>) {
			const {children, disabled, forceDirection, locale, marqueeOn, marqueeDisabled, marqueeSpacing, marqueeMaxLines, marqueeSpeed, rtl} = this.props;
			let forceRestartMarquee = false;

			checkPropTypes(this, this.props, prevProps);
			if (!prevProps.marqueeDisabled && marqueeDisabled && this.isVertical()) {
				this.isFocused = false;
				this.isHovered = false;
			}
			if (
				prevProps.locale !== locale ||
				prevProps.rtl !== rtl ||
				prevProps.marqueeSpacing !== marqueeSpacing ||
				prevProps.marqueeMaxLines !== marqueeMaxLines ||
				!shallowEqual(prevProps.children, children) ||
				(invalidateProps && didPropChange(invalidateProps, prevProps, this.props))
			) {
				forceRestartMarquee = marqueeOn === 'render' || (
					this.sync && (this.state.animating || this.timerState > TimerState.CLEAR)
				);

				if (forceRestartMarquee && marqueeOn === 'render') {
					this.hasStartedRender = false;
				}

				this.invalidateMetrics();
				this.cancelAnimation(forceRestartMarquee);
				if (forceRestartMarquee && marqueeOn === 'focus') {
					this.resetAnimation();
				}
			} else if (
				prevProps.marqueeOn !== marqueeOn ||
				prevProps.marqueeDisabled !== marqueeDisabled ||
				prevProps.marqueeSpeed !== marqueeSpeed ||
				prevProps.forceDirection !== forceDirection
			) {
				if (prevProps.marqueeDisabled && !marqueeDisabled) {
					this.invalidateMetrics();
				}
				if (
					this.sync ||
					this.state.animating ||
					this.state.promoted ||
					this.timerState !== TimerState.CLEAR
				) {
					this.cancelAnimation();
				}
				if (marqueeOn === 'render' && !marqueeDisabled) {
					this.hasStartedRender = false;
				}
			} else if (disabled && this.isHovered && marqueeOn === 'focus' && this.sync) {
				this.context!.enter();
			}

			this.validateTextDirection();
			if (forceRestartMarquee || this.shouldStartMarquee()) {
				this.tryStartingAnimation(this.props.marqueeOn === 'render' ? this.props.marqueeOnRenderDelay : this.props.marqueeDelay);
			}
			this.syncVerticalDuplicate();
		}

		componentWillUnmount () {
			this.clearTimeout();
			this.promoteJob.stop();
			this.demoteJob.stop();
			if (this.sync) {
				this.context!.unregister(this);
			}

			if (this.resizeRegistry) {
				this.resizeRegistry.unregister();
			}

			if (this.resizeObserver) {
				this.resizeObserver.disconnect();
				this.resizeObserver = null;
			}

			off('keydown', this.handlePointerHide, document);
			if (this.removeFonts) this.removeFonts();
		}

		/** The additional trailing space, in pixels, appended between the content and its duplicate. */
		spacing: number = 0;

		/** Whether the pointer is currently over the marqueeing node. */
		isHovered: boolean = false;

		/** Whether the marqueeing node (or a descendant) currently has focus. */
		isFocused: boolean = false;

		/** The DOM node hosting the marqueeing content, set via {@link ui/Marquee.MarqueeDecorator#cacheNode|cacheNode}. */
		node: HTMLElement | null = null;

		/** Handle for the pending start/reset timeout, or `null` when none is pending. */
		timer: number | null = null;

		/** Whether marqueeing is being coordinated by a `MarqueeController` ancestor. */
		sync!: boolean;

		/** Which phase, if any, of the start/reset timer sequence is currently pending. */
		timerState!: number;

		/** Distance, in pixels, the content must travel to fully reveal itself, or `null` until measured. */
		distance!: number | null;

		/** Whether the content already fits without needing to marquee, or `null` until measured. */
		contentFits!: boolean | null;

		/** Handle returned by the `ResizeContext` registration, used to unregister on unmount. */
		resizeRegistry!: RegistryController | null;

		/** Observes the marqueeing node for size changes when `ResizeObserver` is available. */
		resizeObserver!: ResizeObserver | null;

		/** Whether the initial mount-time measurement/render pass has started. */
		hasStartedRender!: boolean;

		/** Height, in pixels, of the visible lines of a vertical marquee. */
		clipHeight!: number;

		/** Width and text size at the last vertical measurement, used to ignore irrelevant resizes. */
		measuredLayout!: string | null;

		/** Hidden node used to measure the wrapped content of a vertical marquee. */
		measurer!: HTMLElement | null;

		/** Node holding the duplicate of the content of a vertical marquee. */
		duplicateNode!: HTMLElement | null;

		/** Removes the font loading listener, when one has been added. */
		removeFonts!: (() => void) | null;

		context: MarqueeControllerContextValue | null = null;

		promoteJob = new Job(() => {
			if (this.contentFits === false) {
				this.setState(state => state.promoted ? null : {promoted: true});
			}
		}, 0);

		demoteJob = new Job(() => {
			this.setState(state => (!state.animating && state.promoted) ? {promoted: false} : null);
		}, 0);

		demote () {
			this.promoteJob.stop();
			if (this.state.promoted) {
				this.demoteJob.idle();
			}
		}

		promote (delay = this.props.marqueeDelay) {
			this.demoteJob.stop();
			this.promoteJob.startAfter(Math.max(0, delay - 200));
		}

		/*
		 * Clears the timer
		 *
		 * @returns {undefined}
		 */
		clearTimeout () {
			if (window && this.timer) {
				window.clearTimeout(this.timer);
				this.timer = null;
			}
			this.timerState = TimerState.CLEAR;
		}

		/*
		 * Starts a new timer
		 *
		 * @param {Function} fn   Callback
		 * @param {Number}   time Delay in milliseconds
		 * @returns {undefined}
		 */
		setTimeout (fn: (...args: any[]) => void, time = 0, state = TimerState.CLEAR) {
			this.clearTimeout();
			if (window) {
				this.timerState = state;
				this.timer = window.setTimeout(() => {
					this.timerState = TimerState.CLEAR;
					fn();
				}, time);
			}
		}

		/*
		 * Checks to see if the children changed during a condition that should cause us to re-check
		 * the animation state
		 *
		 * @returns {Boolean} - `true` if a possible marquee condition exists
		 */
		shouldStartMarquee () {
			const {disabled, marqueeDisabled, marqueeOn} = this.props;
			return !marqueeDisabled && (
				(marqueeOn === 'render' && !this.hasStartedRender) ||
				!this.sync && (
					(this.isFocused && marqueeOn === 'focus' && !disabled) ||
					(this.isHovered && (marqueeOn === 'hover' || marqueeOn === 'focus' && disabled))
				)
			);
		}

		/*
		 * Invalidates marquee metrics requiring them to be recalculated
		 *
		 * @returns {undefined}
		 */
		invalidateMetrics () {
			this.spacing = 0;
			// Null distance is the special value to allow recalculation
			this.distance = null;
			// Assume the marquee does not fit until calculations show otherwise
			this.contentFits = null;

			this.setState(state => {
				if (state.overflow === 'ellipsis' && state.promoted === false) return null;

				return {
					overflow: 'ellipsis',
					promoted: false
				};
			});
		}

		moveChildren (from: any, to: any) {
			while (from.childNodes.length) {
				to.appendChild(from.childNodes.item(0));
			}
		}

		measureWidths () {
			// `this.node` is set by the `cacheNode` ref callback before `measureWidths` is ever
			// invoked (only called from lifecycle methods that run after mount).
			const node = this.node!;

			if (node.querySelector(`.${componentCss.marquee}`)) {
				warning(false, 'Marquee should not be nested inside another Marquee');

				return {scrollWidth: node.scrollWidth, width: node.getBoundingClientRect().width};
			}

			// move all the children into the wrapper node ...
			const wrapper = document.createElement('span');
			this.moveChildren(node, wrapper);
			node.appendChild(wrapper);

			// measure it to find the precise floating point width of the content ...
			const {width: scrollWidth} = wrapper.getBoundingClientRect();
			const {width} = node.getBoundingClientRect();

			// and move all the children back and remove the wrapper
			node.removeChild(wrapper);
			this.moveChildren(wrapper, node);

			return {scrollWidth, width};
		}

		isVertical () {
			return vertical;
		}

		visibleLines () {
			const {marqueeMaxLines} = this.props;
			return Number.isFinite(marqueeMaxLines) && marqueeMaxLines > 0 ? Math.floor(marqueeMaxLines) : 1;
		}

		cacheMeasurer = (node: HTMLElement | null) => {
			this.measurer = node;
		};

		cacheDuplicate = (node: HTMLElement | null) => {
			this.duplicateNode = node;
		};

		watchFonts () {
			const fonts = typeof document !== 'undefined' ? document.fonts : null;
			if (!fonts || typeof fonts.addEventListener !== 'function') return;

			const onFonts = () => {
				if (this.state.animating || this.timerState !== TimerState.CLEAR) return;
				this.invalidateMetrics();
			};
			fonts.addEventListener('loadingdone', onFonts);
			this.removeFonts = () => fonts.removeEventListener('loadingdone', onFonts);
		}

		syncVerticalDuplicate () {
			if (!this.isVertical() || !this.state.promoted || !(this.distance! > 0)) return;

			const content = this.node;
			const duplicate = this.duplicateNode;
			if (content && duplicate && (duplicate.childNodes.length === 0 || duplicate.textContent !== content.textContent)) {
				cloneContentInto(content, duplicate);
			}
		}

		calculateVerticalMetrics () {
			const content = this.node;
			const measurer = this.measurer;
			if (!content || !measurer || this.distance != null || this.props.marqueeDisabled) return;

			cloneContentInto(content, measurer);

			let metrics;
			try {
				metrics = measureNode(measurer, this.visibleLines());
			} finally {
				measurer.replaceChildren();
			}

			const basis = metrics.clipHeight > 0 ? metrics.clipHeight : metrics.lineHeight * this.visibleLines();
			this.spacing = this.getSpacing(basis);
			this.distance = metrics.overflows ? round2(metrics.contentHeight + this.spacing) : 0;
			this.contentFits = !this.shouldAnimate(this.distance);
			this.clipHeight = metrics.clipHeight;

			const overflow = this.calculateTextOverflow(this.distance);
			this.setState(state => state.overflow === overflow ? null : {overflow});
		}

		/*
		 * Determines if the component should marquee and the distance to animate
		 *
		 * @returns {undefined}
		 */
		calculateMetrics () {
			if (this.isVertical()) {
				this.calculateVerticalMetrics();
				return;
			}

			const node = this.node;

			// TODO: absolute showing check (or assume that it won't be rendered if it isn't showing?)
			if (node && this.distance == null && !this.props.marqueeDisabled) {
				const {width, scrollWidth} = this.measureWidths();

				this.spacing = this.getSpacing(width);
				this.distance = this.calculateDistance(width, scrollWidth, this.spacing);
				this.contentFits = !this.shouldAnimate(this.distance);

				const overflow = this.calculateTextOverflow(this.distance);
				this.setState(state => {
					return state.overflow === overflow ? null : {overflow};
				});
			}
		}

		/*
		 * Calculates the distance the marquee must travel to reveal all of the content
		 *
		 * @param	{Number}  width        Width of the node
		 * @param	{Number}  scrollWidth  Width of the node if it were unbounded
		 * @param	{Number}  spacing      Horizontal spacing
		 * @returns	{Number}               Distance to travel in pixels
		 */
		calculateDistance (width: number, scrollWidth: number, spacing: number) {
			const overflow = scrollWidth - width;

			if (this.shouldAnimate(overflow)) {
				return scrollWidth + spacing;
			}

			return 0;
		}

		/*
		 * A custom overflow-determining method to reflect real-world truncation/ellipsis
		 * calculation. This catches an edge case that the browser typically does not, where the
		 * size of the text area is the same size as the container (zero distance difference), but
		 * the browser still inserts an ellipsis due to a non-visible part of the last glyph's
		 * render box overflowing the parent container size.
		 * This scenario should not induce a marquee animation or ellipsis, so we directly set
		 * Marquee to not use an ellipsis, and instead just clip the non-visible part of the glyph.
		 *
		 * @param	{Number}	distance	Amount of overflow in pixels
		 * @returns	{String}				text-overflow value
		 */
		calculateTextOverflow (distance: number) {
			return distance === 0 ? 'clip' : 'ellipsis';
		}

		getSpacing (width: number) {
			const {marqueeSpacing} = this.props;

			if (typeof marqueeSpacing === 'string') {
				if (/^\d+(\.\d+)?%$/.test(marqueeSpacing)) {
					return width * Number.parseFloat(marqueeSpacing) / 100;
				}

				// warning for invalid string value;
				return 0;
			}

			return scale(marqueeSpacing);
		}

		/*
		 * Calculates if the marquee should animate
		 *
		 * @param	{Number}	distance	Amount of overflow in pixels
		 * @returns	{Boolean}				`true` if it should animate
		 */
		shouldAnimate (distance: number) {
			return distance > 0;
		}

		/*
		 * Starts the animation without synchronizing
		 *
		 * @param	{Number}	[delay]	Milliseconds to wait before animating
		 * @returns	{undefined}
		 */
		start = (delay = this.props.marqueeDelay) => {
			if (this.props.marqueeDisabled) {
				// if marquee isn't necessary, do not set `animating` but return `true` to mark it
				// complete if it's synchronized so it doesn't block other instances.
				return true;
			} else if (this.isVertical() && (prefersReducedMotion() || !(this.props.marqueeSpeed > 0))) {
				this.calculateMetrics();
				return true;
			} else if (!this.state.animating) {
				// Don't need to worry about this.timerState because if we're sync, we were just
				// told to start, so our state is correct already. If we're not sync, this will
				// restart us anyhow. If we were waiting to tell sync to start us, someone else in
				// our group already did it.
				this.setTimeout(() => {
					this.calculateMetrics();
					if (this.contentFits === false) {
						this.setState({
							promoted: true,
							animating: true
						});
					} else if (this.sync) {
						this.context!.complete(this);
					}
				}, delay, TimerState.START_PENDING);
			}
		};

		/*
		 * Stops the animation
		 *
		 * @returns	{undefined}
		 */
		stop = () => {
			this.clearTimeout();

			if (this.isVertical()) {
				this.promoteJob.stop();
				this.demoteJob.stop();
				if (this.state.animating || this.state.promoted) {
					this.setState({
						animating: false,
						promoted: false
					});
				}
				return;
			}

			if (this.state.animating) {
				this.setState({
					animating: false
				});
			}

			this.demote();
		};

		/*
		 * Restarts the animation
		 *
		 * @returns	{undefined}
		 */
		restart = () => {
			this.restartAnimation();
		};

		/*
		 * Starts marquee animation with synchronization, if not already animating and a timer is
		 * not already active to start.
		 *
		 * @param {Number} [delay] Milliseconds to wait before animating
		 * @returns {undefined}
		 */
		tryStartingAnimation = (delay?: number) => {
			if (this.state.animating || this.timerState !== TimerState.CLEAR) return;

			this.startAnimation(delay);
		};

		/*
		 * Starts marquee animation with synchronization
		 *
		 * @param {Number} [delay] Milliseconds to wait before animating
		 * @returns {undefined}
		 */
		startAnimation = (delay?: number) => {
			this.promote(delay);
			if (this.sync) {
				// If we're running a timer for anything, we should let that finish, unless it's
				// another syncstart request.  We should probably check to see if the start request
				// is further in the future than we are so we can choose the nearer one. But, we're
				// assuming the condition is we're waiting on render delay and someone just hovered
				// us, so we can start with the (hopefully) faster hover delay.
				if (this.timerState !== TimerState.CLEAR &&
						this.timerState !== TimerState.SYNCSTART_PENDING) {
					return;
				}
				this.setTimeout(() => {
					this.context!.start();
				}, delay, TimerState.SYNCSTART_PENDING);
			} else {
				this.start(delay);
			}
		};

		/*
		 * Resets the marquee and restarts it after `marqueeDelay` milliseconds.
		 *
		 * @returns {undefined}
		 */
		restartAnimation = (delay = MINIMUM_MARQUEE_RESET_DELAY) => {
			flushSync(() => {
				this.setState({
					animating: false
				});
			});
			// synchronized Marquees defer to the controller to restart them
			if (this.sync) {
				// Even in sync mode, it is necessary to apply a minimum reset delay.
				// In detail, the timer with 40ms delay needs to be applied only when marqueeDelay is less than 40,
				// but for consistency, we decided to apply 40ms in all cases.
				this.setTimeout(() => {
					this.context!.complete(this);
				}, MINIMUM_MARQUEE_RESET_DELAY, TimerState.RESET_PENDING);
			} else if (!this.state.animating) {
				this.startAnimation(delay);
			}
		};

		/*
		 * Resets and restarts the marquee after `marqueeResetDelay` milliseconds
		 *
		 * @returns {undefined}
		 */
		resetAnimation = () => {
			const delay = Math.max(MINIMUM_MARQUEE_RESET_DELAY, this.props.marqueeResetDelay + this.props.marqueeDelay);
			// If we're already timing a start action, don't reset.  Start actions will clear us if
			// sync.
			if (this.timerState === TimerState.CLEAR) {
				// If invoked immediately, the setState call in restartAnimation is batched and will
				// break any non-marquee-on-render instances because the subsequent startAnimation
				// isn't invoked. By setting a brief timeout, we decouple from the `onTransitionEnd`
				// event and setState is synchronous allowing the startAnimation to be called
				// immediately.
				//
				// This would be better moved into componentDidUpdate with more expansive state
				// values to indicate we need to reset an animation vs starting fresh.
				this.setTimeout(() => {
					this.restartAnimation(delay);
				}, 0, TimerState.RESET_PENDING);
			}
		};

		/*
		 * Cancels the marquee
		 *
		 * @returns {undefined}
		 */
		cancelAnimation = (retryStartingAnimation = false) => {
			if (this.sync) {
				this.context!.cancel(retryStartingAnimation);
				return;
			}

			this.stop();
		};

		handleResize = () => {
			if (this.node && !this.props.marqueeDisabled) {
				if (this.isVertical()) {
					// Toggling the line clamp only changes the height. A new width or text size can rewrap.
					const {fontSize, lineHeight} = window.getComputedStyle(this.node);
					const layout = `${round2(this.node.getBoundingClientRect().width)} ${fontSize} ${lineHeight}`;
					if (layout === this.measuredLayout) return;
					this.measuredLayout = layout;
				}

				this.invalidateMetrics();
				if (this.state.animating) {
					this.cancelAnimation();
					this.resetAnimation();
				}
			}
		};

		handleMarqueeComplete = () => {
			// Snap back before the reset timer so a vertical pause is visible immediately.
			// The reset itself stays on a timeout so the restart is not batched with this update.
			if (this.isVertical() && this.state.animating) {
				this.setState({animating: false});
			}
			this.resetAnimation();
		};

		handleFocus = (ev: any) => {
			this.isFocused = true;
			if (!this.sync) {
				if (!this.state.animating) {
					if (this.isVertical() && this.contentFits === true) {
						this.invalidateMetrics();
					}
					this.startAnimation();
				}
			}
			forwardFocus(ev, this.props);
		};

		handleBlur = (ev: any) => {
			this.promoteJob.stop();
			forwardBlur(ev, this.props);
			if (this.isFocused) {
				this.isFocused = false;
				if (!this.sync && !(this.isHovered && this.props.marqueeOn === 'hover')) {
					this.cancelAnimation();
				}
			}
		};

		handleEnter = (ev: any) => {
			this.isHovered = true;
			if (this.props.marqueeOn === 'hover') {
				if (this.sync) {
					this.context!.enter();
				} else if (!this.state.animating) {
					this.startAnimation();
				}
			}
			forwardEnter(ev, this.props);
		};

		handleLeave = (ev: any) => {
			this.promoteJob.stop();
			this.handleUnhover();
			forwardLeave(ev, this.props);
		};

		handlePointerHide = ({keyCode}: {keyCode: number}) => {
			if (is('pointerHide', keyCode)) {
				this.handleUnhover();
			}
		};

		handleUnhover () {
			this.isHovered = false;
			if (this.props.marqueeOn === 'hover') {
				if (this.sync) {
					this.context!.leave();
				} else {
					this.cancelAnimation();
				}
			}
		}

		cacheNode = (node: any) => {
			this.node = node;
		};

		validateTextDirection () {
			this.setState((state, props) => {
				const rtl = determineTextDirection(this.node, props.rtl, props.forceDirection);
				return state.rtl === rtl ? null : {rtl};
			});
		}

		renderMarquee () {
			const {
				alignment,
				children,
				css: instanceCss,
				disabled,
				marqueeOn,
				marqueeSpeed,
				...rest
			}: Record<string, any> = this.props;

			const marqueeOnFocus = marqueeOn === 'focus';
			const marqueeOnHover = marqueeOn === 'hover';
			const marqueeOnRender = marqueeOn === 'render';
			const mergedCss = mergeCss(css, instanceCss);

			if (marqueeOnFocus) {
				rest[focus] = this.handleFocus;
			}

			// TODO: cancel others on hover
			if (marqueeOnHover || marqueeOnFocus) {
				rest[enter] = this.handleEnter;
				rest[leave] = this.handleLeave;
			}

			if (marqueeOnRender) {
				rest[enter] = this.handleEnter;
			}

			delete rest.forceDirection;
			delete rest.locale;
			delete rest.marqueeCentered;
			delete rest.marqueeDelay;
			delete rest.marqueeDisabled;
			delete rest.marqueeOnRenderDelay;
			delete rest.marqueeSpacing;
			delete rest.marqueeResetDelay;
			delete rest.marqueeSpeed;
			delete rest.marqueeMaxLines;
			delete rest.remeasure;
			delete rest.rtl;
			// The css prop styles the wrapped component. Only the marquee gets the merged map.
			// A DOM element has no css prop, so the map would end up as an attribute.
			if (instanceCss != null && typeof Wrapped !== 'string') {
				rest.css = instanceCss;
			}

			return (
				<Wrapped {...rest} onBlur={this.handleBlur} disabled={disabled}>
					<MarqueeComponent
						alignment={alignment}
						animating={this.state.animating}
						clientRef={this.cacheNode}
						clipHeight={this.clipHeight}
						css={mergedCss}
						distance={this.distance}
						duplicateRef={this.cacheDuplicate}
						maxLines={this.visibleLines()}
						measurerRef={this.cacheMeasurer}
						onMarqueeComplete={this.handleMarqueeComplete}
						orientation={orientation}
						overflow={this.state.overflow}
						spacing={this.spacing}
						rtl={this.state.rtl}
						speed={marqueeSpeed}
						willAnimate={this.state.promoted}
					>
						{children}
					</MarqueeComponent>
				</Wrapped>
			);
		}

		renderWrapped () {
			const props: Record<string, any> = Object.assign({}, this.props);

			delete props.alignment;
			delete props.forceDirection;
			delete props.locale;
			delete props.marqueeCentered;
			delete props.marqueeDelay;
			delete props.marqueeDisabled;
			delete props.marqueeOn;
			delete props.marqueeOnRenderDelay;
			delete props.marqueeSpacing;
			delete props.marqueeResetDelay;
			delete props.marqueeSpeed;
			delete props.marqueeMaxLines;
			delete props.remeasure;
			delete props.rtl;
			// Keep css for a wrapped component that styles itself with it, as when the marquee runs.
			if (typeof Wrapped === 'string') {
				delete props.css;
			}

			return <Wrapped {...props} />;
		}

		render () {
			return (
				<ResizeContext.Consumer>
					{(register) => {
						if (!this.resizeRegistry && register) {
							this.resizeRegistry = register(this.handleResize);
						}

						if (this.props.marqueeDisabled) {
							return this.renderWrapped();
						} else {
							return this.renderMarquee();
						}
					}}
				</ResizeContext.Consumer>
			);
		}
	};
});

export default MarqueeDecorator;
export {
	MarqueeDecorator
};
