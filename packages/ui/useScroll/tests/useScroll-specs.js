import '@testing-library/jest-dom';
import {act, fireEvent, renderHook} from '@testing-library/react';

// Mock all dependencies at the top level BEFORE importing useScroll
let mockRiScale;
let mockPlatform;

jest.mock('../../resolution', () => ({
	__esModule: true,
	default: {
		get scale () {
			return mockRiScale || ((val) => val);
		}
	}
}));

jest.mock('@enact/core/platform', () => ({
	__esModule: true,
	get platform () {
		return mockPlatform || {chrome: 120};
	}
}));

global.ResizeObserver = class ResizeObserver {
	constructor () {}
	observe () {}
	unobserve () {}
	disconnect () {}
};

// Import AFTER all mocks
import {constants, useScrollBase} from '../useScroll';

// Helper function to create complete mock refs
function createMockRefs () {
	return {
		scrollContentHandle: {
			current: {
				getScrollBounds: jest.fn(() => ({
					clientWidth: 1920,
					clientHeight: 1080,
					scrollWidth: 2000,      // greater than clientWidth
					scrollHeight: 2000,     // greater than clientHeight
					maxTop: 920,            // 2000 - 1080 = 920
					maxLeft: 80             // 2000 - 1920 = 80
				})),
				getMoreInfo: jest.fn(() => ({})),
				hasDataSizeChanged: false,
				syncClientSize: jest.fn(() => false),
				getRtlPositionX: jest.fn((x) => x),
				calculateMetrics: jest.fn(),
				didScroll: jest.fn(),
				props: {}
			}
		},
		scrollContainerRef: {
			current: document.createElement('div')
		},
		scrollContentRef: {
			current: document.createElement('div')
		},
		horizontalScrollbarHandle: {
			current: {
				update: jest.fn(),
				getContainerRef: jest.fn(() => document.createElement('div')),
				startHidingScrollbarTrack: jest.fn(),
				showScrollbarTrack: jest.fn()
			}
		},
		verticalScrollbarHandle: {
			current: {
				update: jest.fn(),
				getContainerRef: jest.fn(() => document.createElement('div')),
				startHidingScrollbarTrack: jest.fn(),
				showScrollbarTrack: jest.fn()
			}
		}
	};
}

