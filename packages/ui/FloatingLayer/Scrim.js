import {checkPropTypes} from '@enact/core/util';
import {useLayoutEffect, useState} from 'react';
import PropTypes from 'prop-types';

import css from './Scrim.module.less';

const transparentClassName = css.scrim + ' enact-fit ' + css.transparent;
const translucentClassName = css.scrim + ' enact-fit ' + css.translucent;

// Stores references to any Scrim instances whose type is translucent to ensure that only the top-
// most Scrim is visible to avoid stacking scrims.
const scrimStack = [];

/**
 * Shows the top-most translucent scrim in the stack and hides all the others
 *
 * Syncing the whole stack, instead of only the scrims next to the one added or removed, keeps the
 * stack consistent when React runs effects out of the usual order (e.g. in `StrictMode`).
 *
 * @returns {undefined}
 * @private
 */
function updateScrimVisibility () {
	const last = scrimStack.length - 1;

	scrimStack.forEach((scrim, index) => {
		if (index === last) {
			scrim.show();
		} else {
			scrim.hide();
		}
	});
}

/**
 * Pushes a translucent scrim to the top of the stack and hiding the previously top
 *
 * @param {Object} scrim A scrim handle to add, providing the scrim's `show()` and `hide()` methods
 * @returns {undefined}
 * @private
 */
function pushTranslucentScrim (scrim) {
	scrimStack.push(scrim);
	updateScrimVisibility();
}

/**
 * Removes a translucent scrim from the stack. If the scrim was the top-most, removing it will show
 * the next scrim. If not, it will just be removed
 *
 * @param {Object} scrim A scrim handle to remove, as previously passed to `pushTranslucentScrim()`
 * @returns {undefined}
 * @private
 */
function removeTranslucentScrim (scrim) {
	const index = scrimStack.indexOf(scrim);

	if (index >= 0) {
		scrimStack.splice(index, 1);
		updateScrimVisibility();
	}
}

/**
 * {@link ui/FloatingLayer.Scrim} provides an overlay that will prevent taps from propagating
 * to the controls that it covers.
 *
 * @function Scrim
 * @memberof ui/FloatingLayer
 * @ui
 * @private
 */
function Scrim ({type = 'translucent', ...rest}) {
	checkPropTypes(Scrim, {type, ...rest});

	const [visible, setVisible] = useState(true);
	// A stable handle for this scrim, stored in `scrimStack` so other scrims can show or hide it
	const [scrim] = useState(() => ({
		show: () => setVisible(true),
		hide: () => setVisible(false)
	}));

	// Only translucent scrims are stacked; any other type is always visible
	if (type !== 'translucent' && !visible) {
		setVisible(true);
	}

	// Translucent scrims are added to the stack when they mount (hiding the previous top-most one)
	// and removed when they unmount or stop being translucent (showing the next one)
	useLayoutEffect(() => {
		if (type !== 'translucent') return;

		pushTranslucentScrim(scrim);

		return () => removeTranslucentScrim(scrim);
	}, [scrim, type]);

	if (visible) {
		const className = type === 'transparent' ? transparentClassName : translucentClassName;

		return (
			<div {...rest} className={className} />
		);
	}

	return null;
}

Scrim.propTypes = /** @lends ui/FloatingLayer.Scrim.prototype */ {
	/**
	 * Types of scrim. It can be either `'transparent'` or `'translucent'`.
	 *
	 * @type {String}
	 * @default `translucent`
	 * @public
	 */
	type: PropTypes.oneOf(['transparent', 'translucent'])
};

export default Scrim;
export {Scrim};
