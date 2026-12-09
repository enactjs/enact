import Registry from '@enact/core/internal/Registry';
import '@testing-library/jest-dom';
import {act, fireEvent, render, screen} from '@testing-library/react';

import {ResizeContext} from '../../Resizable';
import {Marquee, MarqueeBase, MarqueeController} from '../index.js';

const
	ltrText = 'This is some fine latin text.',
	rtlText = 'العربية - العراق',
	ltrArray = [
		'The first quick brown fox jumped over the first lazy dog. The bean bird flies at sundown.',
		'The second quick brown fox jumped over the second lazy dog. The bean bird flies at sundown.'
	];

const Controller = MarqueeController({marqueeOnFocus: true}, 'div');

const overflowingClientRect = function () {
	const isSpan = this && this.tagName === 'SPAN';
	return {
		width: isSpan ? 200 : 100,
		height: 50,
		top: 0,
		left: 0,
		bottom: 0,
		right: isSpan ? 200 : 100
	};
};

beforeEach(() => {
	jest.useFakeTimers();
	global.Element.prototype.getBoundingClientRect = jest.fn(() => {
		return {
			width: 100,
			height: 50,
			top: 0,
			left: 0,
			bottom: 0,
			right: 0
		};
	});

	const observe = jest.fn();
	global.IntersectionObserver = class IntersectionObserver {
		constructor () {}

		disconnect () {
			return null;
		}

		observe () {
			return observe;
		}
	};
});

afterEach(() => {
	jest.useRealTimers();
});