describe('useScroll', () => {
	describe('riRatio itemSize scaling on window resize', () => {
		beforeEach(() => {
			jest.useFakeTimers();
			mockPlatform = {chrome: 132};
		});

		afterEach(() => {
			jest.runOnlyPendingTimers();
			jest.useRealTimers();
		});

		test('should scale itemSize when ri.scale(1) changes from 1 to 2', () => {
			mockRiScale = jest.fn((val) => val);

			const itemSize = {
				minWidth: 100,
				minHeight: 50
			};

			const mocks = createMockRefs();
			const assignProperties = jest.fn();

			const props = {
				itemRenderer: jest.fn(),
				itemSize,
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties,
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			mockRiScale = jest.fn(() => 2);

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(window, new Event('resize'));
				jest.runAllTimers();
			});

			// Original props object must not be mutated
			expect(itemSize.minWidth).toBe(100);
			expect(itemSize.minHeight).toBe(50);

			// The scaled values should be passed to scrollContentProps via assignProperties
			const scrollContentPropsCall = assignProperties.mock.calls.findLast(([name]) => name === 'scrollContentProps');
			const passedItemSize = scrollContentPropsCall?.[1]?.itemSize;

			expect(passedItemSize?.minWidth).toBe(200);
			expect(passedItemSize?.minHeight).toBe(100);
		});

		test('should scale itemSizes when ri.scale(1) changes from 1 to 2', () => {
			mockRiScale = jest.fn((val) => val);

			const itemSize = 100;
			const itemSizes = [100, 100, 100, 100, 100];

			const mocks = createMockRefs();
			const assignProperties = jest.fn();

			const props = {
				itemRenderer: jest.fn(),
				itemSize,
				itemSizes,
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties,
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			mockRiScale = jest.fn(() => 2);

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(window, new Event('resize'));
				jest.runAllTimers();
			});

			// Original props array must not be mutated
			expect(itemSizes[1]).toBe(100);

			// The scaled values should be passed to scrollContentProps via assignProperties
			const scrollContentPropsCall = assignProperties.mock.calls.findLast(([name]) => name === 'scrollContentProps');
			const passedItemSizes = scrollContentPropsCall?.[1]?.itemSizes;

			expect(passedItemSizes?.[1]).toBe(200);
		});

		test('should NOT scale itemSize when ri.scale(1) remains unchanged', () => {
			mockRiScale = jest.fn((val) => val);

			const itemSize = {
				minWidth: 100,
				minHeight: 50
			};

			const mocks = createMockRefs();

			const props = {
				itemRenderer: jest.fn(),
				itemSize,
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(window, new Event('resize'));
				jest.runAllTimers();
			});

			expect(itemSize.minWidth).toBe(100);
			expect(itemSize.minHeight).toBe(50);
		});

		test('should NOT scale itemSizes when ri.scale(1) remains unchanged', () => {
			mockRiScale = jest.fn((val) => val);

			const itemSize = 100;
			const itemSizes = [100, 100, 100, 100, 100];

			const mocks = createMockRefs();

			const props = {
				itemRenderer: jest.fn(),
				itemSize,
				itemSizes,
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(window, new Event('resize'));
				jest.runAllTimers();
			});

			expect(itemSizes[1]).toBe(100);
		});

		test('should NOT scale when minWidth is missing', () => {
			mockRiScale = jest.fn((val) => val);

			const itemSize = {
				minHeight: 50
			};

			const mocks = createMockRefs();

			const props = {
				itemRenderer: jest.fn(),
				itemSize,
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			mockRiScale = jest.fn(() => 2);

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(window, new Event('resize'));
				jest.runAllTimers();
			});

			expect(itemSize.minHeight).toBe(50);
			expect(itemSize.minWidth).toBeUndefined();
		});

		test('should NOT scale when minHeight is missing', () => {
			mockRiScale = jest.fn((val) => val);

			const itemSize = {
				minWidth: 100
			};

			const mocks = createMockRefs();

			const props = {
				itemRenderer: jest.fn(),
				itemSize,
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			mockRiScale = jest.fn(() => 2);

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(window, new Event('resize'));
				jest.runAllTimers();
			});

			expect(itemSize.minWidth).toBe(100);
			expect(itemSize.minHeight).toBeUndefined();
		});
	});

	describe('Rounding target scroll position', () => {
		beforeEach(() => {
			jest.resetModules(); // important! clears cached modules
		});

		test('should round target position upwards when target is bigger than current position', () => {
			mockPlatform = {chrome: 132};

			const {roundTarget} = require('../useScroll');

			const currentPosition = {
				scrollPos: {
					left: 100,
					top: 100
				}
			};

			const {roundedTargetX, roundedTargetY} = roundTarget(currentPosition, 120.5, 120.4);

			expect(roundedTargetX).toEqual(121);
			expect(roundedTargetY).toEqual(121);
		});

		test('should round target position downwards when target is less than current position', () => {
			mockPlatform = {chrome: 132};

			const {roundTarget} = require('../useScroll');

			const currentPosition = {
				scrollPos: {
					left: 100,
					top: 100
				}
			};

			const {roundedTargetX, roundedTargetY} = roundTarget(currentPosition, 90.4, 80.8);

			expect(roundedTargetX).toEqual(90);
			expect(roundedTargetY).toEqual(80);
		});

		test('should not round target position when chrome <= 120', () => {
			mockPlatform = {chrome: 119};

			const {roundTarget} = require('../useScroll');

			const currentPosition = {
				scrollPos: {
					left: 100,
					top: 100
				}
			};

			const {roundedTargetX, roundedTargetY} = roundTarget(currentPosition, 90.4, 80.8);

			expect(roundedTargetX).toEqual(90.4);
			expect(roundedTargetY).toEqual(80.8);
		});
	});

	describe('Native scroll behavior', () => {
		beforeEach(() => {
			jest.useFakeTimers();
			mockPlatform = {chrome: 132};
			mockRiScale = jest.fn((val) => val);
		});

		afterEach(() => {
			jest.runOnlyPendingTimers();
			jest.useRealTimers();
		});

		test('should update scroll position from scroll event', () => {
			const mocks = createMockRefs();

			const props = {
				direction: 'vertical',
				scrollMode: 'native',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			const scrollEvent = new Event('scroll');
			Object.defineProperty(scrollEvent, 'target', {
				value: {scrollLeft: 50, scrollTop: 150},
				writable: false
			});

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(mocks.scrollContentRef.current, scrollEvent);
			});

			expect(mocks.scrollContentHandle.current.didScroll).toHaveBeenCalledWith(50, 150);
		});

		test('should handle RTL scroll position correctly', () => {
			const mocks = createMockRefs();
			mockPlatform = {chrome: 132};

			const props = {
				direction: 'horizontal',
				scrollMode: 'native',
				rtl: true,
				...mocks,
				addEventListeners: jest.fn(),
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto'
			};

			renderHook(() => useScrollBase(props));

			const scrollEvent = new Event('scroll');
			Object.defineProperty(scrollEvent, 'target', {
				value: {scrollLeft: -50, scrollTop: 0}
			});

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent(mocks.scrollContentRef.current, scrollEvent);
			});

			expect(mocks.scrollContentHandle.current.didScroll).toHaveBeenCalledWith(50, 0);
		});
	});

	describe('onKeyDown repeat handling (native scroll mode)', () => {
		beforeEach(() => {
			jest.useFakeTimers();
			mockPlatform = {chrome: 132};
			mockRiScale = jest.fn((val) => val);
		});

		afterEach(() => {
			jest.runOnlyPendingTimers();
			jest.useRealTimers();
		});

		function createNativeScrollProps (mocks, extra = {}) {
			return {
				direction: 'vertical',
				scrollMode: 'native',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto',
				...extra
			};
		}

		test('should forward onKeyDown event when key is not repeated', () => {
			const mocks = createMockRefs();
			const onKeyDown = jest.fn();
			const props = createNativeScrollProps(mocks, {onKeyDown});

			renderHook(() => useScrollBase(props));

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 40, repeat: false});
			});

			expect(onKeyDown).toHaveBeenCalledTimes(1);
		});

		test('should not forward onKeyDown event when arrowKey is repeated and lastInputType is arrowKey', () => {
			const mocks = createMockRefs();
			const onKeyDown = jest.fn();
			let scrollContainerHandle = null;

			const props = createNativeScrollProps(mocks, {
				onKeyDown,
				setScrollContainerHandle: (handle) => {
					scrollContainerHandle = handle;
				}
			});

			renderHook(() => useScrollBase(props));

			// Set lastInputType to arrowKey via the exposed themeScrollContainerHandle
			act(() => {
				if (scrollContainerHandle) {
					scrollContainerHandle.lastInputType = 'arrowKey';
				}
			});

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 40, repeat: true});
			});

			expect(onKeyDown).not.toHaveBeenCalled();
		});

		test('should not forward onKeyDown event when pageKey is repeated and lastInputType is pageKey', () => {
			const mocks = createMockRefs();
			const onKeyDown = jest.fn();
			let scrollContainerHandle = null;

			const props = createNativeScrollProps(mocks, {
				onKeyDown,
				setScrollContainerHandle: (handle) => {
					scrollContainerHandle = handle;
				}
			});

			renderHook(() => useScrollBase(props));

			// Set lastInputType to pageKey via the exposed themeScrollContainerHandle
			act(() => {
				if (scrollContainerHandle) {
					scrollContainerHandle.lastInputType = 'pageKey';
				}
			});

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 33, repeat: true});
			});

			expect(onKeyDown).not.toHaveBeenCalled();
		});

		test('should forward onKeyDown event when repeat is true but lastInputType is neither arrowKey nor pageKey', () => {
			const mocks = createMockRefs();
			const onKeyDown = jest.fn();
			let scrollContainerHandle = null;

			const props = createNativeScrollProps(mocks, {
				onKeyDown,
				setScrollContainerHandle: (handle) => {
					scrollContainerHandle = handle;
				}
			});

			renderHook(() => useScrollBase(props));

			// Set lastInputType to wheel (not arrowKey or pageKey)
			act(() => {
				if (scrollContainerHandle) {
					scrollContainerHandle.lastInputType = 'wheel';
				}
			});

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 40, repeat: true});
			});

			expect(onKeyDown).toHaveBeenCalledTimes(1);
		});
	});

	describe('scroll motion', () => {
		const realRaf = window.requestAnimationFrame;
		const realCancel = window.cancelAnimationFrame;
		const realNow = performance.now;
		let now;
		let next;
		let addedScrollEnd;

		beforeEach(() => {
			mockPlatform = {chrome: 120};
			mockRiScale = (val) => val;
			now = 1000;
			next = null;
			performance.now = () => now;
			window.requestAnimationFrame = (callback) => {
				next = callback;
				return 1;
			};
			window.cancelAnimationFrame = () => {
				next = null;
			};
			// Lets the hook listen for `scrollend` as browsers that support it do
			addedScrollEnd = !('onscrollend' in window);
			if (addedScrollEnd) {
				window.onscrollend = null;
			}
		});

		afterEach(() => {
			performance.now = realNow;
			window.requestAnimationFrame = realRaf;
			window.cancelAnimationFrame = realCancel;
			jest.useRealTimers();
			if (addedScrollEnd) {
				delete window.onscrollend;
			}
		});

		const bounds = {
			clientWidth: 1920,
			clientHeight: 1080,
			scrollWidth: 2000,
			scrollHeight: 2000,
			maxTop: 920,
			maxLeft: 80
		};

		const token = (overrides) => ({
			delay: 0,
			duration: 600,
			ease: (progress) => progress,
			...overrides
		});

		function renderScroll (extra = {}) {
			const mocks = createMockRefs();
			mocks.scrollContentHandle.current.getScrollBounds = () => bounds;
			// Like a real scroller, the node is where the last scroll put it
			mocks.scrollContentHandle.current.scrollToPosition = jest.fn((x, y) => {
				mocks.scrollContentRef.current.scrollLeft = x;
				mocks.scrollContentRef.current.scrollTop = y;
			});
			mocks.scrollContentHandle.current.setScrollPosition = jest.fn();
			let handle = null;

			const {unmount} = renderHook(() => useScrollBase({
				direction: 'vertical',
				scrollMode: 'native',
				...mocks,
				assignProperties: jest.fn(),
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto',
				onKeyDown: jest.fn(),
				setScrollContainerHandle: (value) => {
					handle = value;
				},
				...extra
			}));

			return {
				mocks,
				unmount,
				get handle () {
					return handle;
				}
			};
		}

		function emitScroll (node, top = 10, left = 0) {
			const event = new Event('scroll');
			Object.defineProperty(event, 'target', {value: {scrollLeft: left, scrollTop: top}});
			fireEvent(node, event);
		}

		function emitScrollEnd (node) {
			fireEvent(node, new Event('scrollend'));
		}

		test('should interpolate a native scroll with the motion token', () => {
			const themeStart = jest.fn();
			const {mocks, handle} = renderScroll({
				getScrollMotion: () => token(),
				start: themeStart
			});

			act(() => {
				handle.start({targetX: 0, targetY: 100});
			});

			expect(themeStart).toHaveBeenCalledWith(true);

			act(() => {
				next(1300);
			});

			expect(mocks.scrollContentHandle.current.scrollToPosition).toHaveBeenCalledWith(0, 50, 'instant');

			act(() => {
				next(1600);
			});

			expect(mocks.scrollContentHandle.current.scrollToPosition).toHaveBeenLastCalledWith(0, 100, 'instant');
		});

		test('should keep the browser smooth scroll when no motion token is set', () => {
			const {mocks, handle} = renderScroll();

			act(() => {
				handle.start({targetX: 0, targetY: 100});
			});

			const call = mocks.scrollContentHandle.current.scrollToPosition.mock.calls[0];
			expect(call.slice(0, 3)).toEqual([0, 100, 'smooth']);
			expect(call[3]).toBeFalsy();
		});

		test('should scroll instantly when animation is disabled', () => {
			const themeStart = jest.fn();
			const {mocks, handle} = renderScroll({start: themeStart});

			act(() => {
				handle.start({targetX: 0, targetY: 40, animate: false});
			});

			expect(mocks.scrollContentHandle.current.scrollToPosition).toHaveBeenCalledWith(0, 40, 'instant');
			expect(themeStart).toHaveBeenCalledWith(false);
		});

		test('should wait for the token delay before starting', () => {
			jest.useFakeTimers({doNotFake: ['cancelAnimationFrame', 'performance', 'requestAnimationFrame']});
			now = 1000;
			performance.now = () => now;
			window.requestAnimationFrame = (callback) => {
				next = callback;
				return 1;
			};
			window.cancelAnimationFrame = () => {
				next = null;
			};
			const {mocks, handle} = renderScroll({
				getScrollMotion: () => token({delay: 30})
			});

			act(() => {
				handle.start({targetX: 0, targetY: 100});
			});

			expect(next).toBeNull();

			act(() => {
				jest.advanceTimersByTime(30);
			});

			expect(next).toEqual(expect.any(Function));
			expect(mocks.scrollContentHandle.current.scrollToPosition).not.toHaveBeenCalled();
		});

		test('should ignore a native scroll that repeats the current target', () => {
			const {mocks, handle} = renderScroll({
				getScrollMotion: () => token()
			});

			act(() => {
				handle.start({targetX: 0, targetY: 100});
				emitScroll(mocks.scrollContentRef.current);
			});

			const scheduled = next;

			act(() => {
				handle.start({targetX: 0, targetY: 100});
			});

			expect(next).toBe(scheduled);
			expect(mocks.scrollContentHandle.current.scrollToPosition).not.toHaveBeenCalled();
		});

		test('should aim a motion scroll at the end of the range', () => {
			const applyOverscrollEffect = jest.fn();
			const {mocks, handle} = renderScroll({
				applyOverscrollEffect,
				getScrollMotion: () => token()
			});

			act(() => {
				handle.start({targetX: 0, targetY: 2000, overscrollEffect: true});
			});

			act(() => {
				now = 1600;
				next(1600);
			});

			expect(mocks.scrollContentHandle.current.scrollToPosition).toHaveBeenLastCalledWith(0, bounds.maxTop, 'instant');
			expect(applyOverscrollEffect).not.toHaveBeenCalled();

			// eslint-disable-next-line testing-library/no-unnecessary-act
			act(() => {
				emitScroll(mocks.scrollContentRef.current, bounds.maxTop, 0);
				const scrollEnd = new Event('scrollend');
				Object.defineProperty(scrollEnd, 'target', {value: {scrollLeft: 0, scrollTop: bounds.maxTop}});
				fireEvent(mocks.scrollContentRef.current, scrollEnd);
			});

			act(() => {
				handle.start({targetX: 0, targetY: bounds.maxTop + 400, overscrollEffect: true});
			});

			expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'after', 2, 0.5);
		});

		test('should retarget a native scroll when the target changes while scrolling', () => {
			const {mocks, handle} = renderScroll({
				getScrollMotion: () => token()
			});

			act(() => {
				handle.start({targetX: 0, targetY: 100});
				emitScroll(mocks.scrollContentRef.current, 20, 0);
			});

			act(() => {
				handle.start({targetX: 0, targetY: 180});
			});

			act(() => {
				now = 1600;
				next(1600);
			});

			expect(mocks.scrollContentHandle.current.scrollToPosition).toHaveBeenLastCalledWith(0, 180, 'instant');
		});

		// The motion token of each animation tier in limestone
		describe.each([['high', 600], ['low', 500]])('interrupted in the %s tier', (tier, duration) => {
			// Like a browser, the node moves at once but its scroll event is not dispatched until the next frame
			function renderNativeScroll (extra) {
				const view = renderScroll({getScrollMotion: () => token({duration}), ...extra});
				const {rtl, direction = 'vertical'} = extra || {};
				const node = view.mocks.scrollContentRef.current;
				const positions = [];
				let pendingScroll = false;

				// Before Chrome 85, `scrollLeft` of the start edge in RTL is the maximum value
				if (rtl && mockPlatform.chrome < 85) node.scrollLeft = bounds.maxLeft;

				view.mocks.scrollContentHandle.current.scrollToPosition = (x, y) => {
					let left = x;
					if (rtl) left = mockPlatform.chrome < 85 ? bounds.maxLeft - x : -x;
					node.scrollLeft = left;
					node.scrollTop = y;
					positions.push(direction === 'horizontal' ? x : y);
					pendingScroll = true;
				};

				const frame = (elapsed) => {
					now += elapsed;
					act(() => {
						if (pendingScroll) {
							pendingScroll = false;
							emitScroll(node, node.scrollTop, node.scrollLeft);
						}
						const callback = next;
						next = null;
						if (callback) callback(now);
					});
				};
				const start = (target) => act(() => {
					view.handle.start(direction === 'horizontal' ? {targetX: target, targetY: 0} : {targetX: 0, targetY: target});
				});

				return {...view, frame, node, positions, start};
			}

			const isSorted = (positions) => positions.every((position, index) => index === 0 || position >= positions[index - 1]);

			test('should not move backward when a new target is set while scrolling forward', () => {
				const {frame, positions, start} = renderNativeScroll();

				start(300);
				frame(100);
				frame(100);
				start(600);
				frame(1);
				frame(duration);

				expect(positions).toHaveLength(4);
				expect(isSorted(positions)).toBe(true);
				expect(positions.at(-1)).toBe(600);
			});

			test('should not move forward when a new target is set while scrolling backward', () => {
				const {frame, positions, start} = renderNativeScroll();

				start(900);
				frame(duration);
				frame(16);
				positions.length = 0;

				start(600);
				frame(100);
				frame(100);
				start(300);
				frame(1);
				frame(duration);

				expect(positions).toHaveLength(4);
				expect(isSorted([...positions].reverse())).toBe(true);
				expect(positions.at(-1)).toBe(300);
			});

			test('should keep moving forward while the target changes repeatedly', () => {
				const {frame, positions, start} = renderNativeScroll();

				for (let target = 100; target <= 900; target += 100) {
					// The key arrives right before the next frame
					start(target);
					frame(1);
					for (let i = 0; i < 6; i++) frame(16);
				}
				frame(duration);

				expect(isSorted(positions)).toBe(true);
				expect(positions.at(-1)).toBe(900);
			});

			test('should turn back from the current position when the direction is reversed', () => {
				const {frame, positions, start} = renderNativeScroll();

				start(600);
				frame(100);
				frame(100);
				const turned = positions.at(-1);
				positions.length = 0;

				start(0);
				frame(1);
				frame(duration);

				expect(positions[0]).toBeLessThan(turned);
				expect(positions[0]).toBeGreaterThan(turned * 0.95);
				expect(positions.at(-1)).toBe(0);
			});

			test.each([[84], [120]])('should not move backward in RTL on Chrome %i', (chrome) => {
				mockPlatform = {chrome};
				const {frame, positions, start} = renderNativeScroll({direction: 'horizontal', rtl: true});

				start(40);
				frame(100);
				frame(100);
				start(80);
				frame(1);
				frame(duration);

				expect(positions).toHaveLength(4);
				expect(isSorted(positions)).toBe(true);
				expect(positions.at(-1)).toBe(80);
			});

			test('should stop when the list moves itself while scrolling', () => {
				const {frame, mocks, node, positions, start} = renderNativeScroll();
				let repositioned = false;

				mocks.scrollContentHandle.current.consumeRepositioned = () => {
					const result = repositioned;
					repositioned = false;
					return result;
				};

				start(900);
				frame(duration);
				frame(16);
				positions.length = 0;

				start(0);
				frame(100);
				expect(positions).toHaveLength(1);

				// e.g. a list that moved itself to the start after a resize
				node.scrollTop = 0;
				repositioned = true;
				frame(100);
				frame(duration);

				expect(positions).toHaveLength(1);
				expect(node.scrollTop).toBe(0);
			});

			test('should scroll to the same target again after the list has moved itself', () => {
				const {frame, mocks, node, positions, start} = renderNativeScroll();
				let repositioned = false;

				mocks.scrollContentHandle.current.consumeRepositioned = () => {
					const result = repositioned;
					repositioned = false;
					return result;
				};

				start(600);
				frame(100);
				frame(100);

				node.scrollTop = 0;
				repositioned = true;
				frame(100);
				positions.length = 0;

				start(600);
				frame(100);
				frame(duration);

				expect(positions.at(-1)).toBe(600);
			});

			test('should not add a wheel to the target of a motion the list has ended', () => {
				const view = renderNativeScroll();
				const {frame, mocks, node, positions} = view;
				const wheel = () => act(() => view.handle.scrollToAccumulatedTarget(150, true));
				let repositioned = false;

				mocks.scrollContentHandle.current.consumeRepositioned = () => {
					const result = repositioned;
					repositioned = false;
					return result;
				};

				wheel();
				frame(100);
				wheel();
				frame(100);
				frame(100);

				node.scrollTop = 0;
				repositioned = true;
				frame(100);
				positions.length = 0;

				wheel();
				frame(100);
				frame(duration);

				expect(positions.at(-1)).toBe(150);
			});

			test('should keep scrolling when something other than the list moves the content', () => {
				const {frame, node, positions, start} = renderNativeScroll();

				start(600);
				frame(100);

				// e.g. the browser keeping the visible content in place when content above it grows
				node.scrollTop += 150;
				frame(100);
				frame(duration);

				expect(positions.at(-1)).toBe(600);
			});

			test('should not scroll after being unmounted', () => {
				const {frame, positions, start, unmount} = renderNativeScroll();

				start(300);
				frame(100);
				const scheduled = next;
				positions.length = 0;

				unmount();
				scheduled(now + duration);

				expect(next).toBeNull();
				expect(positions).toHaveLength(0);
			});
		});

		test('should apply overscroll on both axes when a scroll starts', () => {
			const {mocks, handle} = renderScroll({
				direction: 'both',
				applyOverscrollEffect: jest.fn()
			});

			act(() => {
				handle.start({targetX: 80, targetY: 920, overscrollEffect: true});
			});

			const call = mocks.scrollContentHandle.current.scrollToPosition.mock.calls[0];
			expect(call.slice(0, 3)).toEqual([80, 920, 'smooth']);
			expect(call[3]).toBeFalsy();
		});

		test('should ease a horizontal translate scroll with the motion token', () => {
			const {mocks, handle} = renderScroll({
				direction: 'horizontal',
				scrollMode: 'translate',
				getScrollMotion: () => token()
			});

			act(() => {
				handle.start({targetX: 40, targetY: 0});
			});
			act(() => {
				next();
			});

			expect(mocks.scrollContentHandle.current.setScrollPosition).toHaveBeenCalled();
		});

		test('should not accept scrollend while a motion scroll is running', () => {
			const scrollStopOnScroll = jest.fn();
			const {mocks, handle} = renderScroll({
				getScrollMotion: () => token(),
				scrollStopOnScroll
			});

			act(() => {
				handle.start({targetX: 0, targetY: 100});
				emitScroll(mocks.scrollContentRef.current);
				emitScrollEnd(mocks.scrollContentRef.current);
			});

			expect(scrollStopOnScroll).not.toHaveBeenCalled();
		});

		test('should accept scrollend when the motion scroll is not running', () => {
			const scrollStopOnScroll = jest.fn();
			const {mocks} = renderScroll({scrollStopOnScroll});

			act(() => {
				emitScroll(mocks.scrollContentRef.current);
				emitScrollEnd(mocks.scrollContentRef.current);
			});

			expect(scrollStopOnScroll).toHaveBeenCalled();
		});

		test('should ignore scrollend while a key is held or the content is scrolling', () => {
			const scrollStopOnScroll = jest.fn();
			const {mocks} = renderScroll({scrollStopOnScroll});

			emitScroll(mocks.scrollContentRef.current);
			fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 40, repeat: true});
			emitScrollEnd(mocks.scrollContentRef.current);

			expect(scrollStopOnScroll).not.toHaveBeenCalled();

			fireEvent.keyUp(mocks.scrollContainerRef.current, {keyCode: 40});
			mocks.scrollContentHandle.current.scrolling = true;
			emitScrollEnd(mocks.scrollContentRef.current);

			expect(scrollStopOnScroll).not.toHaveBeenCalled();
		});

		test('should skip the native scroll when the content handle is gone', () => {
			const {mocks, handle} = renderScroll();
			const inner = mocks.scrollContentHandle.current;
			let reads = 0;

			Object.defineProperty(mocks.scrollContentHandle, 'current', {
				configurable: true,
				get () {
					reads += 1;
					return reads < 4 ? inner : null;
				}
			});

			act(() => {
				handle.start({targetX: 0, targetY: 100});
			});

			expect(inner.scrollToPosition).not.toHaveBeenCalled();
		});

		test('should skip a motion frame when the content handle is gone', () => {
			const {mocks, handle} = renderScroll({
				getScrollMotion: () => token()
			});
			const scrollToPosition = mocks.scrollContentHandle.current.scrollToPosition;

			act(() => {
				handle.start({targetX: 0, targetY: 100});
			});
			mocks.scrollContentHandle.current = null;

			act(() => {
				next(1600);
			});

			expect(scrollToPosition).not.toHaveBeenCalled();
		});
	});

	describe('input and scroll handling', () => {
		const realRaf = window.requestAnimationFrame;
		const realCancel = window.cancelAnimationFrame;
		const realNow = performance.now;
		let frames;
		let now;
		let addedScrollEnd;

		const bounds = {
			clientWidth: 1000,
			clientHeight: 1000,
			scrollWidth: 3000,
			scrollHeight: 3000,
			maxTop: 2000,
			maxLeft: 2000
		};

		beforeEach(() => {
			jest.useFakeTimers();
			mockPlatform = {chrome: 120};
			mockRiScale = (val) => val;
			frames = [];
			now = 0;
			performance.now = () => now;
			window.requestAnimationFrame = (callback) => {
				frames.push(callback);
				return frames.length;
			};
			window.cancelAnimationFrame = () => {
				frames = [];
			};
			// Lets the hook listen for `scrollend` as browsers that support it do
			addedScrollEnd = !('onscrollend' in window);
			if (addedScrollEnd) {
				window.onscrollend = null;
			}
		});

		afterEach(() => {
			jest.runOnlyPendingTimers();
			jest.useRealTimers();
			performance.now = realNow;
			window.requestAnimationFrame = realRaf;
			window.cancelAnimationFrame = realCancel;
			if (addedScrollEnd) {
				delete window.onscrollend;
			}
		});

		function renderScroll (extra = {}) {
			const mocks = createMockRefs();
			const content = mocks.scrollContentHandle.current;
			content.getScrollBounds = jest.fn(() => bounds);
			content.scrollToPosition = jest.fn();
			content.setScrollPosition = jest.fn();
			const assigned = {};
			let handle = null;

			const props = {
				direction: 'vertical',
				scrollMode: 'translate',
				...mocks,
				assignProperties: (name, properties) => {
					assigned[name] = {...assigned[name], ...properties};
				},
				horizontalScrollbar: 'auto',
				verticalScrollbar: 'auto',
				setScrollContainerHandle: (value) => {
					handle = value;
				},
				...extra
			};
			const {result, rerender, unmount} = renderHook((hookProps) => useScrollBase(hookProps), {initialProps: props});

			return {
				assigned,
				content,
				mocks,
				props,
				rerender,
				result,
				unmount,
				get handle () {
					return handle;
				}
			};
		}

		// Moves the clock past the animation and runs the queued frame so a translate scroll lands on its target
		function finishAnimation (time = 5000) {
			act(() => {
				now = time;
				const pending = frames;
				frames = [];
				pending.forEach((callback) => callback());
			});
		}

		function emitScroll (node, top = 10, left = 0, type = 'scroll') {
			const event = new Event(type);
			Object.defineProperty(event, 'target', {value: {scrollLeft: left, scrollTop: top}});
			fireEvent(node, event);
		}

		// The content node of a translate Scroller keeps its own scroll offsets
		function giveScrollOffsets (node, top = 0) {
			Object.defineProperty(node, 'scrollTop', {value: top, writable: true});
			Object.defineProperty(node, 'scrollLeft', {value: 0, writable: true});
		}

		describe('wheel in translate mode', () => {
			test('should scroll by the wheel delta and forward it', () => {
				const onWheel = jest.fn();
				const {content, mocks} = renderScroll({onWheel});
				let notPrevented;

				notPrevented = fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});
				finishAnimation();

				expect(onWheel).toHaveBeenCalledWith(expect.objectContaining({delta: 150}));
				expect(notPrevented).toBe(false);
				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 150);
			});

			test('should scroll horizontally when only horizontal scrolling is possible', () => {
				const {content, mocks} = renderScroll({direction: 'horizontal'});

				fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});
				finishAnimation();

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(150, 0);
			});

			test.each([
				['lines', 1, 2, 117],
				['pages', 2, 1, 200]
			])('should convert a wheel delta in %s to pixels', (_, deltaMode, deltaY, expected) => {
				const {content, mocks} = renderScroll();

				fireEvent.wheel(mocks.scrollContainerRef.current, {deltaMode, deltaY});
				finishAnimation();

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, expected);
			});

			test('should ignore the wheel while the content is dragged', () => {
				const onWheel = jest.fn();
				const {assigned, content, mocks} = renderScroll({onWheel});

				act(() => {
					assigned.scrollContentWrapperProps.onDragStart({type: 'onDragStart', x: 0, y: 0});
				});
				content.setScrollPosition.mockClear();

				let notPrevented;
				notPrevented = fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});
				finishAnimation();

				expect(notPrevented).toBe(false);
				expect(onWheel).not.toHaveBeenCalled();
				expect(content.setScrollPosition).not.toHaveBeenCalled();
			});

			test('should bounce at the top edge and clear the bounce once the scroll stops', () => {
				const applyOverscrollEffect = jest.fn();
				const stop = jest.fn();
				const {mocks} = renderScroll({applyOverscrollEffect, overscrollEffectOn: {wheel: true}, stop});

				fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: -100});

				expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'before', constants.overscrollTypeOnce, constants.overscrollDefaultRatio);

				finishAnimation();

				expect(stop).toHaveBeenCalled();
				expect(applyOverscrollEffect).toHaveBeenLastCalledWith('vertical', 'before', constants.overscrollTypeNone, 0);
			});
		});

		describe('page keys in translate mode', () => {
			test('should scroll by a page on page down', () => {
				const {content, mocks} = renderScroll();

				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 34});
				finishAnimation();

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 660);
			});

			test('should finish a page scroll within the minimum duration while the key is held', () => {
				const {content, mocks} = renderScroll();

				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 34, repeat: true});
				finishAnimation(constants.minAnimationDuration + 50);

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 660);
				expect(frames).toHaveLength(0);
			});

			test('should still be scrolling at the same time when the key is not held', () => {
				const {content, mocks} = renderScroll();

				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 34});
				finishAnimation(constants.minAnimationDuration + 50);

				expect(content.setScrollPosition).not.toHaveBeenLastCalledWith(0, 660);
				expect(frames).toHaveLength(1);
			});

			test('should forward the key instead of paging when `onKeyDown` is set', () => {
				const onKeyDown = jest.fn();
				const {content, mocks} = renderScroll({onKeyDown});

				fireEvent.keyDown(mocks.scrollContainerRef.current, {keyCode: 34});
				finishAnimation();

				expect(onKeyDown).toHaveBeenCalled();
				expect(content.setScrollPosition).not.toHaveBeenCalled();
			});
		});

		describe('drag and flick in translate mode', () => {
			test('should follow the pointer while dragging and forward the drag events', () => {
				const onDragStart = jest.fn();
				const onDrag = jest.fn();
				const {assigned, content} = renderScroll({onDrag, onDragStart});

				act(() => {
					assigned.scrollContentWrapperProps.onDragStart({type: 'onDragStart', x: 0, y: 500});
					assigned.scrollContentWrapperProps.onDrag({type: 'onDrag', x: 0, y: 300});
				});

				expect(onDragStart).toHaveBeenCalled();
				expect(onDrag).toHaveBeenCalled();
				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 200);
			});

			test('should keep scrolling toward the flick target after the drag ends', () => {
				const onFlick = jest.fn();
				const onDragEnd = jest.fn();
				const {assigned, content} = renderScroll({onDragEnd, onFlick});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({type: 'onDragStart', x: 0, y: 500});
					wrapper.onDrag({type: 'onDrag', x: 0, y: 300});
					wrapper.onFlick({direction: 'vertical', velocityX: 0, velocityY: -1});
					wrapper.onDragEnd({type: 'onDragEnd'});
				});
				finishAnimation();

				expect(onFlick).toHaveBeenCalled();
				expect(onDragEnd).toHaveBeenCalled();
				expect(content.setScrollPosition.mock.lastCall[1]).toBeGreaterThan(200);
			});

			test('should stay where the drag ended without a flick', () => {
				const {assigned, content} = renderScroll();
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({type: 'onDragStart', x: 0, y: 500});
					wrapper.onDrag({type: 'onDrag', x: 0, y: 300});
					wrapper.onDragEnd({type: 'onDragEnd'});
				});
				finishAnimation();

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 200);
			});
		});

		describe('drag and flick in native mode', () => {
			test('should scroll instantly while the content is dragged with a mouse', () => {
				const {assigned, content} = renderScroll({scrollMode: 'native'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({x: 0, y: 500});
					wrapper.onDrag({x: 0, y: 300});
				});

				expect(content.scrollToPosition).toHaveBeenLastCalledWith(0, 200, 'instant');
			});

			test('should scroll smoothly to the flick target after a mouse drag', () => {
				const {assigned, content} = renderScroll({scrollMode: 'native'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({x: 0, y: 500});
					wrapper.onFlick({direction: 'vertical', velocityX: 0, velocityY: -1});
					wrapper.onDragEnd({});
				});

				const [x, y, behavior] = content.scrollToPosition.mock.lastCall;
				expect([x, behavior]).toEqual([0, 'smooth']);
				expect(y).toBeGreaterThan(0);
			});

			test('should leave touch scrolling to the browser and only apply the overscroll effect', () => {
				const applyOverscrollEffect = jest.fn();
				const {assigned, content} = renderScroll({applyOverscrollEffect, overscrollEffectOn: {drag: true}, scrollMode: 'native'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onTouchStart();
					wrapper.onDragStart({x: 0, y: 0});
					wrapper.onDrag({x: 0, y: 500});
				});

				expect(content.scrollToPosition).not.toHaveBeenCalled();
				// Dragged 500px past the top of a 1000px viewport, which is the full overscroll ratio
				expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'before', constants.overscrollTypeHold, 1);

				act(() => {
					wrapper.onDragEnd({});
				});

				expect(applyOverscrollEffect).toHaveBeenLastCalledWith('vertical', 'before', constants.overscrollTypeNone, 0);
			});

			test('should bounce once at the edge when a touch flick goes past it', () => {
				const applyOverscrollEffect = jest.fn();
				const {assigned} = renderScroll({applyOverscrollEffect, overscrollEffectOn: {drag: true}, scrollMode: 'native'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onTouchStart();
					wrapper.onDragStart({x: 0, y: 0});
					wrapper.onFlick({direction: 'vertical', velocityX: 0, velocityY: 1});
					wrapper.onDragEnd({});
				});

				expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'before', constants.overscrollTypeOnce, expect.any(Number));
			});

			test('should stop scrolling on mouse down unless the handler prevents it', () => {
				const onMouseDown = jest.fn();
				const {content, mocks, rerender, props} = renderScroll({onMouseDown, scrollMode: 'native'});

				fireEvent.mouseDown(mocks.scrollContainerRef.current);

				expect(onMouseDown).toHaveBeenCalled();
				expect(content.scrollToPosition).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'instant');

				content.scrollToPosition.mockClear();
				rerender({...props, onMouseDown: (ev) => ev.preventDefault()});

				fireEvent.mouseDown(mocks.scrollContainerRef.current);

				expect(content.scrollToPosition).not.toHaveBeenCalled();
			});
		});

		describe('wheel in native mode', () => {
			test('should scroll by the wheel over a scrollbar', () => {
				const {content, mocks} = renderScroll({scrollMode: 'native'});
				const scrollbar = document.createElement('div');
				const thumb = document.createElement('div');
				scrollbar.appendChild(thumb);
				mocks.scrollContainerRef.current.appendChild(scrollbar);
				mocks.verticalScrollbarHandle.current.getContainerRef = () => scrollbar;

				let notPrevented;
				notPrevented = fireEvent.wheel(thumb, {deltaY: 100});

				expect(notPrevented).toBe(false);
				expect(content.scrollToPosition.mock.lastCall.slice(0, 3)).toEqual([0, 150, 'smooth']);
			});

			test('should bounce at the top when the wheel scrolls up past it', () => {
				const applyOverscrollEffect = jest.fn();
				const {content, mocks} = renderScroll({applyOverscrollEffect, overscrollEffectOn: {wheel: true}, scrollMode: 'native'});

				fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: -100});

				expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'before', constants.overscrollTypeOnce, constants.overscrollDefaultRatio);
				expect(content.scrollToPosition).not.toHaveBeenCalled();
			});

			test('should scroll horizontally by the wheel over any child', () => {
				const {content, mocks} = renderScroll({direction: 'horizontal', scrollMode: 'native'});

				let notPrevented;
				notPrevented = fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});

				expect(notPrevented).toBe(false);
				expect(content.scrollToPosition.mock.lastCall.slice(0, 3)).toEqual([150, 0, 'smooth']);
			});

			test('should bounce at the left edge when the wheel scrolls horizontally past it', () => {
				const applyOverscrollEffect = jest.fn();
				const {mocks} = renderScroll({applyOverscrollEffect, direction: 'horizontal', overscrollEffectOn: {wheel: true}, scrollMode: 'native'});

				fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: -100});

				expect(applyOverscrollEffect).toHaveBeenCalledWith('horizontal', 'before', constants.overscrollTypeOnce, constants.overscrollDefaultRatio);
			});

			test('should leave the wheel to `onWheel` when it is set', () => {
				const onWheel = jest.fn();
				const {content, mocks} = renderScroll({direction: 'horizontal', onWheel, scrollMode: 'native'});

				fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});

				expect(onWheel).toHaveBeenCalled();
				expect(content.scrollToPosition).not.toHaveBeenCalled();
			});

			test('should prevent the wheel without scrolling when `noScrollByWheel`', () => {
				const {content, mocks} = renderScroll({noScrollByWheel: true, scrollMode: 'native'});
				let notPrevented;

				notPrevented = fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});

				expect(notPrevented).toBe(false);
				expect(content.scrollToPosition).not.toHaveBeenCalled();
			});

			test('should prevent the wheel and forward it when `snapToCenter`', () => {
				const onWheel = jest.fn();
				const {content, mocks} = renderScroll({onWheel, scrollMode: 'native', snapToCenter: true});
				let notPrevented;

				notPrevented = fireEvent.wheel(mocks.scrollContainerRef.current, {deltaY: 100});

				expect(notPrevented).toBe(false);
				expect(onWheel).toHaveBeenCalled();
				expect(content.scrollToPosition).not.toHaveBeenCalled();
			});

			test('should prevent mouse down without stopping the scroll when `snapToCenter`', () => {
				const {content, mocks} = renderScroll({scrollMode: 'native', snapToCenter: true});
				let notPrevented;

				notPrevented = fireEvent.mouseDown(mocks.scrollContainerRef.current);

				expect(notPrevented).toBe(false);
				expect(content.scrollToPosition).not.toHaveBeenCalled();
			});
		});

		describe('scroll stop in native mode', () => {
			test('should wait a grace period after scrollend before stopping a key scroll', () => {
				const onScrollStop = jest.fn();
				const {mocks} = renderScroll({onScrollStop, scrollMode: 'native'});
				const node = mocks.scrollContentRef.current;

				emitScroll(node, 10);
				fireEvent.keyUp(mocks.scrollContainerRef.current, {keyCode: 40});
				fireEvent(node, new Event('scrollend'));

				expect(onScrollStop).not.toHaveBeenCalled();

				act(() => {
					jest.advanceTimersByTime(100);
				});

				expect(onScrollStop).toHaveBeenCalledTimes(1);
			});

			test('should wait for the next scrollend when scrolling resumes during the grace period', () => {
				const onScrollStop = jest.fn();
				const {mocks} = renderScroll({onScrollStop, scrollMode: 'native'});
				const node = mocks.scrollContentRef.current;

				emitScroll(node, 10);
				fireEvent.keyUp(mocks.scrollContainerRef.current, {keyCode: 40});
				fireEvent(node, new Event('scrollend'));
				emitScroll(node, 20);
				act(() => jest.advanceTimersByTime(constants.scrollStopWaiting + 100));

				expect(onScrollStop).not.toHaveBeenCalled();

				fireEvent(node, new Event('scrollend'));
				act(() => jest.advanceTimersByTime(100));

				expect(onScrollStop).toHaveBeenCalledTimes(1);
			});

			test.each([
				['left', -2000, {left: true, right: false}],
				['right', 0, {left: false, right: true}]
			])('should report the %s edge as reached in RTL', (_, scrollLeft, expected) => {
				const onScrollStop = jest.fn();
				const {mocks} = renderScroll({direction: 'horizontal', onScrollStop, rtl: true, scrollMode: 'native'});
				const node = mocks.scrollContentRef.current;

				emitScroll(node, 0, scrollLeft);
				emitScroll(node, 0, scrollLeft, 'scrollend');

				expect(onScrollStop).toHaveBeenCalledWith(expect.objectContaining({
					reachedEdgeInfo: expect.objectContaining(expected)
				}));
			});

			test('should notify each scroll observer once until it is removed', () => {
				const observer = jest.fn();
				const {mocks, result} = renderScroll({scrollMode: 'native'});
				const {addObserverOnScroll, removeObserverOnScroll} = result.current.scrollObserver;
				const node = mocks.scrollContentRef.current;

				addObserverOnScroll(observer);
				addObserverOnScroll(observer);
				emitScroll(node, 30);

				expect(observer).toHaveBeenCalledTimes(1);
				expect(observer).toHaveBeenCalledWith(expect.objectContaining({scrollTop: 30}));

				removeObserverOnScroll(observer);
				emitScroll(node, 40);

				expect(observer).toHaveBeenCalledTimes(1);
			});
		});

		describe('scrollTo', () => {
			test.each([
				['bottom-right', 2000, 2000],
				['top-left', 0, 0]
			])('should scroll to the %s corner with `align`', (align, x, y) => {
				const {content, handle} = renderScroll({direction: 'both'});

				act(() => {
					handle.scrollTo({position: {x: 500, y: 500}, animate: false});
					handle.scrollTo({align, animate: false});
				});

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(x, y);
			});

			test('should keep the current position on an axis missing from `position`', () => {
				const scrollTo = jest.fn();
				const {content, handle} = renderScroll({direction: 'both', scrollTo});

				act(() => {
					handle.scrollTo({position: {x: 100, y: 100}, animate: false});
					handle.scrollTo({position: {y: 50}, animate: false});
				});

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(100, 50);
				expect(scrollTo).toHaveBeenLastCalledWith({position: {y: 50}, animate: false});
			});

			test('should not move along an axis that cannot scroll', () => {
				const {content, handle} = renderScroll({direction: 'vertical'});

				act(() => {
					handle.scrollTo({position: {x: 100, y: 50}, animate: false});
				});

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 50);
			});

			test('should scroll to the position of an item `index`', () => {
				const {content, handle} = renderScroll();
				content.getItemPosition = jest.fn(() => ({left: 0, top: 700}));

				act(() => {
					handle.scrollTo({index: 3, stickTo: 'start', offset: 10, animate: false});
				});

				expect(content.getItemPosition.mock.lastCall.slice(0, 3)).toEqual([3, 'start', 10]);
				expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 700);
			});

			// The content moves itself when it shrinks (the browser clamps the scroll position of a Scroller and
			// VirtualList scrolls to its new end), so useScroll only clamps the position it keeps track of
			test('should clamp the tracked scroll position to the new bounds when the content shrinks', () => {
				const {content, handle, props, rerender} = renderScroll({direction: 'both'});

				act(() => {
					handle.scrollTo({position: {x: 2000, y: 2000}, animate: false});
				});

				content.getScrollBounds.mockReturnValue({...bounds, scrollWidth: 1500, scrollHeight: 1500, maxLeft: 500, maxTop: 500});
				rerender({...props});

				expect(handle.scrollLeft).toBe(500);
				expect(handle.scrollTop).toBe(500);

				// The next scroll continues from the clamped position
				act(() => {
					handle.scrollTo({position: {y: 100}, animate: false});
				});

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(500, 100);
			});
		});

		describe('resize', () => {
			test.each([
				['translate', (content) => expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 0)],
				['native', (content) => expect(content.scrollToPosition).toHaveBeenLastCalledWith(0, 0, 'instant')]
			])('should reset the scroll position in %s mode when `handleResizeWindow` asks for it', (scrollMode, check) => {
				const {content, handle} = renderScroll({handleResizeWindow: () => true, scrollMode});

				act(() => {
					handle.scrollTo({position: {y: 300}, animate: false});
				});
				fireEvent(window, new Event('resize'));
				act(() => jest.runOnlyPendingTimers());

				check(content);
				expect(content.calculateMetrics).toHaveBeenCalled();
			});

			test('should recalculate the metrics when a child invalidates the bounds', () => {
				const {assigned, content} = renderScroll();
				content.calculateMetrics.mockClear();

				act(() => {
					assigned.resizeContextProps.value(jest.fn()).notify({action: 'invalidateBounds'});
				});

				expect(content.calculateMetrics).toHaveBeenCalled();
			});
		});

		describe('translate content', () => {
			test('should restore the content position when the browser scrolls it to show a focused element', () => {
				const {assigned, handle, mocks} = renderScroll();
				giveScrollOffsets(mocks.scrollContentRef.current);

				act(() => {
					handle.scrollTo({position: {y: 300}, animate: false});
				});
				mocks.scrollContentRef.current.scrollTop = 0;
				assigned.scrollContentProps.onScroll();

				expect(mocks.scrollContentRef.current.scrollTop).toBe(300);
			});

			test('should not restore the content position while it is dragged', () => {
				const {assigned, mocks} = renderScroll();
				giveScrollOffsets(mocks.scrollContentRef.current, 40);

				act(() => {
					assigned.scrollContentWrapperProps.onDragStart({type: 'onDragStart', x: 0, y: 0});
				});
				assigned.scrollContentProps.onScroll();

				expect(mocks.scrollContentRef.current.scrollTop).toBe(40);
			});

			test('should let the theme add and remove its own listeners', () => {
				const addEventListeners = jest.fn();
				const removeEventListeners = jest.fn();
				const {mocks, unmount} = renderScroll({addEventListeners, removeEventListeners});

				unmount();

				expect(addEventListeners).toHaveBeenCalledWith(mocks.scrollContentRef);
				expect(removeEventListeners).toHaveBeenCalledWith(mocks.scrollContentRef);
			});
		});

		describe('horizontal and RTL input', () => {
			test('should scroll toward the end when dragging right in RTL', () => {
				const {assigned, content} = renderScroll({direction: 'horizontal', rtl: true});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({type: 'onDragStart', x: 300, y: 0});
					wrapper.onDrag({type: 'onDrag', x: 500, y: 0});
				});

				expect(content.setScrollPosition).toHaveBeenLastCalledWith(200, 0);
			});

			test('should keep scrolling horizontally after a horizontal flick', () => {
				const {assigned, content} = renderScroll({direction: 'horizontal'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({type: 'onDragStart', x: 500, y: 0});
					wrapper.onFlick({direction: 'horizontal', velocityX: -1, velocityY: 0});
					wrapper.onDragEnd({type: 'onDragEnd'});
				});
				finishAnimation();

				const [x, y] = content.setScrollPosition.mock.lastCall;
				expect(x).toBeGreaterThan(0);
				expect(y).toBe(0);
			});

			test('should follow a horizontal mouse drag in native mode', () => {
				const {assigned, content} = renderScroll({direction: 'horizontal', scrollMode: 'native'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({x: 500, y: 0});
					wrapper.onDrag({x: 300, y: 0});
				});

				expect(content.scrollToPosition).toHaveBeenLastCalledWith(200, 0, 'instant');
			});
		});

		describe('overscroll while dragging', () => {
			test('should stretch the overscroll while dragging past the top and release it on drag end', () => {
				const applyOverscrollEffect = jest.fn();
				const {assigned} = renderScroll({applyOverscrollEffect, overscrollEffectOn: {drag: true}});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onDragStart({type: 'onDragStart', x: 0, y: 0});
					wrapper.onDrag({type: 'onDrag', x: 0, y: 250});
				});

				// Dragged 250px past the top of a 1000px viewport
				expect(applyOverscrollEffect).toHaveBeenLastCalledWith('vertical', 'before', constants.overscrollTypeHold, 0.5);

				act(() => {
					wrapper.onDragEnd({type: 'onDragEnd'});
				});

				expect(applyOverscrollEffect).toHaveBeenLastCalledWith('vertical', 'before', constants.overscrollTypeNone, 0);
			});

			test('should stretch the overscroll at the bottom on a touch drag past the end', () => {
				const applyOverscrollEffect = jest.fn();
				const {assigned} = renderScroll({applyOverscrollEffect, direction: 'both', overscrollEffectOn: {drag: true}, scrollMode: 'native'});
				const wrapper = assigned.scrollContentWrapperProps;

				act(() => {
					wrapper.onTouchStart();
					wrapper.onDragStart({x: 0, y: 0});
					wrapper.onDrag({x: 0, y: -2250});
				});

				// Dragged 250px past the bottom of a 1000px viewport
				expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'after', constants.overscrollTypeHold, 0.5);
			});

			test('should bounce when a native wheel scroll over the content reaches the bottom', () => {
				const applyOverscrollEffect = jest.fn();
				const {mocks} = renderScroll({applyOverscrollEffect, overscrollEffectOn: {wheel: true}, scrollMode: 'native'});
				const node = mocks.scrollContentRef.current;
				const child = document.createElement('div');
				node.appendChild(child);
				mocks.scrollContainerRef.current.appendChild(node);

				emitScroll(node, 1000);
				// The browser scrolls the content itself, so the wheel only arms the bounce
				fireEvent.wheel(child, {deltaY: 100});

				expect(applyOverscrollEffect).not.toHaveBeenCalled();

				emitScroll(node, 2000);

				expect(applyOverscrollEffect).toHaveBeenCalledWith('vertical', 'after', constants.overscrollTypeOnce, constants.overscrollDefaultRatio);
			});
		});

		test('should defer a scrollTo requested while mounting until the bounds are known', () => {
			const callbackReturned = jest.fn();
			const {content} = renderScroll({
				cbScrollTo: (scrollTo) => {
					scrollTo({position: {y: 300}, animate: false});
					callbackReturned();
				}
			});

			// The content is not moved from inside the callback, only once the bounds are known
			expect(content.setScrollPosition.mock.invocationCallOrder[0]).toBeGreaterThan(callbackReturned.mock.invocationCallOrder[0]);
			expect(content.setScrollPosition).toHaveBeenLastCalledWith(0, 300);
		});
	});
});
