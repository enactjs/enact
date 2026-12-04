import '@testing-library/jest-dom';
import {render, screen} from '@testing-library/react';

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
		const marker = document.querySelector('[data-withref-referrer="VoiceControlDecorator"]');

		expect(marker).toHaveStyle({display: 'none'});
		expect(marker).toHaveAttribute('data-withref-target', voice.getAttribute('data-withref-id'));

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
