import '@testing-library/jest-dom';
import {render, screen} from '@testing-library/react';
import {Component, createRef} from 'react';

import {VoiceControlDecorator} from '../VoiceControlDecorator';

const dispatchVoice = (node) => {
	node.dispatchEvent(new CustomEvent('webOSVoice', {
		bubbles: false,
		detail: {intent: 'Select'}
	}));
};

describe('VoiceControlDecorator', () => {
	test('should listen for webOSVoice on the wrapped node', () => {
		const onVoice = jest.fn();
		const VoiceDiv = VoiceControlDecorator('div');

		render(
			<VoiceDiv data-testid="voice" data-webos-voice-intent="Select" onVoice={onVoice} />
		);

		const voice = screen.getByTestId('voice');

		expect(document.querySelector('[data-withref-target]')).toBeNull();
		expect(voice).not.toHaveAttribute('data-withref-id');

		dispatchVoice(voice);

		expect(onVoice).toHaveBeenCalledTimes(1);
	});

	test('should hear webOSVoice dispatched on a nested voice target', () => {
		const onVoice = jest.fn();
		const Wrapped = (props) => (
			<div>
				<span {...props} />
			</div>
		);
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(
			<VoiceWrapped data-testid="target" data-webos-voice-intent="Select" onVoice={onVoice} />
		);

		dispatchVoice(screen.getByTestId('target'));

		expect(onVoice).toHaveBeenCalledTimes(1);
	});

	test('should ignore webOSVoice from a node that is not the voice target', () => {
		const onVoice = jest.fn();
		const Wrapped = (props) => (
			<div {...props}>
				<span data-testid="child" />
			</div>
		);
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(
			<VoiceWrapped data-testid="voice" data-webos-voice-intent="Select" onVoice={onVoice} />
		);

		dispatchVoice(screen.getByTestId('child'));

		expect(onVoice).not.toHaveBeenCalled();
	});

	test('should listen only to the first voice target', () => {
		const onVoice = jest.fn();
		const Wrapped = (props) => (
			<div>
				<span data-testid="first" {...props} />
				<span data-testid="second" data-webos-voice-intent="Select" />
			</div>
		);
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(
			<VoiceWrapped data-webos-voice-intent="Select" onVoice={onVoice} />
		);

		dispatchVoice(screen.getByTestId('second'));
		expect(onVoice).not.toHaveBeenCalled();

		dispatchVoice(screen.getByTestId('first'));
		expect(onVoice).toHaveBeenCalledTimes(1);
	});

	test('finds the voice target in a later root', () => {
		const onVoice = jest.fn();
		const Wrapped = (props) => (
			<>
				<header />
				<button {...props} />
			</>
		);
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(<VoiceWrapped data-testid="target" data-webos-voice-intent="Select" onVoice={onVoice} />);
		dispatchVoice(screen.getByTestId('target'));

		expect(onVoice).toHaveBeenCalledTimes(1);
	});

	test('finds the voice target in a later root of a class component', () => {
		const onVoice = jest.fn();
		class Wrapped extends Component {
			render () {
				return (
					<>
						<header />
						<button {...this.props} />
					</>
				);
			}
		}
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(<VoiceWrapped data-testid="target" data-webos-voice-intent="Select" onVoice={onVoice} />);
		dispatchVoice(screen.getByTestId('target'));

		expect(onVoice).toHaveBeenCalledTimes(1);
	});

	test('finds the voice target in a later root when the ref is not forwarded to it', () => {
		const onVoice = jest.fn();
		const Wrapped = ({ref, ...rest}) => (
			<>
				<header ref={ref} />
				<button {...rest} />
			</>
		);
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(<VoiceWrapped data-testid="target" data-webos-voice-intent="Select" onVoice={onVoice} />);
		dispatchVoice(screen.getByTestId('target'));

		expect(onVoice).toHaveBeenCalledTimes(1);
	});

	test('ignores voice targets outside the wrapped component', () => {
		const onVoice = jest.fn();
		const Wrapped = () => <header />;
		const VoiceWrapped = VoiceControlDecorator(Wrapped);

		render(
			<div>
				<span data-testid="before" data-webos-voice-intent="Select" />
				<VoiceWrapped onVoice={onVoice} />
				<span data-testid="after" data-webos-voice-intent="Select" />
			</div>
		);
		dispatchVoice(screen.getByTestId('before'));
		dispatchVoice(screen.getByTestId('after'));

		expect(onVoice).not.toHaveBeenCalled();
	});

	test('forwards the consumer ref to the wrapped node', () => {
		const ref = createRef();
		const VoiceDiv = VoiceControlDecorator('div');

		render(<VoiceDiv data-testid="target" data-webos-voice-intent="Select" onVoice={jest.fn()} ref={ref} />);

		expect(ref.current).toBe(screen.getByTestId('target'));
	});

	test('uses the updated callback and removes it on unmount', () => {
		const first = jest.fn();
		const second = jest.fn();
		const VoiceDiv = VoiceControlDecorator('div');
		const {rerender, unmount} = render(
			<VoiceDiv data-testid="target" data-webos-voice-intent="Select" onVoice={first} />
		);
		const target = screen.getByTestId('target');

		rerender(<VoiceDiv data-testid="target" data-webos-voice-intent="Select" onVoice={second} />);
		dispatchVoice(target);
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);

		unmount();
		dispatchVoice(target);
		expect(second).toHaveBeenCalledTimes(1);
	});

	test.each([null, 'text only'])('unmounts safely with output %s', (output) => {
		const Wrapped = () => output;
		const VoiceWrapped = VoiceControlDecorator(Wrapped);
		const {unmount} = render(<VoiceWrapped onVoice={jest.fn()} />);

		expect(() => unmount()).not.toThrow();
	});
});