describe('Marquee', () => {
	test('should determine the correct directionality of latin text on initial render', () => {
		render(<Marquee>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should determine the correct directionality of non-latin text on initial render', () => {
		render(<Marquee>{rtlText}</Marquee>);
		const marquee = screen.getByText(rtlText);

		const expected = 'rtl';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should force the directionality text if forceDirection is specified', () => {
		render(<Marquee forceDirection="ltr">{rtlText}</Marquee>);
		const marquee = screen.getByText(rtlText);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should switch directionality when the text content changes after initial render', () => {
		const {rerender} = render(<Marquee>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		rerender(<Marquee>{rtlText}</Marquee>);

		const expected = 'rtl';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should not switch directionality when the text content changes after initial render and the forceDirection property was already set', () => {
		const {rerender} = render(<Marquee forceDirection="ltr">{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		rerender(<Marquee forceDirection="ltr">{rtlText}</Marquee>);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should override direction to RTL when forceDirection is set and locale is LTR', () => {
		render(<Marquee data-testid="marquee" forceDirection="rtl" locale="ltr" />);
		const marquee = screen.getByTestId('marquee').children.item(0).children.item(0);

		const expected = 'rtl';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should not override direction to RTL when forceDirection is "locale" and locale is LTR', () => {
		const {rerender} = render(<Marquee forceDirection="locale">{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});

		rerender(<Marquee forceDirection="locale">{rtlText}</Marquee>);

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should override direction to LTR when forceDirection is set and locale is RTL', () => {
		render(<Marquee data-testid="marquee" forceDirection="ltr" locale="rtl" />);
		const marquee = screen.getByTestId('marquee').children.item(0).children.item(0);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should have direction of RTL when forceDirection is RTL and locale is RTL', () => {
		render(<Marquee data-testid="marquee" forceDirection="rtl" locale="rtl" />);
		const marquee = screen.getByTestId('marquee').children.item(0).children.item(0);

		const expected = 'rtl';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should have direction of LTR when forceDirection is LTR and locale is LTR', () => {
		render(<Marquee data-testid="marquee" forceDirection="ltr" locale="ltr" />);
		const marquee = screen.getByTestId('marquee').children.item(0).children.item(0);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should convert percentage values of marqueeSpacing to absolute values', (done) => {
		render(<Marquee data-testid="marquee" marqueeOn="render" marqueeOnRenderDelay={10} marqueeSpacing="60%" />);

		act(() => jest.advanceTimersByTime(100));

		const expected = '60';
		const marquee = screen.getByTestId('marquee').children.item(0).children.item(0);

		expect(marquee).toHaveStyle({'--ui-marquee-spacing': expected});
		done();
	});

	test('should pass absolute values of marqueeSpacing', (done) => {
		render(<Marquee data-testid="marquee" marqueeOn="render" marqueeOnRenderDelay={10} marqueeSpacing={80} />);

		act(() => jest.advanceTimersByTime(100));

		const expected = '80';
		const marquee = screen.getByTestId('marquee').children.item(0).children.item(0);

		expect(marquee).toHaveStyle({'--ui-marquee-spacing': expected});
		done();
	});

	test('should warn when marquees are nested', () => {
		const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
		render(
			<Marquee marqueeOn="render" marqueeOnRenderDelay={10} marqueeSpacing={80} >
				<Marquee marqueeOn="render" marqueeOnRenderDelay={-10} marqueeSpacing={80} />
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		expect(spy).toHaveBeenCalled();
	});

	test('should not animate when marquee is disabled', () => {
		render(<Marquee marqueeDisabled>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText).parentElement;

		const expected = 'marquee';

		expect(marquee).not.toHaveClass(expected);
	});

	test('should re-measure content after marqueeDisabled transitions to false', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;

		global.Element.prototype.getBoundingClientRect = jest.fn(function () {
			const isSpan = this && this.tagName === 'SPAN';
			return {
				width: isSpan ? 200 : 100,
				height: 50,
				top: 0,
				left: 0,
				bottom: 0,
				right: isSpan ? 200 : 100
			};
		});

		const {rerender} = render(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		rerender(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0} marqueeDisabled>
				{ltrText}
			</Marquee>
		);

		global.Element.prototype.getBoundingClientRect = jest.fn(function () {
			const isSpan = this && this.tagName === 'SPAN';
			return {
				width: isSpan ? 300 : 100,
				height: 50,
				top: 0,
				left: 0,
				bottom: 0,
				right: isSpan ? 300 : 100
			};
		});

		rerender(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));
		expect(marquee).toHaveStyle({'transform': 'translateX(-350px)'});

		global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
	});

	test('should start marquee when transitioning into `marqueeOn="render"`', () => {
		const {rerender} = render(
			<Marquee marqueeOn="focus" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{ltrText}
			</Marquee>
		);

		rerender(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee = screen.getByText(ltrText);
		expect(marquee).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should restart render-mode marquee when children change', () => {
		const {rerender} = render(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const ltrMarquee = screen.getByText(ltrText);
		expect(ltrMarquee).toHaveStyle({'--ui-marquee-spacing': '50'});

		rerender(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{rtlText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const rtlMarquee = screen.getByText(rtlText);
		expect(rtlMarquee).toHaveStyle({'direction': 'rtl'});
	});

	test('should cancel animation on marqueeSpeed change while animating (render mode)', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;
		global.Element.prototype.getBoundingClientRect = jest.fn(function () {
			const isSpan = this && this.tagName === 'SPAN';
			return {
				width: isSpan ? 200 : 100,
				height: 50,
				top: 0,
				left: 0,
				bottom: 0,
				right: isSpan ? 200 : 100
			};
		});

		const {rerender} = render(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0} marqueeSpeed={60}>
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));
		expect(marquee).not.toHaveStyle({'transform': 'translateX(0)'});

		rerender(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0} marqueeSpeed={70}>
				{ltrText}
			</Marquee>
		);

		const marqueeAfter = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));
		expect(marqueeAfter).toHaveStyle({'transform': 'translateX(0)'});

		global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
	});

	test('should restart render-mode marquee after forceDirection changes', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;
		global.Element.prototype.getBoundingClientRect = jest.fn(function () {
			const isSpan = this && this.tagName === 'SPAN';
			return {
				width: isSpan ? 200 : 100,
				height: 50,
				top: 0,
				left: 0,
				bottom: 0,
				right: isSpan ? 200 : 100
			};
		});

		const {rerender} = render(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0}>
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));
		expect(marquee).toHaveStyle({'--ui-marquee-spacing': '50'});

		rerender(
			<Marquee marqueeOn="render" marqueeDelay={0} marqueeOnRenderDelay={0} forceDirection="rtl">
				{ltrText}
			</Marquee>
		);

		act(() => jest.advanceTimersByTime(100));

		const marqueeAfter = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));
		expect(marqueeAfter).toHaveStyle({'--ui-marquee-spacing': '50'});

		global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
	});

	test('should start marquee on focus if `marqueeOn` is focus', () => {
		render(<Marquee marqueeOn="focus" marqueeDelay={10}>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		fireEvent.focus(marquee);

		act(() => jest.advanceTimersByTime(100));

		expect(marquee).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should start marquee on hover if `marqueeOn` is hover', () => {
		render(<Marquee marqueeOn="hover" marqueeDelay={10}>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		fireEvent.mouseOver(marquee);

		act(() => jest.advanceTimersByTime(100));

		expect(marquee).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should forward `blur` event', () => {
		const spy = jest.fn();
		render(<Marquee marqueeOn="focus" marqueeDelay={10} onBlur={spy}>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		fireEvent.focus(marquee);

		act(() => jest.advanceTimersByTime(100));

		fireEvent.blur(marquee.parentElement.parentElement);

		expect(spy).toHaveBeenCalled();
	});

	test('should forward `mouseleave` event', () => {
		const spy = jest.fn();
		render(<Marquee marqueeOn="hover" marqueeDelay={10} onMouseLeave={spy}>{ltrText}</Marquee>);
		const marquee = screen.getByText(ltrText);

		fireEvent.mouseOver(marquee);

		act(() => jest.advanceTimersByTime(100));

		fireEvent.mouseLeave(marquee);

		expect(spy).toHaveBeenCalled();
	});

	test('should creates and observes with ResizeObserver', () => {
		const originalResizeObserver = global.ResizeObserver;

		const observe = jest.fn();
		let resizeCallback = null;
		global.ResizeObserver = jest.fn((cb) => {
			resizeCallback = cb;
			return {
				observe,
				disconnect: jest.fn()
			};
		});

		render(<Marquee>{ltrText}</Marquee>);

		act(() => jest.advanceTimersByTime(100));

		expect(global.ResizeObserver).toHaveBeenCalled();
		expect(observe).toHaveBeenCalled();

		act(() => {
			if (typeof resizeCallback === 'function') {
				resizeCallback();
			}
		});

		global.ResizeObserver = originalResizeObserver;
	});

	test('should complete a disabled synchronized marquee without animating', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;
		global.Element.prototype.getBoundingClientRect = overflowingClientRect;

		try {
			render(
				<Controller>
					<Marquee marqueeDelay={0} marqueeOn="render" marqueeOnRenderDelay={0} marqueeResetDelay={0}>
						{ltrText}
					</Marquee>
					<Marquee marqueeDisabled marqueeOn="focus">
						{rtlText}
					</Marquee>
				</Controller>
			);

			act(() => jest.advanceTimersByTime(50));

			const running = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));
			const disabled = screen.getByText(rtlText);

			expect(running).toHaveClass('animate');
			expect(disabled).not.toHaveClass('animate');
			expect(disabled.parentElement).not.toHaveClass('marquee');

			fireEvent.transitionEnd(running);
			// Let the reset commit before the 40ms synchronized restart starts the next cycle.
			act(() => jest.advanceTimersByTime(10));
			act(() => jest.advanceTimersByTime(40));

			const restarted = screen.getAllByText(ltrText).find(el => el.classList.contains('text'));

			expect(restarted).toHaveClass('animate');
			expect(screen.getByText(rtlText)).not.toHaveClass('animate');
		} finally {
			global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
		}
	});

	test('should restart a synchronized marquee when its content changes while a start is pending', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;
		global.Element.prototype.getBoundingClientRect = overflowingClientRect;

		try {
			const {rerender} = render(
				<Controller>
					<Marquee marqueeDelay={1000} marqueeOn="render" marqueeOnRenderDelay={0}>
						{ltrText}
					</Marquee>
				</Controller>
			);

			act(() => jest.advanceTimersByTime(1));

			const pending = screen.getByText(ltrText);
			expect(pending).not.toHaveClass('animate');

			rerender(
				<Controller>
					<Marquee marqueeDelay={1000} marqueeOn="render" marqueeOnRenderDelay={0}>
						{rtlText}
					</Marquee>
				</Controller>
			);

			// Cancel runs at 30ms and the restart waits out the 40ms reset plus marqueeDelay.
			// The original 1000ms start would already be animating in the gap before that.
			act(() => jest.advanceTimersByTime(1040));

			const cancelled = screen.getAllByText(rtlText).find(el => el.classList.contains('text'));
			expect(cancelled).not.toHaveClass('animate');

			act(() => jest.advanceTimersByTime(50));

			const restarted = screen.getAllByText(rtlText).find(el => el.classList.contains('text'));
			expect(restarted).toHaveClass('animate');
		} finally {
			global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
		}
	});

	test('should demote a focused marquee after it blurs', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;
		const originalRequestIdleCallback = window.requestIdleCallback;
		const originalCancelIdleCallback = window.cancelIdleCallback;
		const idleCallbacks = [];

		global.Element.prototype.getBoundingClientRect = overflowingClientRect;
		window.requestIdleCallback = (callback) => {
			idleCallbacks.push(callback);
			return idleCallbacks.length;
		};
		window.cancelIdleCallback = jest.fn();

		const {unmount} = render(<Marquee marqueeDelay={0} marqueeOn="focus">{ltrText}</Marquee>);

		try {
			const marquee = screen.getByText(ltrText);

			fireEvent.focus(marquee);
			act(() => jest.advanceTimersByTime(50));

			expect(marquee).toHaveClass('willAnimate');

			fireEvent.blur(marquee.parentElement.parentElement);
			act(() => {
				idleCallbacks.forEach(callback => callback());
			});

			expect(marquee).not.toHaveClass('willAnimate');

			// Unmount while the idle-callback mocks are still installed. Testing Library
			// cleans up after the test, which is too late to stop the demote job.
			unmount();
		} finally {
			global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
			if (typeof originalRequestIdleCallback === 'undefined') {
				delete window.requestIdleCallback;
			} else {
				window.requestIdleCallback = originalRequestIdleCallback;
			}
			if (typeof originalCancelIdleCallback === 'undefined') {
				delete window.cancelIdleCallback;
			} else {
				window.cancelIdleCallback = originalCancelIdleCallback;
			}
		}
	});

	test('should register with ResizeContext and unregister on unmount', () => {
		const resizeRegistry = Registry.create();
		let registration;
		let handleResize;
		const register = jest.fn((handler) => {
			handleResize = jest.fn(handler);
			registration = resizeRegistry.register(handleResize);
			jest.spyOn(registration, 'unregister');
			return registration;
		});

		const {unmount} = render(
			<ResizeContext value={register}>
				<Marquee>{ltrText}</Marquee>
			</ResizeContext>
		);

		expect(register).toHaveBeenCalledTimes(1);

		act(() => {
			resizeRegistry.notify();
		});
		expect(handleResize).toHaveBeenCalledTimes(1);

		unmount();

		expect(registration.unregister).toHaveBeenCalledTimes(1);

		act(() => {
			resizeRegistry.notify();
		});
		expect(handleResize).toHaveBeenCalledTimes(1);
	});
});

