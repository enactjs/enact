import hoc from '@enact/core/hoc';
import {getFragmentHostNode} from '@enact/core/internal/fragmentHost';
import {checkPropTypes} from '@enact/core/util';
import {Fragment, useCallback, useLayoutEffect, useRef} from 'react';
import PropTypes from 'prop-types';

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

		const {onVoice, ...rest} = props;
		const childRef = useRef(null);
		const fragmentNodeRef = useRef(null);

		const getNode = useCallback((node) => {
			if (node && !(node.hasAttribute('data-webos-voice-event-target') || node.hasAttribute('data-webos-voice-intent'))) {
				return node.querySelector('[data-webos-voice-event-target]') || node.querySelector('[data-webos-voice-intent]');
			}

			return node;
		}, []);

		useLayoutEffect(() => {
			const child = childRef.current;
			const childElement = child && child.nodeType === window.Node.ELEMENT_NODE ? child : null;
			const root = getFragmentHostNode(fragmentNodeRef.current);

			const searchRoot = root && (!childElement || root.contains(childElement)) ? root : childElement;
			const target = getNode(searchRoot);

			if (target) target.addEventListener('webOSVoice', onVoice);

			return () => {
				if (target) target.removeEventListener('webOSVoice', onVoice);
			};
		}, [getNode, onVoice]);

		return (
			<Fragment ref={fragmentNodeRef}>
				<Wrapped {...rest} ref={childRef} />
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
