import {on, off} from '@enact/core/dispatcher';
import {checkPropTypes} from '@enact/core/util';
import {forwardCustom, forProp, handle, oneOf, stop, forEventProp} from '@enact/core/handle';
import useHandlers from '@enact/core/useHandlers';
import classNames from 'classnames';
import invariant from 'invariant';
import PropTypes from 'prop-types';
import {cloneElement, use, useLayoutEffect, useRef, useState} from 'react';
import ReactDOM from 'react-dom';

import Cancelable from '../Cancelable';

import {FloatingLayerContext} from './FloatingLayerDecorator';
import Scrim from './Scrim';

import css from './FloatingLayer.module.less';

// Keeps the floating layer node scrolled to its origin
const handleScroll = (ev) => {
	const {currentTarget} = ev;
	currentTarget.scrollTop = 0;
	currentTarget.scrollLeft = 0;
};

const handleClose = handle(
	forProp('open', true),
	forwardCustom('onDismiss')
);

const handleClick = handle(
	forProp('noAutoDismiss', false),
	forProp('open', true),
	forwardCustom('onDismiss', () => ({detail: {inputType: 'click'}}))
);

const handleNotify = oneOf(
	[forEventProp('action', 'close'), handleClose],
	[forEventProp('action', 'mount'), (ev, props, {setFloatingLayer}) => setFloatingLayer(ev)]
);

const floatingLayerHandlers = {
	handleClick,
	handleNotify
};

/**
 * A component that creates an entry point to the new render tree.
 *
 * This is used for modal components such as popups.
 *
 * @function FloatingLayerBase
 * @memberof ui/FloatingLayer
 * @ui
 * @public
 */
function FloatingLayerBase ({
	children,
	className,
	floatLayerClassName = 'enact-fit enact-clip enact-untouchable',
	floatLayerId = 'floatLayer',
	noAutoDismiss = false,
	onClose,
	onDismiss,
	onOpen,
	open = false,
	scrimType = 'translucent',
	...rest
}) {
	// Props, including the resolved defaults, passed to the forwarded event handlers
	const props = {
		children,
		className,
		floatLayerClassName,
		floatLayerId,
		noAutoDismiss,
		onClose,
		onDismiss,
		onOpen,
		open,
		scrimType,
		...rest
	};
	checkPropTypes(FloatingLayerBase, props);

	// The floating layer node reported by `FloatingLayerDecorator`
	const floatingLayerRef = useRef(null);
	// The node the layer is portaled into. Set once the layer is first ready to render.
	const [renderTarget, setRenderTarget] = useState(null);
	const readyToRender = renderTarget !== null;
	// `open` and `readyToRender` from the previous commit, to detect transitions
	const prevRef = useRef({open, readyToRender});

	const prepareToRender = () => {
		if (readyToRender) return;

		invariant(
			floatingLayerRef.current,
			'FloatingLayer cannot be used outside the subtree of a FloatingLayerDecorator'
		);

		setRenderTarget(floatingLayerRef.current);
	};

	const setFloatingLayer = ({floatingLayer}) => {
		const isNewLayer = !floatingLayerRef.current && floatingLayer;
		floatingLayerRef.current = floatingLayer;

		// the first time we have a valid floating layer container and this instance is set to open,
		// we need to render the layer.
		if (isNewLayer && open && !readyToRender) {
			prepareToRender();
		} else if (readyToRender && floatingLayer && floatingLayer !== renderTarget) {
			// once rendered, follow the container if it reports a different node
			setRenderTarget(floatingLayer);
		}
	};

	const handlers = useHandlers(floatingLayerHandlers, props, {setFloatingLayer});
	const registerFloatingLayer = use(FloatingLayerContext);

	// Must register first in order to obtain the floating layer node reference before trying
	// to render into it
	useLayoutEffect(() => {
		let controller = null;

		if (registerFloatingLayer && typeof registerFloatingLayer === 'function') {
			controller = registerFloatingLayer(handlers.handleNotify);
		}

		return () => {
			floatingLayerRef.current = null;

			if (controller) {
				controller.unregister();
			}
		};
	}, [handlers, registerFloatingLayer]);

	useLayoutEffect(() => {
		if (!renderTarget) return;

		on('scroll', handleScroll, renderTarget);

		return () => off('scroll', handleScroll, renderTarget);
	}, [renderTarget]);

	// Without a scrim, a click anywhere outside the layer dismisses it while it is open
	useLayoutEffect(() => {
		if (scrimType !== 'none' || !open) return;

		on('click', handlers.handleClick);

		return () => off('click', handlers.handleClick);
	}, [handlers, open, scrimType]);

	// Runs after every commit to detect open/ready transitions and forward `onOpen`/`onClose`.
	// On the first commit the previous values equal the current ones, so nothing is forwarded.
	useLayoutEffect(() => {
		const {open: prevOpen, readyToRender: prevReadyToRender} = prevRef.current;
		prevRef.current = {open, readyToRender};

		if (prevOpen && !open) {
			// when open changes to false, forward close
			forwardCustom('onClose')(null, props);
		} else if (!prevOpen && open && !readyToRender) {
			// when open changes to true and node hasn't rendered, render it
			prepareToRender();
		} else if (readyToRender && (!prevReadyToRender || (open && !prevOpen))) {
			// when node has been rendered and either it was just rendered in this update cycle or
			// the open prop changed in this cycle, forward open
			forwardCustom('onOpen')(null, props);
		}
	});

	const stopPropagation = (ev) => {
		ev.nativeEvent.stopImmediatePropagation();

		if (children.props.onClick) {
			children.props.onClick();
		}
	};

	if (open && readyToRender) {
		const mergedClassName = classNames(floatLayerClassName, css.floatingLayer, className);

		return ReactDOM.createPortal(
			<div className={mergedClassName} {...rest}>
				{scrimType !== 'none' ? <Scrim type={scrimType} onClick={handlers.handleClick} /> : null}
				{cloneElement(children, {onClick: stopPropagation})}
			</div>,
			renderTarget
		);
	}

	return null;
}

