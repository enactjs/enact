import '@testing-library/jest-dom';
import {act, render, screen} from '@testing-library/react';
import {createRef} from 'react';

import VirtualList, {VirtualListBasic} from '../VirtualList';

const mockPlatform = {};

jest.mock('@enact/core/platform', () => ({
	get platform () {
		return mockPlatform;
	}
}));

describe('VirtualList with native scrollMode', () => {
	let
		clientSize,
		dataSize,
		items,
		itemSize,
		renderItem;

	beforeEach(() => {
		clientSize = {clientWidth: 1280, clientHeight: 720};
		dataSize = 100;
		items = [];
		itemSize = 30;

		renderItem = ({index, ...rest}) => {	// eslint-disable-line enact/display-name
			return (
				<div {...rest} data-index={index} id={'item' + index}>
					{items[index].name}
				</div>
			);
		};

		for (let i = 0; i < dataSize; i++) {
			items.push({name: 'Account ' + i});
		}
	});

	afterEach(() => {
		clientSize = null;
		dataSize = null;
		items = null;
		itemSize = null;
		renderItem = null;
	});

	test('should render a list of \'items\'', () => {
		render(
			<VirtualList
				clientSize={clientSize}
				dataSize={dataSize}
				itemRenderer={renderItem}
				itemSize={itemSize}
				scrollMode="native"
			/>
		);

		const expected = 'Account 0';
		const actual = screen.getByRole('list').children.item(0).textContent;

		expect(actual).toBe(expected);
	});

	test('should render a list of \'items\' with horizontal direction', () => {
		render(
			<VirtualList
				clientSize={clientSize}
				dataSize={dataSize}
				direction="horizontal"
				itemRenderer={renderItem}
				itemSize={itemSize}
				scrollMode="native"
			/>
		);

		const expected = 'Account 0';
		const actual = screen.getByRole('list').children.item(0).textContent;

		expect(actual).toBe(expected);
	});

	test('should render overhang items when clientSize is not given', () => {
		render(
			<VirtualList
				dataSize={dataSize}
				itemRenderer={renderItem}
				itemSize={itemSize}
				scrollMode="native"
			/>
		);

		const expected = 3;
		const actual = screen.getByRole('list').children.length;

		expect(actual).toBe(expected);
	});

	test('should render (clientHeight / itemHeight + overhang) items', () => {
		render(
			<VirtualList
				clientSize={clientSize}
				dataSize={dataSize}
				itemRenderer={renderItem}
				itemSize={itemSize}
				scrollMode="native"
			/>
		);

		const expected = 27; // 720 / 30 + 3
		const actual = screen.getByRole('list').children.length;

		expect(actual).toBe(expected);
	});

	test('should re-render clientHeight / itemHeight + overhang) items after changing client size', () => {
		const {rerender} = render(
			<VirtualList
				clientSize={clientSize}
				dataSize={dataSize}
				itemRenderer={renderItem}
				itemSize={itemSize}
				scrollMode="native"
			/>
		);

		const newClientSize = {clientWidth: 1280, clientHeight: 360};

		rerender(
			<VirtualList
				clientSize={newClientSize}
				dataSize={dataSize}
				itemRenderer={renderItem}
				itemSize={itemSize}
				scrollMode="native"
			/>
		);

		const expected = 15; // 360 / 30 + 3
		const actual = screen.getByRole('list').children.length;

		expect(actual).toBe(expected);
	});

	describe('Adding an item', () => {
		test('should render an added item named \'Password 0\' as the first item', (done) => {
			const itemArray = [{name: 'A'}, {name: 'B'}, {name: 'C'}];
			const renderItemArray = ({index, ...rest}) => {
				return (
					<div {...rest} id={'item' + index}>
						{itemArray[index].name}
					</div>
				);
			};

			const {rerender} = render(
				<VirtualList
					clientSize={clientSize}
					dataSize={itemArray.length}
					itemRenderer={renderItemArray}
					itemSize={itemSize}
					scrollMode="native"
				/>
			);

			itemArray.unshift({name: 'Password 0'});
			rerender(
				<VirtualList
					clientSize={clientSize}
					dataSize={itemArray.length}
					itemRenderer={renderItemArray}
					itemSize={itemSize}
					scrollMode="native"
				/>
			);

			jest.useFakeTimers();

			act(() => jest.advanceTimersByTime(0));
			const expected = itemArray[0].name;
			const actual = screen.getByRole('list').children.item(0).textContent;

			expect(actual).toBe(expected);
			done();
			jest.useRealTimers();
		});
	});

	describe('Animating scroll', () => {
		let instance, node, scrollContentRef;

		beforeEach(() => {
			node = {
				scrollTo: jest.fn(),
				scrollBy: jest.fn(),
				scrollLeft: 0,
				scrollTop: 0
			};
			scrollContentRef = {current: node};
			instance = new VirtualListBasic({scrollContentRef, clientSize, itemSize, itemRenderer: renderItem, scrollMode: 'native'});

			jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
				instance.rafCallback = cb;
				return 123;
			});
			jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(jest.fn());
			jest.spyOn(performance, 'now').mockReturnValue(0);
		});

		afterEach(() => {
			delete mockPlatform.chrome;
		});

		test('should call native scrollTo when behavior is instant', () => {
			instance.scrollToPosition(0, 300, 'instant');

			expect(node.scrollTo).toHaveBeenCalledWith({left: 0, top: 300, behavior: 'instant'});
		});

		test('should report once that the list moved itself after a resize', () => {
			instance.setState = jest.fn();
			instance.setContainerSize = jest.fn();
			instance.props = {...instance.props, clientSize: {clientWidth: 1280, clientHeight: 400}};
			// The list also positions itself when it is created
			instance.consumeRepositioned();
			node.scrollTo.mockClear();

			expect(instance.syncClientSize()).toBe(true);

			expect(node.scrollTo).toHaveBeenCalledWith({left: 0, top: 0, behavior: 'instant'});
			expect(instance.consumeRepositioned()).toBe(true);
			expect(instance.consumeRepositioned()).toBe(false);
		});

		test('should report that the list moved itself when its bounds were invalidated', () => {
			instance.consumeRepositioned();
			node.scrollTo.mockClear();

			// The client size is unchanged, as when `ui/Resizable` inside the list notifies it
			instance.calculateMetrics(instance.props);

			expect(node.scrollTo).toHaveBeenCalledWith({left: 0, top: 0, behavior: 'instant'});
			expect(instance.consumeRepositioned()).toBe(true);
		});

		describe('after a layout prop changed', () => {
			function renderList () {
				const ref = createRef();
				const contentRef = createRef();
				const itemRefs = {current: []};
				const element = (spacing) => (
					<VirtualListBasic
						cbScrollTo={() => {}}
						clientSize={clientSize}
						dataSize={100}
						itemRefs={itemRefs}
						itemRenderer={({index, ...rest}) => <div {...rest} data-index={index} />}
						itemSize={30}
						ref={ref}
						scrollContentRef={contentRef}
						scrollMode="native"
						spacing={spacing}
					/>
				);
				const {rerender} = render(element(0));
				contentRef.current.scrollTo = jest.fn();
				ref.current.consumeRepositioned();

				return {changeLayout: () => rerender(element(10)), list: ref.current, scrollTo: contentRef.current.scrollTo};
			}

			test('should not report a position it restores', () => {
				const {changeLayout, list, scrollTo} = renderList();

				changeLayout();

				// Moved to the start to measure, then back to where it was
				expect(scrollTo).toHaveBeenCalledTimes(2);
				expect(list.consumeRepositioned()).toBe(false);
			});

			test('should keep an earlier move to the start when the list stays there', () => {
				const {changeLayout, list} = renderList();

				list.calculateMetrics(list.props);
				changeLayout();

				expect(list.consumeRepositioned()).toBe(true);
			});

			test('should drop an earlier move to the start when it restores a position away from it', () => {
				const {changeLayout, list, scrollTo} = renderList();

				list.scrollPosition = 300;
				list.moreInfo.firstVisibleIndex = 10;
				list.calculateMetrics(list.props);
				changeLayout();

				expect(scrollTo).toHaveBeenLastCalledWith({left: 0, top: 300, behavior: 'instant'});
				expect(list.consumeRepositioned()).toBe(false);
			});
		});

		test('should not report a scroll requested from outside the list as its own move', () => {
			instance.consumeRepositioned();

			instance.scrollToPosition(0, 300, 'instant');

			expect(instance.consumeRepositioned()).toBe(false);
		});

		test('should call native scrollTo when NOT on Chrome and behavior is smooth', () => {
			mockPlatform.chrome = false;
			instance.scrollToPosition(0, 300, 'smooth');

			expect(node.scrollTo).toHaveBeenCalledWith({left: 0, top: 300, behavior: 'smooth'});
		});

		test('should call animateScroll when on Chrome and behavior is smooth', () => {
			mockPlatform.chrome = 88;
			instance.animateScroll = jest.fn();
			instance.scrollToPosition(0, 300, 'smooth');

			expect(instance.animateScroll).toHaveBeenCalledWith(0, 300, node);
		});

		test('should cancel animation when content is scrolled by pageKey', () => {
			mockPlatform.chrome = 88;
			instance.scrollToPosition(0, 600, 'smooth');
			node.lastInputType = 'pageKey';
			instance.scrollToPosition(0, 200, 'smooth');

			expect(window.cancelAnimationFrame).toHaveBeenCalled();
		});

		test('should initiate animation loop using requestAnimationFrame', () => {
			instance.animateScroll(0, 300, node);

			expect(window.requestAnimationFrame).toHaveBeenCalled();
		});

		test('should scroll incrementally on each frame', () => {
			instance.animateScroll(0, 300, node);
			instance.rafCallback();

			expect(node.scrollBy).toHaveBeenCalledWith(expect.objectContaining({behavior: 'instant'}));
			expect(instance.scrolling).toBe(true);
		});

		test('should cancel animation and stop when target is reached', () => {
			node.scrollTop = 300;
			instance.animateScroll(0, 310, node);
			instance.rafCallback(600);

			expect(window.cancelAnimationFrame).toHaveBeenCalled();
			expect(instance.scrolling).toBe(false);
		});

		test('should fallback to smooth scroll if animation exceeds duration (timeout)', () => {
			instance.animateScroll(0, 300, node);
			instance.rafCallback(600);
			node.scrollTop = 250;

			expect(node.scrollTo).toHaveBeenCalledWith({left: 0, top: 300, behavior: 'smooth'});
			expect(window.cancelAnimationFrame).toHaveBeenCalled();
		});

		describe('with a request during the ongoing animation', () => {
			let pendingFrames;

			// Runs every pending frame callback like the browser does, so that concurrent animation loops are all driven
			const runFrame = (time) => {
				const callbacks = [...pendingFrames.values()];
				pendingFrames.clear();
				callbacks.forEach((cb) => cb(time));
			};

			beforeEach(() => {
				let frameId = 0;
				pendingFrames = new Map();

				window.requestAnimationFrame.mockImplementation((cb) => {
					pendingFrames.set(++frameId, cb);
					return frameId;
				});
				window.cancelAnimationFrame.mockImplementation((id) => pendingFrames.delete(id));

				node.scrollBy.mockImplementation(({left, top}) => {
					node.scrollLeft += left;
					node.scrollTop += top;
				});
				instance.primary.gridSize = 120;
			});

			test('should retarget the ongoing animation instead of starting a new one', () => {
				instance.animateScroll(0, 120, node);
				runFrame(16);
				instance.animateScroll(0, 240, node);

				expect(window.requestAnimationFrame).toHaveBeenCalledTimes(2);
				expect(window.cancelAnimationFrame).not.toHaveBeenCalled();
				expect(pendingFrames.size).toBe(1);
				expect(instance.scrolling).toBe(true);
			});

			test('should reach the latest target when frames are delayed', () => {
				instance.animateScroll(0, 120, node);
				runFrame(16);
				performance.now.mockReturnValue(400);
				instance.animateScroll(0, 240, node);

				// The next frame is delayed past the duration of the first request
				for (let i = 0; i < 30 && pendingFrames.size; i++) {
					runFrame(600 + i * 16);
				}

				expect(node.scrollTop).toBe(240);
				expect(node.scrollTo).not.toHaveBeenCalledWith({left: 0, top: 120, behavior: 'smooth'});
				expect(instance.scrolling).toBe(false);
			});

			test('should fall back to the latest target if the animation exceeds duration (timeout)', () => {
				instance.animateScroll(0, 120, node);
				instance.animateScroll(0, 240, node);
				runFrame(600);

				expect(node.scrollTo).toHaveBeenCalledWith({left: 0, top: 240, behavior: 'smooth'});
				expect(node.scrollTo).not.toHaveBeenCalledWith({left: 0, top: 120, behavior: 'smooth'});
			});

			test('should restart the timeout on the latest request', () => {
				instance.animateScroll(0, 120, node);
				performance.now.mockReturnValue(400);
				instance.animateScroll(0, 240, node);
				runFrame(600);

				expect(node.scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({behavior: 'smooth'}));
				expect(pendingFrames.size).toBe(1);
			});

			test('should scroll faster while the target is several items away', () => {
				instance.animateScroll(0, 120, node);
				runFrame(16);

				// 10 = gridSize (120) / 12 per item left to scroll
				expect(node.scrollTop).toBe(10);

				instance.animateScroll(0, 360, node);
				runFrame(32);

				// 350px (3 items) left
				expect(node.scrollTop).toBe(40);
			});
		});
	});
});

