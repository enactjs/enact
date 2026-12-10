import hoc from '@enact/core/hoc';
import {fragmentContains, getFragmentHostNode} from '@enact/core/internal/fragmentHost';
import {checkPropTypes} from '@enact/core/util';
import {Fragment, useLayoutEffect, useRef} from 'react';
import PropTypes from 'prop-types';

// Ordered by priority: an explicit event target wins over an intent node.
const voiceTargetSelectors = ['[data-webos-voice-event-target]', '[data-webos-voice-intent]'];

const isVoiceTarget = (node) => voiceTargetSelectors.some((selector) => node.matches(selector));

/*
 * Finds the node that should receive `webOSVoice` for the fragment's content.
 *
 * Checks the fragment's first host root and its descendants first. When that root has no voice
 * target, looks in the fragment's later host roots (siblings of the first root that belong to the
 * fragment), so a wrapped component that renders its voice target after another root still works.
 */
const findVoiceTarget = (fragment) => {
	const root = getFragmentHostNode(fragment);

	if (!root) {
		return null;
	}

	if (isVoiceTarget(root)) {
		return root;
	}

	for (const selector of voiceTargetSelectors) {
		const node = root.querySelector(selector);
		if (node) {
			return node;
		}
	}

	// A mounted host root always has a parent (at least the React container).
	for (const selector of voiceTargetSelectors) {
		for (const node of root.parentNode.querySelectorAll(selector)) {
			if (fragmentContains(fragment, node)) {
				return node;
			}
		}
	}

	return null;
};

/**
 * VoiceControlDecorator is a higher-order component that adds a callback for voice event
 * to its wrapped component.
 *
 * By default, `onVoice` handler will be added to the node where `data-webos-voice-intent` attribute is declared.
 * In addition, if you need to specify a target node, `data-webos-voice-event-target` attribute can be used.
 *
 * Usage:
 * ```
 * import {Component} from 'react';
 * import Item from '@enact/moonstone/Item';
 * import {VoiceControlDecorator} from '@enact/webos/speech';
 *
 * const VoiceDiv = VoiceControlDecorator('div');
 * const VoiceItem = VoiceControlDecorator(Item);
 *
 * class Sample extends Component {
 *   handlePlayListControl = (e) => {
 *     const {intent, control} = e.detail;
 *     // Change the app status refer to the `control` value.
 *   }
 *
 *   handlePlayContent = (e) => {
 *     const {intent, value} = e.detail;
 *     // Play content
 *   }
 *
 *   render () {
 *     return(
 *       <div>
 *         <VoiceDiv
 *           data-webos-voice-intent='PlayListControl'
 *           onVoice={this.handlePlayListControl}
 *         />
 *         <VoiceItem
 *           data-webos-voice-intent='Select PlayContent'
 *           onVoice={this.handlePlayContent}
 *         >
 *           The Dark Knight
 *         </VoiceItem>
 *       </div>
 *     );
 *   }
 * }
 * ```
 *
 * @class VoiceControlDecorator
 * @memberof webos/speech
 * @hoc
 * @public
 */
const VoiceControlDecorator = hoc((config, Wrapped) => {
	// eslint-disable-next-line no-shadow
	const VoiceControlDecorator = (props) => {
		checkPropTypes(VoiceControlDecorator, props);

		// `rest` keeps the consumer's `ref` (a regular prop in React 19), so it still reaches `Wrapped`.
		const {onVoice, ...rest} = props;
		const fragmentNodeRef = useRef(null);

		useLayoutEffect(() => {
			const target = findVoiceTarget(fragmentNodeRef.current);

			if (target) target.addEventListener('webOSVoice', onVoice);

			return () => {
				if (target) target.removeEventListener('webOSVoice', onVoice);
			};
		}, [onVoice]);

		return (
			<Fragment ref={fragmentNodeRef}>
				<Wrapped {...rest} />
			</Fragment>
		);
	};

	VoiceControlDecorator.displayName = 'VoiceControlDecorator';
	VoiceControlDecorator.propTypes = /** @lends webos/speech.VoiceControlDecorator.prototype */ {
		/**
		 * Callback to be executed when a wrapped element's `data-webos-voice-intent` is activated.
		 *
		 * @type {Function}
		 * @required
		 * @public
		 */
		onVoice: PropTypes.func.isRequired
	};

	return VoiceControlDecorator;
});

export default VoiceControlDecorator;
export {
	VoiceControlDecorator
};