FloatingLayerBase.displayName = 'FloatingLayer';

FloatingLayerBase.propTypes = /** @lends ui/FloatingLayer.FloatingLayerBase.prototype */ {
	/**
	 * CSS classes for FloatingLayer.
	 *
	 * @type {String}
	 * @default 'enact-fit enact-clip enact-untouchable'
	 * @public
	 */
	floatLayerClassName: PropTypes.string,

	/**
	 * Element id for floating layer.
	 *
	 * @type {String}
	 * @default 'floatLayer'
	 * @public
	 */
	floatLayerId: PropTypes.string,

	/**
	 * Prevents FloatingLayer from hiding when the user presses cancel/back (e.g. `ESC`) key or
	 * clicks outside the floating layer.
	 *
	 * @type {Boolean}
	 * @default false
	 * @public
	 */
	noAutoDismiss: PropTypes.bool,

	/**
	 * Called when floating layer is closed.
	 *
	 * @type {Function}
	 * @public
	 */
	onClose: PropTypes.func,

	/**
	 * Called when a closing action is invoked.
	 *
	 * These actions may include pressing cancel/back (e.g. `ESC`) key or programmatically closing
	 * by `FloatingLayerDecorator`. When cancel key is pressed, the function will only invoke if
	 * `noAutoDismiss` is set to `false`.
	 *
	 * When pressing `ESC` key, event payload carries `detail` property containing `inputType`
	 * value of `'key'`.
	 * When clicking outside the boundary of the popup, event payload carries `detail` property
	 * containing `inputType` value of `'click'`.
	 *
	 * @type {Function}
	 * @public
	 */
	onDismiss: PropTypes.func,

	/**
	 * Called when floating layer is opened. It will only be invoked for the first render.
	 *
	 * @type {Function}
	 * @public
	 */
	onOpen: PropTypes.func,

	/**
	 * Renders the floating layer and its components.
	 *
	 * @type {Boolean}
	 * @default false
	 * @public
	 */
	open: PropTypes.bool,

	/**
	 * The scrim type that overlays FloatingLayer.
	 *
	 * It can be either `'transparent'`, `'translucent'`, or `'none'`.
	 *
	 * @type {String}
	 * @default 'translucent'
	 * @public
	 */
	scrimType: PropTypes.oneOf(['transparent', 'translucent', 'none'])
};

const handleCancel = handle(
	// can't use forProp safely since either could be undefined ~= false
	(ev, {open, noAutoDismiss, onDismiss}) => open && !noAutoDismiss && onDismiss,
	forwardCustom('onDismiss', () => ({detail: {inputType: 'key'}})),
	stop
);

/**
 * FloatingLayer that mixes {@link ui/Cancelable.Cancelable} to handle FloatingLayer dismissal.
 *
 * This is used for modal components such as popups.
 *
 * @class FloatingLayer
 * @memberof ui/FloatingLayer
 * @ui
 * @extends ui/FloatingLayer.FloatingLayerBase
 * @mixes ui/Cancelable.Cancelable
 * @public
 */
const FloatingLayer = Cancelable({modal: true, onCancel: handleCancel}, FloatingLayerBase);

export default FloatingLayer;
export {FloatingLayer, FloatingLayerBase};