describe('VirtualList with a motion scroll in native scrollMode', () => {
	let frame, now;

	beforeEach(() => {
		now = 0;
		frame = null;
		jest.spyOn(performance, 'now').mockImplementation(() => now);
		jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			frame = cb;
			return 1;
		});
		jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
			frame = null;
		});
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	// The list and the motion are both real here, so this covers the connection between them
	test('should not write over the position the list moved to when it is resized while scrolling', () => {
		let scrollTo;
		const list = (clientHeight) => (
			<VirtualList
				cbScrollTo={(fn) => (scrollTo = fn)}
				clientSize={{clientWidth: 1280, clientHeight}}
				dataSize={100}
				getScrollMotion={() => ({delay: 0, duration: 600, ease: (t) => t})}
				itemRenderer={({index, ...rest}) => <div {...rest}>{index}</div>}
				itemSize={30}
				scrollMode="native"
			/>
		);
		const {rerender} = render(list(720));
		const node = screen.getByRole('list').parentElement;
		const positions = [];
		node.scrollTo = ({top}) => {
			node.scrollTop = top;
			positions.push(top);
		};
		const runFrame = (elapsed) => act(() => {
			const callback = frame;
			now += elapsed;
			frame = null;
			if (callback) callback(now);
		});

		act(() => scrollTo({position: {y: 600}, animate: true}));
		runFrame(100);
		runFrame(100);

		expect(positions).toEqual([100, 200]);

		rerender(list(400));
		runFrame(100);
		runFrame(600);

		expect(positions).toEqual([100, 200, 0]);
	});
});