describe('MarqueeBase', () => {
	// Computed Property Tests
	test('should not include the animate class when animating is false', () => {
		render(<MarqueeBase data-testid="marquee" />);
		const marquee = screen.getByTestId('marquee').children.item(0);

		const expected = 'animate';

		expect(marquee).not.toHaveClass(expected);
	});

	test('should include the animate class when animating is true', () => {
		render(<MarqueeBase animating data-testid="marquee" />);
		const marquee = screen.getByTestId('marquee').children.item(0);

		const expected = 'animate';

		expect(marquee).toHaveClass(expected);
	});

	test('should not transition when animating is false', () => {
		render(<MarqueeBase data-testid="marquee" />);
		const marquee = screen.getByTestId('marquee').children.item(0);

		expect(marquee).not.toHaveStyle({'transition-duration': 'NaNs'});
	});

	test('should transition when animating is true', () => {
		render(<MarqueeBase animating data-testid="marquee" />);
		const marquee = screen.getByTestId('marquee').children.item(0);

		expect(marquee).toHaveStyle({'transition-duration': 'NaNs'});
	});

	test('should set RTL direction in LTR context when the text directionality is RTL', () => {
		render(
			<MarqueeBase data-testid="marquee" rtl />,
			{context: {rtl: false}}
		);
		const marquee = screen.getByTestId('marquee').children.item(0);

		const expected = 'rtl';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should set LTR direction in RTL when the text directionality is LTR', () => {
		render(
			<MarqueeBase data-testid="marquee" />,
			{context: {rtl: true}}
		);
		const marquee = screen.getByTestId('marquee').children.item(0);

		const expected = 'ltr';

		expect(marquee).toHaveStyle({'direction': expected});
	});

	test('should transition from the right with LTR text (a negative translate value)', () => {
		render(<MarqueeBase animating data-testid="marquee" distance={100} />);
		const marquee = screen.getByTestId('marquee').children.item(0);

		const expected = 'translateX(-100px)';

		expect(marquee).toHaveStyle({'transform': expected});
	});

	test('should transition from the left with RTL text (a positive translate value)', () => {
		render(<MarqueeBase animating data-testid="marquee" distance={100} rtl />);
		const marquee = screen.getByTestId('marquee').children.item(0);

		const expected = 'translateX(100px)';

		expect(marquee).toHaveStyle({'transform': expected});
	});

	test('should duplicate from content when promoted and a non-zero distance', () => {
		render(
			<MarqueeBase data-testid="marquee" distance={100} willAnimate>
				Text
			</MarqueeBase>
		);
		const marquee = screen.getByTestId('marquee');

		expect(marquee).toHaveTextContent('TextText');
	});

	test('should not duplicate from content when promoted and a zero distance', () => {
		render(
			<MarqueeBase distance={0} willAnimate>
				Text
			</MarqueeBase>
		);
		const marquee = screen.getByText('Text');

		expect(marquee).toBeInTheDocument();
	});

	test('should not duplicate from content when not promoted and a non-zero distance', () => {
		render(
			<MarqueeBase distance={100}>
				Text
			</MarqueeBase>
		);
		const marquee = screen.getByText('Text');

		expect(marquee).toBeInTheDocument();
	});

	test('should add aria-label with content when promoted and a non-zero distance', () => {
		const text = 'Text';
		render(
			<MarqueeBase data-testid="marquee" distance={100} willAnimate>
				{text}
			</MarqueeBase>
		);
		const marquee = screen.getByTestId('marquee');

		const expected = text;

		expect(marquee).toHaveAttribute('aria-label', expected);
	});

	test('should not override aria-label with content when promoted and a non-zero distance', () => {
		const aria = 'Custom';
		render(
			<MarqueeBase aria-label={aria} data-testid="marquee" distance={100} willAnimate >
				Text
			</MarqueeBase>
		);
		const marquee = screen.getByTestId('marquee');

		const expected = aria;

		expect(marquee).toHaveAttribute('aria-label', expected);
	});

	test('should concatenate string children when promoted and a non-zero distance', () => {
		render(
			<MarqueeBase data-testid="marquee" distance={100} willAnimate>
				This is {'A'} test
			</MarqueeBase>
		);
		const marquee = screen.getByTestId('marquee');

		const expected = 'This is  A  test';

		expect(marquee).toHaveAttribute('aria-label', expected);
	});

	test('should not concatenate non-string children when promoted and a non-zero distance', () => {
		render(
			<MarqueeBase data-testid="marquee" distance={100} willAnimate>
				Test
				<div>Hello</div>
				World
			</MarqueeBase>
		);
		const marquee = screen.getByTestId('marquee');

		const expected = 'Test World';

		expect(marquee).toHaveAttribute('aria-label', expected);
	});

	test('should not throw exception for null children when promoted and a non-zero distance - ENYO-6362', () => {
		const renderSubject = () => render(
			<MarqueeBase distance={100} willAnimate>
				{null}
			</MarqueeBase>
		);

		expect(renderSubject).not.toThrow();
	});
});

