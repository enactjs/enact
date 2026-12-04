import hoc from '@enact/core/hoc';
import {WithRef} from '@enact/core/internal/WithRef';
import {checkPropTypes} from '@enact/core/util';
import {useLayoutEffect, useRef} from 'react';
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
	const WithRefComponent = WithRef(Wrapped);

	// eslint-disable-next-line no-shadow
	const VoiceControlDecorator = (props) => {
		checkPropTypes(VoiceControlDecorator, props);

		const {onVoice, ...rest} = props;
		const nodeRef = useRef(null);

		useLayoutEffect(() => {
			let node = nodeRef.current;
			if (node && !(node.hasAttribute('data-webos-voice-event-target') || node.hasAttribute('data-webos-voice-intent'))) {
				node = node.querySelector('[data-webos-voice-event-target]') || node.querySelector('[data-webos-voice-intent]');
			}
			if (node) node.addEventListener('webOSVoice', onVoice);

			return () => {
				if (node) node.removeEventListener('webOSVoice', onVoice);
			};
		}, [onVoice]);

		return (
			<WithRefComponent {...rest} outermostRef={nodeRef} referrerName="VoiceControlDecorator" />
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