describe('VirtualListBasic scrollBounds consistency after item margin detection', () => {
	let originalGetComputedStyle;

	const nop = () => {};

	function renderVirtualListBasic ({direction = 'vertical', ...rest} = {}) {
		const scrollContentRef = createRef();
		const itemRefs = createRef();
		itemRefs.current = [];

		const ref = createRef();

		render(
			<VirtualListBasic
				clientSize={{clientWidth: 1280, clientHeight: 720}}
				dataSize={100}
				direction={direction}
				itemRefs={itemRefs}
				itemRenderer={({index, ...rest2}) => <div {...rest2} data-index={index} />}
				itemSize={30}
				overhang={3}
				placeholderRenderer={nop}
				role="list"
				scrollContentRef={scrollContentRef}
				scrollMode="native"
				spacing={0}
				cbScrollTo={nop}
				ref={ref}
				{...rest}
			/>
		);

		return {ref};
	}

	beforeEach(() => {
		originalGetComputedStyle = window.getComputedStyle;
	});

	afterEach(() => {
		window.getComputedStyle = originalGetComputedStyle;
	});

	test('should increment scrollHeight and maxTop by the same margin sum when vertical item margins are detected, and not re-apply on subsequent updates', () => {
		const {ref} = renderVirtualListBasic();
		const instance = ref.current;

		const marginTop = 10;
		const marginBottom = 5;

		window.getComputedStyle = (el) => {
			if (el === instance.props.itemRefs.current[0]) {
				return {
					getPropertyValue: (prop) => {
						if (prop === 'margin-top') return `${marginTop}px`;
						if (prop === 'margin-bottom') return `${marginBottom}px`;
						if (prop === 'margin-left') return '0px';
						if (prop === 'margin-right') return '0px';
						return '0px';
					}
				};
			}
			return originalGetComputedStyle(el);
		};

		instance.itemMarginTop = null;
		act(() => {
			instance.forceUpdate();
		});

		const scrollHeightAfterFirst = instance.scrollBounds.scrollHeight;
		const maxTopAfterFirst = instance.scrollBounds.maxTop;
		expect(scrollHeightAfterFirst - maxTopAfterFirst).toBe(instance.props.clientSize.clientHeight);
		expect(instance.scrollBounds.maxTop).toBe(instance.scrollBounds.scrollHeight - instance.props.clientSize.clientHeight);

		// guard prevents re-applying on subsequent updates
		act(() => {
			instance.forceUpdate();
		});
		expect(instance.scrollBounds.scrollHeight).toBe(scrollHeightAfterFirst);
		expect(instance.scrollBounds.maxTop).toBe(maxTopAfterFirst);
	});

	test('should increment scrollWidth and maxLeft by the same margin sum when horizontal item margins are detected', () => {
		const {ref} = renderVirtualListBasic({direction: 'horizontal'});
		const instance = ref.current;

		const marginLeft = 8;
		const marginRight = 8;

		window.getComputedStyle = (el) => {
			if (el === instance.props.itemRefs.current[0]) {
				return {
					getPropertyValue: (prop) => {
						if (prop === 'margin-top') return '0px';
						if (prop === 'margin-bottom') return '0px';
						if (prop === 'margin-left') return `${marginLeft}px`;
						if (prop === 'margin-right') return `${marginRight}px`;
						return '0px';
					}
				};
			}
			return originalGetComputedStyle(el);
		};

		instance.itemMarginTop = null;
		act(() => {
			instance.forceUpdate();
		});

		expect(instance.scrollBounds.scrollWidth - instance.scrollBounds.maxLeft).toBe(instance.props.clientSize.clientWidth);
	});

	test('should include the item margin in scrollHeight after scroll bounds are recalculated', () => {
		const {ref} = renderVirtualListBasic();
		const instance = ref.current;

		const marginTop = 10;
		const marginBottom = 5;

		window.getComputedStyle = (el) => {
			if (el === instance.props.itemRefs.current[0]) {
				return {
					getPropertyValue: (prop) => {
						if (prop === 'margin-top') return `${marginTop}px`;
						if (prop === 'margin-bottom') return `${marginBottom}px`;
						return '0px';
					}
				};
			}
			return originalGetComputedStyle(el);
		};

		instance.itemMarginTop = null;
		act(() => {
			instance.forceUpdate();
		});

		const expected = instance.getVirtualScrollDimension() + marginTop + marginBottom;
		expect(instance.scrollBounds.scrollHeight).toBe(expected);

		act(() => {
			instance.calculateScrollBounds(instance.props);
		});
		expect(instance.scrollBounds.scrollHeight).toBe(expected);
	});

	test('should grow scrollHeight to the last known item bottom but never shrink it when item positions are partially known', () => {
		const itemSizes = Array.from({length: 100}, (_, i) => 30 + i);
		const {ref} = renderVirtualListBasic({itemSizes});
		const instance = ref.current;
		const lastIndex = instance.state.firstIndex + instance.state.numOfItems - 1;
		const lastBottom = instance.itemPositions[lastIndex].position + itemSizes[lastIndex];

		expect(instance.itemPositions.length).toBeLessThan(itemSizes.length);

		instance.scrollBounds.scrollHeight = 0;
		instance.updateScrollBoundsWithItemPositions();
		expect(instance.scrollBounds.scrollHeight).toBe(lastBottom);

		instance.scrollBounds.scrollHeight = lastBottom + 1000;
		instance.updateScrollBoundsWithItemPositions();
		expect(instance.scrollBounds.scrollHeight).toBe(lastBottom + 1000);
	});
});