describe('MarqueeController', () => {
	test('should start marquee on all children on render if `marqueeOn` is render', () => {
		render(
			<Controller>
				{ltrArray.map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="render"
						marqueeOnRenderDelay={10}
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee1 = screen.getByText(ltrArray[0]);
		const marquee2 = screen.getByText(ltrArray[1]);

		expect(marquee1).toHaveStyle({'--ui-marquee-spacing': '50'});
		expect(marquee2).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should start marquee on all children when one is focused and `marqueeOn` is focus', () => {
		render(
			<Controller>
				{ltrArray.map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="focus"
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee1 = screen.getByText(ltrArray[0]);
		const marquee2 = screen.getByText(ltrArray[1]);

		fireEvent.focus(marquee1);

		act(() => jest.advanceTimersByTime(100));

		expect(marquee1).toHaveStyle({'--ui-marquee-spacing': '50'});
		expect(marquee2).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should start marquee on all children when one is hovered and `marqueeOn` is hover', () => {
		render(
			<Controller>
				{ltrArray.map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="hover"
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		act(() => jest.advanceTimersByTime(100));

		const marquee1 = screen.getByText(ltrArray[0]);
		const marquee2 = screen.getByText(ltrArray[1]);

		fireEvent.mouseOver(marquee1);

		act(() => jest.advanceTimersByTime(100));

		expect(marquee1).toHaveStyle({'--ui-marquee-spacing': '50'});
		expect(marquee2).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should forward `blur` event when one of the children is blurred and `marqueeOn` is focus', () => {
		const spy = jest.fn();
		render(
			<Controller onBlur={spy}>
				{ltrArray.map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="focus"
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		const marquee1 = screen.getByText(ltrArray[0]);
		const marquee2 = screen.getByText(ltrArray[1]);

		fireEvent.focus(marquee1);
		fireEvent.blur(marquee1);

		fireEvent.focus(marquee2);
		fireEvent.blur(marquee2);

		expect(spy).toHaveBeenCalledTimes(2);
	});

	test('should forward `mouseleave` event when one of the children is unhovered and `marqueeOn` is hover', () => {
		const spy = jest.fn();
		render(
			<Controller onMouseLeave={spy}>
				{ltrArray.map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="hover"
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		const marquee1 = screen.getByText(ltrArray[0]);
		const marquee2 = screen.getByText(ltrArray[1]);

		fireEvent.mouseOver(marquee1);
		fireEvent.mouseLeave(marquee1);

		fireEvent.mouseOver(marquee2);
		fireEvent.mouseLeave(marquee2);

		expect(spy).toHaveBeenCalledTimes(2);
	});

	test('should set a minimum value for reset delay when `marqueeDelay` is less than 40', () => {
		render(
			<Controller>
				<Marquee
					marqueeDelay={0}
					marqueeOn="render"
				>
					{ltrArray[0]}
				</Marquee>
			</Controller>
		);

		const marquee1 = screen.getByText(ltrArray[0]);

		marquee1.getBoundingClientRect = jest.fn(() => {
			return {
				width: 50,
				height: 50,
				top: 0,
				left: 0,
				bottom: 0,
				right: 0
			};
		});

		fireEvent.focus(marquee1);
		act(() => jest.advanceTimersByTime(10));

		fireEvent.transitionEnd(marquee1);

		act(() => jest.advanceTimersByTime(10));
		expect(marquee1).toHaveStyle({'transform': 'translateX(0)'});

		act(() => jest.advanceTimersByTime(40));
		expect(marquee1).toHaveStyle({'transform': 'translateX(-125px)'});
	});

	test('should enter marquee context when component becomes disabled while hovered in sync mode', () => {
		const {rerender} = render(
			<Controller>
				<Marquee marqueeDelay={0} marqueeOn="focus">
					{ltrText}
				</Marquee>
			</Controller>
		);

		const marquee = screen.getByText(ltrText);

		fireEvent.mouseOver(marquee);

		rerender(
			<Controller>
				<Marquee disabled marqueeDelay={0} marqueeOn="focus">
					{ltrText}
				</Marquee>
			</Controller>
		);

		act(() => jest.advanceTimersByTime(100));

		expect(marquee).toHaveStyle({'--ui-marquee-spacing': '50'});
	});

	test('should call resetAnimation on content change while focused (marqueeOn="focus")', () => {
		const originalGetBoundingClientRect = global.Element.prototype.getBoundingClientRect;
		global.Element.prototype.getBoundingClientRect = jest.fn(function () {
			const isSpan = this && this.tagName === 'SPAN';
			return {
				width: isSpan ? 200 : 100,
				height: 50,
				top: 0,
				left: 0,
				bottom: 0,
				right: isSpan ? 200 : 100
			};
		});

		const {rerender} = render(
			<Controller>
				{[ltrText].map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="focus"
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		const marquee1 = screen.getByText(ltrText);
		fireEvent.focus(marquee1);
		act(() => jest.advanceTimersByTime(100));

		rerender(
			<Controller>
				{[rtlText].map((children, index) => (
					<Marquee
						key={index}
						marqueeDelay={10}
						marqueeOn="focus"
					>
						{children}
					</Marquee>
				))}
			</Controller>
		);

		act(() => jest.advanceTimersByTime(1));

		expect(screen.getByText(rtlText)).toHaveStyle({'transform': 'translateX(0)'});

		global.Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
	});

	test('should detect RTL direction when content changes mid-marquee in sync mode', () => {
		const {rerender} = render(
			<Controller>
				<Marquee
					marqueeDelay={10}
					marqueeOn="focus"
				>
					{ltrText}
				</Marquee>
			</Controller>
		);

		const marquee1 = screen.getByText(ltrText);
		fireEvent.focus(marquee1);
		act(() => jest.advanceTimersByTime(200));

		rerender(
			<Controller>
				<Marquee
					marqueeDelay={10}
					marqueeOn="focus"
				>
					{rtlText}
				</Marquee>
			</Controller>
		);

		const marquee2 = screen.getByText(rtlText);
		expect(marquee2).toHaveStyle({'direction': 'rtl'});
	});
});
