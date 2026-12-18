import '@testing-library/jest-dom';
import {render, screen} from '@testing-library/react';
import {createRef} from 'react';

const mockPlatform = {};

jest.mock('@enact/core/platform', () => ({
	get platform () {
		return mockPlatform;
	}
}));

import {ScrollerBasic} from '../Scroller';

describe('ScrollBasic', () => {
	let scrollContentRef;

	function createInstance (props = {}) {
		scrollContentRef = {current: null};
		const ref = createRef();

		render(
			<ScrollerBasic ref={ref} direction="both" scrollContentRef={scrollContentRef} {...props}>
				content
			</ScrollerBasic>
		);

		const node = scrollContentRef.current;
		node.scrollBy = jest.fn();
		node.scrollTo = jest.fn();

		return ref.current;
	}

	function mockScrollNode (overrides = {}) {
		const node = {
			clientWidth: 100,
			clientHeight: 50,
			scrollWidth: 100,
			scrollHeight: 50,
			scrollLeft: 0,
			scrollTop: 0,
			scrollBy: jest.fn(),
			scrollTo: jest.fn(),
			getBoundingClientRect: () => ({left: 1, top: 2, width: 100, height: 50}),
			...overrides
		};
		scrollContentRef.current = node;
		return node;
	}

	beforeEach(() => {
		jest.createMockFromModule('@enact/core/platform');
	});

	afterEach(() => {
		delete mockPlatform.chrome;
		jest.clearAllMocks();
	});

	test(
		'should call scrollTo on scrollToPosition',
		() => {
			const instance = createInstance();

			instance.scrollToPosition(100, 200, 'smooth');
			expect(scrollContentRef.current.scrollTo).toHaveBeenCalledWith({left: 100, top: 200, behavior: 'smooth'});

			instance.scrollToPosition(100, 200, 'instant');
			expect(scrollContentRef.current.scrollTo).toHaveBeenCalledWith({left: 100, top: 200, behavior: 'instant'});
		}
	);

	test(
		'should cancel pending animation before calling scrollTo on scrollToPosition',
		() => {
			const instance = createInstance();
			const mockAnimationId = 42;
			instance.scrollAnimationId = mockAnimationId;

			window.cancelAnimationFrame = jest.fn();

			instance.scrollToPosition(100, 200, 'instant');

			expect(window.cancelAnimationFrame).toHaveBeenCalledWith(mockAnimationId);
			expect(instance.scrollAnimationId).toBeNull();
			expect(scrollContentRef.current.scrollTo).toHaveBeenCalledWith({left: 100, top: 200, behavior: 'instant'});
		}
	);

	test(
		'should not call cancelAnimationFrame when scrollAnimationId is null on scrollToPosition',
		() => {
			const instance = createInstance();
			instance.scrollAnimationId = null;

			window.cancelAnimationFrame = jest.fn();

			instance.scrollToPosition(100, 200, 'instant');

			expect(window.cancelAnimationFrame).not.toHaveBeenCalled();
		}
	);

	test(
		'should call animateScroll instead of scrollTo when platform is Chrome, behavior is smooth, and repeat is true',
		() => {
			mockPlatform.chrome = 132;

			const instance = createInstance();
			instance.animateScroll = jest.fn();

			instance.scrollToPosition(100, 200, 'smooth', true);

			expect(instance.animateScroll).toHaveBeenCalledWith(100, 200, scrollContentRef.current);
			expect(scrollContentRef.current.scrollTo).not.toHaveBeenCalled();

			delete mockPlatform.chrome;
		}
	);

	describe('imperative API', () => {
		test('should return the scroll bounds object', () => {
			const instance = createInstance();

			expect(instance.getScrollBounds()).toBe(instance.scrollBounds);
		});

		test('should update scroll position for both axes', () => {
			const instance = createInstance();
			const node = mockScrollNode();

			instance.setScrollPosition(30, 40);

			expect(node.scrollLeft).toBe(30);
			expect(node.scrollTop).toBe(40);
			expect(instance.scrollPos).toEqual({left: 30, top: 40});
		});

		test('should update only the horizontal position when direction is horizontal', () => {
			const instance = createInstance({direction: 'horizontal'});

			expect(scrollContentRef.current).toHaveStyle({overflowX: 'auto', overflowY: 'hidden'});

			const node = mockScrollNode();

			instance.setScrollPosition(30, 40);

			expect(node.scrollLeft).toBe(30);
			expect(node.scrollTop).toBe(0);
			expect(instance.scrollPos).toEqual({left: 30, top: 0});
		});

		test('should update only the vertical position when direction is vertical', () => {
			const instance = createInstance({direction: 'vertical'});

			expect(scrollContentRef.current).toHaveStyle({overflowX: 'hidden', overflowY: 'auto'});

			const node = mockScrollNode();

			instance.setScrollPosition(30, 40);

			expect(node.scrollLeft).toBe(0);
			expect(node.scrollTop).toBe(40);
			expect(instance.scrollPos).toEqual({left: 0, top: 40});
		});

		test('should map RTL scrollLeft for Chrome below 85 and for newer Chrome', () => {
			mockPlatform.chrome = 80;
			const legacy = createInstance({rtl: true});
			legacy.scrollBounds.maxLeft = 500;
			const legacyNode = mockScrollNode();

			legacy.scrollToPosition(100, 20, 'instant');

			expect(legacyNode.scrollTo).toHaveBeenCalledWith({left: 400, top: 20, behavior: 'instant'});

			mockPlatform.chrome = 90;
			const modern = createInstance({rtl: true});
			const modernNode = mockScrollNode();

			modern.scrollToPosition(100, 20, 'instant');

			expect(modernNode.scrollTo).toHaveBeenCalledWith({left: -100, top: 20, behavior: 'instant'});
		});

		test('should store the native scroll position on didScroll', () => {
			const instance = createInstance();

			instance.didScroll(12, 34);

			expect(instance.scrollPos).toEqual({left: 12, top: 34});
		});

		test('should measure a child against the scroll container', () => {
			const horizontal = createInstance({direction: 'horizontal'});
			mockScrollNode({scrollLeft: 5, scrollTop: 7});
			const item = {
				getBoundingClientRect: () => ({left: 11, top: 22, width: 30, height: 40})
			};

			expect(horizontal.getNodePosition(item)).toEqual({
				left: 15,
				top: null,
				width: 30,
				height: 40
			});

			const vertical = createInstance({direction: 'vertical'});
			mockScrollNode({scrollLeft: 5, scrollTop: 7});

			expect(vertical.getNodePosition(item)).toEqual({
				left: null,
				top: 27,
				width: 30,
				height: 40
			});
		});

		test('should sync client size only when the node exists and its size changed', () => {
			const instance = createInstance();
			const {clientWidth, clientHeight, scrollWidth, scrollHeight} = instance.getScrollBounds();

			expect(instance.syncClientSize()).toBe(false);

			mockScrollNode({
				clientWidth: clientWidth + 10,
				clientHeight,
				scrollWidth: scrollWidth + 40,
				scrollHeight
			});

			expect(instance.syncClientSize()).toBe(true);
			expect(instance.getScrollBounds()).toEqual(expect.objectContaining({
				clientWidth: clientWidth + 10,
				scrollWidth: scrollWidth + 40,
				maxLeft: Math.max(0, scrollWidth + 40 - (clientWidth + 10))
			}));

			scrollContentRef.current = null;

			expect(instance.syncClientSize()).toBe(false);
		});

		test('should measure again after an extra update only when the vertical scrollbar becomes visible', () => {
			scrollContentRef = {current: null};
			const ref = createRef();
			const props = {ref, direction: 'both', scrollContentRef};
			const {rerender} = render(
				<ScrollerBasic {...props} isVerticalScrollbarVisible={false}>
					content
				</ScrollerBasic>
			);
			const calculateMetrics = jest.spyOn(ref.current, 'calculateMetrics');

			rerender(
				<ScrollerBasic {...props} isVerticalScrollbarVisible>
					content
				</ScrollerBasic>
			);

			// Once for the prop change and once more for the forced update
			expect(calculateMetrics).toHaveBeenCalledTimes(2);

			calculateMetrics.mockClear();
			rerender(
				<ScrollerBasic {...props} isVerticalScrollbarVisible>
					content
				</ScrollerBasic>
			);

			// Still visible: no forced update
			expect(calculateMetrics).toHaveBeenCalledTimes(1);
		});
	});

	describe('animateScroll', () => {
		let rafCallbacks;
		let rafIdCounter;
		let nowValue;

		beforeEach(() => {
			rafCallbacks = [];
			rafIdCounter = 1;
			nowValue = 0;

			window.requestAnimationFrame = jest.fn((cb) => {
				const id = rafIdCounter++;
				rafCallbacks.push({id, cb});
				return id;
			});
			window.cancelAnimationFrame = jest.fn((id) => {
				rafCallbacks = rafCallbacks.filter((entry) => entry.id !== id);
			});

			jest.spyOn(performance, 'now').mockImplementation(() => nowValue);
		});

		afterEach(() => {
			jest.restoreAllMocks();
		});

		function flushRaf (time) {
			nowValue = time;
			const callbacks = rafCallbacks.splice(0);
			callbacks.forEach(({cb}) => cb(time));
		}

		test(
			'should call scrollBy with a dynamic step (10% of remaining distance) during animateScroll',
			() => {
				const instance = createInstance();
				const node = scrollContentRef.current;
				node.scrollLeft = 0;
				node.scrollTop = 0;

				instance.animateScroll(200, 100, node);

				// First frame at t=0
				flushRaf(0);

				expect(node.scrollBy).toHaveBeenCalledWith(expect.objectContaining({
					left: expect.closeTo(20, 1),  // 10% of 200
					top: expect.closeTo(10, 1),   // 10% of 100
					behavior: 'instant'
				}));
			}
		);

		test(
			'should use minimum step of 8px when remaining distance is less than 80px',
			() => {
				const instance = createInstance();
				const node = scrollContentRef.current;
				node.scrollLeft = 0;
				node.scrollTop = 0;

				// 50px remaining → 10% = 5px < 8px minimum
				instance.animateScroll(50, 50, node);

				flushRaf(0);

				expect(node.scrollBy).toHaveBeenCalledWith(expect.objectContaining({
					left: 8,
					top: 8,
					behavior: 'instant'
				}));
			}
		);

		test(
			'should stop animating and not call scrollBy when target is already reached',
			() => {
				const instance = createInstance();
				const node = scrollContentRef.current;
				node.scrollLeft = 100;
				node.scrollTop = 200;

				// Target equals current position → already reached
				instance.animateScroll(100, 200, node);

				flushRaf(0);

				expect(node.scrollBy).not.toHaveBeenCalled();
				expect(node.scrollTo).not.toHaveBeenCalled();
			}
		);

		test(
			'should stop animation and call scrollTo with smooth behavior when 1s timeout elapses before reaching target',
			() => {
				const instance = createInstance();
				const node = scrollContentRef.current;
				node.scrollLeft = 0;
				node.scrollTop = 0;

				instance.animateScroll(500, 500, node);

				// Advance past 1s timeout without updating scroll position
				flushRaf(1100);

				expect(node.scrollTo).toHaveBeenCalledWith({top: 500, left: 500, behavior: 'smooth'});
			}
		);

		test(
			'should not call scrollTo fallback when target is reached exactly at timeout boundary',
			() => {
				const instance = createInstance();
				const node = scrollContentRef.current;
				node.scrollLeft = 500;
				node.scrollTop = 500;

				// Target already reached
				instance.animateScroll(500, 500, node);

				flushRaf(1100);

				expect(node.scrollTo).not.toHaveBeenCalled();
			}
		);

		test(
			'should continue requesting animation frames until target is reached',
			() => {
				const instance = createInstance();
				const node = scrollContentRef.current;
				node.scrollLeft = 0;
				node.scrollTop = 0;

				instance.animateScroll(100, 0, node);

				// First frame: scrollBy called, new rAF registered
				flushRaf(0);
				expect(node.scrollBy).toHaveBeenCalledTimes(1);

				// Simulate scroll progress
				node.scrollLeft = 50;
				flushRaf(100);
				expect(node.scrollBy).toHaveBeenCalledTimes(2);

				// Simulate reaching target
				node.scrollLeft = 100;
				flushRaf(200);
				expect(node.scrollBy).toHaveBeenCalledTimes(2);
			}
		);
	});

	describe('setScrollPosition', () => {
		test('should only move the content vertically when `direction` is vertical', () => {
			const instance = createInstance({direction: 'vertical'});
			const node = mockScrollNode();

			instance.setScrollPosition(100, 200);

			expect(node.scrollTop).toBe(200);
			expect(node.scrollLeft).toBe(0);
		});

		test('should only move the content horizontally when `direction` is horizontal', () => {
			const instance = createInstance({direction: 'horizontal'});
			const node = mockScrollNode();

			instance.setScrollPosition(100, 200);

			expect(node.scrollLeft).toBe(100);
			expect(node.scrollTop).toBe(0);
		});

		test('should mirror the horizontal position in RTL', () => {
			const instance = createInstance({direction: 'horizontal', rtl: true});
			const node = mockScrollNode();

			instance.setScrollPosition(100, 0);

			expect(node.scrollLeft).toBe(-100);
		});

		test('should measure the RTL position from the end on Chrome before 85', () => {
			mockPlatform.chrome = 84;

			const instance = createInstance({direction: 'horizontal', rtl: true});
			instance.scrollBounds.maxLeft = 500;
			const node = mockScrollNode();

			instance.setScrollPosition(100, 0);

			expect(node.scrollLeft).toBe(400);
		});
	});

	describe('getNodePosition', () => {
		const item = {
			getBoundingClientRect: () => ({left: 110, top: 220, width: 50, height: 60})
		};

		function mockContainer () {
			mockScrollNode({
				getBoundingClientRect: () => ({left: 10, top: 20}),
				scrollLeft: 30,
				scrollTop: 40
			});
		}

		test('should return the position of a node within the scrolled content', () => {
			const instance = createInstance({direction: 'both'});
			mockContainer();

			expect(instance.getNodePosition(item)).toEqual({left: 130, top: 240, width: 50, height: 60});
		});

		test('should not report a position along an axis that does not scroll', () => {
			const instance = createInstance({direction: 'vertical'});
			mockContainer();

			expect(instance.getNodePosition(item)).toEqual({left: null, top: 240, width: 50, height: 60});
		});
	});

	describe('syncClientSize', () => {
		test('should recalculate the bounds only when the client size changed', () => {
			const instance = createInstance({direction: 'both'});
			const node = mockScrollNode({clientWidth: 100, clientHeight: 100, scrollWidth: 300, scrollHeight: 300});
			instance.calculateMetrics();

			expect(instance.syncClientSize()).toBe(false);

			node.clientHeight = 200;

			expect(instance.syncClientSize()).toBe(true);
			expect(instance.getScrollBounds()).toEqual(expect.objectContaining({clientHeight: 200, maxTop: 100}));
		});

		test('should not sync without a content node', () => {
			const instance = createInstance({direction: 'both'});
			scrollContentRef.current = null;

			expect(instance.syncClientSize()).toBe(false);
		});
	});

	test.each([
		['vertical', 'hidden', 'auto'],
		['horizontal', 'auto', 'hidden'],
		['both', 'auto', 'auto']
	])('should only allow overflow along its %s direction', (direction, overflowX, overflowY) => {
		render(
			<ScrollerBasic data-testid="scroller" direction={direction} scrollContentRef={createRef()}>
				content
			</ScrollerBasic>
		);

		expect(screen.getByTestId('scroller')).toHaveStyle({overflowX, overflowY});
	});
});
